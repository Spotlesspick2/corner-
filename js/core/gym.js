// THE GYM: the logic behind the four gym workouts. It resolves each workout for your kit, phase, age and the
// fight-camp week, logs every set, suggests the next weight (double progression by reps in reserve), finds your
// personal bests and checks the week (sparring tomorrow, fight week, the jump budget).
import { GYM_EX, WORKOUTS, PHASES, KIT, KIT_PRESETS, WARM_CONTACTS } from '../../data/gym.js';
import { ageBand } from '../../data/age.js';
import { campWeek, weekLoad } from './camp.js';

const DAY = 86400000;
export const exOf = (id) => GYM_EX[id] || null;
export const workoutOf = (id) => WORKOUTS.find((w) => w.id === id) || null;
// any exercise: one of the plan's, or one of your own (progress.myLifts[id] = { name, load })
export const LOAD_STEP = { bar: 2.5, db: 2.5, kb: 4, cable: 2.5, bw: 0 };
export function exDef(id, progress) {
  if (GYM_EX[id]) return GYM_EX[id];
  const m = progress && progress.myLifts && progress.myLifts[id];
  return m ? { name: m.name, type: 'lift', load: m.load || 'bar', step: LOAD_STEP[m.load] ?? 2.5, kit: [], how: '', cues: [], mistakes: [], custom: true } : null;
}
export function addMyLift(progress, name, load = 'bar') {
  const nm = String(name || '').trim().slice(0, 40);
  if (!nm) return null;
  progress.myLifts = progress.myLifts || {};
  const found = Object.entries(progress.myLifts).find(([, v]) => v.name.toLowerCase() === nm.toLowerCase());
  if (found) return found[0];
  let id = 'my-' + (nm.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lift');
  while (progress.myLifts[id] || GYM_EX[id]) id += '-2';
  progress.myLifts[id] = { name: nm, load: LOAD_STEP[load] !== undefined ? load : 'bar' };
  return id;
}

// ---------- kit ----------
export function gymKit(settings) {
  const k = settings && settings.gymKit;
  return Array.isArray(k) ? k : KIT_PRESETS.big.kit.slice();
}
export function hasKit(ex, kit) {
  return (ex.kit || []).every((req) => req.split('|').some((k) => kit.includes(k)));
}
// the exercise you actually do: the foundation version in the foundation phase, then swaps until your gym has the
// kit (null = nothing fits, the block is left out)
export function resolveEx(id, { kit = Object.keys(KIT), phase = 'build' } = {}) {
  let cur = id;
  if (phase === 'found' && GYM_EX[cur] && GYM_EX[cur].found) cur = GYM_EX[cur].found;
  const seen = new Set();
  while (GYM_EX[cur] && !hasKit(GYM_EX[cur], kit)) {
    if (seen.has(cur)) return null;
    seen.add(cur);
    cur = GYM_EX[cur].swap;
  }
  return GYM_EX[cur] ? cur : null;
}
// other exercises that do the same job (for the Swap button): the original, its foundation version and its swaps
export function alternatives(id, kit) {
  const out = [];
  const add = (x) => { if (x && GYM_EX[x] && !out.includes(x) && hasKit(GYM_EX[x], kit)) out.push(x); };
  const walk = (x) => { const seen = new Set(); while (x && GYM_EX[x] && !seen.has(x)) { seen.add(x); add(x); if (GYM_EX[x].found) add(GYM_EX[x].found); x = GYM_EX[x].swap; } };
  walk(id);
  for (const [k, e] of Object.entries(GYM_EX)) if (e.swap === id || e.found === id) walk(k);
  return out;
}

// ---------- phase ----------
// the phase you picked, held back for younger lifters: under 13 the foundation only, 13–16 no max-strength block
export function gymPhase(settings) {
  const want = PHASES[settings && settings.gymPhase] ? settings.gymPhase : 'found';
  const band = ageBand(settings && settings.age);
  if (band && band.group === 'kids') return { id: 'found', want, held: want !== 'found' ? 'Under 13: foundation lifts only, with a coach.' : null };
  if (band && band.group === 'teen' && want === 'max') return { id: 'build', want, held: 'Under 17: Strength instead of Max strength.' };
  return { id: want, want, held: null };
}
// what the fight-camp block suggests
export function campPhase(cw) {
  if (!cw) return null;
  return { learn: 'build', build: 'max', sharpen: 'power', fight: 'power', after: 'found' }[cw.block] || null;
}

// ---------- a workout, resolved for you ----------
// returns { ...workout, blocks: [{ i, ex, from, sets, lo, hi, secs, rir, rest, pair, main, note, contacts }], contacts, notes }
export function buildWorkout(id, { settings = {}, date = new Date() } = {}) {
  const w = workoutOf(id);
  if (!w) return null;
  const kit = gymKit(settings), ph = gymPhase(settings), P = PHASES[ph.id];
  const band = ageBand(settings.age);
  const cw = campWeek(settings, date);
  const notes = [];
  let setScale = 1;
  if (cw && cw.deload) { setScale = 2 / 3; notes.push('Deload week: a third fewer sets, same weights.'); }
  if (cw && cw.block === 'fight') { setScale = 0.5; notes.push('Fight week taper: half the sets, keep the weight on the bar, nothing to failure.'); }
  if (band && band.sets < 1 && band.group !== 'adult') { setScale *= Math.max(0.6, band.sets); }
  const rirAdd = band && (band.group === 'masters' || band.group === 'older' || band.group === 'kids' || band.group === 'teen') ? 1 : 0;
  const blocks = [];
  w.blocks.forEach((b, i) => {
    const ex = resolveEx(b.ex, { kit, phase: ph.id });
    if (!ex) return;
    const E = GYM_EX[ex];
    let sets = b.sets, lo = b.reps ? b.reps[0] : null, hi = b.reps ? b.reps[1] : null, rir = b.rir;
    if (b.main) [sets, lo, hi, rir] = P[b.main];
    if (E.secs && !b.main) { lo = hi = null; }
    sets = Math.max(1, Math.round(sets * setScale));
    if (rir != null) rir = Math.min(4, rir + rirAdd);
    const secs = E.secs ? (b.secs || E.secs) : null;
    const per = (E.contacts || 0) * (hi || 1) * (E.each ? 2 : 1);
    blocks.push({ i, ex, from: ex !== b.ex ? b.ex : null, sets, lo, hi, secs, rir, rest: b.rest, pair: b.pair || null, main: b.main || null, note: b.note || null,
      contacts: E.type === 'plyo' || E.type === 'power' ? per * sets : 0 });
  });
  const contacts = WARM_CONTACTS + blocks.reduce((a, b) => a + b.contacts, 0);
  return { ...w, phase: ph.id, phaseHeld: ph.held, blocks, contacts, notes };
}
// the rest after a set of block k: short inside a pair, the full rest after the pair's last exercise
export function restAfter(blocks, k) {
  const b = blocks[k];
  return b ? b.rest : 60;
}
// the order you do the sets in: pairs alternate (A1 set 1, A2 set 1, A1 set 2 ...), the rest one block at a time
export function setOrder(blocks, setsOf = (k) => blocks[k].sets) {
  const order = [];
  let k = 0;
  while (k < blocks.length) {
    const grp = [k];
    while (blocks[k].pair && blocks[grp[grp.length - 1] + 1] && blocks[grp[grp.length - 1] + 1].pair === blocks[k].pair) grp.push(grp[grp.length - 1] + 1);
    const n = Math.max(...grp.map((g) => setsOf(g)));
    for (let s = 0; s < n; s++) for (const g of grp) if (s < setsOf(g)) order.push([g, s]);
    k = grp[grp.length - 1] + 1;
  }
  return order;
}

// ---------- the log ----------
// progress.lifts[exId] = [{ date, time, wid, sets: [{ kg, reps, secs, rir }] }] (oldest first)
export function history(progress, ex) { return (progress.lifts && progress.lifts[ex]) || []; }
export function lastEntry(progress, ex) { const h = history(progress, ex); return h.length ? h[h.length - 1] : null; }
const okSet = (s) => s && (s.reps > 0 || s.secs > 0);
// estimated one-rep max (Epley, counting the reps left in the tank)
export function e1rm(kg, reps, rir = 0) {
  if (!(kg > 0) || !(reps > 0) || reps > 15) return 0;
  return kg * (1 + (reps + (rir || 0)) / 30);
}
export function topSet(entry) {
  let best = null;
  for (const s of entry.sets || []) if (okSet(s) && (!best || (s.kg || 0) > (best.kg || 0) || ((s.kg || 0) === (best.kg || 0) && (s.reps || s.secs || 0) > (best.reps || best.secs || 0)))) best = s;
  return best;
}
export function bestOf(progress, ex) {
  let e = 0, heavy = null, at = null;
  for (const en of history(progress, ex)) for (const s of en.sets || []) {
    if (!okSet(s)) continue;
    const v = e1rm(s.kg, s.reps, s.rir);
    if (v > e) { e = v; at = en.date; }
    if (!heavy || (s.kg || 0) > (heavy.kg || 0) || ((s.kg || 0) === (heavy.kg || 0) && (s.reps || s.secs || 0) > (heavy.reps || heavy.secs || 0))) heavy = { ...s, date: en.date };
  }
  return { e1rm: Math.round(e * 10) / 10, at, heavy };
}
export const roundTo = (x, step) => (step > 0 ? Math.round(x / step) * step : x);
const fmtKg = (kg) => (Math.round(kg * 100) / 100).toString();

// what to lift today: { kg, reps, secs, text, up } from the last time (double progression):
// every set at the top of the range with reps to spare -> add weight; in the range -> same weight, one more rep;
// well short -> a little lighter. Explosive work never chases weight: speed first.
export function suggest(progress, block) {
  const E = exDef(block.ex, progress) || { type: 'lift', load: 'bar', step: 2.5 };
  const last = lastEntry(progress, block.ex);
  const step = E.step || 0;
  const loBound = block.lo || 1, hiBound = block.hi || block.lo || 1;
  if (!last || !last.sets.some(okSet)) {
    if (E.type === 'plyo') return { kg: 0, reps: hiBound, text: 'Every rep max height and speed; stop the set if one slows.' };
    if (block.secs) return { kg: E.load === 'bw' ? 0 : null, secs: block.secs, text: E.load === 'bw' ? `Hold ${block.secs} s.` : `Hold ${block.secs} s: pick a weight you could hold a bit longer.` };
    return { kg: E.load === 'bw' ? 0 : null, reps: hiBound, text: E.load === 'bw' ? 'Bodyweight to start.' : `First time: pick a weight you could lift ${block.rir != null ? block.rir : 2} more times than the reps.` };
  }
  const sets = last.sets.filter(okSet);
  const kg = Math.max(...sets.map((s) => s.kg || 0));
  const atKg = sets.filter((s) => (s.kg || 0) === kg);
  if (E.type === 'plyo' || (E.type === 'power' && E.load === 'bw')) return { kg, reps: hiBound, text: 'Same again: max intent. Quality over quantity.' };
  if (block.secs) {
    const held = atKg.every((s) => (s.secs || 0) >= block.secs);
    if (held && step > 0 && E.load !== 'bw') return { kg: kg + step, secs: block.secs, up: true, text: `Held it every set last time: ${fmtKg(kg + step)} kg today.` };
    if (held && block.ex !== 'neckIso' && block.secs < 60 && E.type === 'iso' && E.load === 'bw' && block.secs >= 10) return { kg, secs: block.secs + 5, up: true, text: `Held it every set: try ${block.secs + 5} s.` };
    return { kg, secs: block.secs, text: 'Same as last time.' };
  }
  const rated = atKg.filter((s) => s.rir != null);
  const target = block.rir != null ? block.rir : 2;
  const easy = rated.length && rated.every((s) => s.rir >= target + 2);
  const topAll = atKg.length >= Math.min(sets.length, block.sets || sets.length) && atKg.every((s) => s.reps >= hiBound) && (!rated.length || rated.every((s) => s.rir >= target - 1));
  const lowest = Math.min(...atKg.map((s) => s.reps));
  const ground = rated.some((s) => s.rir === 0) && lowest < hiBound;
  if (E.type === 'power') {
    if (topAll && step) return { kg: kg + step, reps: hiBound, up: true, text: `Fast and crisp last time: ${fmtKg(kg + step)} kg, if it still moves fast.` };
    return { kg, reps: hiBound, text: 'Same weight: every rep fast.' };
  }
  if (topAll) {
    if (E.load === 'bw' && step === 0) return { kg: 0, reps: hiBound + 2, up: true, text: `Every set at ${hiBound} last time: go for ${hiBound + 2}.` };
    const up = step * (easy ? 2 : 1) || 2.5;
    return { kg: kg + up, reps: loBound, up: true, text: `Hit ${hiBound} on every set last time${easy ? ' with plenty left' : ''}: ${fmtKg(kg + up)} kg today, start at ${loBound} reps.` };
  }
  if (lowest < loBound - 1 || ground && lowest < loBound) {
    const down = roundTo(kg * 0.93, step || 2.5);
    return { kg: down < kg ? down : kg, reps: loBound, text: `Fell short last time: ${fmtKg(down < kg ? down : kg)} kg today and own every rep.` };
  }
  const aim = Math.min(hiBound, lowest + 1);
  return { kg, reps: aim, text: `Same weight, ${fmtKg(kg)} kg: aim for ${aim}${aim < hiBound ? ` (then ${hiBound})` : ''} on every set.` };
}

// save a finished workout: every exercise into its history, the session into progress.gym. Returns the new bests.
// done: { wid, date, time, mins, contacts, phase, ex: { exId: [ { kg, reps, secs, rir } ] } }
export function saveWorkout(progress, done) {
  progress.lifts = progress.lifts || {};
  progress.gym = progress.gym || [];
  const prs = [];
  let sets = 0, volume = 0;
  for (const [ex, list] of Object.entries(done.ex || {})) {
    const good = list.filter(okSet).map((s) => ({ kg: +s.kg || 0, ...(s.reps ? { reps: +s.reps } : {}), ...(s.secs ? { secs: +s.secs } : {}), ...(s.rir != null && s.rir !== '' ? { rir: +s.rir } : {}) }));
    if (!good.length) continue;
    const before = bestOf(progress, ex);
    const h = progress.lifts[ex] = progress.lifts[ex] || [];
    h.push({ date: done.date, time: done.time, wid: done.wid, sets: good });
    if (h.length > 120) h.splice(0, h.length - 120);
    const after = bestOf(progress, ex);
    const E = exDef(ex, progress);
    if (before.e1rm > 0 && after.e1rm > before.e1rm + 0.01 && E && E.type === 'lift') prs.push({ ex, e1rm: after.e1rm, heavy: after.heavy });
    else if (before.heavy && after.heavy && (after.heavy.kg || 0) > (before.heavy.kg || 0) && E && E.load !== 'bw') prs.push({ ex, e1rm: after.e1rm, heavy: after.heavy });
    sets += good.length;
    volume += good.reduce((a, s) => a + (s.kg || 0) * (s.reps || 0) * (E && E.each ? 2 : 1), 0);
  }
  progress.gym.push({ date: done.date, time: done.time, id: done.wid, mins: done.mins || 0, contacts: done.contacts || 0, phase: done.phase || null, sets, volume: Math.round(volume), prs: prs.length });
  if (progress.gym.length > 400) progress.gym.splice(0, progress.gym.length - 400);
  return { prs, sets, volume: Math.round(volume) };
}
// edit or delete one logged entry later
export function editEntry(progress, ex, idx, sets) {
  const h = history(progress, ex);
  if (!h[idx]) return false;
  const good = (sets || []).filter(okSet);
  if (!good.length) h.splice(idx, 1);
  else h[idx].sets = good;
  return true;
}

// ---------- the week ----------
const dayStart = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export function gymWeek(progress, date = new Date()) {
  const d0 = dayStart(date), ws = new Date(d0.getTime() - ((d0.getDay() + 6) % 7) * DAY), we = new Date(ws.getTime() + 7 * DAY);
  return (progress.gym || []).filter((e) => { const d = new Date((e.date || '') + 'T12:00:00'); return d >= ws && d < we; });
}
// warnings before a workout: [{ level: 'stop' | 'warn' | 'info', text }]
export function checkGym(w, { progress, settings, date = new Date() }) {
  const out = [];
  const heavy = w.load === 'heavy';
  const cw = campWeek(settings, date);
  const band = ageBand(settings.age);
  if (band && band.group === 'kids') out.push({ level: 'warn', text: 'Under 13: lifting only with a qualified coach, light weights and perfect technique.' });
  else if (band && band.group === 'teen') out.push({ level: 'info', text: 'Under 17: technique first, never to failure. Get a coach or gym instructor to check your lifts.' });
  if (cw && cw.daysToFight >= 0 && cw.daysToFight < 5 && w.load !== 'light') out.push({ level: 'stop', text: `Fight in ${cw.daysToFight} day${cw.daysToFight === 1 ? '' : 's'}: nothing heavy now. Only the elastic and mobility day, lightly.` });
  const tomorrow = new Date(dayStart(date).getTime() + DAY + 3600000);
  if (heavy && ((settings.schedule || {}).spar || []).includes(tomorrow.getDay())) out.push({ level: 'warn', text: 'Sparring tomorrow: heavy legs today will leave you flat. Do the upper or elastic workout instead, or keep it light.' });
  const now = date.getTime();
  const recent = (progress.gym || []).filter((e) => e.time && now - e.time < 44 * 3600000 && now >= e.time && (workoutOf(e.id) || {}).load === 'heavy');
  if (heavy && recent.length) out.push({ level: 'warn', text: 'A heavy workout less than two days ago: leave 48 hours between heavy lower-body days.' });
  const wl = weekLoad(progress, settings, date);
  // before your first logged gym workout the week still holds the assumed gym number: these jumps replace it
  const assumed = !settings.gymJumpsSet && !(progress.gym || []).length ? wl.jumps.gym : 0;
  const total = wl.jumps.total - assumed + w.contacts;
  if (w.contacts && total > wl.jumps.limit) out.push({ level: 'warn', text: `This takes the week to ${total} jumps, over your budget of ${wl.jumps.limit}. Skip the extra jumps or do fewer sets.` });
  return out;
}
export const PHASE_NAMES = Object.fromEntries(Object.entries(PHASES).map(([k, v]) => [k, v.name]));
