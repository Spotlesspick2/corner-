"""Optional Chromium checks. Run from the checkout with Python Playwright installed."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *args):
        pass

    def do_GET(self):
        if not self.path.startswith('/corner-/'):
            return self.send_error(404)
        self.path = self.path[len('/corner-'):]
        self.server.requests.append(self.path)
        if self.server.fail and self.path == '/icons/corner-glove-512.png':
            return self.send_error(503)
        super().do_GET()


def training(page):
    page.evaluate("location.hash='/timer'")
    notice = page.get_by_role('dialog')
    expect(notice).to_be_visible()
    notice.get_by_role('checkbox').focus()
    page.keyboard.press('Space')
    expect(notice.get_by_role('checkbox')).to_be_checked()
    expect(page.locator('.timer-face .s')).to_have_text('READY')
    age = notice.get_by_label('Your age')
    age.fill('101')
    age.press('Enter')
    expect(age).to_be_visible()
    age.fill('9')
    age.press('Enter')
    expect(notice.locator('.an-badge b')).to_have_text('9')
    expect(notice.get_by_role('checkbox')).to_be_checked()
    expect(page.locator('.timer-face .t')).to_have_text('1:00')
    notice.get_by_role('button', name='OK, let’s train').click()
    expect(notice).to_have_count(0)
    page.get_by_role('button', name='Start', exact=True).click()
    expect(page.locator('.timer-face .s')).to_have_text('GET READY')
    holders = "import('./js/core/wake.js').then(w=>w.awakeHolders())"
    assert page.evaluate(holders) == 1
    page.get_by_role('button', name='Pause').click()
    assert page.evaluate(holders) == 0
    page.get_by_role('button', name='Resume').click()
    page.get_by_role('button', name='Reset').press('Space')
    expect(page.locator('.timer-face .s')).to_have_text('READY')
    assert page.evaluate(holders) == 0
    page.evaluate("location.hash='/m/gym'")
    expect(notice).to_be_visible()
    page.go_back()
    expect(notice).to_have_count(0)
    page.evaluate("import('./js/core/store.js').then(s=>s.setSetting('ageNotes',false))")


def layouts(page):
    for width, height in [(320, 568), (390, 844), (768, 1024), (1024, 768)]:
        page.set_viewport_size({'width': width, 'height': height})
        for route in ['/', '/settings', '/progress', '/timer', '/today', '/search',
                      '/m/gym', '/m/technique', '/m/rounds', '/m/bots']:
            page.evaluate("""r => new Promise(resolve => {
                addEventListener('hashchange', () => requestAnimationFrame(() => resolve(true)), {once:true});
                location.hash=r;
            })""", route)
            if route == '/settings':
                expect(page.locator('.off-row')).to_have_count(6)
            overflow = page.evaluate("""[...document.querySelectorAll('main,header,main button,main select,main a')]
              .filter(el=>el.getBoundingClientRect().right>innerWidth+1 && !el.closest('.scroll'))
              .map(el=>el.innerText.slice(0,32))""")
            assert not overflow, (width, route, overflow)


def run(browser, server):
    url = f'http://127.0.0.1:{server.server_port}/corner-/'
    page = browser.new_page(viewport={'width': 320, 'height': 568})
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    print('Cold load event (ms)', page.evaluate('performance.getEntriesByType("navigation")[0].loadEventEnd'))
    server.requests.clear()
    page.evaluate("""Promise.all(['js/app.js','js/core/store.js','css/app.css','data/age.js','js/ui/timer.js']
        .map(async path => { const r = await fetch(path,{cache:'no-store'}); if (!r.ok) throw Error(path); await r.text(); }))""")
    page.wait_for_timeout(500)
    print('Five cached fetches, server requests', server.requests)
    training(page)
    layouts(page)
    assert not errors, errors
    print('Training and 40 layout checks passed')


if __name__ == '__main__':
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
        server.fail = False
        server.requests = []
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        print('Chromium', browser.version)
        try:
            run(browser, server)
        finally:
            browser.close()
            server.shutdown()
