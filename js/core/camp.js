// CONDITIONING CAMP engine: turns a session (data/conditioning.js) into a timed plan the coach runs live
// (segments + every call and sound on the clock), and checks it against the smart weekly load rules.
// Pure functions, no DOM: the runner is js/ui/conditioning.js.
import { EXERCISES, SESSIONS, WARM_UP, COOL_DOWN, CAMP_TALK, NUM_WORDS, REACT_CALLS, LADDER_RUNS, contactsFor, homeSession, homeEx } from '../../data/conditioning.js';
import { CUES } from '../../data/cues.js';
import { trueRange, truePick, makeRng } from './rng.js';
import { ageBand, LOW_IMPACT_SWAP } from '../../data/age.js';

// a session by id; with home true, the no-equipment version; with an age, matched to that age
export const campSession = (id, home, age) => {
  let s = session(id);
  if (s && home) s = homeSession(s);
  if (s && age) s = ageSession(s, age);
  return s;
};
// the session matched to an age (data/age.js): fewer sets, shorter work, longer rests, no jumping from 50
export function ageSession(s, age) {
  const band = ageBand(age);
  if (!band || s.age) return s;
  if (band.id === 'senior') return { ...s, age: band, ageYears: Math.round(+age) };
  const r5 = (x) => Math.max(5, Math.round(x / 5) * 5);
  const sets = (n) => Math.max(1, Math.round(n * band.sets));
  const sw = (id) => (band.lowImpact && LOW_IMPACT_SWAP[id]) || id;
  const blocks = s.blocks.map((b0) => {
    const b = { ...b0 };
    if (b.ex) {
      b.ex = sw(b.ex);
      const e = EXERCISES[b.ex] || {};
      if (b.each && !e.sides) delete b.each;
      if (b.soft && !e.soft) delete b.soft;
    }
    if (b.stations) b.stations = b.stations.map(sw);
    if (b.list) b.list = b.list.map(([id, ...r]) => [sw(id), ...r]);
    if (b.type !== 'holds' && b.rest) b.rest = r5(b.rest * band.rest);
    if (b.roundRest) b.roundRest = r5(b.roundRest * band.rest);
    if (b.repRest) b.repRest = Math.round(b.repRest * band.rest);
    if (b.type === 'timed') {
      b.sets = sets(b.sets);
      // max-speed efforts keep their few seconds; long steady work is cut in whole minutes
      if (!(b.speed && b.work <= 10)) b.work = b.work >= 300 ? Math.max(120, Math.round((b.work * band.work) / 60) * 60) : r5(b.work * band.work);
    } else if (b.type === 'reps' || b.type === 'react') b.sets = sets(b.sets);
    else if (b.type === 'calls') { b.sets = sets(b.sets); b.work = r5(b.work * band.work); }
    else if (b.type === 'circuit') { b.rounds = sets(b.rounds); b.work = r5(b.work * band.work); }
    else if (b.type === 'ladder') b.runs = Math.max(3, Math.round(b.runs * band.sets));
    else if (b.type === 'fartlek') { b.mins = Math.max(10, Math.round(b.mins * band.work)); b.bursts = Math.max(3, Math.round(b.bursts * band.sets)); }
    else if (b.type === 'game') b.mins = Math.max(20, Math.round((b.mins * band.work) / 5) * 5);
    return b;
  });
  return { ...s, blocks, age: band, ageYears: Math.round(+age) };
}
export const exName = (id) => (EXERCISES[id] || { name: id }).name;
export const session = (id) => SESSIONS.find((s) => s.id === id);
const nextUp = (id) => `Next up: ${exName(id)}.`;
export const minutesLeft = (m) => (m === 1 ? 'One minute left.' : `${NUM_WORDS[m] || m} minutes left.`);
const numWord = (n) => NUM_WORDS[n] || String(n);

// Build the whole session up front. opts: { pulse: bool, cueMin, cueMax, rnd: () => [0,1), seed }.
// The reaction signals, call order and fartlek bursts come from rnd (truly random by default).
export function buildPlan(s, opts = {}) {
  if (typeof s === 'string') s = session(s);
  if (opts.home && !s.home) s = homeSession(s);
  if (opts.age && !s.age) s = ageSession(s, opts.age);
  const low = s.age && s.age.lowImpact;
  const swx = (id) => { const x = s.home ? homeEx(id) : id; return (low && LOW_IMPACT_SWAP[x]) || x; };
  const hx = (list) => list.map(([id, ...r]) => [swx(id), ...r]);
  // older bands warm up longer: the opening jog grows
  const warmList = () => hx(WARM_UP.list).map((x, i) => (i === 0 && s.age && s.age.warmExtra ? [x[0], x[1] + s.age.warmExtra, ...x.slice(2)] : x));
  const rand = opts.rnd || null;
  const R = (a, b) => (rand ? a + (b - a) * rand() : trueRange(a, b));
  const P = (arr) => (rand ? arr[Math.floor(rand() * arr.length)] : truePick(arr));
  const cueRng = makeRng(opts.seed || 7);
  const cueMin = opts.cueMin || 15, cueMax = Math.max(cueMin + 1, opts.cueMax || 40);
  const segs = [], calls = [], sounds = [];
  let t = 0;
  const say = (at, text, kind = 'call', extra = {}) => calls.push({ t: at, text, kind, ...extra });
  const snd = (at, name, o = {}) => sounds.push({ t: at, name, ...o });
  const countIn = (at) => { for (const k of [3, 2, 1]) snd(at - k, 'countdown'); };
  let blockNo = 0;

  // a working stretch: the go, time calls, cues spread over it, the stop
  function work(ex, dur, o = {}) {
    const seg = { kind: 'work', t0: t, dur, ex, block: blockNo, ...o };
    segs.push(seg);
    const t0 = t, t1 = t + dur;
    if (!o.noGo) { snd(t0, 'go'); say(t0, o.goText || CAMP_TALK.go, 'go'); }
    const busy = [];
    const mark = (at, text, kind = 'time') => { say(at, text, kind); busy.push(at); };
    if (o.surge) for (let k = 30; k + 10 <= dur - 12; k += 30) { snd(t0 + k, 'beep', { freq: 1320 }); mark(t0 + k, CAMP_TALK.surge, 'surge'); mark(t0 + k + 10, CAMP_TALK.surgeOff, 'line'); }
    if (o.speed && dur <= 10) { mark(t0 + dur * 0.35, 'Faster!', 'line'); mark(t0 + dur * 0.7, CAMP_TALK.keep, 'line'); }
    if (dur >= 60 && !o.talk && !o.reps && !o.game && !o.phase) mark(t0 + dur / 2, CAMP_TALK.half);
    if (dur >= 90 && !o.talk && !o.reps && !o.game && !o.phase) mark(t1 - 30, CAMP_TALK.last30);
    if (o.talk) for (let m = Math.floor(dur / 60) - 2; m >= 1; m -= 2) mark(t1 - m * 60, minutesLeft(m));
    if (dur >= 20 && !o.reps && !o.game && !o.side) { snd(t1 - 10, 'clapper'); mark(t1 - 10, CAMP_TALK.ten); }
    // cues: the exercise's own and the conditioning pool, never twice in a row, never on top of a time call
    if (dur >= 30 && !o.noCues) {
      const pool = [...((EXERCISES[ex] || {}).cues || []), ...CUES.conditioning, CAMP_TALK.keep];
      let at = t0 + cueRng.range(Math.min(cueMin, dur / 3), Math.min(cueMax, dur / 2)), last = null;
      while (at < t1 - 12) {
        if (!busy.some((b) => Math.abs(b - at) < 4)) {
          let c = cueRng.pick(pool);
          if (c === last) c = pool[(pool.indexOf(c) + 1) % pool.length];
          last = c;
          say(at, c, 'cue');
        }
        at += cueRng.range(cueMin, cueMax);
      }
    }
    snd(t1, o.endSound || 'stop');
    if (!o.noStop) say(t1, o.stopText || CAMP_TALK.time, 'stop');
    t = t1;
    return seg;
  }
  function rest(dur, o = {}) {
    if (dur <= 0) return null;
    const seg = { kind: 'rest', t0: t, dur, block: blockNo, ...o };
    segs.push(seg);
    const t1 = t + dur;
    let at = t + 1.2;
    if (o.lead) { say(at, o.lead, 'line'); at += 3; }
    if (o.full && dur >= 20) { say(at, CAMP_TALK.fullRest, 'line'); at += 3.5; }
    if (o.next && dur >= 8) say(Math.min(at, t1 - 6), nextUp(o.next), 'next');
    if (o.pulse && dur >= 40) seg.pulse = { at: t + Math.min(at + 3.5 - t, dur - 30) };
    if (dur >= 25) say(t1 - 10, 'Ten seconds. Get ready.', 'time');
    countIn(t1);
    t = t1;
    return seg;
  }
  const holds = (list, gap, o = {}) => {
    list.forEach(([ex, secs, side], i) => {
      const nx = list[i + 1];
      const label = side ? `${exName(ex)} · ${side === 'l' ? 'left' : 'right'}` : exName(ex);
      if (side) say(t - 1.5, CAMP_TALK.side[side], 'line');
      work(ex, secs, { side, label, noGo: true, stopText: nx ? (nx[0] === ex ? 'Switch.' : 'Release.') : 'Release.', endSound: 'beep', noCues: secs < 40, ...o });
      if (nx) rest(gap, { next: nx[0] !== ex ? nx[0] : null, short: true });
    });
  };

  const warm = s.warm || 'dynamic', cool = s.cool || 'static';
  // get ready
  segs.push({ kind: 'prep', t0: 0, dur: 8, block: -1 });
  say(0.6, `${s.title}.`, 'title');
  if (s.blocks.some((b) => b.soft || (b.ex && EXERCISES[b.ex] && EXERCISES[b.ex].soft))) say(2.6, CAMP_TALK.soft, 'line');
  t = 8;
  if (warm === 'dynamic') {
    blockNo = 'warm';
    say(t - 4, CAMP_TALK.warm, 'line');
    holds(warmList(), WARM_UP.rest, { phase: 'warm' });
    rest(20, { next: firstEx(s), lead: 'Good. Get some water.' });
  }
  s.blocks.forEach((b, bi) => {
    blockNo = bi;
    const nextEx = s.blocks[bi + 1] ? firstEx({ blocks: [s.blocks[bi + 1]] }) : null;
    const last = bi === s.blocks.length - 1;
    const after = (gap) => (last ? null : rest(gap, { next: nextEx }));
    if (b.type === 'timed') {
      for (let k = 1; k <= b.sets; k++) {
        work(b.ex, b.work, { set: k, sets: b.sets, speed: b.speed, surge: b.surge, talk: b.talk, label: exName(b.ex), contacts: contactsFor(b.ex, { secs: b.work }) });
        if (k < b.sets) rest(b.rest, { full: b.speed, lead: b.walk ? (s.home ? CAMP_TALK.walkAround : CAMP_TALK.walkDown) : CAMP_TALK.rest, pulse: b.pulse, next: null, set: k + 1 });
      }
      after(Math.max(b.rest || 60, 45));
    } else if (b.type === 'reps') {
      const sides = b.each ? ['l', 'r'] : [null];
      for (let k = 1; k <= b.sets; k++) {
        sides.forEach((side, si) => {
          if (side) say(t - 1.6, CAMP_TALK.side[side], 'line');
          const dur = b.reps * b.tempo;
          const seg = work(b.ex, dur, { set: k, sets: b.sets, reps: b.reps, tempo: b.tempo, side, speed: b.speed, noGo: true, noCues: true, label: exName(b.ex), contacts: contactsFor(b.ex, { reps: b.reps }), stopText: si < sides.length - 1 ? 'Other side.' : CAMP_TALK.stop });
          // coach-led reps: every rep is called, the last one by name
          for (let r = 1; r <= b.reps; r++) say(seg.t0 + (r - 1) * b.tempo, r === b.reps && b.reps > 2 ? `${numWord(r)}. ${CAMP_TALK.last}` : `${numWord(r)}!`, 'rep', { rep: r });
          snd(seg.t0, 'go');
          if (si < sides.length - 1) rest(5, { short: true, side: sides[si + 1] });
        });
        if (k < b.sets) rest(b.rest, { full: b.speed, lead: CAMP_TALK.rest, set: k + 1 });
      }
      after(Math.max(b.rest || 60, 45));
    } else if (b.type === 'circuit') {
      for (let r = 1; r <= b.rounds; r++) {
        b.stations.forEach((ex, i) => {
          const nx = b.stations[i + 1];
          work(ex, b.work, { round: r, rounds: b.rounds, station: i + 1, stations: b.stations.length, label: exName(ex), contacts: contactsFor(ex, { secs: b.work }), noCues: b.work < 30 });
          if (nx) rest(b.rest, { next: nx, short: b.rest < 15 });
        });
        if (r < b.rounds) rest(b.roundRest, { lead: `Round ${numWord(r)} done. ${CAMP_TALK.rest}`, pulse: b.pulse, next: b.stations[0], round: r + 1 });
      }
      after(60);
    } else if (b.type === 'react') {
      for (let k = 1; k <= b.sets; k++) {
        for (let r = 1; r <= b.reps; r++) {
          // "Set." then a truly random wait, then the signal: a sharp sound and a flash (or a called side)
          const lead = 1.6, wait = R(b.wait[0], b.wait[1]), act = b.sidesCall ? 2 : 3;
          const seg = { kind: 'react', t0: t, dur: lead + wait + act, ex: b.ex, block: blockNo, set: k, sets: b.sets, rep: r, reps: b.reps, label: exName(b.ex) };
          seg.signal = t + lead + wait;
          if (b.sidesCall) { seg.call = P(['LEFT', 'RIGHT']); say(seg.signal, seg.call, 'signal'); }
          else snd(seg.signal, 'go');
          say(t + 0.2, r === 1 ? (b.setLine || (b.sidesCall ? 'Balls out. Set.' : 'Stance. Set.')) : 'Set.', 'line');
          segs.push(seg);
          t += seg.dur;
          if (r < b.reps) rest(b.repRest, { lead: b.sidesCall ? null : CAMP_TALK.walkBack, short: true });
        }
        if (k < b.sets) rest(b.rest, { full: true, lead: CAMP_TALK.rest, set: k + 1 });
      }
      after(Math.max(b.rest || 60, 45));
    } else if (b.type === 'calls') {
      for (let k = 1; k <= b.sets; k++) {
        const seg = work(b.ex, b.work, { set: k, sets: b.sets, label: exName(b.ex), noCues: true });
        seg.calls = [];
        let at = seg.t0 + 1.4, last = null;
        while (at < seg.t0 + b.work - 1) {
          let c = P(REACT_CALLS);
          if (c === last) c = P(REACT_CALLS); // repeats can happen, just less often
          last = c;
          say(at, c, 'signal');
          seg.calls.push({ t: at, c });
          at += 0.45 + R(b.window[0], b.window[1]);
        }
        if (k < b.sets) rest(b.rest, { full: true, lead: CAMP_TALK.rest });
      }
      after(60);
    } else if (b.type === 'ladder') {
      for (let k = 1; k <= b.runs; k++) {
        const pat = LADDER_RUNS[(k - 1) % LADDER_RUNS.length];
        say(t - 4, `Run ${numWord(k)}. ${pat}`, 'line');
        work(b.ex, 10, { run: k, runs: b.runs, label: `${exName(b.ex)} · ${pat.replace(/\.$/, '')}`, pattern: pat, noCues: true, noStop: true });
        if (k < b.runs) rest(b.rest, { lead: CAMP_TALK.walkBack, short: true });
      }
      after(60);
    } else if (b.type === 'holds') {
      holds(b.list, b.rest);
      after(30);
    } else if (b.type === 'fartlek') {
      const dur = b.mins * 60;
      const seg = work(b.ex, dur, { label: exName(b.ex), noCues: true, talk: false });
      // bursts at truly random times: not in the first 4 minutes or the last 3, at least 2.5 minutes apart
      const at = [];
      let guard = 0;
      while (at.length < b.bursts && guard++ < 500) {
        const x = R(240, dur - 180 - b.burst);
        if (at.every((y) => Math.abs(y - x) > 150)) at.push(x);
      }
      at.sort((a, c) => a - c);
      seg.bursts = at.map((x) => ({ t: seg.t0 + x, dur: b.burst }));
      for (const x of seg.bursts) {
        snd(x.t, 'go'); say(x.t, CAMP_TALK.burst, 'surge');
        say(x.t + x.dur - 10, CAMP_TALK.ten, 'time');
        snd(x.t + x.dur, 'stop'); say(x.t + x.dur, CAMP_TALK.burstOff, 'line');
      }
      for (let m = 25; m >= 5; m -= 5) if (m * 60 < dur) { const y = seg.t0 + dur - m * 60; if (seg.bursts.every((x) => y < x.t - 6 || y > x.t + x.dur + 4)) say(y, minutesLeft(m), 'time'); }
    } else if (b.type === 'game') {
      const dur = b.mins * 60;
      const seg = work('game', dur, { label: 'Game', noCues: true, game: true });
      say(seg.t0 + dur / 2, CAMP_TALK.halfTime, 'time');
      for (const m of [10, 5]) say(seg.t0 + dur - m * 60, minutesLeft(m), 'time');
    }
  });
  if (cool === 'static') {
    blockNo = 'cool';
    rest(25, { lead: 'Good work. Walk it off, get some water.', next: COOL_DOWN.list[0][0] });
    say(t - 4, CAMP_TALK.cool, 'line');
    holds(hx(COOL_DOWN.list), COOL_DOWN.rest, { phase: 'cool' });
  }
  const end = t + 1;
  say(t + 0.8, CAMP_TALK.done, 'done');
  snd(t + 0.2, 'bell', { rings: 3 });
  calls.sort((a, b) => a.t - b.t);
  sounds.sort((a, b) => a.t - b.t);
  // pulse checks only when asked for
  if (!opts.pulse) for (const g of segs) delete g.pulse;
  const contacts = segs.reduce((a, g) => a + (g.contacts || 0), 0);
  return { session: s, segs, calls: spaceCalls(calls), sounds, total: end, contacts };
}

function firstEx(s) {
  const b = s.blocks[0];
  if (!b) return null;
  return b.ex || (b.stations && b.stations[0]) || (b.list && b.list[0][0]) || null;
}

// never talk over yourself: a call waits for the one before it (signals and reps keep their exact time)
function spaceCalls(calls) {
  const out = [];
  const firm = new Set(['signal', 'rep', 'go', 'surge', 'stop']);
  for (const c of calls) {
    const prev = out[out.length - 1];
    if (prev && !firm.has(c.kind)) {
      const need = prev.t + Math.max(0.6, prev.text.split(/\s+/).length * 0.32);
      if (c.t < need) c.t = need;
    }
    out.push(c);
  }
  return out.sort((a, b) => a.t - b.t);
}

// which segment is running at time t
export function segAt(plan, t) {
  const segs = plan.segs;
  let lo = 0, hi = segs.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (segs[mid].t0 <= t) lo = mid; else hi = mid - 1; }
  return segs[lo];
}

// ---------- smart weekly load ----------
const DAY = 86400000;
export function dayStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
export function weekStart(d) { const x = dayStart(d); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); return x; } // Monday
const ds = (d) => { const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };

// fight camp: 12 weeks from its start; the bout at the end of week 12
export function campWeek(settings, date = new Date()) {
  const fc = settings.fightCamp || {};
  if (!fc.on || !fc.start) return null;
  const start = dayStart(new Date(fc.start + 'T00:00:00'));
  const days = Math.floor((dayStart(date) - start) / DAY);
  if (days < 0) return { week: 0, daysToFight: 84 - days - 1, before: true };
  const week = Math.floor(days / 7) + 1;
  return { week, daysToFight: 83 - days, block: week <= 4 ? 'learn' : week <= 8 ? 'build' : week <= 11 ? 'sharpen' : week === 12 ? 'fight' : 'after', deload: week === 4 || week === 8 };
}

// the weekly jump budget: your own setting, never above what your age band allows
export function jumpLimit(settings) {
  const own = +settings.jumpBudget || 250, band = ageBand(settings.age);
  return band ? Math.min(own, band.jumps) : own;
}
// jumps in the gym or club programme each week: your own number once you have typed one, else 140 scaled to
// your age band's budget (a 12-year-old's club does far fewer jumps than a senior squad)
export function gymJumps(settings) {
  if (settings.gymJumpsSet) return Math.max(0, +settings.gymJumps || 0);
  const band = ageBand(settings.age);
  return band ? Math.round((140 * band.jumps) / 250 / 5) * 5 : 140;
}
export function weekLoad(progress, settings, date = new Date()) {
  const ws = weekStart(date), we = new Date(ws.getTime() + 7 * DAY);
  const inWeek = (e) => { const d = new Date((e.date || '') + 'T12:00:00'); return d >= ws && d < we; };
  const cond = (progress.conditioning || []).filter(inWeek);
  const extra = (progress.jumps || []).filter(inWeek).reduce((a, e) => a + (e.n || 0), 0);
  const camp = cond.reduce((a, e) => a + (e.contacts || 0), 0);
  // the Gym section counts its own jumps; the typed weekly number covers any other gym or club programme
  const gymDone = (progress.gym || []).filter(inWeek).reduce((a, e) => a + (e.contacts || 0), 0);
  const gym = ((progress.gym || []).length && !settings.gymJumpsSet ? 0 : gymJumps(settings)) + gymDone;
  return { hard: cond.filter((e) => e.load === 'hard').length, cns: cond.filter((e) => e.load === 'cns').length, sessions: cond,
    jumps: { gym, camp, extra, total: gym + camp + extra, limit: jumpLimit(settings) } };
}

// warnings for doing session s on date: [{ level: 'stop' | 'warn' | 'info', text }]
export function checkSession(s, { progress, settings, date = new Date(), contacts = 0 }) {
  if (typeof s === 'string') s = session(s);
  const out = [];
  const heavy = s.load === 'hard' || s.load === 'cns';
  const cw = campWeek(settings, date);
  if (cw && cw.block === 'fight') {
    if (s.load === 'hard') out.push({ level: 'stop', text: 'Fight week: nothing hard. Short, sharp speed work early in the week, then rest.' });
    if (s.load === 'cns' && cw.daysToFight < 5) out.push({ level: 'stop', text: `Fight in ${cw.daysToFight} days: nothing hard in the last 4–5 days. Rest, mobility, light shadowboxing.` });
  }
  const tomorrow = new Date(dayStart(date).getTime() + DAY + 3600000);
  if (heavy && ((settings.schedule || {}).spar || []).includes(tomorrow.getDay())) out.push({ level: 'warn', text: 'Sparring tomorrow: no hard conditioning the day before. Pick Coordination, Recovery or the Soviet Press.' });
  const wl = weekLoad(progress, settings, date);
  const band = ageBand(settings.age), hardMax = band ? band.hardMax : 2, gap = band ? band.cnsGap : 48;
  if (s.load === 'hard' && wl.hard >= hardMax) out.push({ level: 'warn', text: `Already ${wl.hard} hard conditioning session${wl.hard === 1 ? '' : 's'} this week: the limit is ${hardMax}${band && hardMax !== 2 ? ' for your age' : ''}.` });
  if (s.load === 'cns') {
    const now = date.getTime();
    const recent = (progress.conditioning || []).filter((e) => (e.load === 'cns' || e.load === 'hard') && e.time && now - e.time < gap * 3600000 && now >= e.time);
    if (recent.length) {
      const last = recent.reduce((a, e) => (e.time > a.time ? e : a));
      const h = Math.round((now - last.time) / 3600000);
      out.push({ level: 'warn', text: `Not fresh: ${last.title} was ${h} hours ago. Speed work needs you fresh, at least ${gap} hours after a hard or speed session.` });
    }
  }
  if (s.phase === 'build' && cw && (cw.block === 'sharpen' || cw.block === 'fight')) out.push({ level: 'warn', text: 'The GPP circuit belongs to the building blocks. In the Sharpen block use the Pre-competition Circuit.' });
  if (s.phase === 'sharpen' && !(cw && cw.block === 'sharpen')) out.push({ level: 'info', text: 'The Pre-competition Circuit is for the last three weeks before a bout (fight-camp weeks 9–11).' });
  const sched = settings.schedule || {};
  const dow = date.getDay();
  if (heavy && (sched.club || []).includes(dow)) out.push({ level: 'info', text: 'Club night today: conditioning replaces a home session, it doesn’t pile on top of club.' });
  if (contacts > 0) {
    const after = wl.jumps.total + contacts;
    if (after > wl.jumps.limit) out.push({ level: 'warn', text: `Jump budget: this session adds about ${contacts} hard foot contacts, taking the week to ${after} of ${wl.jumps.limit}. Swap jumps for low-impact work or pick another day.` });
    else if (after > wl.jumps.limit * 0.9) out.push({ level: 'info', text: `Jump budget: ${after} of ${wl.jumps.limit} hard foot contacts this week after this session.` });
  }
  return out;
}

// the best sessions for a day, fittest first (used by Today and Programmes)
export function suggestSessions(ctx) {
  const rank = { stop: 3, warn: 2, info: 1 };
  const home = !!(ctx.settings && ctx.settings.campHome), age = ctx.settings && ctx.settings.age;
  return SESSIONS.map((s0) => {
    const s = campSession(s0.id, home, age);
    const w = checkSession(s, { ...ctx, contacts: buildPlanContacts(s) });
    return { s, w, score: w.reduce((a, x) => Math.max(a, rank[x.level] || 0), 0) };
  }).sort((a, b) => a.score - b.score || a.s.n - b.s.n);
}
const contactCache = new Map();
export function buildPlanContacts(s) {
  const key = s.id + (s.home ? ':home' : '') + (s.age ? ':' + s.age.id : '');
  if (!contactCache.has(key)) contactCache.set(key, buildPlan(s, { rnd: () => 0.5 }).contacts);
  return contactCache.get(key);
}

export { ds as dateStr };

// Count time the clock actually spent in segments. A seek, skipped set or
// rest hold does not contribute elapsed time. Replaying a segment cannot
// credit more than its planned jump estimate.
export function campProgress(plan) {
  const durations = new Float64Array(plan.segs.length);
  let index = 0, seconds = 0;
  return {
    advance(from, to) {
      if (!(to > from)) return;
      const end = Math.min(plan.total, to);
      seconds += Math.max(0, end - from);
      if (index >= plan.segs.length || plan.segs[index].t0 > from) index = 0;
      for (; index < plan.segs.length; index++) {
        const seg = plan.segs[index];
        const stop = seg.t0 + seg.dur;
        durations[index] += Math.max(0, Math.min(end, stop) - Math.max(from, seg.t0));
        if (end <= stop) break;
      }
    },
    summary() {
      let contacts = 0, work = 0, complete = true;
      plan.segs.forEach((seg, i) => {
        if (seg.kind !== 'work' && seg.kind !== 'react') return;
        const elapsed = durations[i];
        if (elapsed < seg.dur - 0.05) complete = false;
        if (elapsed >= seg.dur * 0.6) contacts += seg.contacts || 0;
        work += elapsed;
      });
      return { mins: seconds / 60, contacts, complete: !!work && complete, work };
    },
  };
}

// A watch reading can be numerically identical to a 15-second count.
// Units must be explicit. These are input limits, not training advice.
export function pulseBpm(value, unit) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  if (!/^\d{1,3}$/.test(String(value).trim())) return null;
  const n = Number(value);
  if (unit === 'count' && n >= 5 && n <= 60) return 4 * n;
  if (unit === 'bpm' && n >= 20 && n <= 240) return n;
  return null;
}
