// THE GYM: the module page (phase, your gym's kit, the four workouts, this week), a workout page that turns into a
// live logbook (every set: weight, reps, how hard it felt; rest timer and coach calls; swap, add or remove
// exercises and sets as you go) and your lift history with personal bests. Progress is kept in progress.lifts.
import { h, fmtTime, toast } from './dom.js';
import * as S from '../core/store.js';
import { play, unlockAudio } from '../core/audio.js';
import { holdAwake } from '../core/wake.js';
import { speak } from '../core/voice.js';
import { COACHES } from '../../data/coaches.js';
import { GYM_EX, WORKOUTS, PHASES, PHASE_ORDER, KIT, KIT_PRESETS, GYM_WARM, GYM_COOL, GYM_SAFETY, RIR, GYM_TALK } from '../../data/gym.js';
import * as G from '../core/gym.js';
import { campWeek, weekLoad } from '../core/camp.js';

const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));
const coachOf = () => COACHES[(S.settings().coachSwap || {}).all] || COACHES.ilyas;
const voiceOn = () => S.settings().gymVoice !== false;
const say = (text, priority = 'call') => { if (voiceOn()) speak(text, { priority, coach: coachOf() }); };
const LOADN = { heavy: 'Heavy', moderate: 'Moderate', light: 'Light' };
const DAYN = { lower: 'Gym · lower body', upper: 'Gym · upper body', speed: 'Gym · speed', full: 'Gym · full body' };
const fmtKg = (kg) => (kg === '' || kg == null ? '' : String(Math.round(+kg * 100) / 100));
const fmtRest = (s) => (s >= 60 ? (s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60} min`) : `${s} s`);
const exName = (id) => (G.exDef(id, S.progress()) || { name: id }).name;
const loadUnit = (E) => (E.load === 'db' ? 'kg each' : E.load === 'bw' ? '+kg' : E.load === 'cable' ? 'kg (stack)' : 'kg');
const dateNice = (ds) => { const d = new Date(ds + 'T12:00:00'); return isNaN(d) ? ds : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };

// letters for the blocks: a pair shares a letter (A1, A2), the rest get one each
function labels(blocks) {
  const out = [];
  let n = 0;
  for (let k = 0; k < blocks.length; k++) {
    const b = blocks[k], prev = blocks[k - 1];
    if (b.pair && prev && prev.pair === b.pair) { out.push(String.fromCharCode(64 + n) + (out[k - 1].length > 1 ? +out[k - 1].slice(1) + 1 : 2)); if (out[k - 1].length === 1) out[k - 1] += '1'; }
    else { n++; out.push(String.fromCharCode(64 + n)); }
  }
  return out;
}
// "4 × 5–8 · leave 2 in the tank · rest 3 min"; inside a pair the first exercise leads straight into the second
function rx(b, E, then) {
  const reps = b.secs ? `${b.secs} s` : b.lo && b.hi && b.lo !== b.hi ? `${b.lo}–${b.hi}` : `${b.hi || b.lo || ''}`;
  const rest = then ? `then straight into ${then}` : `rest ${fmtRest(b.rest)}`;
  return `${b.sets && b.sets.length !== undefined ? b.sets.length : b.sets} × ${reps}${E && E.each ? ' each side' : ''}${b.rir != null ? ` · leave ${b.rir} in the tank` : ''} · ${rest}`;
}
const thenOf = (blocks, lab, k) => (blocks[k].pair && blocks[k + 1] && blocks[k + 1].pair === blocks[k].pair && blocks[k].rest <= 45 ? lab[k + 1] : null);
function setsText(sets, E) {
  return sets.map((s) => (s.secs ? `${s.kg ? fmtKg(s.kg) + ' kg · ' : ''}${s.secs} s` : `${s.kg ? fmtKg(s.kg) + '×' : ''}${s.reps}`) + (s.rir != null ? ` @${s.rir}` : '')).join(', ') + (E && E.load === 'db' && sets.some((s) => s.kg) ? ' (each)' : '');
}
function lastLine(ex) {
  const last = G.lastEntry(S.progress(), ex);
  if (!last) return null;
  return h('small', { class: 'gx-last' }, `Last time (${dateNice(last.date)}): ${setsText(last.sets, G.exDef(ex, S.progress()))}`);
}
function exInfo(ex) {
  const E = G.exDef(ex, S.progress());
  if (!E || E.custom) return null;
  return h('details', { class: 'gx-info' }, h('summary', null, 'How to do it'),
    h('p', null, E.how),
    h('div', { class: 'cx-cols' },
      h('div', null, h('h4', null, 'Cues'), h('ul', null, E.cues.map((c) => h('li', null, c)))),
      h('div', null, h('h4', null, 'Common mistakes'), h('ul', null, E.mistakes.map((c) => h('li', null, c))))),
    E.why ? h('p', { class: 'small' }, h('b', null, 'Why: '), E.why) : null);
}

// ---------- the module page ----------
function phasePicker(onChange) {
  const box = h('div', { class: 'gym-phase' });
  const draw = () => {
    const st = S.settings(), ph = G.gymPhase(st), cw = campWeek(st, new Date()), sug = G.campPhase(cw);
    put(box, h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Training phase' }, PHASE_ORDER.map((k) => h('button', {
      class: 'seg-b' + (ph.want === k ? ' on' : ''), role: 'radio', 'aria-checked': ph.want === k ? 'true' : 'false',
      onclick: () => { S.setSetting('gymPhase', k); draw(); if (onChange) onChange(); } }, h('b', null, PHASES[k].name), h('small', null, PHASES[k].short)))),
    h('p', { class: 'small muted' }, PHASES[ph.id].note),
    ph.held ? h('p', { class: 'small gym-held' }, ph.held) : null,
    sug && sug !== ph.want ? h('p', { class: 'small' }, `Fight camp week ${cw.week}: ${PHASES[sug].name} fits this block. `,
      h('button', { class: 'linkbtn small', onclick: () => { S.setSetting('gymPhase', sug); draw(); if (onChange) onChange(); } }, `Switch to ${PHASES[sug].name}`)) : null);
  };
  draw();
  return box;
}
function kitBox(onChange) {
  const box = h('details', { class: 'gym-kit' });
  const draw = () => {
    const kit = G.gymKit(S.settings());
    const set = (list) => { S.setSetting('gymKit', list); draw(); box.open = true; if (onChange) onChange(); };
    put(box, h('summary', null, `My gym’s kit: ${kit.length} of ${Object.keys(KIT).length}`),
      h('p', { class: 'small muted' }, 'Untick anything your gym doesn’t have. Each workout swaps in an exercise that does the same job.'),
      h('div', { class: 'gym-presets' }, Object.entries(KIT_PRESETS).map(([k, p]) => h('button', { class: 'btn small', onclick: () => set(p.kit.slice()) }, h('b', null, p.name), h('small', null, ' · ' + p.note)))),
      h('div', { class: 'gym-kitlist' }, Object.entries(KIT).map(([k, name]) => {
        const inp = h('input', { type: 'checkbox', checked: kit.includes(k) });
        inp.onchange = () => set(inp.checked ? [...kit, k] : kit.filter((x) => x !== k));
        return h('label', { class: 'tick small' }, inp, h('span', { class: 'tick-box', 'aria-hidden': 'true' }), h('span', null, name));
      })));
  };
  draw();
  return box;
}
function weekBox() {
  const p = S.progress(), st = S.settings();
  const wk = G.gymWeek(p), wl = weekLoad(p, st);
  const sets = wk.reduce((a, e) => a + (e.sets || 0), 0), vol = wk.reduce((a, e) => a + (e.volume || 0), 0);
  return h('div', { class: 'camp-week' },
    h('div', { class: 'cw-stats' },
      h('div', null, h('b', null, String(wk.length)), h('small', null, 'workouts')),
      h('div', null, h('b', null, String(sets)), h('small', null, 'sets')),
      h('div', null, h('b', null, vol >= 10000 ? `${Math.round(vol / 100) / 10}t` : String(vol)), h('small', null, 'kg lifted'))),
    h('p', { class: 'small muted' }, `Jumps this week, all training: ${wl.jumps.total} of ${wl.jumps.limit}.`));
}
function draftBanner() {
  const d = S.progress().gymDraft;
  const w = d && G.workoutOf(d.wid);
  if (!w) return null;
  const done = d.blocks.reduce((a, b) => a + b.sets.filter((s) => s.done).length, 0);
  return h('a', { class: 'gym-resume', href: '#/m/gym/' + w.id }, h('b', null, `Resume: ${w.n} · ${w.title}`), h('small', null, `${done} sets logged so far`));
}
export function viewGym(m) {
  const el = h('div', { class: 'camp-page gym-page' });
  const grid = h('div', { class: 'units camp-grid' });
  const drawGrid = () => {
    const st = S.settings(), p = S.progress();
    put(grid, WORKOUTS.map((w0) => {
      const w = G.buildWorkout(w0.id, { settings: st });
      const warn = G.checkGym(w, { progress: p, settings: st });
      const worst = warn.find((x) => x.level === 'stop') || warn.find((x) => x.level === 'warn');
      const last = (p.gym || []).filter((e) => e.id === w.id).pop();
      const swaps = w.blocks.filter((b) => b.from).length;
      return h('a', { class: 'unit camp-card', href: '#/m/gym/' + w.id },
        h('span', { class: 'cc-top' }, h('span', { class: 'cc-n' }, w.n), h('span', { class: 'cc-load ' + (w.load === 'heavy' ? 'hard' : w.load === 'light' ? 'easy' : 'cns') }, LOADN[w.load])),
        h('b', null, w.title),
        h('span', { class: 'muted small' }, `${w.mins} min · ${w.blocks.length} exercises${w.contacts > 10 ? ` · ${w.contacts} jumps` : ''}${swaps ? ` · ${swaps} swapped for your kit` : ''}`),
        worst ? h('small', { class: 'cc-warn ' + worst.level }, worst.text) : null,
        last ? h('small', { class: 'muted' }, `Last done ${dateNice(last.date)}`) : null);
    }));
  };
  const nLifts = Object.keys(S.progress().lifts || {}).length;
  el.append(h('h1', null, m.title),
    h('p', { class: 'lead' }, 'Four gym workouts built from boxing strength research: heavy and fast legs, light and fast upper body, rotation, plyometrics, isometrics, the neck, and a fascia and mobility day. Log every set and each workout tells you when to add weight.'),
    draftBanner() || '',
    h('h2', null, 'Phase'), phasePicker(drawGrid),
    kitBox(drawGrid),
    h('h2', null, 'Workouts'), grid,
    h('h2', null, 'This week'), weekBox(),
    h('a', { class: 'btn', href: '#/m/gym/lifts' }, nLifts ? `My lifts (${nLifts} exercises)` : 'My lifts'),
    h('div', { class: 'info' }, h('h3', null, 'How to use it'),
      h('p', { class: 'small' }, 'Three gym days a week around your boxing: A (lower), B (upper) and C (rotation and speed), with D (elastic, isometric and mobility) once a week or in place of C in a sparring-heavy week. Keep 48 hours between A and C, and nothing heavy for the legs the day before sparring.'),
      h('p', { class: 'small' }, 'Each set has a target like “4 × 5–8 · 2 in reserve”: pick a weight you could lift about two more times than the reps. When you hit the top of the range on every set, the app adds weight next time; until then it asks for one more rep. Explosive work never chases weight: if a rep slows down, the set is over.'),
      h('p', { class: 'small' }, 'Start in Foundation if you are new to lifting (8–12 weeks), then Strength most of the year, Max strength for 3–4 weeks at a time, and Power & speed in the last weeks before a fight.')),
    researchBox());
  drawGrid();
  return { title: m.title, crumbs: [[m.title]], el, cleanup: () => stopLive() };
}
function researchBox() {
  const R = [
    ['Lower-body max and explosive strength relate to punch force; upper-body max strength does not. Train the legs heavy and fast, the upper body fast.', 'Beattie & Ruddock 2022', '10.1519/JSC.0000000000004252'],
    ['Countermovement jump and isometric mid-thigh pull force relate to punch force.', 'Dunn et al. 2022', '10.1519/JSC.0000000000003585'],
    ['Jump-squat and bench-throw power correlate strongly with punch impact (r = 0.67–0.85).', 'Loturco et al. 2016', '10.1519/JSC.0000000000001075'],
    ['Rotational strength programmes improved the hook the most.', 'Linear vs rotational training, 2026', '10.3390/sports14050194'],
    ['Heavy lifts paired with jumps (complex training) improved strength, jumping and punching.', 'Complex training, 2024', '10.3389/fphys.2024.1472258'],
    ['Plyometric training improved strength, jumping and sport speed in combat athletes.', 'Meta-analyses 2023 and 2025', '10.3390/sports11020033'],
    ['An isometric punch hold before work sharpened punch force in amateur boxers.', 'Finlay et al. 2024', '10.1519/JSC.0000000000004740'],
    ['Fascia adapts to elastic recoil, counter-movements and slow and dynamic stretching, trained once or twice a week over months.', 'Schleip & Müller 2013', '10.1016/j.jbmt.2012.06.007'],
    ['Loading by reps in reserve is reliable and practical for progressing strength.', 'Helms et al. 2020; Larsen et al. 2021', '10.7717/peerj.10663'],
  ];
  return h('details', { class: 'camp-safe' }, h('summary', null, 'The research behind it'),
    h('ul', null, R.map(([t, who, doi]) => h('li', { class: 'small' }, t, ' ', h('a', { href: 'https://doi.org/' + doi, target: '_blank', rel: 'noopener' }, who)))),
    h('p', { class: 'small muted' }, 'Plus the methods boxing strength coaches publish: the six pillars (squat, hinge, single leg, press, pull, core), foundation to max-strength phases, isometric neck work at 60–70% effort, plyometrics for the Achilles, and a 40–60% volume taper before a fight.'));
}

// ---------- a workout: the plan, then the live logbook ----------
let live = null; // { wid, iv, lock, restSaid }
function stopLive() { if (live) { clearInterval(live.iv); if (live.lock) live.lock.release(); live = null; } }
const draft = () => S.progress().gymDraft;

function newDraft(w) {
  const p = S.progress();
  return {
    wid: w.id, date: S.todayStr(), started: Date.now(), phase: w.phase, warmDone: false, contacts: w.contacts, restUntil: 0, restTotal: 0,
    blocks: w.blocks.map((b) => blockDraft(b, p)),
  };
}
function blockDraft(b, p) {
  const sug = G.suggest(p, b);
  const n = typeof b.sets === 'number' ? b.sets : 3;
  return { ex: b.ex, from: b.from || null, lo: b.lo, hi: b.hi, secs: b.secs, rir: b.rir, rest: b.rest, pair: b.pair, main: b.main, note: b.note,
    sug: { text: sug.text, up: !!sug.up },
    sets: Array.from({ length: n }, () => ({ kg: sug.kg == null ? '' : sug.kg, reps: b.secs ? '' : (sug.reps || b.hi || ''), secs: b.secs ? (sug.secs || b.secs) : '', rir: null, done: false })) };
}

export function viewGymWorkout(id) {
  const w0 = G.workoutOf(id);
  if (!w0) return null;
  const m = { id: 'gym', title: 'The Gym' };
  const el = h('div', { class: 'camp-page gym-page' });
  const body = h('div');
  el.append(h('h1', null, `${w0.n} · ${w0.title}`), body);
  const render = () => {
    const d = draft();
    if (d && d.wid === id) renderLive(body, render);
    else { stopLive(); renderPlan(body, id, render); }
  };
  render();
  S.setLast('m/gym/' + id, `The Gym › ${w0.title}`);
  return { title: w0.title, crumbs: [[m.title, '#/m/gym'], [w0.title]], el, cleanup: () => stopLive() };
}

function renderPlan(body, id, rerender) {
  const st = S.settings(), p = S.progress();
  const w = G.buildWorkout(id, { settings: st });
  const warn = G.checkGym(w, { progress: p, settings: st });
  const lab = labels(w.blocks);
  const other = p.gymDraft && p.gymDraft.wid !== id ? G.workoutOf(p.gymDraft.wid) : null;
  const start = () => {
    const stop = warn.find((x) => x.level === 'stop');
    if (stop && !confirm(`${stop.text}\n\nStart anyway?`)) return;
    if (other && !confirm(`You have ${other.title} in progress. Start this one instead? The sets you logged there are kept only if you finish it first.`)) return;
    unlockAudio();
    p.gymDraft = newDraft(w);
    S.save(true);
    say(GYM_TALK.start, 'info');
    rerender();
  };
  put(body,
    h('div', { class: 'camp-head' },
      h('span', { class: 'cc-load ' + (w.load === 'heavy' ? 'hard' : w.load === 'light' ? 'easy' : 'cns') }, LOADN[w.load]),
      h('span', { class: 'muted' }, `${w.mins} min with warm-up · ${PHASES[w.phase].name} phase · ${DAYN[w.day]}${w.contacts > 10 ? ` · about ${w.contacts} jumps` : ''}`)),
    h('p', null, w.blurb),
    w.notes.length ? h('ul', { class: 'camp-warn' }, w.notes.map((t) => h('li', { class: 'info' }, t))) : null,
    warn.length ? h('ul', { class: 'camp-warn' }, warn.map((x) => h('li', { class: x.level }, x.text))) : null,
    other ? h('p', null, h('a', { href: '#/m/gym/' + other.id }, `Resume ${other.n} · ${other.title}`), ' (in progress)') : null,
    h('div', { class: 'camp-go' }, h('button', { class: 'btn primary big', onclick: start }, 'Start workout'),
      h('small', { class: 'muted' }, 'You log each set as you go; change any weight, rep, set or exercise.')),
    h('h2', null, 'Warm-up'), h('ul', { class: 'gym-list' }, GYM_WARM.map(([t, d]) => h('li', null, t, h('small', { class: 'muted' }, ' · ' + d)))),
    h('h2', null, 'The workout'),
    h('div', { class: 'gx-plan' }, w.blocks.map((b, k) => {
      const E = GYM_EX[b.ex];
      const sug = G.suggest(p, b);
      return h('div', { class: 'gx-card' },
        h('div', { class: 'gx-top' }, h('span', { class: 'gx-lab' }, lab[k]), h('b', null, E.name)),
        h('small', { class: 'muted' }, rx(b, E, thenOf(w.blocks, lab, k))),
        b.from ? h('small', { class: 'gx-swap' }, `Instead of ${GYM_EX[b.from].name}${w.phase === 'found' && GYM_EX[b.from].found === b.ex ? ' (foundation version)' : ' (not in your gym’s kit)'}`) : null,
        b.note ? h('small', null, b.note) : null,
        lastLine(b.ex),
        h('small', { class: 'gx-sug' + (sug.up ? ' up' : '') }, sug.text),
        exInfo(b.ex));
    })),
    h('h2', null, 'Cool-down'), h('ul', { class: 'gym-list' }, GYM_COOL.map(([t, d]) => h('li', null, t, h('small', { class: 'muted' }, ' · ' + d)))),
    h('details', { class: 'camp-safe' }, h('summary', null, 'Safety'), h('ul', null, GYM_SAFETY.map((x) => h('li', null, x)))));
}

// the next set to do after block k, set s (in the pair-alternating order), or null at the end
function nextAfter(d, k, s) {
  const order = G.setOrder(d.blocks, (g) => d.blocks[g].sets.length);
  const i = order.findIndex(([g, x]) => g === k && x === s);
  for (let j = i + 1; j < order.length; j++) { const [g, x] = order[j]; if (!d.blocks[g].sets[x].done) return [g, x]; }
  for (let j = 0; j < order.length; j++) { const [g, x] = order[j]; if (!d.blocks[g].sets[x].done) return [g, x]; }
  return null;
}

function renderLive(body, rerender) {
  const d = draft();
  const p = S.progress();
  const lab = labels(d.blocks);
  const bests = {};
  for (const b of d.blocks) if (!(b.ex in bests)) bests[b.ex] = G.bestOf(p, b.ex);
  const save = () => S.save();
  const elapsed = h('span', { class: 'gl-clock' });
  const restT = h('b'), restN = h('small');
  const restBar = h('div', { class: 'gl-rest', role: 'timer', 'aria-live': 'off' },
    h('div', { class: 'gl-rest-t' }, h('small', null, 'Rest'), restT), h('div', { class: 'gl-rest-n' }, restN),
    h('div', { class: 'gl-rest-b' },
      h('button', { class: 'btn small', onclick: () => { const dd = draft(); if (dd) { dd.restUntil -= 15000; save(); } } }, '−15'),
      h('button', { class: 'btn small', onclick: () => { const dd = draft(); if (dd) { dd.restUntil += 15000; if (live) live.said10 = false; save(); } } }, '+15'),
      h('button', { class: 'btn small primary', onclick: () => { const dd = draft(); if (dd) { dd.restUntil = 0; save(); } restBar.classList.remove('on'); } }, 'Skip')));
  const cards = h('div', { class: 'gx-live' });
  const kit = G.gymKit(S.settings());

  const startRest = (secs, nxt) => {
    d.restUntil = Date.now() + secs * 1000; d.restTotal = secs; d.next = nxt; save();
    if (live) { live.said10 = false; live.saidGo = false; }
  };
  const tickSet = (k, s, row) => {
    const b = d.blocks[k], st = b.sets[s], E = G.exDef(b.ex, p);
    if (st.done) { st.done = false; save(); drawCards(); return; }
    const kg = row.querySelector('.gl-kg'), rp = row.querySelector('.gl-reps'), ri = row.querySelector('.gl-rir');
    st.kg = kg && kg.value !== '' ? +kg.value : (E.load === 'bw' ? 0 : '');
    if (b.secs) st.secs = +rp.value || b.secs; else st.reps = +rp.value || 0;
    st.rir = ri && ri.value !== '' ? +ri.value : null;
    if (!b.secs && !(st.reps > 0)) { rp.focus(); toast('Type the reps you did'); return; }
    st.done = true;
    // carry the weight to the next sets you have not done yet
    for (let j = s + 1; j < b.sets.length; j++) if (!b.sets[j].done && st.kg !== '') b.sets[j].kg = st.kg;
    // a new best?
    const v = G.e1rm(+st.kg || 0, st.reps, st.rir), best = bests[b.ex];
    if (E.type === 'lift' && best && best.e1rm > 0 && v > best.e1rm + 0.01) { bests[b.ex] = { ...best, e1rm: v }; toast(`New best: ${fmtKg(st.kg)} kg × ${st.reps}`); say(GYM_TALK.pr, 'info'); }
    const nxt = nextAfter(d, k, s);
    if (!nxt) { save(); drawCards(); toast('Every set done. Cool down, then Finish.'); return; }
    const [g] = nxt;
    // inside a pair the first exercise's own short rest leads straight into the second; the full rest comes after
    const rest = b.rest || 60;
    const quick = g !== k && b.pair && d.blocks[g].pair === b.pair && rest <= 45;
    say(quick ? GYM_TALK.restShort : GYM_TALK.restMins[rest] || GYM_TALK.rest);
    startRest(rest, nxt);
    drawCards();
  };

  const setRow = (k, s) => {
    const b = d.blocks[k], st = b.sets[s], E = G.exDef(b.ex, p) || {};
    const kgIn = h('input', { class: 'gl-kg', type: 'number', inputmode: 'decimal', step: 'any', min: '0', max: '999', value: fmtKg(st.kg), placeholder: E.load === 'bw' ? '0' : 'kg', 'aria-label': `Set ${s + 1} weight, ${loadUnit(E)}` });
    const repIn = h('input', { class: 'gl-reps', type: 'number', inputmode: 'numeric', min: '0', max: b.secs ? '600' : '100', value: String(b.secs ? (st.secs || '') : (st.reps || '')), 'aria-label': `Set ${s + 1} ${b.secs ? 'seconds' : 'reps'}` });
    const rirIn = h('select', { class: 'gl-rir', 'aria-label': `Set ${s + 1}: reps left in the tank` }, h('option', { value: '' }, '–'), RIR.map((r) => h('option', { value: String(r.v), selected: st.rir === r.v ? true : null }, r.label)));
    const keep = () => { st.kg = kgIn.value === '' ? '' : +kgIn.value; if (b.secs) st.secs = +repIn.value || ''; else st.reps = +repIn.value || ''; st.rir = rirIn.value === '' ? null : +rirIn.value; save(); };
    kgIn.onchange = keep; repIn.onchange = keep; rirIn.onchange = keep;
    const row = h('div', { class: 'gl-row' + (st.done ? ' done' : '') + (d.next && d.next[0] === k && d.next[1] === s && !st.done ? ' next' : '') },
      h('span', { class: 'gl-n' }, String(s + 1)), kgIn, repIn, b.secs || E.type === 'plyo' ? h('span') : rirIn);
    row.append(h('button', { class: 'gl-tick', 'aria-label': st.done ? `Set ${s + 1} done: tap to undo` : `Set ${s + 1} done`, 'aria-pressed': st.done ? 'true' : 'false', onclick: () => tickSet(k, s, row) }, st.done ? '✓' : ''));
    return row;
  };

  const card = (k) => {
    const b = d.blocks[k], E = G.exDef(b.ex, p) || { name: b.ex };
    const alts = E.custom ? [] : G.alternatives(b.ex, kit);
    const swapSel = alts.length > 1 ? h('select', { class: 'gl-swap', 'aria-label': 'Swap exercise' }, alts.map((x) => h('option', { value: x, selected: x === b.ex ? true : null }, GYM_EX[x].name))) : null;
    if (swapSel) swapSel.onchange = () => {
      const nb = blockDraft({ ...b, ex: swapSel.value, sets: b.sets.length, secs: GYM_EX[swapSel.value].secs ? (b.secs || GYM_EX[swapSel.value].secs) : null,
        lo: GYM_EX[swapSel.value].secs ? null : (b.lo || 8), hi: GYM_EX[swapSel.value].secs ? null : (b.hi || 10) }, p);
      nb.sets.forEach((x, j) => { if (b.sets[j] && b.sets[j].done) nb.sets[j] = b.sets[j]; });
      d.blocks[k] = { ...nb, from: b.from || b.ex };
      if (!(nb.ex in bests)) bests[nb.ex] = G.bestOf(p, nb.ex);
      save(); drawCards();
    };
    const doneN = b.sets.filter((x) => x.done).length;
    return h('div', { class: 'gx-card live' + (doneN === b.sets.length ? ' complete' : '') },
      h('div', { class: 'gx-top' }, h('span', { class: 'gx-lab' }, lab[k]), h('b', null, E.name), h('small', { class: 'muted gx-count' }, `${doneN}/${b.sets.length}`)),
      h('small', { class: 'muted' }, rx(b, E, thenOf(d.blocks, lab, k))),
      b.note ? h('small', null, b.note) : null,
      lastLine(b.ex),
      h('small', { class: 'gx-sug' + (b.sug && b.sug.up ? ' up' : '') }, b.sug ? b.sug.text : ''),
      h('div', { class: 'gl-head' }, h('span', null, '#'), h('span', null, loadUnit(E)), h('span', null, b.secs ? 'secs' : 'reps'), h('span', null, b.secs || E.type === 'plyo' ? '' : 'left'), h('span')),
      b.sets.map((_, s) => setRow(k, s)),
      h('div', { class: 'gl-acts' },
        h('button', { class: 'linkbtn small', onclick: () => { const last = b.sets[b.sets.length - 1] || {}; b.sets.push({ kg: last.kg ?? '', reps: last.reps || b.hi || '', secs: last.secs || b.secs || '', rir: null, done: false }); save(); drawCards(); } }, '+ Set'),
        b.sets.length > 1 ? h('button', { class: 'linkbtn small', onclick: () => { const j = b.sets.map((x) => x.done).lastIndexOf(false); if (j >= 0) b.sets.splice(j, 1); else b.sets.pop(); save(); drawCards(); } }, '− Set') : null,
        swapSel ? h('label', { class: 'small' }, 'Swap ', swapSel) : null,
        h('button', { class: 'linkbtn small', onclick: () => { if (doneN && !confirm(`Remove ${E.name} and its logged sets?`)) return; d.blocks.splice(k, 1); save(); drawCards(); } }, 'Remove')),
      exInfo(b.ex));
  };

  const addBox = () => {
    const opts = Object.entries(GYM_EX).filter(([, e]) => G.hasKit(e, kit)).sort((a, b) => a[1].name.localeCompare(b[1].name));
    const mine = Object.entries(p.myLifts || {});
    const sel = h('select', { 'aria-label': 'Add an exercise' }, h('option', { value: '' }, 'Add an exercise…'),
      mine.length ? h('optgroup', { label: 'Your own' }, mine.map(([k, v]) => h('option', { value: k }, v.name))) : null,
      h('optgroup', { label: 'From the plan' }, opts.map(([k, e]) => h('option', { value: k }, e.name))),
      h('option', { value: '+new' }, 'Your own exercise…'));
    sel.onchange = () => {
      let ex = sel.value;
      if (!ex) return;
      if (ex === '+new') {
        const name = prompt('Exercise name (for example: Leg press)');
        if (!name) { sel.value = ''; return; }
        const load = (prompt('How is it loaded? Type bar, db (dumbbells), kb, cable or bw (bodyweight)', 'bar') || 'bar').trim().toLowerCase();
        ex = G.addMyLift(p, name, load);
        if (!ex) { sel.value = ''; return; }
      }
      const E = G.exDef(ex, p);
      d.blocks.push(blockDraft({ ex, sets: 3, lo: E.secs ? null : 8, hi: E.secs ? null : 12, secs: E.secs || null, rir: E.type === 'lift' ? 2 : null, rest: 90 }, p));
      bests[ex] = G.bestOf(p, ex);
      save(); drawCards();
    };
    return h('div', { class: 'gl-add' }, sel);
  };

  const finish = () => {
    const logged = d.blocks.reduce((a, b) => a + b.sets.filter((x) => x.done).length, 0);
    if (!logged) { if (confirm('No sets logged. Discard this workout?')) { p.gymDraft = null; S.save(true); stopLive(); rerender(); } return; }
    const left = d.blocks.reduce((a, b) => a + b.sets.filter((x) => !x.done).length, 0);
    if (left && !confirm(`${left} set${left === 1 ? '' : 's'} not ticked. Finish anyway? Only ticked sets are saved.`)) return;
    const ex = {};
    for (const b of d.blocks) { const sets = b.sets.filter((x) => x.done).map(({ kg, reps, secs, rir }) => ({ kg, reps, secs, rir })); if (sets.length) ex[b.ex] = [...(ex[b.ex] || []), ...sets]; }
    const mins = Math.max(1, Math.round((Date.now() - d.started) / 60000));
    // jumps: what you did, not the plan
    const contacts = 10 + d.blocks.reduce((a, b) => { const E = G.exDef(b.ex, p) || {}; return a + (E.contacts || 0) * (E.each ? 2 : 1) * b.sets.filter((x) => x.done).reduce((t, x) => t + (+x.reps || 1), 0); }, 0);
    const res = G.saveWorkout(p, { wid: d.wid, date: d.date, time: d.started, mins, contacts, phase: d.phase, ex });
    const w = G.workoutOf(d.wid);
    S.markDone('gym:' + d.wid, { kind: 'gym', mins, title: 'Gym · ' + w.title });
    p.gymDraft = null;
    S.save(true);
    stopLive();
    say(GYM_TALK.done, 'info');
    put(body, h('div', { class: 'gym-done' },
      h('h2', null, 'Workout saved'),
      h('div', { class: 'cw-stats' },
        h('div', null, h('b', null, String(mins)), h('small', null, 'min')),
        h('div', null, h('b', null, String(res.sets)), h('small', null, 'sets')),
        h('div', null, h('b', null, String(res.volume)), h('small', null, 'kg lifted'))),
      res.prs.length ? h('div', { class: 'gym-prs' }, h('h3', null, res.prs.length === 1 ? 'New best' : `${res.prs.length} new bests`),
        h('ul', null, res.prs.map((r) => h('li', null, `${exName(r.ex)}: ${fmtKg(r.heavy.kg)} kg × ${r.heavy.reps || r.heavy.secs + ' s'}${r.e1rm ? ` (about ${Math.round(r.e1rm)} kg for one)` : ''}`)))) : null,
      h('p', { class: 'small muted' }, 'Next time each exercise shows what you did today and whether to add weight.'),
      h('div', { class: 'camp-go' }, h('a', { class: 'btn primary', href: '#/m/gym' }, 'Back to the Gym'), ' ', h('a', { class: 'btn', href: '#/m/gym/lifts' }, 'My lifts'))));
  };

  const warm = h('details', { class: 'gx-card gl-warm', open: !d.warmDone },
    h('summary', null, d.warmDone ? 'Warm-up ✓' : 'Warm-up (about 10 min)'),
    h('ul', { class: 'gym-list' }, GYM_WARM.map(([t, dd]) => h('li', null, t, h('small', { class: 'muted' }, ' · ' + dd)))),
    d.warmDone ? null : h('button', { class: 'btn small primary', onclick: () => { d.warmDone = true; save(); say(GYM_TALK.warmDone); rerender(); } }, 'Warm-up done'));
  const cool = h('details', { class: 'gx-card gl-warm' }, h('summary', null, 'Cool-down'),
    h('ul', { class: 'gym-list' }, GYM_COOL.map(([t, dd]) => h('li', null, t, h('small', { class: 'muted' }, ' · ' + dd)))));

  function drawCards() {
    const L2 = labels(d.blocks);
    lab.splice(0, lab.length, ...L2);
    put(cards, d.blocks.map((_, k) => card(k)), addBox());
  }
  const discard = () => { if (confirm('Discard this workout? The sets you logged today will not be saved.')) { p.gymDraft = null; S.save(true); stopLive(); rerender(); } };
  put(body,
    h('div', { class: 'gl-bar' }, h('span', null, 'Time ', elapsed), h('button', { class: 'linkbtn small', onclick: discard }, 'Discard'), h('button', { class: 'btn small primary', onclick: finish }, 'Finish')),
    warm, cards, cool,
    h('div', { class: 'camp-go' }, h('button', { class: 'btn primary big', onclick: finish }, 'Finish workout')),
    h('label', { class: 'tick small' }, (() => { const i = h('input', { type: 'checkbox', checked: voiceOn() }); i.onchange = () => S.setSetting('gymVoice', i.checked); return i; })(),
      h('span', { class: 'tick-box', 'aria-hidden': 'true' }), h('span', null, 'Coach calls the rests out loud')),
    restBar);
  drawCards();

  // the clock and the rest timer (wall-clock, so it keeps time with the screen off)
  stopLive();
  live = { iv: 0, lock: holdAwake(), said10: false, saidGo: false };
  const tick = () => {
    const dd = draft();
    if (!dd) { stopLive(); return; }
    elapsed.textContent = fmtTime(Math.floor((Date.now() - dd.started) / 1000));
    const left = Math.ceil((dd.restUntil - Date.now()) / 1000);
    if (dd.restUntil && left > -2) {
      restBar.classList.add('on');
      const nx = dd.next && dd.blocks[dd.next[0]];
      restT.textContent = fmtTime(Math.max(0, left));
      restN.textContent = nx ? `Next: ${(G.exDef(nx.ex, p) || { name: nx.ex }).name}, set ${dd.next[1] + 1}` : '';
      restBar.style.setProperty('--p', String(Math.max(0, Math.min(1, left / Math.max(1, dd.restTotal)))));
      if (left <= 10 && left > 3 && !live.said10 && dd.restTotal > 20) { live.said10 = true; say(GYM_TALK.ten); }
      if (left <= 0 && !live.saidGo) {
        live.saidGo = true;
        play('beep', { freq: 880, dur: 0.18 });
        if (navigator.vibrate) try { navigator.vibrate([120, 60, 120]); } catch (e) { /* */ }
        const nb = dd.next && dd.blocks[dd.next[0]];
        const lastOne = nb && dd.next[1] === nb.sets.length - 1;
        const newEx = nb && !nb.sets.some((x) => x.done);
        say(newEx ? `Next up: ${(G.exDef(nb.ex, p) || {}).name}.` : lastOne ? GYM_TALK.lastSet : GYM_TALK.go);
      }
    } else { restBar.classList.remove('on'); if (dd.restUntil) { dd.restUntil = 0; } }
  };
  live.iv = setInterval(tick, 250);
  tick();
}

// ---------- my lifts ----------
function spark(points, { w = 120, hgt = 32 } = {}) {
  if (points.length < 2) return null;
  const xs = points.map((_, i) => i), ys = points.map((p) => p.v);
  const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const X = (i) => 4 + (i / (xs.length - 1)) * (w - 8), Y = (v) => hgt - 4 - ((v - lo) / span) * (hgt - 8);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${hgt}`); svg.setAttribute('class', 'gym-spark'); svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); svg.append(path);
  const dot = document.createElementNS(ns, 'circle'); dot.setAttribute('cx', X(points.length - 1)); dot.setAttribute('cy', Y(ys[ys.length - 1])); dot.setAttribute('r', '3'); svg.append(dot);
  return svg;
}
// one number per session to chart: the estimated max for lifts, else the top weight, else the longest hold / most reps
function sessionValue(en) {
  const ts = G.topSet(en);
  if (!ts) return 0;
  const e = Math.max(...en.sets.map((s) => G.e1rm(s.kg, s.reps, s.rir)));
  return e > 0 ? e : ts.kg > 0 ? ts.kg : ts.secs || ts.reps || 0;
}
export function viewGymLifts() {
  const p = S.progress();
  const el = h('div', { class: 'camp-page gym-page' });
  const ids = Object.keys(p.lifts || {}).filter((k) => (p.lifts[k] || []).length)
    .sort((a, b) => ((G.lastEntry(p, b) || {}).time || 0) - ((G.lastEntry(p, a) || {}).time || 0));
  el.append(h('h1', null, 'My lifts'),
    h('p', { class: 'lead' }, 'Every exercise you have logged: the last session, your best, and the trend. Tap one for the full history, to edit an entry or to add a session you did somewhere else.'));
  if (!ids.length) el.append(h('p', { class: 'muted' }, 'Nothing logged yet. Start a workout and tick off your sets.'));
  el.append(h('div', { class: 'gym-lifts' }, ids.map((ex) => {
    const last = G.lastEntry(p, ex), best = G.bestOf(p, ex), E = G.exDef(ex, p) || { name: ex };
    const pts = (p.lifts[ex] || []).slice(-12).map((en) => ({ v: sessionValue(en) })).filter((x) => x.v > 0);
    return h('a', { class: 'gym-lift', href: '#/m/gym/lift.' + ex },
      h('div', null, h('b', null, E.name), h('small', { class: 'muted' }, `Last ${dateNice(last.date)}: ${setsText(last.sets, E)}`),
        best.heavy ? h('small', null, `Best: ${best.heavy.kg ? fmtKg(best.heavy.kg) + ' kg × ' : ''}${best.heavy.reps || (best.heavy.secs + ' s')}${best.e1rm ? ` · about ${Math.round(best.e1rm)} kg for one` : ''}`) : null),
      spark(pts));
  })));
  // log any exercise, even one you never did in a workout here
  const sel = h('select', { 'aria-label': 'Log an exercise' }, h('option', { value: '' }, 'Log another exercise…'),
    Object.entries(GYM_EX).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, e]) => h('option', { value: k }, e.name)), h('option', { value: '+new' }, 'Your own exercise…'));
  sel.onchange = () => {
    let ex = sel.value;
    if (ex === '+new') {
      const name = prompt('Exercise name (for example: Leg press)');
      const load = name ? (prompt('How is it loaded? Type bar, db (dumbbells), kb, cable or bw (bodyweight)', 'bar') || 'bar').trim().toLowerCase() : null;
      ex = name ? G.addMyLift(p, name, load) : null;
      if (ex) S.save();
    }
    if (ex) location.hash = '#/m/gym/lift.' + ex;
    else sel.value = '';
  };
  el.append(h('div', { class: 'gl-add' }, sel));
  return { title: 'My lifts', crumbs: [['The Gym', '#/m/gym'], ['My lifts']], el };
}

export function viewGymLift(ex) {
  const p = S.progress();
  const E = G.exDef(ex, p);
  if (!E) return null;
  const el = h('div', { class: 'camp-page gym-page' });
  const body = h('div');
  const draw = () => {
    const hist = G.history(p, ex), best = G.bestOf(p, ex);
    const pts = hist.slice(-30).map((en) => ({ v: sessionValue(en), date: en.date })).filter((x) => x.v > 0);
    const chart = pts.length >= 2 ? h('div', { class: 'gym-chart' }, spark(pts, { w: 320, hgt: 90 }),
      h('div', { class: 'gym-chart-ax small muted' }, h('span', null, dateNice(pts[0].date)), h('span', null, hist.some((en) => en.sets.some((s) => G.e1rm(s.kg, s.reps) > 0)) ? 'estimated max (kg)' : E.secs ? 'longest hold' : 'top set'), h('span', null, dateNice(pts[pts.length - 1].date)))) : null;
    put(body,
      best.heavy ? h('p', null, h('b', null, 'Best: '), `${best.heavy.kg ? fmtKg(best.heavy.kg) + ' kg × ' : ''}${best.heavy.reps || (best.heavy.secs + ' s')} (${dateNice(best.heavy.date)})${best.e1rm ? ` · about ${Math.round(best.e1rm)} kg for one rep` : ''}`) : h('p', { class: 'muted' }, 'Nothing logged yet.'),
      chart,
      h('h2', null, 'Add a session'), addForm(),
      hist.length ? h('h2', null, 'History') : null,
      h('div', { class: 'gym-hist' }, hist.map((en, i) => ({ en, i })).reverse().map(({ en, i }) => entryRow(en, i))),
      exInfo(ex));
  };
  const setInputs = (sets) => {
    const box = h('div', { class: 'gh-sets' });
    const rows = [];
    const addRow = (s = {}) => {
      const kg = h('input', { type: 'number', inputmode: 'decimal', step: 'any', min: '0', value: fmtKg(s.kg), placeholder: 'kg', 'aria-label': 'Weight' });
      const rp = h('input', { type: 'number', inputmode: 'numeric', min: '0', value: String((E.secs ? s.secs : s.reps) || ''), placeholder: E.secs ? 'secs' : 'reps', 'aria-label': E.secs ? 'Seconds' : 'Reps' });
      const ri = h('select', { 'aria-label': 'Reps left in the tank' }, h('option', { value: '' }, '–'), RIR.map((r) => h('option', { value: String(r.v), selected: s.rir === r.v ? true : null }, r.label)));
      rows.push({ kg, rp, ri });
      box.append(h('div', { class: 'gh-row' }, kg, h('span', null, '×'), rp, ri));
    };
    (sets && sets.length ? sets : [{}, {}, {}]).forEach(addRow);
    const read = () => rows.map(({ kg, rp, ri }) => ({ kg: kg.value === '' ? 0 : +kg.value, ...(E.secs ? { secs: +rp.value || 0 } : { reps: +rp.value || 0 }), ...(ri.value !== '' ? { rir: +ri.value } : {}) })).filter((s) => s.reps > 0 || s.secs > 0);
    return { box, read, addRow };
  };
  const addForm = () => {
    const date = h('input', { type: 'date', value: S.todayStr(), max: S.todayStr(), 'aria-label': 'Date' });
    const si = setInputs(null);
    return h('div', { class: 'gh-add' }, h('label', { class: 'small' }, 'Date ', date), si.box,
      h('div', { class: 'gl-acts' }, h('button', { class: 'linkbtn small', onclick: () => si.addRow({}) }, '+ Set'),
        h('button', { class: 'btn small primary', onclick: () => {
          const sets = si.read();
          if (!sets.length) { toast('Type at least one set'); return; }
          p.lifts = p.lifts || {};
          const list = p.lifts[ex] = p.lifts[ex] || [];
          const t = new Date(date.value + 'T12:00:00').getTime() || Date.now();
          list.push({ date: date.value || S.todayStr(), time: t, wid: null, sets });
          list.sort((a, b) => (a.time || 0) - (b.time || 0));
          S.save(true); toast('Saved'); draw();
        } }, 'Save session')));
  };
  const entryRow = (en, i) => {
    const row = h('div', { class: 'gh-entry' });
    const show = () => put(row, h('div', null, h('b', null, dateNice(en.date)), en.wid && G.workoutOf(en.wid) ? h('small', { class: 'muted' }, ' · ' + G.workoutOf(en.wid).title) : null,
      h('div', { class: 'small' }, setsText(en.sets, E))),
    h('div', { class: 'gl-acts' }, h('button', { class: 'linkbtn small', onclick: edit }, 'Edit'),
      h('button', { class: 'linkbtn small', onclick: () => { if (confirm(`Delete the ${dateNice(en.date)} session?`)) { G.editEntry(p, ex, i, []); S.save(true); draw(); } } }, 'Delete')));
    const edit = () => {
      const si = setInputs(en.sets);
      put(row, h('b', null, dateNice(en.date)), si.box, h('div', { class: 'gl-acts' },
        h('button', { class: 'linkbtn small', onclick: () => si.addRow({}) }, '+ Set'),
        h('button', { class: 'linkbtn small', onclick: show }, 'Cancel'),
        h('button', { class: 'btn small primary', onclick: () => { G.editEntry(p, ex, i, si.read()); S.save(true); draw(); } }, 'Save')));
    };
    show();
    return row;
  };
  el.append(h('h1', null, E.name), body);
  draw();
  return { title: E.name, crumbs: [['The Gym', '#/m/gym'], ['My lifts', '#/m/gym/lifts'], [E.name]], el };
}

// for Today: the workout for a gym day label (lower, upper, speed, full)
export function workoutForDay(label) {
  return WORKOUTS.find((w) => w.day === label) || null;
}
