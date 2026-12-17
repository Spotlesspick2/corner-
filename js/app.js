// CORNER app shell: hash router, breadcrumbs, TV/remote keyboard navigation, player launch.
import { h, icon, clear, $, toast } from './ui/dom.js';
import * as V from './ui/views.js';
import { needsSpace } from './core/stationary.js';
import { viewReads } from './ui/reads.js';
import { viewBasics, viewIQ, viewPassport } from './ui/academy.js';
import { viewStationary } from './ui/stationary.js';
import { viewTimer } from './ui/timer.js';
import { ageNotice } from './ui/agenote.js';
import * as L from './content/library.js';
import * as S from './core/store.js';
import { unlockAudio, setVolume } from './core/audio.js';
import { initVoice, unlockVoice, stopSpeech } from './core/voice.js';
import { Player } from './player/player.js';
import { FormStudio } from './player/studio.js';
import { GUARDS, SCHOOLS, STYLES } from '../data/course.js';
import { PARTNER } from '../data/coaches.js';

S.load();
const settings = S.settings();
if (settings.reviewCamera) {
  toast('Camera off. Review the privacy notice in Settings to turn tracking back on.', 8000);
  S.setSetting('reviewCamera', false);
}
initVoice(settings);
setVolume(settings.sfxVolume);
V.applyDisplay();
if (V.displayMode() === 'audio') document.body.classList.add('audio');

const main = $('main');
const crumbs = $('.crumbs');
const storageWarning = h('div', { class: 'banner', role: 'alert', hidden: true },
  h('span', { class: 'txt' }, 'Changes are in memory only. Copy a backup before closing the app.'),
  h('a', { class: 'btn small', href: '#/settings?backup=1' }, 'Back up'));
main.before(storageWarning);
S.onChange(saved => { storageWarning.hidden = saved; });
addEventListener('pagehide', S.flushPending);
document.addEventListener('visibilitychange', () => { if (document.hidden) S.flushPending(); });
let cleanup = null;
let player = null;
let lastViewRoute = null;
let navCount = 0;

// unlock audio + speech on the first tap/key (mobile browsers require a gesture)
// (iPhones only count the END of a touch as a tap, so listen for that too, until it has worked)
const UNLOCK_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'];
const unlock = () => {
  unlockAudio();
  if (unlockVoice()) for (const e of UNLOCK_EVENTS) removeEventListener(e, unlock, true);
};
for (const e of UNLOCK_EVENTS) addEventListener(e, unlock, { capture: true, passive: true });

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const q = raw.indexOf('?');
  const path = q >= 0 ? raw.slice(0, q) : raw;
  const qs = q >= 0 ? raw.slice(q + 1) : '';
  let p = path;
  try { p = decodeURIComponent(path); } catch (e) { /* keep raw */ }
  return { parts: p.split('/').filter(Boolean), params: new URLSearchParams(qs) };
}

function renderView(v) {
  if (cleanup) { try { cleanup(); } catch (e) { /* */ } cleanup = null; }
  clear(main).append(v.el);
  cleanup = v.cleanup || null;
  document.title = v.title === 'CORNER' ? 'CORNER · boxing coach' : `${v.title} · CORNER`;
  const c = crumbs;
  clear(c);
  c.append(h('a', { href: '#/' }, 'Home'));
  for (const [label, href] of v.crumbs || []) {
    c.append(h('span', { class: 'sep' }, '›'));
    c.append(href ? h('a', { href }, label) : h('span', { class: 'cur' }, label));
  }
  document.body.classList.toggle('deep', (v.crumbs || []).length > 0);
  scrollTo(0, 0);
}

function nextOf(id) {
  if (V.inProgrammeFlow()) return null;
  const l = L.lesson(id);
  if (!l) return null;
  const pl = L.placesOf(l)[0];
  if (!pl) return null;
  const list = L.unitLessons(L.unit(pl.module, pl.unit), V.ctx());
  const i = list.findIndex((x) => x.id === id);
  return i >= 0 && i < list.length - 1 ? list[i + 1] : null;
}

function freePool(params) {
  const c = V.ctx();
  let pool;
  const unitRef = params.get('unit');
  const ids = params.get('ids');
  if (ids) {
    // a programme's pad rounds: exactly these drills
    pool = ids.split(',').map((id) => L.lesson(id)).filter((l) => l && l.kind === 'pads' && !l.continuous);
  } else if (unitRef) {
    const [m, u] = unitRef.split('.');
    const unit = L.unit(m, u);
    pool = unit ? L.unitLessons(unit, c).filter((l) => l.kind === 'pads' && !l.continuous) : [];
  } else {
    pool = L.pool({ guard: params.get('guard') || '', school: params.get('school') || '', units: params.get('units') || '', beat: params.get('beat') || '',
      level: Math.min(+params.get('level') || S.settings().level, S.settings().level), needsWork: params.get('needsWork') === '1' }, c);
  }
  return pool.filter(l => l.level <= S.settings().level);
}
// rounds, round length and rest from the route (a programme's parts set their own)
function timing(params) {
  const o = {};
  const n = (k, lo, hi) => { const v = Math.round(+params.get(k)); return v >= lo && v <= hi ? v : null; };
  if (n('rounds', 1, 12)) o.rounds = n('rounds', 1, 12);
  if (n('work', 30, 300)) o.work = n('work', 30, 300);
  if (n('rest', 10, 120)) o.rest = n('rest', 10, 120);
  return o;
}
function freeTitle(params) {
  const g = params.get('guard'), sch = params.get('school'), nw = params.get('needsWork');
  if (params.get('title')) return params.get('title').slice(0, 80);
  if (nw) return 'Free pads · needs work';
  if (params.get('unit')) { const [m, u] = params.get('unit').split('.'); return 'Mixed pads · ' + (L.unit(m, u)?.title || ''); }
  if (g === 'philly' && params.get('beat') === 'incoming') return 'Philly counters';
  if (params.get('units') === 'block-return') return 'High-guard block & return';
  return 'Free pads' + (g ? ' · ' + GUARDS[g] : sch ? ' · ' + SCHOOLS[sch]?.short : '');
}

function openPlayer(opts, fallbackHref, Kind = Player) {
  if (player) player.close('replace');
  const cameFromApp = navCount > 1;
  player = new Kind({
    ...opts,
    next: nextOf,
    onClose: (reason) => {
      player = null;
      if (reason === 'replace') return;
      if (reason && reason.startsWith('next:')) { location.replace('#/play/' + reason.slice(5)); return; }
      if (cameFromApp && lastViewRoute) history.back();
      else location.replace(fallbackHref);
    },
  });
  player.open();
}

// ?debug: lets the test scripts look at the running player
if (/[?&]debug\b/.test(location.search)) window.__corner = { get player() { return player; } };

let prevPage = '';
function route() {
  navCount++;
  const { parts, params } = parseHash();
  const [a, b, c] = parts;
  // leaving Settings silences a voice test that is still talking
  if (prevPage === 'settings' && a !== 'settings') stopSpeech();
  prevPage = a || '';
  if (S.settings().limitedSpace && (!a || needsSpace(parts))) {
    if (player) player.close('replace');
    lastViewRoute = location.hash || '#/';
    renderView(viewStationary({ blocked: !!a, home: !a }));
    return;
  }
  // player routes sit on top of the current view
  if (a === 'play' || a === 'learn' || a === 'demo') {
    const l = L.lesson(b);
    if (!l) { renderView(V.viewNotFound()); return; }
    if (!lastViewRoute) renderView(V.viewLesson(l.id));
    S.setLast(`${a === 'demo' ? 'l' : a}/${l.id}`, l.name);
    openPlayer({ mode: a, lesson: l }, '#/l/' + l.id);
    return;
  }
  if (a === 'form') {
    let opts, fallback;
    if (b) {
      const l = L.lesson(b);
      if (!l) { renderView(V.viewNotFound()); return; }
      if (!lastViewRoute) renderView(V.viewLesson(l.id));
      opts = { lesson: l }; fallback = '#/l/' + l.id;
      S.setLast('form/' + l.id, 'Perfect form · ' + l.name);
    } else {
      const seq = params.get('seq') || '';
      if (!seq) { location.replace('#/m/technique'); return; }
      if (!lastViewRoute) renderView(V.viewModule('technique'));
      opts = { seq, guard: params.get('guard') || 'high', name: params.get('name') || seq };
      fallback = '#/m/technique';
    }
    openPlayer(opts, fallback, FormStudio);
    return;
  }
  if (a === 'auto' && b) {
    const st = STYLES.find((x) => x.id === b);
    if (!st) { location.replace('#/m/auto'); return; }
    if (!lastViewRoute) renderView(V.viewModule('auto'));
    const set = S.settings();
    const pool = L.stylePool(st.id, set.level);
    if (!pool.length) { location.replace('#/m/auto'); return; }
    S.setLast('auto/' + st.id, 'Auto Coach · ' + st.title);
    openPlayer({ mode: 'free', auto: true, pool, title: 'Auto Coach · ' + st.title, coach: (set.coachSwap || {}).all || st.coach, doneId: 'auto:' + st.id }, '#/m/auto');
    return;
  }
  if (a === 'defence' && b === 'go') {
    if (!lastViewRoute) renderView(V.viewModule('defence'));
    const d = { guard: params.get('guard') === 'philly' ? 'philly' : 'high', level: params.get('level') || 'mixed', pace: params.get('pace') || 'medium' };
    S.setLast(`defence/go?guard=${d.guard}&level=${d.level}&pace=${d.pace}`, 'Defence Lab');
    openPlayer({ mode: 'free', defence: d, pool: [], title: params.get('title') || 'Defence Lab', coach: (S.settings().coachSwap || {}).all || 'mack', figure: PARTNER.style, doneId: 'defence:' + d.level, ...timing(params) }, '#/m/defence');
    return;
  }
  if (a === 'spar' && b) {
    if (!lastViewRoute) renderView(V.viewModule('bots'));
    const set = S.settings();
    const spar = { botId: b, tier: params.get('tier') || set.sparTier || 'national', session: params.get('session') || set.sparSession || 'competition', guard: params.get('guard') === 'philly' ? 'philly' : 'high',
      punches: (params.get('p') || '').split(',').filter((x) => /^[1-6]b?$/.test(x)) };
    // the sparring player (and the fight brain) load only when you spar
    import('./player/spar.js').then(({ SparPlayer }) => {
      if (location.hash.slice(2).split('?')[0] !== 'spar/' + b) return;
      openPlayer({ mode: 'free', spar, coach: (set.coachSwap || {}).all || 'mack', doneId: 'spar:' + b }, '#/m/bots', SparPlayer);
    });
    return;
  }
  if (a === 'drill' && b && c) {
    // "drill the counter" to one of a sparring bot's mistakes, on the pads
    const guard = params.get('guard') === 'philly' ? 'philly' : 'high';
    import('../data/bots.js').then(({ BOTS, BRAINS }) => {
      const bot = BOTS[b], mk = BRAINS[b]?.mistakes.find((x) => x.id === c);
      const l = mk && L.customLesson({ id: `spar-${b}-${c}-${guard}`, name: `vs ${bot.nickname}: ${mk.name.toLowerCase()}`, seq: mk.seq[guard], guard, coach: 'mack',
        key: [mk.detail, mk.how[guard]], mistake: 'Waiting to be sure. Let the counter go the moment you see it.', cue: mk.call, why: mk.how[guard], fight: `Against ${bot.name}: ${mk.detail}` });
      if (!l) { location.replace('#/scout/' + b); return; }
      if (!lastViewRoute) renderView(V.viewScout(b));
      S.setLast(`drill/${b}/${c}?guard=${guard}`, l.name);
      openPlayer({ mode: 'learn', lesson: l }, '#/scout/' + b);
    });
    return;
  }
  if (a === 'free') {
    const pool = freePool(params);
    if (!pool.length) {
      toast('No matching pads at this level. Choose another set.', 4000);
      location.replace('#/m/auto');
      return;
    }
    if (!lastViewRoute) renderView(V.viewHome());
    const title = freeTitle(params);
    const coachCount = {};
    for (const l of pool) coachCount[l.coach] = (coachCount[l.coach] || 0) + 1;
    const coach = Object.entries(coachCount).sort((x, y) => y[1] - x[1])[0]?.[0] || 'eli';
    openPlayer({ mode: 'free', pool, rounds: 3, title, coach: (S.settings().coachSwap || {}).all || coach, doneId: params.get('done') || 'free:' + (params.toString() || 'all'), ...timing(params) }, '#/');
    return;
  }
  if (player) player.close('replace');
  lastViewRoute = location.hash || '#/';
  let v;
  if (!a) v = V.viewHome();
  else if (a === 'm' && b && c) v = V.viewUnit(b, c);
  else if (a === 'm' && b) v = V.viewModule(b);
  else if (a === 'l' && b) v = V.viewLesson(b);
  else if (a === 'search') v = V.viewSearch(params);
  else if (a === 'stationary') v = viewStationary({ focus: params.get('focus') });
  else if (a === 'basics') v = viewBasics(b);
  else if (a === 'iq') v = b === 'read' ? viewReads() : viewIQ();
  else if (a === 'passport') v = viewPassport();
  else if (a === 'settings') v = V.viewSettings();
  else if (a === 'timer') v = viewTimer();
  else if (a === 'progress') v = V.viewProgress();
  else if (a === 'today') v = V.viewToday();
  else if (a === 'scout' && b) v = V.viewScout(b);
  else v = V.viewNotFound();
  renderView(v);
  if (a === 'settings' && params.has('backup')) main.querySelector('#backup')?.focus();
  // the age notice for the section, like the health notice when a game loads
  const sec = a === 'm' && b ? b : ['today', 'timer'].includes(a) ? a : null;
  if (sec) {
    const m = L.module(sec);
    if (m && !m.phase) ageNotice(sec, m.title, {
      // The view was built before the notice. Refresh age-dependent plans and round lengths.
      onAgeChange: () => renderView(a === 'timer' ? viewTimer() : a === 'today' ? V.viewToday()
        : c ? V.viewUnit(b, c) : V.viewModule(b)),
    });
  }
}

addEventListener('hashchange', route);

// ---------- keyboard / TV remote navigation ----------
function focusables() {
  return [...document.querySelectorAll('.top a, .top button, main a, main button, main input, main select')]
    .filter((el) => el.offsetParent !== null && !el.disabled);
}
function moveFocus(dir) {
  const els = focusables();
  if (!els.length) return;
  const cur = document.activeElement;
  if (!cur || !els.includes(cur)) { (main.querySelector('.tile, .unit, .card a, .btn') || els[0]).focus(); return; }
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bestScore = Infinity;
  for (const el of els) {
    if (el === cur) continue;
    const q = el.getBoundingClientRect();
    const x = q.left + q.width / 2, y = q.top + q.height / 2;
    const dx = x - cx, dy = y - cy;
    const along = dir === 'ArrowRight' ? dx : dir === 'ArrowLeft' ? -dx : dir === 'ArrowDown' ? dy : -dy;
    const across = dir === 'ArrowRight' || dir === 'ArrowLeft' ? Math.abs(dy) : Math.abs(dx);
    if (along <= 4) continue;
    const score = along + across * 2.2;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
}
addEventListener('keydown', (e) => {
  if (player) return; // the player handles its own keys
  const tag = document.activeElement?.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (e.key.startsWith('Arrow') && !typing) { e.preventDefault(); moveFocus(e.key); }
  else if (e.key === 'Escape') {
    if (typing) { document.activeElement.blur(); return; }
    if (location.hash && location.hash !== '#/') history.back();
  } else if (e.key === '/' && !typing) { e.preventDefault(); location.hash = '#/search'; }
});

// ---------- top bar ----------
$('.top').append(
  h('a', { class: 'iconbtn', href: '#/search', 'aria-label': 'Search', title: 'Search' }, icon('search')),
  h('a', { class: 'iconbtn', href: '#/settings', 'aria-label': 'Settings', title: 'Settings' }, icon('settings')));
$('.back').addEventListener('click', () => history.back());
$('.back').append(icon('back'));
const brand = $('.brand');
brand.replaceChildren(icon('glove', '#e0353f'), h('span', { class: 'word' }, 'CORNER'));

// ---------- offline ----------
// A session can live outside Player (timer, gym, conditioning). Only reload an idle Home screen.
function idleHome() {
  return storageWarning.hidden && !player && (!location.hash || location.hash === '#/') && !document.querySelector('[role=dialog], dialog');
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const sw = navigator.serviceWorker;
  let hadController = !!sw.controller;
  sw.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    if (!idleHome()) {
      toast('Update ready. Reload after training to use it.', 5000);
      return;
    }
    try { sessionStorage.setItem('corner-updated', '1'); } catch (e) { /* private mode */ }
    location.reload();
  });
  addEventListener('load', () => {
    // ask the phone to keep the progress and the stored voices even when space runs low
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {}); } catch (e) { /* not offered */ }
    // A failed first install leaves no controller. Retry on reconnect without
    // installing duplicate update listeners on an existing registration.
    let registration, pending;
    const register = () => {
      if (pending || registration?.installing) return;
      pending = true;
      sw.register('sw.js', { updateViaCache: 'none' }).then(reg => {
        if (reg === registration) return;
        registration = reg;
        observe(reg);
      }).catch(() => { /* still offline */ }).finally(() => { pending = false; });
    };
    function observe(reg) {
      const activate = () => {
        if (idleHome() && reg.waiting) reg.waiting.postMessage('activate-update');
      };
      const watch = () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && sw.controller) {
            if (idleHome()) activate();
            else toast('Update ready. Return Home after training to install it.', 5000);
          }
        });
      };
      reg.addEventListener('updatefound', watch);
      addEventListener('hashchange', () => { if (registration === reg) activate(); });
      watch();
      activate();
    }
    const check = () => {
      if (!sw.controller || !registration) return register();
      return registration.update().catch(() => { /* offline */ });
    };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    addEventListener('online', () => { if (!sw.controller) register(); });
    setInterval(check, 30 * 60 * 1000);
    window.__cornerCheckUpdate = check;
    register();
  });
}
try { if (sessionStorage.getItem('corner-updated')) { sessionStorage.removeItem('corner-updated'); setTimeout(() => toast('Updated to the latest version.'), 600); } } catch (e) { /* private mode */ }

route();
