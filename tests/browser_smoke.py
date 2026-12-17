"""Optional Chromium checks. Run from the checkout with Python Playwright installed."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
import re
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
        if self.server.changed and self.path == '/data/foundations.js':
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript')
            self.end_headers()
            self.wfile.write(b'// newer build')
            return
        if self.server.fail and self.path == '/icons/corner-glove-512.png':
            return self.send_error(503)
        if self.server.upgrade and self.path in ('/sw.js', '/js/core/version.js'):
            # Simulate a new deployment without touching the checkout.
            body = re.sub(r"const VERSION = '[^']+'", "const VERSION = 'corner-test-upgrade'",
                          (ROOT / self.path[1:]).read_text()).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/javascript')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            # The browser cancels outstanding requests when addAll rejects.
            pass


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
                      '/m/gym', '/m/footwork', '/m/technique', '/m/rounds', '/m/bots', '/iq', '/iq/read', '/stationary', '/passport', '/basics', '/basics/catch', '/m/auto', '/m/guards/philly']:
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


def camera_choices(page):
    quality = page.get_by_label('3D graphics', exact=True)
    low_power = page.get_by_role('switch', name='Low-power graphics')
    expect(quality).to_have_value('auto')
    quality.select_option('medium')
    summary = page.locator('.graphics-budget')
    scale = page.get_by_role('slider', name='3D resolution')
    shadow = page.get_by_role('slider', name='Shadow limit')
    gym = page.get_by_role('slider', name='Gym activity')
    scale.press('Home')
    shadow.press('Home')
    gym.press('End')
    expect(summary).to_contain_text('55% scale · Shadows off · Light activity')
    scale.press('End')
    shadow.press('End')
    motion = page.get_by_role('switch', name='Reduce motion', exact=True)
    motion.click()
    expect(gym).to_be_disabled()
    motion.click()
    saver = page.get_by_role('switch', name='Battery saver')
    saver.click()
    expect(summary).to_contain_text('Performance · 85% scale · Shadows off · Still gym · 30 fps')
    saver.click()
    expect(summary).to_contain_text('Balanced · 100% scale · 512 px shadows · Light activity · 60 fps')
    gym.press('Home')
    rate = page.get_by_label('Frame rate target')
    rate.select_option('30')
    expect(summary).to_contain_text('30 fps')
    rate.select_option('60')
    low_power.click()
    expect(quality).to_be_disabled()
    low_power.click()
    expect(quality).to_be_enabled()
    expect(quality).to_have_value('medium')
    quality.select_option('auto')
    auto = page.get_by_role('button', name='Automatic', exact=True)
    camera = page.get_by_role('button', name='Camera tracking', exact=True)
    mirror = page.get_by_role('switch', name='Phone tracks me, TV shows the fight')
    page.once('dialog', lambda dialog: dialog.dismiss())
    camera.click()
    expect(auto).to_have_attribute('aria-pressed', 'true')
    page.once('dialog', lambda dialog: dialog.dismiss())
    mirror.click()
    expect(mirror).to_have_attribute('aria-checked', 'false')
    page.once('dialog', lambda dialog: dialog.accept())
    mirror.click()
    expect(camera).to_have_attribute('aria-pressed', 'true')
    auto.click()
    expect(mirror).to_have_attribute('aria-checked', 'false')
    page.evaluate('''async () => {
        const store = await import('./js/core/store.js');
        store.setSetting('camStats', {date:'2026-01-01',fps:54,hz:60,q:2,rate:25,model:'lite',gpu:true,
           ms:12,delay:{n:120,median:17,p95:35}});
        store.flushPending();
    }''')
    page.reload()
    expect(page.locator('.cam-stats')).to_contain_text('95% returned within 35 ms')
    print('Camera and TV privacy choices and synthetic tracker diagnostics passed')


def storage(page):
    page.evaluate("""async () => {
        const store = await import('./js/core/store.js');
        store.toggleFav('ph-roll-fire');
        dispatchEvent(new PageTransitionEvent('pagehide'));
        if (!JSON.parse(localStorage.getItem('corner.v1')).progress.favs.includes('ph-roll-fire'))
            throw Error('pagehide lost changes');
        window.originalSet = Storage.prototype.setItem;
        Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
        store.toggleFav('ph-roll-fire');
    }""")
    alert = page.get_by_role('alert')
    expect(alert).to_contain_text('memory only')
    alert.get_by_role('link').click()
    expect(page.locator('#backup')).to_be_focused()
    page.get_by_role('button', name='Make backup code').click()
    assert page.get_by_label('Backup code').input_value().startswith('CORNER1.')
    page.evaluate("""async () => {
        Storage.prototype.setItem = window.originalSet;
        (await import('./js/core/store.js')).save(true);
    }""")
    expect(alert).to_be_hidden()
    camera_choices(page)
    print('Suspension, quota warning and backup recovery passed')


def synthetic_camera(page):
    # Supply a blank local canvas instead of requesting access to a physical camera.
    result = page.evaluate("""async () => {
        const {PoseTracker} = await import('./js/track/pose.js');
        let error;
        const tracker = new PoseTracker({onFailure: e => error = e});
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 240;
        const ctx = canvas.getContext('2d');
        const stream = canvas.captureStream(15);
        const paint = setInterval(() => ctx.fillRect(0, 0, 320, 240), 70);
        const media = navigator.mediaDevices;
        Object.defineProperty(media, 'getUserMedia', {configurable:true, value:async () => stream});
        try {
            await tracker.start(document.body);
            const deadline = performance.now() + 10000;
            while (!tracker.nRead && performance.now() < deadline)
                await new Promise(resolve => setTimeout(resolve, 100));
            if (!tracker.nRead || tracker.analyser.ready) throw Error('Expected an uncalibrated tracker ' + JSON.stringify({stats:tracker.stats(),error:error?.message, running:tracker.running}));
            const mode = tracker.worker ? 'worker' : 'main thread';
            stream.getTracks()[0].dispatchEvent(new Event('ended'));
            if (!error || tracker.running || tracker.worker || tracker.analyser || document.querySelector('.cam-box'))
                throw Error('Disconnect left capture running');
            return mode;
        } finally {
            clearInterval(paint);
            delete media.getUserMedia;
            tracker.stop();
            if (stream.getTracks().some(t => t.readyState !== 'ended') || document.querySelector('.cam-box'))
                throw Error('Camera still open');
        }
    }""")
    print('Offline synthetic camera inference and cleanup passed on', result)


def academy(page):
    page.set_viewport_size({'width': 320, 'height': 568})
    page.evaluate("location.hash='/iq'")
    choices = page.locator('.study-choices button')
    for i in range(3):
        choices.first.click()
        expect(page.locator('.study-feedback')).to_be_visible()
        expect(choices.first).to_be_disabled()
        expect(page.locator('.study-choices .preferred')).to_have_count(1)
        page.locator('.study-feedback button').click()
    expect(page.locator('.study')).to_contain_text('of 3 correct')
    page.get_by_role('link', name='Boxer Passport').click()
    page.get_by_label('Current focus').select_option('catch')
    page.reload()
    expect(page.get_by_label('Current focus')).to_have_value('catch')
    page.get_by_role('link', name='Practise · Catch and reply').click()
    expect(page.locator('.practice-card').first).to_contain_text('Your focus')
    page.locator('label.tick').click()
    page.evaluate("location.hash='/m/footwork'")
    expect(page.locator('.stationary .banner').first).to_contain_text('Limited space is on')
    page.reload()
    expect(page.locator('.stationary')).to_be_visible()
    page.evaluate("location.hash='/free?rounds=1'")
    expect(page.locator('.stationary .banner').first).to_contain_text('Limited space is on')
    page.get_by_role('button', name='Start Jab and recover').click()
    dialog = page.get_by_role('dialog')
    expect(dialog).to_contain_text('GET READY')
    dialog.get_by_role('button', name='Pause').click()
    expect(dialog).to_contain_text('PAUSED')
    dialog.get_by_role('button', name='Resume').click()
    # Simulate slow frames and the final bell without waiting through a workout.
    page.evaluate("""() => {
        const now = performance.now.bind(performance);
        window.jump = 14000;
        performance.now = () => now() + window.jump;
    }""")
    expect(dialog.locator('.rr-call')).to_have_text('1')
    for width, height in [(320, 568), (568, 320), (768, 1024)]:
        page.set_viewport_size({'width': width, 'height': height})
        assert page.evaluate("""() => {
            const rect = s => document.querySelector(s).getBoundingClientRect();
            return rect('.rr-bar').bottom <= innerHeight &&
                rect('.rr-call').bottom <= rect('.rr-bar').top &&
                rect('.rr-top').bottom <= rect('.rr-face').top;
        }"""), (width, height)
    page.evaluate("window.jump = 41000")
    expect(dialog).to_have_count(0)
    expect(page.locator('.stationary [role=status]').last).to_contain_text('complete')
    page.evaluate("delete performance.now")
    page.get_by_role('link', name='Boxer Passport').click()
    expect(page.locator('.session-log')).to_contain_text('Jab and recover')
    page.evaluate("location.hash='/settings'")
    page.get_by_text('Limited space', exact=True).click()
    page.evaluate("location.hash='/m/rounds'")
    page.locator('.style-pick').first.click()
    expect(dialog).to_be_visible()
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    assert page.evaluate("import('./js/core/wake.js').then(w=>w.awakeHolders())") == 0
    print('Offline IQ, Passport, limited space, short round and full-space return passed')


def reaction(page):
    page.set_viewport_size({'width': 320, 'height': 568})
    page.evaluate("location.hash='/iq'")
    page.get_by_role('link', name='Reaction practice · Catch or hold?').click()
    panel = page.locator('.reads')
    expect(panel).to_contain_text('Watch the red gloves')
    page.emulate_media(reduced_motion='reduce')
    panel.get_by_role('button', name='Begin six reads').click()
    panel.get_by_role('button', name='Catch', exact=True).click()
    expect(panel.locator('h2')).to_have_text('Too early')
    panel.get_by_role('button', name='Show key position').click()
    expect(panel.locator('h2')).to_have_text('Too early')
    panel.get_by_role('button', name='Next read').click()
    page.evaluate("""() => {
        Object.defineProperty(document, 'hidden', {configurable:true, value:true});
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
    }""")
    expect(panel.locator('h2')).to_have_text('Paused')
    panel.get_by_role('button', name='Repeat read').click()
    for i in range(5):
        if i == 1:
            page.emulate_media(reduced_motion='no-preference')
            page.set_viewport_size({'width': 568, 'height': 320})
        if i == 2:
            page.set_viewport_size({'width': 768, 'height': 1024})
        expect(panel.locator('h2')).not_to_have_text('Wait for the movement…')
        caption = panel.locator('h2').inner_text()
        answer = 'Hold guard' if any(x in caption for x in ('stops short','stays home','falls well short')) else 'Catch'
        panel.get_by_role('button', name=answer, exact=True).press('Enter')
        expect(panel.locator('h2')).to_have_text('Good read')
        panel.get_by_role('button', name='See results' if i == 4 else 'Next read').click()
    expect(panel.locator('h2')).to_have_text('5 of 6 correct')
    panel.get_by_role('button', name='Review missed reads').click()
    expect(panel).to_contain_text('Review 1 of 1 · Unscored')
    panel.get_by_role('button', name='Replay at ½ speed').click()
    panel.get_by_role('button', name='Back to results').click()
    expect(panel.locator('h2')).to_have_text('5 of 6 correct')
    panel.get_by_label('Show movement captions').uncheck()
    panel.get_by_role('button', name='Another set').click()
    expect(panel.locator('h2')).to_have_text('Read the distance')
    panel.get_by_role('button', name='Hold guard', exact=True).click()
    panel.get_by_role('button', name='Replay at ½ speed').click()
    page.evaluate("location.hash='/passport'")
    expect(page.locator('.academy')).to_contain_text('5 of 6 correct · 1 early')
    page.reload()
    expect(page.locator('.academy')).to_contain_text('5 of 6 correct · 1 early')
    print('Offline decision accuracy, early choices, suspension, keyboard and persistence passed')


def conditioning(page):
    page.set_viewport_size({'width': 320, 'height': 568})
    page.evaluate("location.hash='/m/conditioning/speed'")
    rt = page.locator('.rt-pad')
    expect(rt).to_be_visible(timeout=20000)
    rt.press('Enter')
    expect(rt).to_contain_text('Wait')
    rt.press('Space')
    expect(rt).to_contain_text('Too early')
    rt.click()
    expect(rt).to_contain_text('Wait')
    page.get_by_role('button', name='Start session').click()
    dialog = page.locator('dialog.camp-run')
    expect(dialog).to_be_visible()
    holders = "import('./js/core/wake.js').then(w=>w.awakeHolders())"
    assert page.evaluate(holders) == 1
    dialog.get_by_role('button', name='Pause').click()
    assert page.evaluate(holders) == 0
    expect(dialog.locator('.cr-state')).to_have_text('PAUSED')
    expect(dialog.get_by_role('button', name='Skip')).to_be_disabled()
    page.set_viewport_size({'width': 568, 'height': 320})
    dialog.get_by_role('button', name='Resume').click()
    assert page.evaluate(holders) == 1
    dialog.get_by_role('button', name='Skip').click()
    expect(dialog.locator('.cr-state')).to_have_text('WARM-UP')
    dialog.get_by_role('button', name='Stop').click()
    assert page.evaluate(holders) == 0
    expect(dialog).to_have_count(0)
    page.set_viewport_size({'width': 320, 'height': 568})
    page.get_by_role('button', name='Start session').click()
    expect(dialog).to_be_visible()
    page.evaluate("""async () => {
        const camp = await import('./js/ui/conditioning.js');
        camp.campSeek(camp.campPlan().total);
    }""")
    expect(dialog.locator('.cr-ex')).to_have_text('Partial session')
    assert page.evaluate(holders) == 0
    assert page.evaluate("import('./js/core/store.js').then(s=>s.progress().conditioning.length)") == 0
    page.go_back()
    expect(dialog).to_have_count(0)
    print('Conditioning tap and keyboard input, pause, skip, rotation, partial credit and Back passed')


def pulse_entry(page):
    # Synthetic data and a virtual clock in a disposable browser profile.
    page.set_viewport_size({'width': 320, 'height': 568})
    page.evaluate("""async () => {
        const camp = await import('./js/ui/conditioning.js');
        const {campSession} = await import('./js/core/camp.js');
        const now = performance.now.bind(performance);
        window.pulseJump = 0;
        performance.now = () => now() + window.pulseJump;
        camp.runCamp(campSession('special', false));
        camp.campSeek(camp.campPlan().segs.find(x=>x.pulse).pulse.at);
    }""")
    dialog = page.locator('dialog.camp-run')
    pulse = dialog.locator('.cr-pulse')
    expect(pulse).to_contain_text('Pulse check')
    page.evaluate("window.pulseJump += 4000")
    expect(pulse).to_contain_text('Count the beats')
    dialog.get_by_role('button', name='Pause').click()
    expect(pulse).to_contain_text('restart')
    dialog.get_by_role('button', name='Resume').click()
    expect(pulse).to_contain_text('Pulse check')
    page.evaluate("window.pulseJump += 4000")
    expect(pulse).to_contain_text('Count the beats')
    page.evaluate("window.pulseJump += 16000")
    unit = pulse.get_by_label('Pulse unit')
    expect(unit).to_be_visible()
    field = pulse.get_by_role('spinbutton')
    field.fill('65')
    field.press('Enter')
    expect(pulse.get_by_role('alert')).to_contain_text('whole number')
    field.fill('40')
    field.press('Enter')
    expect(pulse).to_contain_text('160 bpm')
    pulse.get_by_role('button', name='Check again').click()
    page.evaluate("window.pulseJump += 4000")
    expect(pulse).to_contain_text('Count the beats')
    page.evaluate("window.pulseJump += 16000")
    unit.select_option('bpm')
    field.fill('60')
    field.press('Enter')
    expect(pulse).to_contain_text('60 bpm')
    values = page.evaluate("import('./js/core/store.js').then(s=>s.progress().pulse.map(x=>x.bpm))")
    assert values == [160, 60], values
    dialog.get_by_role('button', name='Stop').click()
    page.evaluate("delete performance.now")
    expect(dialog).to_have_count(0)
    print('Pulse count interruption, invalid input, recheck and explicit units passed')


def footwork(page):
    page.set_viewport_size({'width': 320, 'height': 568})
    page.evaluate("location.hash='/m/footwork'")
    page.emulate_media(reduced_motion='reduce')
    page.locator('.units .style-pick').first.click()
    preview = page.locator('dialog.fw-sheet')
    expect(preview).to_be_visible()
    expect(preview.locator('.fw-seq')).to_contain_text('Step 1 of 2')
    expect(preview.get_by_role('button', name='Play')).to_be_visible()
    preview.get_by_role('button', name='Next step').click()
    expect(preview.locator('.fw-seq')).to_contain_text('Step 2 of 2')
    preview.get_by_role('button', name='Previous step').press('Space')
    expect(preview.locator('.fw-seq')).to_contain_text('Step 1 of 2')
    slow = preview.get_by_role('button', name='Half speed')
    slow.click()
    expect(slow).to_have_attribute('aria-pressed', 'true')
    assert preview.evaluate('el => el.querySelector(".fw-card").scrollWidth <= el.clientWidth')
    preview.get_by_role('button', name='Play').click()
    preview.get_by_role('button', name='Pause').click()
    page.emulate_media(reduced_motion='no-preference')
    page.keyboard.press('Escape')
    expect(page.locator('.fw-sheet')).to_have_count(0)
    page.get_by_label('Your space').select_option('2.5')
    page.get_by_label('Round length').select_option('60')
    page.get_by_label('Rounds', exact=True).select_option('2')
    mixed = page.get_by_role('button', name='Mixed footwork rounds')
    mixed.click()
    dialog = page.locator('dialog.feet-run')
    expect(dialog).to_be_visible()
    holders = "import('./js/core/wake.js').then(w=>w.awakeHolders())"
    assert page.evaluate(holders) == 1
    dialog.get_by_role('button', name='Pause').click()
    assert page.evaluate(holders) == 0
    expect(dialog.locator('.fr-state')).to_contain_text('Paused')
    page.set_viewport_size({'width': 568, 'height': 320})
    dialog.get_by_role('button', name='Resume').click()
    assert page.evaluate(holders) == 1
    assert page.evaluate("document.querySelector('.fr-bar').getBoundingClientRect().bottom <= innerHeight")
    page.evaluate("""() => {
        const now = performance.now.bind(performance);
        performance.now = () => now() + 72000;
    }""")
    expect(dialog.locator('.fr-state')).to_contain_text('Rest')
    dialog.get_by_role('button', name='Stop').click()
    page.evaluate("delete performance.now")
    expect(dialog).to_have_count(0)
    assert page.evaluate(holders) == 0
    logs = page.evaluate("""import('./js/core/store.js').then(s=>s.progress().log.filter(x=>x.kind==='footwork'))""")
    assert len(logs) == 1 and logs[0]['rounds'] == 1 and logs[0]['id'] == 'feet:mixed', logs
    mixed.click()
    page.go_back()
    expect(dialog).to_have_count(0)
    assert page.evaluate(holders) == 0
    print('Footwork preview, pause, rotation, partial log and Back passed')


def mind(page):
    page.set_viewport_size({'width': 320, 'height': 568})
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("location.hash='/m/mind'")
    start = page.get_by_role('button', name='Start routine', exact=True)
    modal = page.locator('dialog.mind-run')
    holders = "import('./js/core/wake.js').then(w => w.awakeHolders())"
    count = "import('./js/core/store.js').then(s => s.progress().log.filter(e => e.kind === 'mind').length)"
    before = page.evaluate(count)
    page.evaluate("""() => {
        const now = performance.now.bind(performance);
        window.mindJump = 0;
        performance.now = () => now() + window.mindJump;
    }""")
    start.click()
    expect(modal).to_be_visible()
    assert page.evaluate(holders) == 1
    page.evaluate('mindJump += 13500')
    expect(modal.locator('.lab')).to_have_text('Hold')
    expect(modal.locator('.dot')).to_be_hidden()
    page.set_viewport_size({'width': 568, 'height': 320})
    expect(modal.get_by_role('button', name='Pause')).to_be_in_viewport()
    modal.get_by_role('button', name='Pause').press('Space')
    expect(modal.locator('.mr-text')).to_contain_text('Breathe normally')
    assert page.evaluate(holders) == 0
    page.evaluate('mindJump += 200000')
    modal.get_by_role('button', name='Resume').click()
    expect(modal.locator('.lab')).to_have_text('Breathe in')
    assert page.evaluate(holders) == 1
    page.keyboard.press('Escape')
    expect(modal).to_have_count(0)
    expect(start).to_be_focused()
    assert page.evaluate(count) == before and page.evaluate(holders) == 0
    page.get_by_role('button', name='Start the minute').click()
    page.evaluate("""() => {
        Object.defineProperty(document, 'hidden', {configurable:true, value:true});
        document.dispatchEvent(new Event('visibilitychange'));
        mindJump += 41000;
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
    }""")
    expect(modal.locator('.mr-tips li')).to_have_count(2)
    expect(modal.get_by_role('button', name='Stop')).to_be_in_viewport()
    page.evaluate('mindJump += 23000')
    expect(modal).to_have_count(0)
    assert page.evaluate(count) == before + 1
    start.click()
    page.go_back()
    expect(modal).to_have_count(0)
    assert page.evaluate(count) == before + 1 and page.evaluate(holders) == 0
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate('delete performance.now')
    print('Mind pause, natural breathing restart, rotation, hidden reset, Escape and Back passed')


def basics(page):
    page.set_viewport_size({'width': 320, 'height': 568})
    page.evaluate("""async () => {
        const s = await import('./js/core/store.js');
        s.setSetting('southpaw', true);
        s.setSetting('limitedSpace', true);
        location.hash = '/stationary';
    }""")
    page.locator('a[href="#/basics"]').click()
    expect(page.locator('.basics')).to_contain_text('right foot forward')
    expect(page.locator('.basics a[href^="#/form/"]')).to_have_count(0)
    count = "import('./js/core/store.js').then(s => s.progress().log.length)"
    before = page.evaluate(count)
    for i, answer in enumerate([1, 1, 1, 0, 1]):
        panel = page.locator('.basics')
        expect(panel.locator('[aria-current=step]')).to_have_text(str(i + 1))
        panel.locator('.study-choices button').nth(answer).press('Space')
        expect(panel.locator('.study-feedback')).to_contain_text('That’s right' if i else 'Review this cue')
        expect(panel.locator('.preferred')).to_have_count(1)
        if i < 4:
            panel.get_by_role('link', name=re.compile('Next ·')).click()
    expect(panel).to_contain_text('your left glove')
    panel.get_by_role('link', name='Try a stationary round').click()
    expect(page.locator('.practice-card').first).to_contain_text('Catch and reply')
    assert page.evaluate(count) == before
    page.evaluate("""async () => {
        const s = await import('./js/core/store.js');
        s.setSetting('southpaw', false);
        s.setSetting('limitedSpace', false);
        location.hash = '/m/guards/philly';
    }""")
    page.get_by_role('link', name='Review the basics').click()
    expect(page.locator('.basics')).to_contain_text('left foot forward')
    page.get_by_role('link', name='Watch the demonstration').click()
    expect(page.locator('.studio')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('.studio')).to_have_count(0)
    assert page.evaluate(count) == before
    print('Offline basics, both stances, keyboard, limited space, coaching links and demo passed')


def pads(page):
    page.set_viewport_size({'width': 390, 'height': 844})
    page.goto(page.url.split('#')[0] + '?debug#/settings')
    page.wait_for_function('!!window.__corner')
    page.evaluate("""async () => {
        const s = await import('./js/core/store.js');
        for (const [key, value] of Object.entries({level:1, pace:'slow', roundLen:60, restLen:45,
            ageNotes:false, display:'audio', voiceOn:false})) s.setSetting(key, value);
        location.hash = '/m/auto';
    }""")
    expect(page.locator('main')).to_contain_text('3 rounds · 60 s each · 45 s rest')
    expect(page.locator('a[href="#/auto/cuban"]')).to_have_count(0)
    expect(page.locator('main')).to_contain_text('Your pace stays steady')
    page.locator('a[href="#/auto/philly"]').click()
    page.wait_for_function('window.__corner.player?.tl?.rounds === 3')
    assert page.evaluate("""() => {
        const p = window.__corner.player;
        return p.audioMode && p.o.pool.length === 1 && p.o.pool[0].level === 1 &&
          p.tl.segs.filter(s => s.type === 'work').every(s => s.dur === 60 && s.pace === 'slow')
          && p.tlEvents.every(e => e.text !== 'thirty');
    }""")
    page.go_back()
    expect(page.locator('.player')).to_have_count(0)
    page.evaluate("location.hash='/auto/cuban'")
    page.wait_for_function("location.hash === '#/m/auto'")
    expect(page.locator('.player')).to_have_count(0)
    page.evaluate("location.hash='/m/programmes/cuban.w6s1'")
    expect(page.locator('.prog-session')).to_contain_text('Level 1 technique set')
    expect(page.locator('.pp-drill')).to_have_count(2)
    for row in page.locator('.pp-drill').all():
        expect(row).to_contain_text('Level 1')
    page.evaluate("location.hash='/free?unit=library.highguard&level=4'")
    page.wait_for_function('window.__corner.player?.tl?.rounds === 3')
    assert page.evaluate('window.__corner.player.o.pool.every(l => l.level === 1)')
    page.go_back()
    expect(page.locator('.player')).to_have_count(0)
    print('Offline Auto Coach, small and empty pools, programme and mixed pads passed')


def player_results(page):
    # Move the debug player's clock to each boundary without waiting several minutes.
    holders = "import('./js/core/wake.js').then(w => w.awakeHolders())"
    log = "import('./js/core/store.js').then(s => s.progress().log)"
    bots = "import('./js/core/store.js').then(s => s.progress().bots || {})"
    panel = page.locator('.p-panel')
    player = page.locator('.player')

    def start(route):
        page.evaluate('route => location.hash = route', route)
        page.wait_for_function("window.__corner.player?.phase === 'session'")
        assert page.evaluate(holders) == 1

    def finish():
        panel.get_by_role('button', name='Done', exact=True).click()
        expect(player).to_have_count(0)
        assert page.evaluate(holders) == 0

    start('/free?rounds=2&work=60&rest=30&done=test-pads')
    player.get_by_role('button', name='Pause', exact=True).press('Space')
    assert page.evaluate(holders) == 0
    frozen = page.evaluate('window.__corner.player.st')
    page.wait_for_timeout(180)
    assert page.evaluate("""t => {
        const p = window.__corner.player;
        return p.paused && p.st === t && p.raf === null && p.interval === null;
    }""", frozen)
    player.get_by_role('button', name='Resume', exact=True).click()
    assert page.evaluate(holders) == 1
    page.evaluate("""() => {
        const p = window.__corner.player;
        if (!p.audioMode || p.tracker || p.ghost) throw Error('Expected automatic audio mode');
        window.stops = 0;
        p.tracker = {stop() { window.stops++; }};
        p.st = p.sessT0 + p.tl.segs[3].t0 + 5;
        p.skipSeg();
        p.skipSeg();
    }""")
    expect(panel).to_contain_text('1 of 2 full rounds')
    assert page.evaluate("""() => {
        const p = window.__corner.player;
        return window.stops === 1 && !p.tracker && p.finished && p.raf === null && p.interval === null;
    }""")
    assert page.evaluate(holders) == 0
    entry = page.evaluate(log)[-1]
    assert entry['id'] == 'partial:test-pads' and entry['rounds'] == 1, entry
    assert abs(entry['mins'] * 60 - 100) < 0.01, entry
    assert not page.evaluate("import('./js/core/store.js').then(s => s.isDone('test-pads'))")
    panel.get_by_role('button', name='Again').click()
    assert page.evaluate(holders) == 1
    page.evaluate("""() => {
        const p = window.__corner.player;
        if (p.finished || p.skipped.size || p.stats.reps || p.phase !== 'session') throw Error('Stale replay');
        p.st = p.sessT0 + p.tl.total + 0.05;
    }""")
    expect(panel).to_contain_text('Session done')
    assert page.evaluate(holders) == 0
    finish()
    entries = page.evaluate(log)
    assert entries[-1]['id'] == 'test-pads' and entries[-1]['rounds'] == 2
    assert entries[-2] == entry

    previous = page.evaluate(bots)
    for route, title in [('/play/tq-1', 'Practice ended'), ('/spar/ferrer', 'Sparring ended')]:
        start(route)
        page.evaluate("""() => {
            const p = window.__corner.player;
            for (const seg of p.tl.segs.filter(s => s.type === 'work')) {
                p.st = p.sessT0 + seg.t0;
                p.skipSeg();
            }
            p.st = p.sessT0 + p.tl.total + 0.05;
        }""")
        expect(panel).to_contain_text(title)
        finish()
        assert page.evaluate(log) == entries
    assert page.evaluate(bots) == previous
    print('Offline pause, replay, player cleanup and skipped lesson and sparring results passed')


def studio(page):
    page.evaluate("""async () => {
        const s = await import('./js/core/store.js');
        s.setSetting('lowPower', true);
        s.setSetting('voiceOn', false);
        location.hash = '/form/tq-1';
    }""")
    root = page.locator('.studio')
    expect(root).to_be_visible()
    page.wait_for_function("window.__corner.player.st > 0")
    root.get_by_role('button', name='Pause', exact=True).press('Space')
    idle = 'window.__corner.player.paused && window.__corner.player.raf === null'
    page.wait_for_function(idle)
    page.evaluate("""() => {
        const p = window.__corner.player;
        if (p.view.use3d) throw Error('Expected low power');
        const render = p.render.bind(p);
        window.draws = 0;
        p.render = (...args) => { window.draws++; return render(...args); };
    }""")
    page.wait_for_timeout(300)
    assert page.evaluate('window.draws') == 0
    root.get_by_role('button', name='Next step', exact=True).press('Space')
    expect(root.locator('.st-hold')).to_be_visible()
    page.wait_for_function('window.draws > 0')
    page.wait_for_function(idle)
    page.set_viewport_size({'width': 844, 'height': 390})
    page.wait_for_function('window.__corner.player.view.w === 844')
    page.wait_for_function(idle)
    slider = root.get_by_role('slider', name='Timeline')
    slider.press('Home')
    expect(root.locator('.st-hold')).to_be_hidden()
    page.wait_for_function('window.__corner.player.st === 0')
    page.wait_for_function(idle)
    slider.press('End')
    root.get_by_role('button', name='Play', exact=True).click()
    page.wait_for_function('window.__corner.player.st > 0 && !window.__corner.player.paused')
    page.evaluate("""() => {
        const p = window.__corner.player;
        p.st = p.end - 0.001;
    }""")
    expect(root.locator('.st-end')).to_be_visible()
    page.wait_for_function(idle)
    root.get_by_role('button', name='Loop at ½ speed').click()
    assert page.evaluate("""() => {
        const p = window.__corner.player;
        return p.loop && !p.guided && !p.freeze && !p.paused && p.speed === 0.5;
    }""")
    page.set_viewport_size({'width': 390, 'height': 844})
    root.get_by_role('button', name='Step by step', exact=True).click()
    page.wait_for_function('window.__corner.player.held && window.__corner.player.guided')
    page.wait_for_function(idle)
    assert page.evaluate("!window.__corner.player.loop && window.__corner.player.held.kind === 'stance'")
    root.get_by_role('button', name='Play', exact=True).click()
    page.wait_for_function('!window.__corner.player.paused && window.__corner.player.st > 0.51')
    page.keyboard.press('Escape')
    expect(root).to_have_count(0)
    page.evaluate("""async () => {
        const s = await import('./js/core/store.js');
        s.setSetting('display', 'phone');
        s.setSetting('trackMode', 'auto');
        location.hash = '/play/tq-1';
    }""")
    player = page.locator('.player')
    player.get_by_role('button', name='Pause', exact=True).click()
    frozen = page.evaluate('window.__corner.player.st')
    page.set_viewport_size({'width': 844, 'height': 390})
    page.wait_for_function("window.__corner.player.view.w === 844")
    assert page.evaluate("""t => {
        const p = window.__corner.player, v = p.view;
        const pixels = v.ctx2.getImageData(0, 0, v.w, v.h).data;
        return p.st === t && p.raf === null && pixels.some(byte => byte > 0);
    }""", frozen)
    page.keyboard.press('Escape')
    expect(player).to_have_count(0)
    print('Offline Perfect Form idle rendering, step, scrub, loop, guided replay and paused pads rotation passed')


def repair(page, server):
    page.evaluate("location.hash='/settings'")
    expect(page.locator('.offline-box')).to_contain_text('App and drills stored')
    assert page.evaluate("""async () => {
        const base = location.href.split('#')[0];
        const name = (await caches.keys()).find(k => k.startsWith('corner-shell:' + base));
        const cache = await caches.open(name);
        return await cache.delete('./data/foundations.js') && await cache.delete('./js/track/window.js');
    }""")
    page.evaluate("location.hash='/'")
    expect(page.locator('.offline-box')).to_have_count(0)
    page.evaluate("location.hash='/settings'")
    box = page.locator('.offline-box')
    expect(box).to_contain_text('Missing files · 2')
    server.changed = True
    box.get_by_role('button', name='Repair offline copy').click()
    retry = box.get_by_role('button', name='Retry repair')
    expect(retry).to_be_enabled()
    check = "import('./js/core/offline.js').then(async o => (await o.inspectShell()).missing)"
    assert page.evaluate(check) == 2
    server.changed = False
    server.requests.clear()
    retry.click()
    expect(box).to_contain_text('App and drills stored')
    assert page.evaluate(check) == 0
    assert sorted(server.requests) == ['/data/foundations.js', '/js/track/window.js'], server.requests
    page.context.set_offline(True)
    page.reload()
    expect(page.locator('.offline-box')).to_contain_text('App and drills stored')
    page.context.set_offline(False)
    print('Partial eviction, mixed-version rejection, targeted repair and offline reload passed')


def offline(page, server):
    page.evaluate("location.hash='/timer'")
    page.get_by_role('button', name='Start', exact=True).click()
    before = page.evaluate('caches.keys()')
    shell = next(key for key in before if key.startswith('corner-shell:' + page.url.split('#')[0]))
    assert 'another-app' in before
    assert 'corner-shell:other-scope:old' in before
    pack = page.evaluate("""async () => {
        const off = await import('./js/core/offline.js');
        const result = await off.download({tracker:true});
        if (result.failed || !result.done) throw Error('tracker download');
        const index = await (await fetch('assets/voice/eli/index.json')).json();
        const clip = 'assets/voice/eli/' + Object.keys(index)[0] + '.mp3';
        const size = (await (await fetch(clip)).arrayBuffer()).byteLength;
        return {clip, size, count:result.done};
    }""")
    assert pack['size'] > 0
    page.wait_for_function("path=>caches.match(path).then(r=>!!r)", arg=pack['clip'])
    server.upgrade = server.fail = True
    state = page.evaluate("""async () => {
        const reg = await navigator.serviceWorker.ready;
        const outcome = new Promise(resolve => reg.addEventListener('updatefound', () => {
            const worker = reg.installing;
            worker.addEventListener('statechange', () => {
                if (['redundant','installed','activated'].includes(worker.state)) resolve(worker.state);
            });
        }, {once:true}));
        await reg.update();
        return outcome;
    }""")
    assert state == 'redundant', state
    assert shell in page.evaluate('caches.keys()')
    expect(page.get_by_role('button', name='Pause')).to_be_visible()
    page.context.set_offline(True)
    assert page.evaluate("fetch('./js/app.js').then(r=>r.ok)")
    page.context.set_offline(False)
    server.fail = False
    page.evaluate('navigator.serviceWorker.ready.then(reg=>reg.update()).then(()=>true)')
    page.wait_for_function('navigator.serviceWorker.ready.then(reg=>!!reg.waiting)')
    expect(page.get_by_role('button', name='Pause')).to_be_visible()
    page.evaluate("location.hash='/'")
    expect(page.locator('.toast')).to_contain_text('Updated', timeout=10000)
    after = page.evaluate('caches.keys()')
    assert shell not in after and 'another-app' in after and 'corner-static-1' in after
    assert 'corner-shell:other-scope:old' in after
    assert any(key.endswith(':corner-test-upgrade') for key in after)
    page.context.set_offline(True)
    page.reload()
    page.evaluate("location.hash='/settings'")
    expect(page.locator('.offline-box')).to_contain_text('App and drills stored')
    expect(page.locator('.off-row.ready')).to_have_count(1)
    synthetic_camera(page)
    assert page.evaluate('''async ({clip,size,count}) => {
        const off = await import('./js/core/offline.js');
        if ((await off.status()).tracker !== 1) throw Error('tracker not ready');
        if ((await off.download({tracker:true})).total !== 0) throw Error('repeated download');
        if ((await (await fetch(clip)).arrayBuffer()).byteLength !== size) throw Error('clip changed');
        const tracker = (await off.packList()).tracker.files;
        for (const path of tracker) if (!(await fetch(path)).ok) throw Error(path);
        const deleted = await off.remove({tracker:true, coaches:['eli']});
        if (deleted < count + 1) throw Error('removed ' + deleted + ', expected at least ' + (count + 1));
        const status = await off.status();
        return status.tracker === 0 && !status.voices.eli;
    }''', pack)
    print('Offline tracker pack, voice sample, retry and removal passed')
    page.evaluate("location.hash='/timer'")
    page.get_by_role('button', name='Start', exact=True).click()
    expect(page.locator('.timer-face .s')).to_have_text('GET READY')
    print('Failed update, safe activation, cache isolation and offline restart passed')
    academy(page)
    footwork(page)
    reaction(page)
    conditioning(page)
    pulse_entry(page)
    mind(page)
    basics(page)
    pads(page)
    player_results(page)
    studio(page)


def first_install(browser, server, url):
    # The first deployment is missing one icon. No older shell can control this tab.
    page = browser.new_page()
    try:
        server.fail = True
        server.requests.clear()
        page.goto(url)
        for _ in range(100):
            if '/icons/corner-glove-512.png' in server.requests:
                break
            page.wait_for_timeout(100)
        assert '/icons/corner-glove-512.png' in server.requests
        page.wait_for_function("navigator.serviceWorker.getRegistration().then(r => !r || !r.installing)")
        assert not page.evaluate('!!navigator.serviceWorker.controller')
        server.fail = False
        page.evaluate("window.dispatchEvent(new Event('online'))")
        page.wait_for_function('!!navigator.serviceWorker.controller', timeout=15000)
        page.context.set_offline(True)
        page.reload()
        page.evaluate("location.hash='/settings'")
        expect(page.locator('.offline-box')).to_contain_text('App and drills stored')
        print('Failed first installation, reconnect and offline restart passed')
    finally:
        server.fail = False
        page.context.close()


def run(browser, server):
    url = f'http://127.0.0.1:{server.server_port}/corner-/'
    first_install(browser, server, url)
    page = browser.new_page(viewport={'width': 320, 'height': 568})
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url + 'data/age.js')
    page.evaluate("Promise.all(['another-app','corner-shell:other-scope:old','corner-static-1'].map(k=>caches.open(k)))")
    page.goto(url)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    print('Cold load event (ms)', page.evaluate('performance.getEntriesByType("navigation")[0].loadEventEnd'))
    server.requests.clear()
    page.evaluate("""Promise.all(['js/app.js','js/core/store.js','css/app.css','data/age.js','js/ui/timer.js']
        .map(async path => { const r = await fetch(path,{cache:'no-store'}); if (!r.ok) throw Error(path); await r.text(); }))""")
    page.wait_for_timeout(500)
    print('Five cached fetches, server requests', server.requests)
    assert not server.requests
    training(page)
    layouts(page)
    storage(page)
    repair(page, server)
    offline(page, server)
    assert not errors, errors
    print('Training and 76 layout checks passed')


if __name__ == '__main__':
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
        server.changed = server.fail = server.upgrade = False
        server.requests = []
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        print('Chromium', browser.version)
        try:
            run(browser, server)
        finally:
            browser.close()
            server.shutdown()
