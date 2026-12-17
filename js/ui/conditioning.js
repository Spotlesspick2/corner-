// CONDITIONING CAMP: the module page (this week's load, the jump budget, the No equipment tick box, the 11
// sessions), a session page (a 3D demo of every exercise, warnings, safety, a reaction test) and the live runner
// Coach Ilyas talks you through: every go, stop, rest and count called out loud, pulse checks in the rests.
import { h, fmtTime, toast } from './dom.js';
import * as S from '../core/store.js';
import { play, now as audioNow, unlockAudio, startKeepAlive, stopKeepAlive } from '../core/audio.js';
import { holdAwake } from '../core/wake.js';
import { speak, stopSpeech } from '../core/voice.js';
import { roundCursor } from '../core/rounds.js';
import { trueRange } from '../core/rng.js';
import { COACHES } from '../../data/coaches.js';
import { EXERCISES, SESSIONS, SAFETY, CAMP_TALK } from '../../data/conditioning.js';
import { buildPlan, campProgress, pulseBpm, segAt, exName, campSession, weekLoad, checkSession, campWeek, jumpLimit, gymJumps } from '../core/camp.js';
import { CampDemo } from './campdemo.js';
import { ageBand, pulseLimit } from '../../data/age.js';

let running = null;
// for tests and the TV remote: jump the live session to a time (seconds)
export const campSeek = (x) => running && running.seek(x);
export const campPlan = () => running && running.plan;
// replaceChildren without the null / false placeholders h() would also skip
const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));
const LOAD = { cns: 'Speed · do it fresh', hard: 'Hard', easy: 'Easy' };
const BLOCK = { learn: 'Learn', build: 'Build', sharpen: 'Sharpen', fight: 'Fight week', after: 'After the fight' };
const coachOf = () => COACHES[(S.settings().coachSwap || {}).all] || COACHES.ilyas;
const isHome = () => !!S.settings().campHome;
const ageOf = () => S.settings().age || '';
const planCache = new Map();
function staticPlan(s) {
  const k = s.id + (s.home ? ':home' : '') + (s.age ? ':' + s.age.id : '');
  if (!planCache.has(k)) planCache.set(k, buildPlan(s, { rnd: () => 0.5, pulse: true }));
  return planCache.get(k);
}
const minsOf = (s) => Math.round(staticPlan(s).total / 60);

// the little tick box: No equipment = every session as a home workout
function tickBox(onChange) {
  const inp = h('input', { type: 'checkbox', checked: isHome(), 'aria-describedby': 'nokit-note' });
  inp.onchange = () => { S.setSetting('campHome', inp.checked); if (onChange) onChange(inp.checked); };
  return h('label', { class: 'tick' }, inp, h('span', { class: 'tick-box', 'aria-hidden': 'true' }),
    h('span', null, h('b', null, 'No equipment'), h('small', { id: 'nokit-note' }, 'Home workout: anything that needs kit swaps for a bodyweight exercise that does the same job.')));
}
function smallTick(key, label, def = true) {
  const s = S.settings();
  const inp = h('input', { type: 'checkbox', checked: s[key] === undefined ? def : !!s[key] });
  inp.onchange = () => S.setSetting(key, inp.checked);
  return h('label', { class: 'tick small' }, inp, h('span', { class: 'tick-box', 'aria-hidden': 'true' }), h('span', null, label));
}

// ---------- matched to your age ----------
function ageBox(onChange) {
  const box = h('div', { class: 'age-box' });
  const draw = () => {
    const st = S.settings(), band = ageBand(st.age);
    if (!band) {
      const n = h('input', { type: 'number', inputmode: 'numeric', min: '4', max: '100', placeholder: 'Age', 'aria-label': 'Your age' });
      const set = () => { if (S.applyAge(n.value)) { planCache.clear(); draw(); if (onChange) onChange(); } else n.focus(); };
      put(box, h('b', null, 'Match the sessions to your age'), h('small', { class: 'muted' }, 'Young boxers and older boxers get fewer sets, longer rests and safer versions.'), h('div', { class: 'cw-add' }, n, h('button', { class: 'btn small', onclick: set }, 'Set age')));
      return;
    }
    const facts = [`pulse back under ${pulseLimit(st.age)} before the next set`, `up to ${band.hardMax} hard session${band.hardMax > 1 ? 's' : ''} a week`, `speed work ${band.cnsGap} h apart`, `jump budget ${jumpLimit(st)} a week`];
    put(box, h('div', { class: 'age-row' }, h('span', { class: 'age-badge' }, h('b', null, String(st.age)), h('small', null, 'age')),
      h('div', null, h('b', null, `Matched to your age: ${band.name}, ${band.range}`),
        h('small', { class: 'muted' }, band.id === 'senior' ? 'Full senior sessions.' : band.notes.join(' ')),
        h('small', { class: 'muted' }, facts.join(' · ') + '. '), h('a', { href: '#/settings', class: 'small' }, 'Change age'))));
  };
  draw();
  return box;
}

// ---------- this week: hard sessions, speed sessions, the jump budget ----------
function weekPanel() {
  const box = h('div', { class: 'camp-week' });
  const draw = () => {
    const st = S.settings(), p = S.progress();
    const wl = weekLoad(p, st), j = wl.jumps, cw = campWeek(st, new Date());
    const pct = Math.min(100, Math.round((j.total / Math.max(1, j.limit)) * 100));
    const n = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '500', placeholder: 'Jumps', 'aria-label': 'Extra jumps to add' });
    const add = () => {
      const v = Math.round(+n.value);
      if (!(v > 0 && v <= 1000)) { n.focus(); return; }
      p.jumps.push({ date: S.todayStr(), n: v });
      if (p.jumps.length > 400) p.jumps.splice(0, p.jumps.length - 400);
      S.save(); toast(`${v} estimated jumps this week from this session`); draw();
    };
    put(box, 
      h('div', { class: 'cw-stats' },
        h('div', null, h('b', { class: wl.hard >= 2 ? 'full' : '' }, `${wl.hard}/2`), h('small', null, 'hard')),
        h('div', null, h('b', null, String(wl.cns)), h('small', null, 'speed')),
        h('div', null, h('b', null, String(wl.sessions.length)), h('small', null, 'sessions'))),
      h('div', { class: 'cw-jumps' },
        h('div', { class: 'cw-lab' }, h('span', null, `Jumps this week: ${j.total} of ${j.limit}`), h('small', { class: 'muted' }, `gym ${j.gym} · camp ${j.camp} · extra ${j.extra}`)),
        h('div', { class: 'cw-meter' + (pct >= 100 ? ' over' : pct >= 90 ? ' near' : ''), role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': String(j.limit), 'aria-valuenow': String(j.total), 'aria-label': 'Hard foot contacts this week' }, h('i', { style: { width: pct + '%' } }))),
      h('div', { class: 'cw-add' }, h('small', { class: 'muted' }, 'Jumped somewhere else (club, a game)?'), n, h('button', { class: 'btn small', onclick: add }, 'Add jumps')),
      cw ? h('p', { class: 'muted small' }, `Fight camp week ${cw.week} · ${BLOCK[cw.block] || cw.block}${cw.deload ? ' · deload week: go lighter' : ''}${cw.daysToFight >= 0 ? ` · ${cw.daysToFight} days to the fight` : ''}`) : null);
  };
  draw();
  return box;
}

// ---------- the module page ----------
export function viewCamp(m) {
  const el = h('div', { class: 'camp-page' });
  const coach = coachOf();
  el.append(h('h1', null, m.title),
    h('p', { class: 'lead' }, `${coach.name} runs every session out loud: each go, stop, rest and count, the coaching cues, pulse checks in the rests. Speed work is done fresh, with full rest, and the set stops when the speed drops.`));
  const grid = h('div', { class: 'units camp-grid' });
  const drawGrid = () => {
    const home = isHome(), st = S.settings(), p = S.progress();
    put(grid, ...SESSIONS.map((s0) => {
      const s = campSession(s0.id, home, ageOf());
      const plan = staticPlan(s);
      const w = checkSession(s, { progress: p, settings: st, contacts: plan.contacts });
      const worst = w.find((x) => x.level === 'stop') || w.find((x) => x.level === 'warn');
      const last = (p.conditioning || []).filter((e) => e.id === s.id).pop();
      return h('a', { class: 'unit camp-card', href: '#/m/conditioning/' + s.id },
        h('span', { class: 'cc-top' }, h('span', { class: 'cc-n' }, String(s.n)), h('span', { class: 'cc-load ' + s.load }, LOAD[s.load])),
        h('b', null, s.title),
        h('span', { class: 'muted small' }, `${minsOf(s)} min · ${s.kit}${plan.contacts ? ` · ${plan.contacts} jumps` : ''}`),
        worst ? h('small', { class: 'cc-warn ' + worst.level }, worst.text) : null,
        last ? h('small', { class: 'muted' }, `Last done ${last.date}`) : null);
    }));
  };
  let week = weekPanel();
  const redraw = () => { const nw = weekPanel(); week.replaceWith(nw); week = nw; drawGrid(); };
  el.append(tickBox(() => drawGrid()), ageBox(() => redraw()), h('h2', null, 'This week'), week, h('h2', null, 'Sessions'), grid);
  drawGrid();
  const budget = h('input', { type: 'number', inputmode: 'numeric', min: '50', max: '600', value: String(S.settings().jumpBudget || 250), 'aria-label': 'Weekly jump budget' });
  budget.onchange = () => { const v = Math.round(+budget.value); if (v >= 50 && v <= 600) { S.setSetting('jumpBudget', v); redraw(); } };
  const gym = h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '600', value: String(gymJumps(S.settings())), 'aria-label': 'Jumps in the gym programme each week' });
  gym.onchange = () => { const v = Math.round(+gym.value); if (v >= 0 && v <= 600) { S.setSetting('gymJumps', v); S.setSetting('gymJumpsSet', true); redraw(); } };
  el.append(h('details', { class: 'camp-set' }, h('summary', null, 'Camp settings'),
    smallTick('pulseCheck', 'Pulse checks in the rests (count 15 seconds, type the number)'),
    h('div', { class: 'field' }, h('label', null, 'Weekly jump budget', h('small', null, 'Hard foot contacts a week, all training together. 250 is a sensible ceiling.')), budget),
    h('div', { class: 'field' }, h('label', null, 'Jumps in your gym programme', h('small', null, 'Counted into every week automatically.')), gym)));
  el.append(h('div', { class: 'info' }, h('h3', null, 'How the camp works'),
    h('p', { class: 'small' }, 'Build all-round fitness first (GPP), then turn it into boxing fitness. Two hard sessions a week at most; speed sessions only when you are fresh, 48 hours apart. Nothing hard the day before sparring. The weekly jump budget counts every hard foot contact so the shins and knees keep up.')));
  return { title: m.title, crumbs: [[m.title]], el, cleanup: () => running && running.stop() };
}

// ---------- a session ----------
function blockRows(s) {
  const rows = [];
  const sec = (n) => (n >= 60 && n % 60 === 0 ? `${n / 60} min` : n >= 60 ? fmtTime(n) : `${n} s`);
  const rest = (b) => (b.rest ? `, rest ${sec(b.rest)}` : '');
  for (const b of s.blocks) {
    if (b.type === 'circuit') {
      rows.push({ head: `Circuit: ${b.rounds} rounds, ${b.work} s on / ${b.rest} s off${b.roundRest ? `, ${sec(b.roundRest)} between rounds` : ''}` });
      b.stations.forEach((ex, i) => rows.push({ ex, what: `Station ${i + 1}` }));
    } else if (b.type === 'holds') b.list.forEach(([ex, secs, side]) => rows.push({ ex, side, what: `${sec(secs)}${side ? (side === 'l' ? ' · left' : ' · right') : ''}` }));
    else if (b.type === 'timed') rows.push({ ex: b.ex, what: `${b.sets > 1 ? `${b.sets} × ` : ''}${sec(b.work)}${rest(b)}${b.surge ? ' · surges' : ''}` });
    else if (b.type === 'reps') rows.push({ ex: b.ex, what: `${b.sets} × ${b.reps}${b.each ? ' each side' : ''}${rest(b)}` });
    else if (b.type === 'react') rows.push({ ex: b.ex, what: `${b.sets} × ${b.reps} on the signal${rest(b)}` });
    else if (b.type === 'calls') rows.push({ ex: b.ex, what: `${b.sets} × ${sec(b.work)} of called directions${rest(b)}` });
    else if (b.type === 'ladder') rows.push({ ex: b.ex, what: `${b.runs} runs, a new pattern each` });
    else if (b.type === 'fartlek') rows.push({ ex: b.ex, what: `${b.mins} min easy, ${b.bursts} bursts of ${b.burst} s at random` });
    else if (b.type === 'game') rows.push({ ex: null, what: `${b.mins} min of football or basketball` });
  }
  return rows;
}

export function viewCampSession(id) {
  const base = SESSIONS.find((x) => x.id === id);
  if (!base) return null;
  const m = { id: 'conditioning', title: 'Conditioning Camp' };
  const el = h('div', { class: 'camp-page' });
  const st0 = S.settings();
  const demoBox = h('div', { class: 'camp-demo' });
  const exInfo = h('div', { class: 'camp-ex', 'aria-live': 'polite' });
  const body = h('div');
  let demo = null, sel = null, reaction = null;
  try { demo = new CampDemo(demoBox, { lowPower: !!st0.lowPower, graphics: st0.graphics, settings: st0 }); if (!demo.ok) { demo.dispose(); demo = null; } } catch (e) { demo = null; }
  if (demo) demo.prepare().catch(() => {});
  else demoBox.append(h('p', { class: 'muted small' }, 'The 3D demo needs WebGL. The instructions below still work.'));

  const showEx = (ex, side) => {
    sel = ex;
    for (const b of body.querySelectorAll('.cx-row')) b.classList.toggle('on', b.dataset.ex === ex);
    const e = EXERCISES[ex];
    if (!e) { exInfo.replaceChildren(); return; }
    if (demo) demo.show(ex, side || (e.sides ? 'l' : null));
    put(exInfo, h('h3', null, e.name), h('p', null, e.how),
      h('div', { class: 'cx-cols' },
        h('div', null, h('h4', null, 'Cues'), h('ul', null, e.cues.map((c) => h('li', null, c)))),
        h('div', null, h('h4', null, 'Common mistakes'), h('ul', null, (e.mistakes || []).map((c) => h('li', null, c))))),
      e.harder ? h('p', { class: 'small' }, h('b', null, 'Harder: '), e.harder) : null,
      e.kit ? h('p', { class: 'small muted' }, 'Kit: ' + e.kit) : null,
      e.contacts ? h('p', { class: 'small muted' }, 'Counts toward the weekly jump budget.') : null);
  };

  function render() {
    reaction?.dispose();
    const s = campSession(id, isHome(), ageOf());
    const st = S.settings(), p = S.progress();
    const plan = staticPlan(s);
    const warn = checkSession(s, { progress: p, settings: st, contacts: plan.contacts });
    const rows = blockRows(s);
    const exRow = (r) => (r.head ? h('div', { class: 'cx-head' }, r.head) : h('button', { class: 'cx-row', 'data-ex': r.ex || '', disabled: !r.ex, onclick: () => r.ex && showEx(r.ex, r.side) },
      h('span', null, r.ex ? exName(r.ex) : 'The game'), h('small', { class: 'muted' }, r.what)));
    const phaseList = (ph) => plan.segs.filter((g) => g.kind === 'work' && g.phase === ph).map((g) => [g.ex, Math.round(g.dur), g.side]);
    const listRow = (title, list) => h('div', { class: 'cx-group' }, h('div', { class: 'cx-head' }, title),
      h('div', { class: 'cx-chips' }, list.map(([ex, secs, side]) => h('button', { class: 'chip small', onclick: () => showEx(ex, side) }, `${exName(ex)}${side ? ` ${side.toUpperCase()}` : ''} · ${secs}s`))));
    const warm = s.warm || 'dynamic', cool = s.cool || 'static';
    const safety = [...SAFETY.general, s.load === 'cns' ? SAFETY.cns : null, s.audio ? SAFETY.audio : null,
      s.blocks.some((b) => b.soft || (b.ex && (EXERCISES[b.ex] || {}).soft)) ? SAFETY.soft : null].filter(Boolean);
    const start = () => {
      const stop = warn.find((x) => x.level === 'stop');
      if (stop && !confirm(`${stop.text}\n\nStart anyway?`)) return;
      reaction?.cancel();
      runCamp(s, { demo, onDone: () => { if (demo) demo.mount(demoBox); render(); if (sel) showEx(sel); } });
    };
    reaction = s.id === 'speed' || s.id === 'coord' ? reactionTest() : null;
    put(body,
      h('div', { class: 'camp-head' },
        h('span', { class: 'cc-load ' + s.load }, LOAD[s.load]),
        h('span', { class: 'muted' }, `${minsOf(s)} min with warm-up and cool-down · ${s.kit}${plan.contacts ? ` · about ${plan.contacts} jumps` : ''}`)),
      h('p', null, s.blurb),
      warn.length ? h('ul', { class: 'camp-warn' }, warn.map((w) => h('li', { class: w.level }, w.text))) : null,
      h('div', { class: 'camp-go' }, h('button', { class: 'btn primary big', onclick: start }, 'Start session'),
        s.audio ? h('small', { class: 'muted' }, 'Audio only: put the phone in your pocket.') : null),
      h('h2', null, 'The session'),
      warm === 'dynamic' ? listRow('Warm-up', phaseList('warm')) : null,
      h('div', { class: 'cx-list' }, rows.map(exRow)),
      cool === 'static' ? listRow('Cool-down', phaseList('cool')) : null,
      h('details', { class: 'camp-safe' }, h('summary', null, 'Safety'), h('ul', null, safety.map((x) => h('li', null, x)))),
      reaction?.el);
    const first = rows.find((r) => r.ex);
    showEx(sel && body.querySelector(`.cx-row[data-ex="${sel}"]`) ? sel : first ? first.ex : 'jogSpot', first && first.side);
  }
  el.append(h('h1', null, base.title), tickBox(() => { sel = null; render(); }), ageBox(() => render()), h('div', { class: 'camp-split' }, h('div', { class: 'camp-left' }, demoBox, exInfo), body));
  render();
  S.setLast('m/conditioning/' + id, `Conditioning Camp › ${base.title}`);
  return { title: base.title, crumbs: [[m.title, '#/m/conditioning'], [base.title]], el,
    cleanup: () => { if (running) running.stop(); reaction?.dispose(); if (demo) demo.dispose(); } };
}

// ---------- the reaction test: tap the moment the box turns green; your fastest is kept ----------
function reactionTest() {
  const p = S.progress();
  const best = p.reactionBest;
  const pad = h('button', { class: 'rt-pad', 'aria-live': 'polite' }, 'Tap to start');
  const out = h('p', { class: 'small muted' }, best ? `Fastest: ${best.ms} ms (${best.date})` : 'Five tries. Tap the moment it turns green.');
  let state = 'idle', timer = 0, shownAt = 0, times = [];
  const reset = (txt) => { pad.className = 'rt-pad'; pad.textContent = txt; };
  const arm = () => {
    state = 'wait'; pad.className = 'rt-pad wait'; pad.textContent = 'Wait for green…';
    timer = setTimeout(() => { state = 'go'; shownAt = performance.now(); pad.className = 'rt-pad go'; pad.textContent = 'TAP!'; }, trueRange(1500, 4000));
  };
  const press = () => {
    if (document.hidden) return;
    if (state === 'idle') { times = []; arm(); return; }
    if (state === 'wait') { clearTimeout(timer); state = 'idle'; reset('Too early! Tap to try again'); return; }
    if (state === 'go') {
      const ms = Math.round(performance.now() - shownAt);
      times.push(ms);
      if (times.length < 5) { pad.className = 'rt-pad'; pad.textContent = `${ms} ms`; state = 'gap'; timer = setTimeout(arm, 900); return; }
      state = 'idle';
      const fast = Math.min(...times), avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
      const pr = S.progress();
      pr.reactLog = [...(pr.reactLog || []), { date: S.todayStr(), best: fast, avg }].slice(-60);
      const isBest = !pr.reactionBest || fast < pr.reactionBest.ms;
      if (isBest) pr.reactionBest = { ms: fast, date: S.todayStr() };
      S.save();
      reset(`Best ${fast} ms · average ${avg} ms. Tap to go again`);
      out.textContent = isBest ? `New fastest: ${fast} ms!` : `Fastest: ${pr.reactionBest.ms} ms (${pr.reactionBest.date})`;
    }
  };
  pad.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    press();
  });
  // Keyboard and assistive clicks have no pointer down.
  pad.addEventListener('click', e => { if (!e.detail) press(); });
  pad.addEventListener('keydown', e => { if (e.repeat) e.preventDefault(); });
  function cancel() {
    clearTimeout(timer);
    if (state !== 'idle') reset('Interrupted · start again');
    state = 'idle';
  }
  const hide = () => { if (document.hidden) cancel(); };
  document.addEventListener('visibilitychange', hide);
  return {
    el: h('div', { class: 'rt' }, h('h2', null, 'Reaction test'),
      h('p', { class: 'small' }, 'Tap or press Enter when you see TAP! Five tries. Screen and input delay affect your result. Compare sessions on the same device.'),
      pad, out, h('a', { href: '#/iq/read', class: 'btn' }, 'Practise decisions · Catch or hold?')),
    cancel,
    dispose() { cancel(); document.removeEventListener('visibilitychange', hide); },
  };
}

// ---------- the live runner ----------
export function runCamp(s, { demo = null, onDone } = {}) {
  if (running) running.stop();
  unlockAudio();
  const st = S.settings();
  const coach = coachOf();
  const plim = pulseLimit(st.age);
  const plan = buildPlan(s, { pulse: st.pulseCheck !== false, cueMin: st.cueMin, cueMax: st.cueMax, seed: (Date.now() % 99991) + 1 });
  const PRI = { title: 'info', done: 'info', line: 'cue', cue: 'cue', next: 'cue' };
  const say = (text, priority = 'call') => speak(text, { priority, coach });
  const demoEl = h('div', { class: 'cr-demo' });
  const exEl = h('div', { class: 'cr-ex' });
  const subEl = h('div', { class: 'cr-sub' });
  const clockEl = h('div', { class: 'cr-clock' });
  const stateEl = h('div', { class: 'cr-state' });
  const callEl = h('div', { class: 'cr-call' });
  const flashEl = h('div', { class: 'cr-flash', 'aria-live': 'assertive' });
  const pulseEl = h('div', { class: 'cr-pulse', hidden: true });
  const fill = h('i');
  const pauseBtn = h('button', { class: 'btn primary' }, 'Pause');
  const skipBtn = h('button', { class: 'btn' }, 'Skip');
  const slowBtn = h('button', { class: 'btn warn', hidden: true, title: 'Your speed dropped: stop this exercise here' }, 'Slowed down');
  const stopBtn = h('button', { class: 'btn' }, 'Stop');
  const root = h('dialog', { class: 'camp-run' + (s.audio ? ' audio' : ''), 'aria-label': s.title },
    h('div', { class: 'cr-top' }, h('b', null, s.title + (s.home ? ' · home' : '')), h('span', { class: 'cr-total' })),
    h('div', { class: 'cr-prog' }, fill), demoEl, exEl, subEl, h('div', { class: 'cr-face' }, clockEl, stateEl), callEl, pulseEl,
    h('div', { class: 'cr-bar' }, pauseBtn, skipBtn, slowBtn, stopBtn), flashEl);
  document.body.append(root);
  root.showModal();
  if (demo && !s.audio) demo.mount(demoEl);
  else { demo?.stop(); demo = null; demoEl.hidden = true; }
  const totalEl = root.querySelector('.cr-total');
  let t = 0, last = performance.now(), paused = false, hold = false, done = false;
  let raf = 0, iv = 0, lock = null, cur = null, shown = null, flashTxt = null, pulse = null;
  const segIdx = new Map(plan.segs.map((g, i) => [g, i]));
  const isWork = (g) => g.kind === 'work' || g.kind === 'react';
  const nextWork = (g) => { for (let i = segIdx.get(g) + 1; i < plan.segs.length; i++) if (isWork(plan.segs[i])) return plan.segs[i]; return null; };

  const tracked = campProgress(plan);
  const sounds = roundCursor(plan.sounds), calls = roundCursor(plan.calls), display = roundCursor(plan.calls);
  const pending = new Set();
  let latest = null, pulseTimer, focusTimer;
  function cancelCalls() {
    pending.forEach(clearTimeout);
    pending.clear();
    stopSpeech();
  }
  function schedule(look) {
    const until = t + look;
    sounds.advance(t, until, e => {
      const { t: at, name, ...o } = e;
      play(name, o, audioNow() + Math.max(0, at - t));
    });
    calls.advance(t, until, c => {
      const id = setTimeout(() => {
        pending.delete(id);
        if (!done && !paused && !hold) say(c.text, PRI[c.kind] || 'call');
      }, Math.max(0, (c.t - t) * 1000));
      pending.add(id);
    });
    display.advance(t, t, c => { latest = c; });
  }
  const stateOf = (g) => (g.kind === 'prep' ? 'GET READY' : g.kind === 'rest' ? 'REST' : g.phase === 'warm' || g.block === 'warm' ? 'WARM-UP'
    : g.phase === 'cool' || g.block === 'cool' ? 'COOL-DOWN' : g.kind === 'react' ? 'REACT' : 'WORK');
  const subOf = (g) => {
    if (g.kind === 'rest') return g.round ? `Next: round ${g.round}` : g.set ? `Next: set ${g.set}` : '';
    if (g.round) return `Round ${g.round} of ${g.rounds} · station ${g.station} of ${g.stations}`;
    if (g.rep) return `Set ${g.set} of ${g.sets} · rep ${g.rep} of ${g.reps}`;
    if (g.set && g.sets > 1) return `Set ${g.set} of ${g.sets}${g.reps ? ` · ${g.reps} reps` : ''}`;
    if (g.run) return `Run ${g.run} of ${g.runs}`;
    return g.reps ? `${g.reps} reps` : '';
  };
  function enter(g) {
    cur = g;
    const nw = isWork(g) ? g : nextWork(g);
    root.classList.toggle('rest', !isWork(g));
    exEl.textContent = isWork(g) ? g.label || exName(g.ex) : g.kind === 'prep' ? 'Get ready' : nw ? `Next: ${nw.label || exName(nw.ex)}` : 'Rest';
    subEl.textContent = subOf(g);
    stateEl.textContent = stateOf(g);
    slowBtn.hidden = !(g.speed && isWork(g));
    if (demo && nw && nw.ex && DEMO_OK(nw.ex)) demo.show(nw.ex, nw.side || null);
    if (pulse && pulse.seg !== g && !pulse.high) closePulse();
  }
  const DEMO_OK = (ex) => !!EXERCISES[ex];

  // Pause for a reading above the configured limit. Always show the selected unit.
  function openPulse(g) {
    pulse = { seg: g, high: false, goAt: performance.now() + 3200, stopAt: 0, stage: 'find' };
    say(CAMP_TALK.pulse, 'call');
    pulseEl.hidden = false;
    drawPulse();
  }
  function drawPulse() {
    if (!pulse) return;
    if (pulse.stage === 'find') put(pulseEl, h('b', null, 'Pulse check'), h('span', null, 'Find your pulse at your wrist.'));
    else if (pulse.stage === 'count') {
      const remaining = String(Math.max(0, Math.ceil((pulse.stopAt - performance.now()) / 1000)));
      if (!pulse.counter) {
        pulse.counter = h('span', { class: 'cp-n' });
        put(pulseEl, h('b', null, 'Count the beats'), pulse.counter);
      }
      if (pulse.counter.textContent !== remaining) pulse.counter.textContent = remaining;
    }
    else if (pulse.stage === 'type') {
      const unit = h('select', { 'aria-label': 'Pulse unit' },
        h('option', { value: 'count' }, 'Beats counted in 15 seconds'),
        h('option', { value: 'bpm' }, 'Beats per minute (bpm)'));
      const n = h('input', { type: 'number', inputmode: 'numeric', step: '1', placeholder: 'Beats' });
      const error = h('small', { role: 'alert', hidden: true });
      unit.onchange = () => {
        n.value = '';
        n.min = unit.value === 'count' ? 5 : 20;
        n.max = unit.value === 'count' ? 60 : 240;
        n.setAttribute('aria-label', unit.selectedOptions[0].textContent);
        error.hidden = true;
      };
      unit.onchange();
      const ok = () => {
        const bpm = pulseBpm(n.value, unit.value);
        if (bpm === null) {
          error.textContent = 'Choose the matching unit and enter a whole number from ' + n.min + ' to ' + n.max + '.';
          error.hidden = false;
          n.focus();
          return;
        }
        const p = S.progress();
        p.pulse.push({ date: S.todayStr(), time: Date.now(), session: s.id, bpm });
        if (p.pulse.length > 600) p.pulse.splice(0, p.pulse.length - 600);
        S.save();
        if (bpm > plim) { pulse.high = true; pulse.stage = 'high'; pulse.bpm = bpm; say(CAMP_TALK.pulseHighAt[plim] || CAMP_TALK.pulseHigh, 'call'); }
        else { pulse.stage = 'ok'; pulse.bpm = bpm; say('Pulse recorded.', 'info'); pulseTimer = setTimeout(closePulse, 2200); }
        drawPulse();
      };
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
      put(pulseEl, unit, n, error, h('button', { class: 'btn primary small', onclick: ok }, 'OK'),
        h('button', { class: 'btn small', onclick: closePulse }, 'Skip'));
      focusTimer = setTimeout(() => n.focus(), 50);
    } else if (pulse.stage === 'high') {
      put(pulseEl, h('b', null, `${pulse.bpm} bpm: still above ${plim}`), h('span', null, 'Walk, breathe. The clock waits for you.'),
        h('button', { class: 'btn small', onclick: () => { pulse.stage = 'find'; pulse.goAt = performance.now() + 2500; say(CAMP_TALK.pulse, 'call'); drawPulse(); } }, 'Check again'),
        h('button', { class: 'btn primary small', onclick: () => { closePulse(); } }, 'I’m ready'));
    } else if (pulse.stage === 'ok') put(pulseEl, h('b', null, `${pulse.bpm} bpm`), h('span', null, 'Reading saved. Rest longer if needed.'));
  }
  function tickPulse() {
    if (!pulse) return;
    const now = performance.now();
    if (pulse.stage === 'find' && now >= pulse.goAt) { pulse.stage = 'count'; pulse.counter = null; pulse.stopAt = now + 15000; play('beep', { freq: 990 }); say(CAMP_TALK.pulseGo, 'call'); }
    if (pulse.stage === 'count') {
      if (now >= pulse.stopAt) { pulse.stage = 'type'; play('beep', { freq: 990 }); say(CAMP_TALK.pulseStop, 'call'); }
      drawPulse();
    }
  }
  function closePulse() {
    clearTimeout(focusTimer);
    clearTimeout(pulseTimer);
    hold = false;
    pulse = null;
    pulseEl.hidden = true;
    pulseEl.replaceChildren();
  }

  function flash(txt, kind) {
    if (txt === flashTxt) return;
    flashTxt = txt;
    flashEl.className = 'cr-flash' + (txt ? ' on ' + kind : '');
    flashEl.textContent = txt ? ({ LEFT: '← LEFT', RIGHT: 'RIGHT →', BACK: '↓ BACK', PIVOT: '⟲ PIVOT' }[txt] || txt) : '';
  }

  function frame() {
    if (paused || done) return;
    const ms = performance.now();
    const dt = Math.min(document.hidden ? 1.5 : 0.25, (ms - last) / 1000);
    last = ms;
    if (!hold) {
      tracked.advance(t, t + dt);
      t += dt;
      schedule(document.hidden ? 1.6 : 0.12);
    }
    if (t >= plan.total) { finish(true); return; }
    const g = segAt(plan, t);
    if (g !== cur) enter(g);
    if (pulse) tickPulse();
    else if (g.pulse && !g._pulsed && t >= g.pulse.at) { g._pulsed = true; openPulse(g); }
    // a high pulse holds the clock just before the "ten seconds" call
    if (pulse && pulse.high && g === pulse.seg && t >= g.t0 + g.dur - 11 && !hold) {
      hold = true;
      cancelCalls();
      calls.seek(t);
    }
    const rem = Math.max(0, g.t0 + g.dur - t);
    const clock = fmtTime(Math.ceil(rem - 0.001)), total = fmtTime(Math.ceil(plan.total - t)) + ' left';
    if (clockEl.textContent !== clock) clockEl.textContent = clock;
    if (totalEl.textContent !== total) totalEl.textContent = total;
    const progress = (100 * t / plan.total).toFixed(1) + '%';
    if (fill.style.width !== progress) fill.style.width = progress;
    if (g.tempo && g.reps && isWork(g)) stateEl.textContent = `REP ${Math.min(g.reps, Math.floor((t - g.t0) / g.tempo) + 1)} / ${g.reps}`;
    // reaction: SET while waiting, then the signal fills the screen; called directions flash as arrows
    let fl = null, fk = '';
    if (g.kind === 'react' && g.signal != null) {
      if (t >= g.signal && t < g.signal + 1.1) { fl = g.call || 'GO!'; fk = 'go'; }
      else if (t < g.signal && t > g.t0 + 1.2) { fl = 'SET'; fk = 'set'; }
    }
    const call = latest && t - latest.t < 3.2 ? latest : null;
    if (call && call.kind === 'signal' && g.kind !== 'react' && t - call.t < 0.75) { fl = call.text; fk = 'dir'; }
    flash(fl, fk);
    const show = call && call.kind !== 'signal' && call.kind !== 'rep' ? call : null;
    if (show !== shown) {
      shown = show;
      callEl.textContent = show ? show.text : '';
      callEl.className = 'cr-call' + (show ? ' k-' + show.kind + ' pop' : '');
    }
    if (!document.hidden) raf = requestAnimationFrame(frame);
  }
  function jump(to) {
    if (done || paused || pulse?.high || !Number.isFinite(to)) return;
    t = Math.max(0, Math.min(plan.total - 0.01, to));
    cancelCalls();
    latest = null;
    for (const cursor of [calls, display, sounds]) cursor.seek(t);
    last = performance.now();
    if (pulse) closePulse();
  }
  function release() {
    cancelAnimationFrame(raf);
    clearInterval(iv);
    stopKeepAlive();
    lock?.release();
    lock = null;
    cancelCalls();
    demo?.stop();
  }
  function finish(ok) {
    if (done) return;
    done = true;
    release();
    closePulse();
    flash(null, '');
    document.removeEventListener('visibilitychange', vis);
    const { mins, contacts, complete, work } = tracked.summary();
    completed = ok && complete;
    const title = s.title + (completed ? '' : ' · partial');
    // a programme's warm-up, finisher or cool-down: only logged in the camp week when it added jumps
    if (work && mins >= 2 && !(s.part && !contacts)) {
      const p = S.progress();
      const share = mins * 60 / plan.total;
      p.conditioning.push({ date: S.todayStr(), time: Date.now(), id: s.id, title, load: share >= 0.4 ? s.load : 'easy', home: !!s.home, contacts, mins: Math.round(mins), complete: completed });
      if (p.conditioning.length > 500) p.conditioning.splice(0, p.conditioning.length - 500);
      S.markDone('camp:' + s.id, { kind: 'conditioning', mins, title });
    } else if (work && mins >= 1 && s.part) S.markDone('camp:' + s.id, { kind: 'conditioning', mins, title });
    if (ok) {
      root.classList.add('finished');
      root.querySelector('.cr-bar').replaceChildren(h('button', { class: 'btn primary', onclick: close }, 'Done'));
      exEl.textContent = completed ? 'Session done' : 'Partial session';
      subEl.textContent = `${Math.round(mins)} min${contacts ? ` · ${contacts} estimated jumps this week from this session` : ''}`;
      callEl.textContent = 'Good work. Drink some water.';
      clockEl.textContent = '✓'; stateEl.textContent = '';
    } else close();
  }
  let closed = false, completed = false;
  function close() {
    if (closed) return;
    closed = true;
    removeEventListener('hashchange', stop);
    running = null;
    root.close();
    root.remove();
    if (onDone) onDone(completed);
  }
  function resume() {
    last = performance.now();
    startKeepAlive();
    lock = holdAwake();
    iv = setInterval(() => { if (document.hidden) frame(); }, 250);
    if (cur && demo) demo.start();
    raf = requestAnimationFrame(frame);
  }
  pauseBtn.onclick = () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    skipBtn.disabled = slowBtn.disabled = paused;
    root.classList.toggle('paused', paused);
    if (paused) {
      release();
      calls.seek(t);
      flash(null, '');
      stateEl.textContent = 'PAUSED';
      // Reset the count if a 15-second pulse measurement was interrupted.
      if (pulse && ['find', 'count'].includes(pulse.stage)) {
        pulse.stage = 'restart';
        put(pulseEl, h('b', null, 'Pulse count will restart on resume.'));
      }
    } else {
      if (cur) stateEl.textContent = stateOf(cur);
      if (pulse?.stage === 'restart') {
        pulse.stage = 'find';
        pulse.goAt = performance.now() + 3200;
        drawPulse();
        say(CAMP_TALK.pulse, 'call');
      }
      resume();
    }
  };
  skipBtn.onclick = () => { if (cur) jump(cur.t0 + cur.dur + 0.01); };
  slowBtn.onclick = () => {
    if (!cur) return;
    // speed has dropped: the rest of this exercise is cut; a full rest, then the next one
    const i0 = segIdx.get(cur);
    let k = i0 + 1;
    while (k < plan.segs.length && plan.segs[k].block === cur.block && !(isWork(plan.segs[k]) && plan.segs[k].ex !== cur.ex)) k++;
    let to = k < plan.segs.length ? plan.segs[k].t0 : plan.total;
    if (k - 1 > i0 && plan.segs[k - 1].kind === 'rest') to = plan.segs[k - 1].t0;
    jump(to);
    say(CAMP_TALK.speedDrop, 'call');
  };
  const stop = () => { if (done) close(); else finish(false); };
  const vis = () => {
    if (!document.hidden && !paused && !done) {
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  stopBtn.onclick = stop;
  root.oncancel = e => { e.preventDefault(); stop(); };
  root.onkeydown = e => e.stopPropagation();
  document.addEventListener('visibilitychange', vis);
  addEventListener('hashchange', stop);
  running = { stop, seek: jump, plan };
  resume();
  return running;
}
