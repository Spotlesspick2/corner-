"""Offline Performance rig, mitt feedback and tracked rig selection in Chromium."""
from http.server import ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from browser_smoke import Handler


def check(page, base):
    errors = []
    page.set_default_timeout(90000)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text)
            if msg.type == 'error' and ('THREE.WebGL' in msg.text or 'GL_INVALID' in msg.text) else None)
    page.goto(base + '?debug#/settings')
    page.wait_for_function('!!navigator.serviceWorker.controller')
    page.context.set_offline(True)
    page.evaluate("""async () => {
        const s = await import('./js/core/store.js');
        const options = {ageNotes: false, display: 'phone', voiceOn: false,
            trackMode: 'auto', graphics: 'low', lowPower: false};
        for (const [k,v] of Object.entries(options)) s.setSetting(k,v);
    }""")
    for route in ['/play/tq-1', '/spar/ferrer']:
        page.evaluate('route => location.hash = route', route)
        page.wait_for_function("""() => {
            const p = window.__corner.player;
            return p?.phase === 'session' && p.st > 0.3;
        }""")
        page.evaluate('window.__corner.player.skipSeg()')
        page.wait_for_function('window.__corner.player.segIdx === 1 && window.__corner.player.st > 0.9')
        page.evaluate('window.__corner.player.togglePause()')
        page.wait_for_function('window.__corner.player.raf === null')
        result = page.evaluate("""() => {
            const p = window.__corner.player, stage = p.view.stage;
            const coach = stage.people.coach;
            const eyes = coach?.eyes || [];
            return {
                performance: p.view.use3d && stage.low && !stage.renderer.shadowMap.enabled,
                face: eyes.length === 2 && eyes.every(e => e.iris.scale.y > 0 &&
                    e.iris.scale.y <= 0.53 && Number.isFinite(e.brow.rotation.z)),
                portrait: coach.portraitMap?.image.width === 256 &&
                    coach.portraitMap.image.height === 192 && coach.portraitMap.isCanvasTexture,
                kit: coach.p.lUp.geometry === coach.p.rUp.geometry &&
                    coach.p.chest.material.vertexColors && !coach.p.lDelt,
                pads: !!coach?.hands.l.face
            };
        }""")
        assert result['performance'] and result['face'], (route, result)
        assert result['portrait'] and result['kit'], (route, result)
        assert result['pads'] == route.startswith('/play/'), (route, result)
        assert not errors, errors
        # Exercise the stage's cue path without needing recorded audio.
        assert page.evaluate("""async () => {
            const {myStyle} = await import('./data/coaches.js');
            const {createScene} = await import('./js/engine/choreo.js');
            const p = window.__corner.player, stage = p.view.stage, coach = stage.people.coach;
            const sc = createScene({guard: 'high'}), meStyle = myStyle(p.s);
            const draw = mouth => {
                coach._mouthT = performance.now() - 100;
                stage.renderSide(sc, 1, {meStyle, coachStyle: coach.style, mouth});
                return coach.mouth.scale.y;
            };
            const closed = draw({seal: 1}), open = draw({jaw: 0.8}), rest = draw({});
            return open > closed + 0.4 && rest < open && stage.people.coach === coach;
        }""")
        # A kit change disposes the previous map. Repeating the same
        # configuration keeps the current portrait on the GPU.
        assert page.evaluate('''() => {
            const stage = window.__corner.player.view.stage;
            const actor = stage.people.coach;
            let released = 0;
            actor.portraitMap.addEventListener('dispose', () => released++);
            const same = stage.person('coach', {...actor.style});
            if (same !== actor || released) return false;
            const next = stage.person('coach', {...actor.style, hair: '#ff9933'});
            return released === 1 && next.portraitMap !== actor.portraitMap;
        }''')
        page.keyboard.press('Escape')
        page.wait_for_function('!window.__corner.player')
        print('Offline play, pause and exit passed', route)
    # Inspect renderer selection only. No camera permissions or frames are needed.
    assert page.evaluate("""async () => {
        const { View } = await import('./js/player/view.js');
        const root = document.body.appendChild(document.createElement('div'));
        const v = new View(root, {tracking: true, graphics: 'low'});
        try {
            const s = v.stage;
            return v.use3d && !s.low && !s.renderer.shadowMap.enabled && s.dpr <= 1;
        } finally {
            v.dispose();
            root.remove();
        }
    }""")
    assert not errors, errors
    print('Tracked rig selection verified')
    compare_faces(page)
    assert not errors, errors


def compare_faces(page):
    # Isolate each head against the same background. A rear-facing
    # camera can still see the near brow, particularly during a turn.
    result = page.evaluate("""async () => {
        const {Person3D} = await import('./js/engine/render3d.js');
        const {createScene, jointsAt} = await import('./js/engine/choreo.js');
        const sc = createScene({guard: 'high'}), frame = sc.me.poseAt(1);
        const {myStyle, COACHES} = await import('./data/coaches.js');
        const T = await import('./vendor/three.min.js');
        const r = new T.WebGLRenderer({antialias: false});
        const scene = new T.Scene(), camera = new T.PerspectiveCamera(3, 1, 1, 900);
        scene.add(new T.HemisphereLight(0xffffff, 0xffffff, 2));
        const size = 224;
        r.setSize(size, size);
        const gl = r.getContext();
        const visible = new Uint8Array(size * size * 4), reference = new Uint8Array(visible.length);
        function draw(out) {
            r.render(scene, camera);
            gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, out);
        }
        let checks = 0;
        try {
            for (const style of [myStyle(), COACHES.eli.style]) {
                const person = new Person3D(style, {lowPower: true});
                person.setMouthShape({jaw: 0.8, spread: 0.3}, 1);
                person.update(jointsAt(sc.me, 1), frame.root, {}, frame.pose, 1, frame);
                person.head.position.set(0, 0, 0);
                person.head.quaternion.identity();
                scene.add(person.head);
                for (const rear of [0.5, 0.6, 0.68, 0.75, 0.8, 0.85, 0.9, 0.95]) {
                    const radius = Math.sqrt(1 - rear * rear);
                    for (let i = 0; i < 16; i++) {
                        const a = i * Math.PI / 8;
                        camera.position.set(radius * Math.sin(a), radius * Math.cos(a), -rear).multiplyScalar(600);
                        camera.lookAt(0, 0, 0);
                        person.faceCamera(camera.position);
                        if (person.eyes.every(e => e.group.visible) && person.mouth.visible) continue;
                        draw(visible);
                        person.mouth.visible = true;
                        for (const e of person.eyes) e.group.visible = true;
                        draw(reference);
                        if (visible.some((x, j) => x !== reference[j])) return {changed: [rear, i]};
                        checks++;
                    }
                }
                scene.remove(person.head);
                person.portraitMap.dispose();
            }
            return {checks, error: gl.getError()};
        } finally {
            r.dispose();
        }
    }""")
    assert result.get('checks', 0) >= 100 and result['error'] == 0, result
    print('Rear views matched full rendering pixel for pixel', result['checks'])


if __name__ == '__main__':
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
        server.changed = server.fail = server.upgrade = False
        server.requests = []
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        try:
            check(browser.new_page(viewport={'width': 390, 'height': 844}),
                  f'http://127.0.0.1:{server.server_port}/corner-/')
        finally:
            browser.close()
            server.shutdown()
