"""Compare the same frozen WebGL scene across builds. These timings are not phone FPS."""
import argparse
from http.server import ThreadingHTTPServer
from shutil import which
from statistics import median
from threading import Thread

from playwright.sync_api import sync_playwright
from browser_smoke import Handler


def probe(page, url, mode, dpr=None, frames=7):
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
    stats = page.evaluate("""async ({dpr, frames}) => {
        const p = window.__corner.player, stage = p.view.stage;
        const r = stage.renderer, post = stage.post;
        const style = (await import('./data/coaches.js')).myStyle(p.s);
        if (dpr !== null) {
            // A different automatic rung invalidates a before/after comparison.
            // Keep the same shadow cadence and warm up the resized targets.
            stage.still = true;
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
        let before = performance.now();
        for (let i = 0; i < frames; i++) {
            await new Promise(requestAnimationFrame);
            r.info.reset();
            p.render(0.016, style);
            r.getContext().finish();
            const now = performance.now();
            times.push(Math.round(now - before));
            before = now;
            calls.push(r.info.render.calls);
        }
        return {times, calls, dpr: stage.dpr, triangles: r.info.render.triangles,
            textures: r.info.memory.textures, passes: passes / frames,
            targets: post ? 1 + [post.lv, post.dof, post.dofQ].flat(3).filter(Boolean).length : 0};
    }""", dict(dpr=dpr, frames=frames))
    assert not errors, errors
    if dpr is not None:
        assert stats['dpr'] == dpr, stats
    print(mode, stats, 'median interval after first draw (ms)', median(stats['times'][1:]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['low', 'medium', 'high', 'ultra'])
    parser.add_argument('--dpr', type=float, choices=[0.75, 1.0], help='Hold resolution fixed while measuring')
    parser.add_argument('--frames', type=int, default=7, help='Number of draws including the first (default 7)')
    args = parser.parse_args()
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
                  f'http://127.0.0.1:{server.server_port}/corner-/', args.mode, args.dpr, args.frames)
        finally:
            browser.close()
            server.shutdown()
