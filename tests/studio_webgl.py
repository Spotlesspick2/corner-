"""Optional WebGL camera checks in a disposable Chromium profile. Requires Python Playwright."""
from shutil import which
from threading import Thread
from time import monotonic
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from browser_smoke import Handler


def check(page, url):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text)
            if msg.type == 'error' and ('THREE.WebGL' in msg.text or 'GL_INVALID' in msg.text) else None)
    page.goto(url + '?debug#/settings')
    page.wait_for_function('!!navigator.serviceWorker.controller')
    page.context.set_offline(True)
    # Hold the character gate even on a fast machine, then use the real renderer.
    page.evaluate("""async () => {
        const s = await import('./js/core/store.js');
        s.setSetting('lowPower', false);
        s.setSetting('voiceOn', false);
        s.setSetting('graphics', 'high');
        s.setSetting('renderScale', 70);
        s.setSetting('shadowDetail', 0);
        const { View } = await import('./js/player/view.js');
        const gate = View.prototype.gate;
        window.blocked = true;
        View.prototype.gate = function(...args) {
            window.gateChecks = (window.gateChecks || 0) + 1;
            return gate.apply(this, args) && !window.blocked;
        };
        location.hash = '/form/tq-1';
    }""")
    page.wait_for_function('window.__corner.player?.view')
    assert page.evaluate('window.__corner.player.view.use3d'), 'WebGL unavailable'
    page.wait_for_function('window.gateChecks >= 3')
    assert page.evaluate('window.__corner.player.st') == 0
    page.evaluate('window.blocked = false')
    page.wait_for_function('window.__corner.player.st > 0')
    page.evaluate('window.__corner.player.togglePlay()')
    idle = 'window.__corner.player.raf === null'
    page.wait_for_function(idle)
    assert page.evaluate('''() => {
        const s = window.__corner.player.view.stage;
        return s.dpr <= 0.7 && !s.renderer.shadowMap.enabled && !s.post.lv.length && !s.post.dof;
    }''')
    # A transparent opponent gets private materials. Facial motion and the
    # target highlight must keep their shader hooks when it becomes solid.
    assert page.evaluate("""() => {
        const s = window.__corner.player.view.stage;
        const coach = s.people.coach, head = coach.parts.head;
        const expr = head.geometry.getAttribute('expression');
        const opacity = coach._opacity;
        coach.setOpacity(0.4);
        const privateHead = head.material;
        coach.setOpacity(1);
        const valid = expr.normalized && expr.itemSize === 2 &&
            privateHead !== coach.headMat && privateHead.onBeforeCompile === coach.headMat.onBeforeCompile &&
            !head.material.transparent && !coach.parts.mouth.castShadow &&
            Number.isFinite(coach.mouthU.uBlink.value);
        coach.setOpacity(opacity);
        return valid;
    }""")
    # The shadow across each eye remains aligned with the lid even
    # when the eye turns independently or the actor is mirrored.
    assert page.evaluate("""async () => {
        const {createScene, jointsAt} = await import('./js/engine/choreo.js');
        const {coach, me} = window.__corner.player.view.stage.people;
        const sc = createScene({guard: 'high'}), frame = sc.coach.poseAt(1);
        const j = jointsAt(sc.coach, 1), look = [j.head[0] + 55, 190, j.head[2] + 110];
        const shader = {uniforms: {}, vertexShader: '', fragmentShader: ''};
        coach.eyes[0].children[0].material.onBeforeCompile(shader);
        const u = shader.uniforms;
        if (u.uBlink !== coach.mouthU.uBlink || u.uLid !== coach.mouthU.uLid ||
            u.socketUp.value !== coach.eyeAxes.up || u.socketFront.value !== coach.eyeAxes.front ||
            u.socketUp.value === me.eyeAxes.up) return false;
        for (const mirror of [true, false]) {
            coach.update(j, frame.root, frame.fx, frame.pose, {look, mirror, sample: frame, time: 1});
            coach.group.updateMatrixWorld(true);
            const head = coach.headGrp.matrixWorld;
            const {up, front} = coach.eyeAxes;
            if (up.distanceTo(up.clone().setFromMatrixColumn(head, 1)) > 1e-5 ||
                front.distanceTo(front.clone().setFromMatrixColumn(head, 2)) > 1e-5) return false;
        }
        return true;
    }""")
    # A later round changes just the receiving figure. Restore the same
    # pose after the check so the user can still scrub the paused drill.
    assert page.evaluate("""async () => {
        const {createScene, jointsAt} = await import('./js/engine/choreo.js');
        const {coach, me} = window.__corner.player.view.stage.people;
        const sc = createScene({guard: 'high'});
        const sample = sc.coach.poseAt(1);
        const j = jointsAt(sc.coach, 1);
        const look = [j.head[0], j.head[1] + 80, j.head[2] + 100];
        const old = me.mouthU.uSweat.value;
        function draw(fatigue) {
            const frame = {...sample, fatigue, exhalation: 1};
            coach.update(j, frame.root, frame.fx, frame.pose, {look, sample: frame, time: 1});
            return [coach.mouthU.uSweat.value, coach.mouthU.uLid.value, coach.mouthU.uExhale.value];
        }
        const early = draw(0), late = draw(1), reset = draw(0);
        return late[0] > early[0] && late[1] > 0 && late[2] > early[2] &&
            old === me.mouthU.uSweat.value && early.every((v,i) => v === reset[i]);
    }""")
    frozen = page.evaluate('window.__corner.player.st')
    start = monotonic()
    page.evaluate("window.__corner.player.setCam('top')")
    page.wait_for_function(idle + ' && window.__corner.player.cam.height > 349')
    print('Time to settle in Feet view (s)', round(monotonic() - start, 2))
    page.evaluate("window.__corner.player.setCam('orbit')")
    page.wait_for_function('window.__corner.player.cam.height < 280')
    assert page.evaluate('window.__corner.player.paused && window.__corner.player.raf !== null')
    page.evaluate("window.__corner.player.setCam('behind')")
    page.wait_for_function(idle + ' && Math.abs(window.__corner.player.cam.height - 172) < 0.1')
    assert frozen == page.evaluate('window.__corner.player.st')
    # Check the small-screen legend at the starting stance. The rear heel
    # must remain in the frame and both hands share one coaching tip.
    page.evaluate('window.__corner.player.jump(-1)')
    page.wait_for_function(idle + ' && window.__corner.player.held?.kind === "stance"')
    tips = page.locator('.st-key > div').all_inner_texts()
    assert any('Rear heel' in t for t in tips), tips
    assert sum('Glove on the cheekbone' in t for t in tips) == 1, tips
    page.get_by_role('button', name='Body labels').click()
    page.wait_for_function(idle + ' && document.querySelector(".st-key").classList.contains("hidden")')
    assert not errors, errors
    print('Offline 3D model wait, paused camera, orbit and settling passed')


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
