// Programmes: turns data/programmes.js into the session for a given week, picks the drills, steps the levels up
// week by week, and fits the sessions around club and gym days. Pure functions (tests use them too); the state
// lives in progress.programme = { active, list: { [id]: { start, guard, done: { w1s1: { parts: [..], date } } } } }.
import { PROGRAMMES, FINISHERS, PARTS, SESSION_LETTERS } from '../../data/programmes.js';
import { WARM_UP, COOL_DOWN } from '../../data/conditioning.js';
import * as L from '../content/library.js';
import { buildPlan } from './camp.js';

export const programme = (id) => PROGRAMMES.find((p) => p.id === id) || null;
export const sessionKey = (week, k) => `w${week}s${k + 1}`;
export function parseKey(key) {
  const m = /^w([1-9]\d?)s([1-3])$/.exec(key || '');
  return m ? { week: +m[1], k: +m[2] - 1 } : null;
}
export const allKeys = (prog) => prog.plan.flatMap((_, i) => SESSION_LETTERS.map((__, k) => sessionKey(i + 1, k)));

// the parts of a session: the seven, plus calm breathing after the warm-up in Eyes Open & Calm
export const partsOf = (prog) => (prog.calm ? [PARTS[0], { id: 'calm', title: 'Calm breathing · about 3 minutes', icon: 'mind' }, ...PARTS.slice(1)] : PARTS);
export const need = (part) => (part.id === 'tech' ? 2 : 1);

// the guard used for drills and defence: the programme's own, the week's own (Complete Boxer), else your pick
export function guardFor(prog, week, picked) {
  const w = prog.plan[week - 1] || {};
  const g = w.guard || (prog.guard === 'pick' ? picked : prog.guard) || 'high';
  return g;
}
const defGuard = (g) => (g === 'philly' ? 'philly' : 'high');

// drill level steps up through the programme: from one below your level to your selected ceiling
export function levelFor(prog, week, userLevel = 3) {
  const lo = Math.max(1, +userLevel - 1), hi = Math.min(4, +userLevel), n = prog.plan.length;
  return n <= 1 ? hi : Math.round(lo + ((hi - lo) * (week - 1)) / (n - 1));
}
// defence rounds: the week's own, else simple → mixed → hard and slow → medium → fast through the weeks
export function defFor(prog, week) {
  const w = prog.plan[week - 1] || {};
  if (w.def) return { level: w.def[0], pace: w.def[1] };
  const f = (week - 1) / Math.max(1, prog.plan.length - 1);
  return { level: f < 0.34 ? 'simple' : f < 0.67 ? 'mixed' : 'hard', pace: f < 0.25 ? 'slow' : f < 0.75 ? 'medium' : 'fast' };
}

// Keep the saved pace and the beginner's defensive choices through later weeks.
export function fitDefence(def, level, pace) {
  if (level <= 1) return { ...def, level: 'simple', pace: 'slow' };
  return { ...def,
    level: level <= 2 && def.level === 'hard' ? 'mixed' : def.level,
    pace: pace === 'slow' ? 'slow' : level <= 2 && def.pace === 'fast' ? 'medium' : def.pace,
  };
}

const usable = l => l.kind === 'pads' && !l.continuous;
// Keep a lone match. Fill gaps from the programme, then the same guard's basics.
// A thin week should never quietly admit a harder drill.
export function techPool(prog, week, guard, level) {
  const w = prog.plan[week - 1];
  const eligible = l => usable(l) && l.level <= level;
  const preferred = match => {
    let list = L.select(match).filter(eligible);
    if (prog.guard === 'pick' || w.guard) list = list.filter(l => l.guard === guard);
    const base = list.filter(l => l.base);
    return L.easyFirst(base.length >= 2 ? base : list);
  };
  const list = preferred(w.tech);
  if (list.length < 2) {
    for (const l of preferred(prog.all)) if (!list.includes(l)) list.push(l);
  }
  if (list.length < 2) {
    for (const l of L.easyFirst(L.pool({ guard, level }))) if (!list.includes(l)) list.push(l);
  }
  if (list.length < 2) return L.easyFirst(L.pool({ guard: 'high', level: 1 }));
  return list;
}
// the pad rounds pool: this week's drills and every earlier week's, so each week builds on the last
export function padPool(prog, week, guard, level, userLevel = level) {
  const seen = new Map();
  for (let i = week; i >= 1; i--) {
    const w = prog.plan[i - 1];
    const g = guardFor(prog, i, guard);
    const ceiling = Math.min(level, levelFor(prog, i, userLevel));
    // this week's drills (up to 14), then the first 8 of each earlier week: the ones its sessions drilled
    let took = 0;
    const cap = i === week ? 14 : 8;
    for (const l of [...techPool(prog, i, g, ceiling), ...(w.pads ? L.select(w.pads).filter(usable).filter((x) => x.level <= ceiling) : [])]) {
      if (took >= cap) break;
      if (!seen.has(l.id)) { seen.set(l.id, l); took++; }
    }
    if (seen.size >= 40) break;
  }
  // early weeks: top up from the whole programme (easiest first) so the rounds have variety
  if (seen.size < 10) {
    let more = L.select(prog.all).filter(usable).filter((l) => l.level <= level);
    const g = more.filter((l) => l.guard === guardFor(prog, week, guard));
    if (g.length >= 10) more = g;
    for (const l of L.easyFirst(more)) { if (seen.size >= 12) break; if (!seen.has(l.id)) seen.set(l.id, l); }
    // Level one has just two shell lessons. Include high-guard fundamentals
    // before asking for more advanced responses.
    if (seen.size < 8) {
      for (const l of L.easyFirst(L.pool({ guard: 'high', level: 1 }))) {
        if (seen.size >= 10) break;
        seen.set(l.id, l);
      }
    }
  }
  return [...seen.values()];
}

// one session: the drills, rounds and finisher for week `week`, session k (0 = A, 1 = B, 2 = C)
// mastery(id) → 0..5 lets session C bring back a drill you rated low (spaced repetition)
export function sessionPlan(prog, week, k, { guard = 'high', level = 3, pace, mastery = () => 0, short = false } = {}) {
  const w = prog.plan[week - 1];
  if (!w) return null;
  const g = guardFor(prog, week, guard);
  const lvl = levelFor(prog, week, level);
  const pool = techPool(prog, week, g, lvl);
  const pick = (i) => pool[i % Math.max(1, pool.length)];
  let tech = [pick(k * 2), pick(k * 2 + 1)];
  if (k === 2) {
    // session C: one new drill and one you rated 1-3 from this or an earlier week (if there is one)
    const back = [];
    for (let i = week; i >= 1 && back.length < 1; i--) for (const l of techPool(prog, i, guardFor(prog, i, guard), lvl)) if (mastery(l.id) > 0 && mastery(l.id) <= 3 && !tech.slice(0, 1).includes(l)) { back.push(l); break; }
    if (back.length) tech = [tech[0], back[0]];
  }
  tech = tech.filter(Boolean).filter((l, i, a) => a.findIndex((x) => x.id === l.id) === i);
  if (tech.length < 2 && pool.length >= 2) tech = pool.slice(0, 2);
  const adapted = tech.some(l => !L.matches(l, w.tech));
  const rounds = w.rounds[k % w.rounds.length];
  return {
    key: sessionKey(week, k), week, k, letter: SESSION_LETTERS[k], title: w.t, focus: w.focus, guard: g, level: lvl,
    tech, adapted, pads: padPool(prog, week, guard, lvl, level).map(l => l.id),
    def: { guard: defGuard(g), ...fitDefence(defFor(prog, week), lvl, pace) },
    rounds, fin: FINISHERS[k % FINISHERS.length], short,
  };
}

// round lengths: your round and rest settings, or 90-second rounds and 30-second rests for the short version
export function roundTimes(settings, short) {
  const work = short ? Math.min(+settings.roundLen || 120, 90) : (+settings.roundLen || 120);
  const rest = short ? Math.min(+settings.restLen || 60, 30) : (+settings.restLen || 60);
  return { work, rest };
}
// the warm-up and cool-down as Conditioning Camp sessions (No equipment and your age apply to them too)
export function warmSession(short) {
  const list = short ? [['jogSpot', 60], ['ankleRock', 30], ['diagReach', 30], ['cossack', 30], ['skipping', 45]] : WARM_UP.list;
  return { id: 'prog-warm', title: 'Warm-up', load: 'easy', part: true, warm: 'none', cool: 'none', blocks: [{ type: 'holds', list, rest: WARM_UP.rest }] };
}
export function coolSession(short) {
  const list = short ? COOL_DOWN.list.filter((x) => x[0] !== 'pecStretch') : COOL_DOWN.list;
  return { id: 'prog-cool', title: 'Cool-down', load: 'easy', part: true, warm: 'none', cool: 'none', blocks: [{ type: 'holds', list, rest: COOL_DOWN.rest }] };
}
export function finSession(fin, short) {
  const blocks = fin.blocks.map((b) => (short && b.type === 'timed' ? { ...b, sets: Math.ceil((b.sets * 2) / 3) } : short && b.type === 'circuit' ? { ...b, rounds: 1 } : { ...b }));
  return { id: 'prog-' + fin.id, title: fin.title, load: 'easy', part: true, warm: 'none', cool: 'none', blocks };
}
// the length in minutes (to the nearest 5): the camp parts as built, a drill (demo + three short rounds) about
// five minutes, the rounds from the timing, and half a minute between parts
export function sessionMinutes(plan, settings) {
  const { work, rest } = roundTimes(settings, plan.short);
  const rounds = (n) => n * work + (n - 1) * rest + 8;
  const camp = (s) => buildPlan(s, { rnd: () => 0.5 }).total;
  const secs = camp(warmSession(plan.short)) + 2 * 300 + rounds(3) + rounds(2) + rounds(3) + camp(finSession(plan.fin, plan.short)) + camp(coolSession(plan.short)) + 6 * 30;
  return Math.round(secs / 60 / 5) * 5;
}

// ---------- the state ----------
export function state(progress) {
  if (!progress.programme || typeof progress.programme !== 'object' || !progress.programme.list) progress.programme = { active: null, list: {} };
  return progress.programme;
}
export function progOf(progress, id) {
  const st = state(progress);
  if (!st.list[id]) st.list[id] = { start: null, guard: 'high', done: {} };
  return st.list[id];
}
export function partsDone(rec, key, prog) {
  const d = (rec.done || {})[key];
  const parts = partsOf(prog);
  return parts.map((p, i) => Math.min(need(p), (d && d.parts && d.parts[i]) || 0));
}
export function sessionComplete(rec, key, prog) {
  const d = (rec.done || {})[key];
  if (d && d.complete) return true;
  const parts = partsOf(prog);
  return partsDone(rec, key, prog).every((n, i) => n >= need(parts[i]));
}
// where you are: the first session not complete, in order
export function nextKey(rec, prog) {
  return allKeys(prog).find((k) => !sessionComplete(rec, k, prog)) || null;
}
export function progressPct(rec, prog) {
  const keys = allKeys(prog);
  return Math.round((100 * keys.filter((k) => sessionComplete(rec, k, prog)).length) / keys.length);
}

// ---------- fitting the week around club and gym ----------
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function dayKind(schedule, d) {
  const sch = schedule || {};
  if ((sch.spar || []).includes(d)) return 'spar';
  if ((sch.club || []).includes(d)) return 'club';
  if (sch.gym && sch.gym[d]) return 'gym';
  if ((sch.rest || []).includes(d)) return 'rest';
  return 'free';
}
// three sessions a week on days without club or sparring: free days first (the full version), then gym days
// (the short version, after the gym), then the rest day only if nothing else is left. Monday first.
export function weekDays(schedule) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const pick = [];
  for (const kind of ['free', 'gym', 'rest']) for (const d of order) if (pick.length < 3 && dayKind(schedule, d) === kind) pick.push(d);
  // spread them out: sort by weekday (Monday first)
  pick.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return pick.map((d) => {
    const kind = dayKind(schedule, d);
    return { day: d, name: DAY_NAMES[d], kind, short: kind !== 'free',
      why: kind === 'free' ? 'Free day: the full session' : kind === 'gym' ? `Gym day (${schedule.gym[d]}): the short version, after the gym` : 'Rest day: the short version, keep it easy' };
  });
}
