"""Compare the same WebGL scene across builds. These timings are not phone FPS."""
import argparse
from http.server import ThreadingHTTPServer
from shutil import which
from statistics import median, quantiles
from threading import Thread

from playwright.sync_api import sync_playwright
from browser_smoke import Handler


def probe(page, url, mode, dpr=None, frames=7, motion=False):
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text)
            if msg.type == 'error' and ('THREE.WebGL' in msg.text or 'GL_INVALID' in msg.text) else None)
    page.goto(url + '?debug#/settings')
    page.wait_for_function('!!navigator.serviceWorker.controller')
    page.context.set_offline(True)
    page.evaluate("""async mode => {
        const store = await import('./js/core/store.js');
        const settings = {display: 'phone', lowPower: false, graphics: mode, voiceOn: false, ageNotes: false};
        for (const [key, value] of Object.entries(settings)) store.setSetting(key, value);
        location.hash = '/form/tq-1';
    }""", mode)
    page.wait_for_function('!!window.__corner.player?.view')
    page.evaluate("""() => {
        const p = window.__corner.player;
        p.jump(1);
        p.setCam('behind');
        p.labels = false;
    }""")
    page.wait_for_function('window.__corner.player.raf === null && window.__corner.player.cam')
    stats = page.evaluate("""async ({dpr, frames, motion}) => {
        const p = window.__corner.player, stage = p.view.stage;
        const r = stage.renderer, post = stage.post;
        const style = (await import('./data/coaches.js')).myStyle(p.s);
        if (dpr !== null) {
            // A different automatic rung invalidates a before/after comparison.
            // Keep the same shadow cadence and warm up the resized targets.
            stage.still = true;
            stage.setQuality(0);
            stage.setDpr(dpr);
            p.render(0.016, style);
            r.getContext().finish();
        }
        r.info.autoReset = false;
        let passes = 0;
        if (post) {
            const draw = post._pass.bind(post);
            post._pass = (...args) => { passes++; draw(...args); };
        }
        const times = [], calls = [];
        const originalTime = p.st;
        const contact = motion ? p.sc.marks.find(m => m.kind === 'hit').t : null;
        const startTextures = r.info.memory.textures;
        let before = performance.now();
        for (let i = 0; i < frames; i++) {
            await new Promise(requestAnimationFrame);
            // Repeat the same half-second around the first contact on
            // every device, regardless of how long a frame takes.
            if (motion) p.st = contact + ((i + 29) % 30 - 12) / 60;
            r.info.reset();
            p.render(0.016, style);
            r.getContext().finish();
            const now = performance.now();
            times.push(Math.round(now - before));
            before = now;
            calls.push(r.info.render.calls);
        }
        p.st = originalTime;
        return {times, calls, contact, startTextures, dpr: stage.dpr, triangles: r.info.render.triangles,
            textures: r.info.memory.textures, passes: passes / frames,
            samples: post?.rtScene.samples ?? 0,
            targets: post ? 1 + [post.lv, post.dof, post.dofQ].flat(3).filter(Boolean).length : 0};
    }""", dict(dpr=dpr, frames=frames, motion=motion))
    assert not errors, errors
    if dpr is not None:
        assert stats['dpr'] == dpr, stats
    print(mode, stats, 'median interval after first draw (ms)', median(stats['times'][1:]))
    if motion:
        assert stats['contact'] > 0 and min(stats['calls']) > 0, stats
        print('Moving jab p95 (ms)', quantiles(stats['times'][1:], n=100, method='inclusive')[94],
              'calls', min(stats['calls']), max(stats['calls']),
              'textures after warm-up and at end', stats['startTextures'], stats['textures'])
    if mode == 'ultra' and dpr is not None:
        assert stats['samples'] == 4, stats
        # Force a single step at a fixed resolution, including on 1x screens.
        # The GPU buffer must change, the scene and tracking clock must not.
        result = page.evaluate("""async ({dpr, frames}) => {
            const p = window.__corner.player, s = p.view.stage, post = s.post;
            const style = (await import('./data/coaches.js')).myStyle(p.s);
            const time = p.st, original = post.rtScene;
            let releases = 0;
            original.addEventListener('dispose', () => releases++);
            const setStep = q => {
                s.setQuality(q);
                s.setDpr(dpr);
                p.render(0.016, style);
                s.renderer.getContext().finish();
                return post.rtScene.samples;
            };
            const reduced = setStep(1);
            const times = [];
            let before = performance.now();
            for (let i = 0; i < frames; i++) {
                await new Promise(requestAnimationFrame);
                p.render(0.016, style);
                s.renderer.getContext().finish();
                const now = performance.now();
                times.push(Math.round(now - before));
                before = now;
            }
            const restored = setStep(0);
            return {times, reduced, restored, releases, paused: p.st === time};
        }""", dict(dpr=dpr, frames=frames))
        assert not errors, errors
        assert result['paused'] and result['releases'] == 1, result
        assert (result['reduced'], result['restored']) == (0, 4), result
        print('Ultra step down and recovery', result,
              'median reduced interval (ms)', median(result['times'][1:]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['low', 'medium', 'high', 'ultra'])
    parser.add_argument('--dpr', type=float, choices=[0.75, 1.0], help='Hold resolution fixed while measuring')
    parser.add_argument('--frames', type=int, default=7, help='Number of draws including the first (default 7)')
    parser.add_argument('--motion', action='store_true', help='Cycle a jab at 30 distinct poses per repeat')
    args = parser.parse_args()
    if args.motion and args.frames < 31:
        parser.error('--motion needs at least 31 frames including the first draw')
    if args.frames < 2:
        parser.error('--frames must include at least two draws')
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
        server.changed = server.fail = server.upgrade = False
        server.requests = []
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        try:
            probe(browser.new_page(viewport={'width': 390, 'height': 844}),
                  f'http://127.0.0.1:{server.server_port}/corner-/', args.mode, args.dpr, args.frames, args.motion)
        finally:
            browser.close()
            server.shutdown()
