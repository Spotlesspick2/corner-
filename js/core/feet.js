// FEET ON THE FLOOR: a top-down model of both feet for the Footwork module. Pure (no DOM), so it is tested.
// Room frame in cm: x to the right, y forward (away from the phone at the start). A heading h of 0 faces +y and
// a positive h turns to the left. Foot poses are the ball of the foot plus the direction the toes point.
// Real stance: feet on "railroad tracks" about 26 cm apart, 44 cm front to back, the lead toe turned in about 20°
// and the rear foot about 45°. Each move says which foot goes first: forwards the lead, backwards the rear,
// sideways the foot nearest the way you're going, so the feet never cross.
import { buildTimeline } from './timer.js';
import { mirrorText } from './notation.js';
import { makeRng } from './rng.js';

const PI = Math.PI, DEG = PI / 180;
export const STANCE = { lead: [-13, 22], rear: [13, -22], leadA: -20 * DEG, rearA: -45 * DEG };

const M = (o) => ({ d: [0, 0], dh: 0, dur: 0.42, ...o });
// the left-hand (or straight) version of every move; the right-hand ones are its mirror image
const BASE = {
  'step in': M({ d: [0, 32] }), 'step back': M({ d: [0, -32] }),
  'drag in': M({ d: [0, 42], dur: 0.55, drag: true }), 'drag back': M({ d: [0, -42], dur: 0.55, drag: true }),
  'quick in': M({ d: [0, 15], dur: 0.2 }), 'quick out': M({ d: [0, -15], dur: 0.2 }),
  'bounce in': M({ d: [0, 20], dur: 0.3, both: true }), 'bounce out': M({ d: [0, -20], dur: 0.3, both: true }),
  'switch step': M({ swap: true, dur: 0.3, both: true }),
  'side-step left': M({ d: [-38, 0], dur: 0.45 }),
  'step left': M({ d: [-26, 0], dur: 0.38 }),
  'quick left': M({ d: [-15, 0], dur: 0.2 }),
  'hop left': M({ d: [-18, 0], dur: 0.3, both: true }),
  // turn on the ball of the lead foot; the rear foot swings round it
  'pivot left': M({ dh: 1.1, about: 'lead', dur: 0.5 }),
  'pivot 90': M({ dh: PI / 2, about: 'lead', dur: 0.6 }),
  // rear foot straight back, then the lead foot across, turning to face him: an L on the floor
  'l-step': M({ dur: 0.62, chain: [M({ d: [0, -24], dur: 0.45 }), M({ d: [-34, 0], dh: -0.3, dur: 0.55 })] }),
  // forward and out at 45°, turning in to face him
  'step off left': M({ d: [-28, 22], dh: -0.45, dur: 0.5 }),
  // lead foot outside his lead foot, then pivot on it
  'step around': M({ dur: 0.65, chain: [M({ d: [-24, 14], dur: 0.45 }), M({ dh: -0.6, about: 'lead', dur: 0.55 })] }),
  // round him: every step turns you a little so you keep facing him
  'circle left': M({ dh: -0.32, about: 'opp', dur: 0.45, first: 'left' }),
  'cut left': M({ d: [-24, 22], dur: 0.45 }),
  'roll out left': M({ d: [-30, 4], dh: -0.28, dur: 0.55 }),
};
const mirrorDef = (m) => ({ ...m, d: [-m.d[0], m.d[1]], dh: -m.dh, first: m.first === 'left' ? 'right' : m.first === 'right' ? 'left' : m.first, chain: m.chain && m.chain.map(mirrorDef) });
export const FOOT_MOVES = { ...BASE };
for (const [k, v] of Object.entries(BASE)) { const f = flipTok(k); if (f !== k) FOOT_MOVES[f] = mirrorDef(v); }
// no step: the hands, the head or a feint
export const UPPER = ['slip left', 'slip right', 'roll', 'pull', 'catch', 'block', 'shell', 'parry', 'feint 1', 'feint 2', 'feint 3', 'stomp feint', 'shoulder feint'];
export const HE_MOVES = { 'he goes left': -45, 'he goes right': 45 };
const PUNCHES = /^[1-6]b?(-[1-6]b?)*$/;
const NUMW = ['', 'one', 'two', 'three', 'four', 'five', 'six'];

export function tokKind(tok) {
  if (FOOT_MOVES[tok]) return 'move';
  if (PUNCHES.test(tok)) return 'punch';
  if (UPPER.includes(tok)) return 'upper';
  if (tok in HE_MOVES) return 'he';
  return null;
}
export const parseSeq = (seq) => seq.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

// left <-> right, for the mirrored rep and for southpaws
export function flipTok(tok) {
  if (tok === 'l-step') return 'l-step right';
  if (tok === 'l-step right') return 'l-step';
  if (tok === 'step around') return 'step around right';
  if (tok === 'step around right') return 'step around';
  if (tok === 'pivot 90') return 'pivot 90 right';
  if (tok === 'pivot 90 right') return 'pivot 90';
  return tok.replace(/\b(left|right)\b/g, (m) => (m === 'left' ? 'right' : 'left'));
}

// Mirror the instructional copy separately from the physical sequence. Only
// directional language changes (e.g. the verb in "the spot you've left" stays).
export function footLesson(d, southpaw) {
  if (!southpaw) return d;
  const mirror = text => mirrorText(text).replace(/an orthodox boxer|a southpaw/g,
    match => match === 'a southpaw' ? 'an orthodox boxer' : 'a southpaw boxer');
  const directional = ['fw-circle-r', 'fw-circle-l', 'fw-pivot-r', 'fw-3-pivot-3',
    'fw-hit-turn', 'fw-outside-foot', 'fw-ladder-box'];
  const title = mirror(d.title);
  if (!directional.includes(d.id)) return { ...d, title };
  return { ...d, title, key: d.key.map(mirror), mistake: mirror(d.mistake), cue: mirror(d.cue), why: mirror(d.why) };
}

// how the coach says it, and how the screen shows it
export function sayTok(tok) {
  if (PUNCHES.test(tok)) return tok.split('-').map((p) => NUMW[+p[0]] + (p.endsWith('b') ? ' body' : '')).join(', ');
  if (tok === 'switch step') return 'switch';
  if (tok === 'pivot 90') return 'pivot ninety';
  if (tok === 'pivot 90 right') return 'pivot ninety right';
  return tok;
}
export const showTok = (tok) => (PUNCHES.test(tok) ? tok : tok.toUpperCase());

// ---------- geometry ----------
export const rot = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

// both feet for a stance state { x, y, h, sw }: { L, R } each { p: [x, y], a }
export function feetOf(st) {
  const c = [st.x, st.y];
  const m = st.sw ? -1 : 1;
  const lead = { p: add(c, rot([STANCE.lead[0] * m, STANCE.lead[1]], st.h)), a: st.h + STANCE.leadA * m };
  const rear = { p: add(c, rot([STANCE.rear[0] * m, STANCE.rear[1]], st.h)), a: st.h + STANCE.rearA * m };
  return st.sw ? { L: rear, R: lead } : { L: lead, R: rear };
}
const leadKey = (st) => (st.sw ? 'R' : 'L');

// One move from a state: the end state plus everything needed to draw it in between.
export function moveSeg(st, tok, opp, mv = FOOT_MOVES[tok]) {
  const from = feetOf(st);
  if (mv.swap) {
    const end = { ...st, sw: !st.sw };
    return { tok, st0: st, st1: end, from, to: feetOf(end), swap: true, win: { L: [0, 1], R: [0, 1] }, dh: 0, dRoom: [0, 0] };
  }
  const dRoom = rot(mv.d, st.h);
  let P;
  if (mv.about === 'lead') { const f = from[leadKey(st)]; P = f.p; }
  else if (mv.about === 'opp') P = [opp.x, opp.y];
  else P = add([st.x, st.y], dRoom);
  const c1 = add(P, rot(sub(add([st.x, st.y], dRoom), P), mv.dh));
  const end = { x: c1[0], y: c1[1], h: st.h + mv.dh, sw: st.sw };
  // which foot goes first
  let first = mv.first;
  if (!first && !mv.both && !mv.about) {
    const [dx, dy] = mv.d;
    first = Math.abs(dy) >= Math.abs(dx) ? (dy > 0 ? 'lead' : 'rear') : (dx < 0 ? 'left' : 'right');
  }
  const key = first === 'lead' ? leadKey(st) : first === 'rear' ? (st.sw ? 'L' : 'R') : first === 'left' ? 'L' : first === 'right' ? 'R' : null;
  const a = mv.drag ? [0, 0.42] : [0, 0.58], b = mv.drag ? [0.28, 1] : [0.32, 1];
  const win = !key || mv.about === 'lead' ? { L: [0, 1], R: [0, 1] } : key === 'L' ? { L: a, R: b } : { L: b, R: a };
  return { tok, st0: st, st1: end, from, to: feetOf(end), P, dh: mv.dh, dRoom, win };
}

// feet part-way through a move (u = 0..1 over the move)
export function feetIn(seg, u) {
  const out = {};
  for (const k of ['L', 'R']) {
    const w = seg.win[k];
    const v = ease((u - w[0]) / (w[1] - w[0]));
    const f = seg.from[k];
    if (seg.swap) {
      const t = seg.to[k];
      out[k] = { p: [lerp(f.p[0], t.p[0], v), lerp(f.p[1], t.p[1], v)], a: lerp(f.a, t.a, v), lift: Math.sin(PI * v) };
      continue;
    }
    const moved = add(f.p, [seg.dRoom[0] * v, seg.dRoom[1] * v]);
    const p = add(seg.P, rot(sub(moved, seg.P), seg.dh * v));
    out[k] = { p, a: f.a + seg.dh * v, lift: Math.sin(PI * v) * (Math.hypot(...sub(seg.to[k].p, f.p)) > 3 ? 1 : 0) };
  }
  return out;
}

// ---------- the session plan ----------
export function spaceLimit(space = 3) { return Math.max(60, space * 50 - 55); }
// Reserve 19 cm for the drawn sole. A foot follows a translated arc around P.
// Test the end positions and bound intermediate curvature by the maximum
// distance of that arc from its chord (linear translation adds no curvature).
function insideFloor(seg, limit) {
  if (seg.still) return true;
  for (const k of ['L', 'R']) {
    const a = seg.from[k].p, b = seg.to[k].p;
    const extent = Math.max(Math.abs(a[0]), Math.abs(a[1]), Math.abs(b[0]), Math.abs(b[1]));
    if (extent > limit) return false;
    if (!seg.dh) continue;
    // For r(v) = rotation(dh*v) * (a-P + v*d), the maximum deviation
    // from a straight chord on a unit interval is bounded by max |r''| / 8.
    const angle = Math.abs(seg.dh);
    const radius = Math.max(Math.hypot(...sub(a, seg.P)), Math.hypot(...sub(b, seg.P)));
    const margin = (angle * angle * radius + 2 * angle * Math.hypot(...seg.dRoom)) / 8;
    if (extent + margin > limit) return false;
  }
  return true;
}

const wordsIn = (s) => s.split(/[\s,]+/).filter(Boolean).length;

// drills: one drill or several (mixed: a new drill every few reps). cfg: rounds, work, rest, tempo, space, southpaw
export function footPlan(drills, cfg = {}, seed = 1) {
  drills = [].concat(drills);
  const rng = makeRng(seed);
  const space = [2.5, 3, 4, 5].includes(cfg.space) ? cfg.space : cfg.space == null ? 3 : 2.5;
  const tempo = [0.8, 1, 1.25].includes(cfg.tempo) ? cfg.tempo : 1;
  const R = spaceLimit(space), sw = !!cfg.southpaw;
  const tl = buildTimeline({
    rounds: Number.isInteger(cfg.rounds) && cfg.rounds > 0 && cfg.rounds <= 6 ? cfg.rounds : 3,
    work: cfg.work > 0 && cfg.work <= 180 ? Number(cfg.work) : 120,
    rest: cfg.rest >= 0 && cfg.rest <= 120 ? Number(cfg.rest) : 45,
    prep: cfg.prep >= 0 && cfg.prep <= 60 ? Number(cfg.prep) : 8,
  });
  const segs = [], calls = [], oppKeys = [], ropes = [], reps = [];
  const limit = space * 50 - 19;
  for (const w of tl.segs.filter((s) => s.type === 'work')) {
    let drill = drills[Math.floor(rng.next() * drills.length)];
    const circle = (dr) => dr.opp === 'centre';
    // Circling may include a full step away before the next turn.
    const stepOut = drills.some(d => circle(d) && parseSeq(d.seq).includes('step back'));
    const D = Math.min(100, R - 5, limit - 28 - (stepOut ? 32 : 0));
    let st = { x: 0, y: circle(drill) ? -D : 0, h: 0, sw };
    let opp = { x: 0, y: circle(drill) ? 0 : 125 };
    oppKeys.push({ t: w.t0, x: opp.x, y: opp.y, jump: true });
    segs.push({ t0: w.t0, t1: w.t0, st0: st, st1: st, from: feetOf(st), to: feetOf(st), still: true });
    let t = w.t0 + 1.2, rep = 0, inDrill = 0;
    const moveOpp = (x, y, at, dur = 0.6) => { oppKeys.push({ t: at, x: opp.x, y: opp.y }); opp = { x, y }; oppKeys.push({ t: at + dur, x, y }); };
    const home = st, target = opp;
    const centre = () => {
      // Let the boxer return at walking pace. Never demonstrate a jump across the floor.
      calls.push({ t, text: 'Back to the middle.', show: 'RESET · RETURN TO START', duration: 5, kind: 'reset', drill: drill.id });
      t += 5;
      st = home;
      opp = target;
      oppKeys.push({ t, ...opp, jump: true });
      segs.push({ t0: t, t1: t, st0: st, st1: st, from: feetOf(st), to: feetOf(st), still: true });
    };
    const runToks = toks => {
      const start = t, before = st, other = opp;
      const ns = segs.length, nc = calls.length, no = oppKeys.length;
      for (const tok of toks) {
        const k = tokKind(tok);
        const lag = (0.2 + 0.2 * wordsIn(sayTok(tok))) / Math.min(1.25, tempo);
        calls.push({ t, text: sayTok(tok), show: showTok(tok), tok, kind: k, drill: drill.id });
        const t0 = t + lag;
        if (k === 'move') {
          const mv = FOOT_MOVES[tok], dur = mv.dur / tempo;
          let ta = t0;
          for (const part of mv.chain || [mv]) {
            const pd = mv.chain ? part.dur * dur : dur;
            const sg = moveSeg(st, tok, opp, part);
            segs.push({ ...sg, t0: ta, t1: ta + pd, callT: t });
            st = sg.st1; ta += pd;
          }
          t = t0 + dur + 0.12 / tempo;
        } else if (k === 'he') {
          const side = rot([HE_MOVES[tok], 0], st.h);
          moveOpp(opp.x + side[0], opp.y + side[1], t0 - 0.15, 0.5);
          t = t0 + 0.15;
        } else if (k === 'punch') {
          // In the two moving-jab drills, the previous step and the jab
          // are one movement. Let both cues sound before starting the step.
          const step = segs.at(-1);
          if (drill.jabOn && tok === '1' && !step.still && segs.length > ns) {
            const duration = step.t1 - step.t0;
            const landing = drill.jabOn === 'first' ? 0.58 : 1;
            step.t0 = t0;
            step.t1 = t0 + duration;
            const contact = t0 + landing * duration, beat = 0.3 / tempo;
            step.punch = tok;
            step.startHand = contact - beat * 0.42;
            step.endHand = step.startHand + beat;
            calls.at(-1).hold = contact;
            t = Math.max(step.t1, step.endHand) + 0.15 / tempo;
            continue;
          }
          const n = tok.split('-').length;
          segs.push({ t0, t1: t0 + n * 0.3 / tempo, st0: st, st1: st, from: feetOf(st), to: feetOf(st), still: true, punch: tok, callT: t });
          t = t0 + n * 0.3 / tempo + 0.15 / tempo;
        } else {
          segs.push({ t0, t1: t0 + 0.4 / tempo, st0: st, st1: st, from: feetOf(st), to: feetOf(st), still: true, upper: tok, callT: t });
          t = t0 + 0.45 / tempo;
        }
      }
      // Test the actual time of the entire sequence, including speech, foot
      // transitions and multi-punch combinations. Commit it as one unit.
      let failure = t > w.t1 - 0.5 ? 'time' : null;
      for (let i = ns; !failure && i < segs.length; i++) if (!insideFloor(segs[i], limit)) failure = 'space';
      if (failure) {
        segs.length = ns; calls.length = nc; oppKeys.length = no;
        st = before; opp = other; t = start;
      }
      return failure;
    };
    while (true) {
      const callStart = calls.length;
      // mixed sessions change drill every 4 reps
      if (drills.length > 1 && inDrill >= 4) {
        const next = drills.filter((x) => x !== drill && circle(x) === circle(drill));
        if (next.length) { drill = next[Math.floor(rng.next() * next.length)]; inDrill = 0; rep = 0; calls.push({ t, text: footLesson(drill, sw).title, show: footLesson(drill, sw).title, kind: 'title', drill: drill.id }); t += 1.4; }
      }
      let toks = parseSeq(drill.seq);
      if (drill.alt && rep % 2 === 1) toks = toks.map(flipTok);
      if (sw) toks = toks.map(flipTok);
      const context = { t, ctx: drill.ctx, st };
      const failure = runToks(toks);
      if (failure) {
        if (failure === 'time' || st === home || t + 5 >= w.t1) {
          calls.length = callStart; // drop any title for a rep we cannot start
          break;
        }
        centre();
        continue;
      }
      if (drill.ctx) ropes.push(context);
      reps.push({ id: drill.id, end: t, round: w.round });
      rep++; inDrill++;
      t += 0.55 / tempo;
      if (!circle(drill)) {
        // he turns to face you square again
        const f = rot([0, 125], st.h);
        moveOpp(st.x + f[0], st.y + f[1], t - 0.5, 0.7);
      }
      // too far from the middle, or turned right round: back to the middle
      const far = Math.hypot(st.x, st.y) > (circle(drill) ? D + 20 : R);
      const turned = !circle(drill) && Math.abs(st.h) > 1.75;
      if (far || turned) {
        const back = [];
        if (!circle(drill)) {
          const v = rot([-st.x, -st.y], -st.h);
          if (Math.abs(v[1]) > 22) back.push(v[1] > 0 ? 'step in' : 'step back');
          if (Math.abs(v[1]) > 60) back.push(back[0]);
          if (Math.abs(v[0]) > 22) back.push(v[0] > 0 ? 'side-step right' : 'side-step left');
          if (Math.abs(v[0]) > 64) back.push(back[back.length - 1]);
          if (turned) back.unshift(st.h > 0 ? 'pivot right' : 'pivot left');
        } else {
          back.push(Math.hypot(st.x, st.y) > D ? 'step in' : 'step back');
        }
        if (back.length) {
          calls.push({ t, text: 'Back to the middle.', show: 'BACK TO THE MIDDLE', kind: 'reset', drill: drill.id });
          t += 1.1;
          const failure = runToks(back);
          if (failure) {
            calls.pop();
            t -= 1.1;
            if (failure === 'time' || t + 5 >= w.t1) break;
            centre();
            continue;
          }
          t += 0.4 / tempo;
          if (!circle(drill)) { const f = rot([0, 125], st.h); moveOpp(st.x + f[0], st.y + f[1], t - 0.4, 0.6); }
        }
      }
    }
  }
  segs.sort((a, b) => a.t0 - b.t0);
  calls.sort((a, b) => a.t - b.t);
  oppKeys.sort((a, b) => a.t - b.t);
  return { drills, tl, segs, calls, oppKeys, ropes, reps, R };
}

// A mixed session contributes its minutes and rounds once. Only drills
// with a complete scheduled repetition receive a practice checkmark.
export function footSummary(plan, elapsed) {
  const t = Math.min(elapsed, plan.tl.total);
  const ids = [...new Set(plan.reps.filter(rep => rep.end <= t).map(rep => 'feet:' + rep.id))];
  const rounds = plan.tl.segs.filter(seg => seg.type === 'work' && seg.t1 <= t).length;
  if (!ids.length || t < 60) return null;
  return { ids, rounds, mins: t / 60 };
}

// Find the last key at or before t, including coincident keys.
export function keyAt(keys, t) {
  let lo = 0, hi = keys.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (keys[m].t <= t) lo = m + 1;
    else hi = m;
  }
  return lo - 1;
}

// Where everything is at time t: feet, body centre and heading, the opponent, and the next move to show.
export function poseAt(plan, t) {
  const S = plan.segs;
  let lo = 0, hi = S.length - 1, i = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (S[m].t0 <= t) { i = m; lo = m + 1; } else hi = m - 1; }
  if (i < 0) i = 0;
  const s = S[i];
  let feet, h, u = 1;
  if (s.still || t >= s.t1) { feet = t >= s.t1 ? s.to : s.from; h = (t >= s.t1 ? s.st1 : s.st0).h; u = t >= s.t1 ? 1 : 0; if (s.still) feet = s.to; }
  else { u = (t - s.t0) / (s.t1 - s.t0); feet = feetIn(s, u); h = s.st0.h + (s.dh || 0) * ease(u); }
  const c = [(feet.L.p[0] + feet.R.p[0]) / 2, (feet.L.p[1] + feet.R.p[1]) / 2];
  // the next foot move that has been called but not finished
  let next = null;
  for (let j = i; j < S.length && j < i + 4; j++) {
    const x = S[j];
    if (!x.still && x.callT <= t && t < x.t1) { next = x; break; }
  }
  // punches and upper-body work happening now
  const handStart = s.startHand ?? s.t0, handEnd = s.endHand ?? s.t1;
  const act = (s.punch || s.upper) && t >= handStart && t < handEnd
    ? { tok: s.punch || s.upper, u: (t - handStart) / (handEnd - handStart), punch: !!s.punch } : null;
  // the opponent, eased between keyframes
  const K = plan.oppKeys;
  const j = keyAt(K, t);
  const a = K[j], b = K[j + 1];
  let o = a || K[0] || { x: 0, y: 125 };
  if (a && b && !b.jump) {
    const v = ease((t - a.t) / Math.max(1e-6, b.t - a.t));
    o = { x: lerp(a.x, b.x, v), y: lerp(a.y, b.y, v) };
  }
  const sw = (t >= s.t1 ? s.st1 : s.st0).sw;
  return { feet, c, h, sw, opp: o, next, act, seg: s, u };
}

// Every foot move's room-frame displacement, in order (for the space rule in the tests).
export function moveTrail(plan) {
  return plan.segs.filter((s) => !s.still).map((s) => ({ t: s.t0, tok: s.tok, d: sub([s.st1.x, s.st1.y], [s.st0.x, s.st0.y]), at: [s.st1.x, s.st1.y] }));
}

// Overhead demonstration in the boxer's own frame. Keep head and gloves
// continuous at both ends of each action and mirror after a stance switch.
export function upperPose(sw, action) {
  const m = sw ? -1 : 1;
  const lead = [-9 * m, 18], rear = [10 * m, 12], head = [0, 2];
  const pose = { head, lead, rear, shoulders: -0.5 * m };
  if (!action || action.u <= 0 || action.u >= 1) return pose;
  const { tok, u } = action;
  if (action.punch) {
    const punches = tok.split('-'), beat = u * punches.length;
    const i = Math.floor(beat), f = beat - i;
    const n = Number(punches[i][0]), front = n % 2 === 1;
    const hand = front ? lead : rear, side = front ? -m : m;
    // Quick delivery followed by a slightly longer return. Angles and hand
    // paths are illustrative, not a measurement of the person training.
    const turn = f < 0.4 ? ease(f / 0.4) : ease((1 - f) / 0.6);
    const reach = f < 0.42 ? ease((f - 0.05) / 0.37) : ease((1 - f) / 0.58);
    pose.shoulders += side * (n === 1 ? 0.22 : n === 2 ? 0.92 : 0.55) * turn;
    if (n <= 2) {
      hand[0] *= 1 - 0.68 * reach;
      hand[1] = lerp(hand[1], 64, reach);
    } else if (n <= 4) {
      // The hook arcs outside the guard before it turns across the line.
      const arc = f < 0.42 ? Math.sin(Math.PI * reach) : 0;
      hand[0] = lerp(hand[0], -2 * side, reach) + 15 * side * arc;
      hand[1] = lerp(hand[1], 41, reach) + 5 * arc;
    } else {
      hand[0] *= 1 - 0.7 * reach;
      hand[1] = lerp(hand[1], 33, reach);
    }
  } else {
    const v = Math.sin(Math.PI * u) ** 2;
    if (tok === 'slip left' || tok === 'slip right') head[0] = (tok === 'slip left' ? -12 : 12) * v;
    else if (tok === 'pull') head[1] -= 14 * v;
    else if (tok === 'roll') {
      head[0] = -14 * m * Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u);
      head[1] -= 8 * v;
    } else if (tok === 'catch' || tok === 'parry') {
      rear[0] -= (tok === 'catch' ? 7 : 11) * m * v;
      rear[1] += 7 * v;
    } else if (tok === 'block' || tok === 'shell') {
      lead[1] -= 7 * v;
      rear[1] -= 3 * v;
      pose.shoulders -= (tok === 'shell' ? 0.3 : 0.08) * m * v;
    } else if (tok === 'shoulder feint') pose.shoulders -= 0.24 * m * v;
    else if (tok.startsWith('feint ')) (tok === 'feint 2' ? rear : lead)[1] += 12 * v;
    // Move the guard with the head on slips, rolls and pulls.
    for (const hand of [lead, rear]) {
      hand[0] += head[0];
      hand[1] += head[1] - 2;
    }
  }
  return pose;
}
