// FEET ON THE FLOOR: a top-down model of both feet for the Footwork module. Pure (no DOM), so it is tested.
// Room frame in cm: x to the right, y forward (away from the phone at the start). A heading h of 0 faces +y and
// a positive h turns to the left. Foot poses are the ball of the foot plus the direction the toes point.
// Real stance: feet on "railroad tracks" about 26 cm apart, 44 cm front to back, the lead toe turned in about 20°
// and the rear foot about 45°. Each move says which foot goes first: forwards the lead, backwards the rear,
// sideways the foot nearest the way you're going, so the feet never cross.
import { buildTimeline } from './timer.js';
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
const wordsIn = (s) => s.split(/[\s,]+/).filter(Boolean).length;

// drills: one drill or several (mixed: a new drill every few reps). cfg: rounds, work, rest, tempo, space, southpaw
export function footPlan(drills, cfg = {}, seed = 1) {
  drills = [].concat(drills);
  const rng = makeRng(seed);
  const tempo = cfg.tempo || 1, R = spaceLimit(cfg.space || 3), sw = !!cfg.southpaw;
  const tl = buildTimeline({ rounds: cfg.rounds || 3, work: cfg.work || 120, rest: cfg.rest || 45, prep: cfg.prep ?? 8 });
  const segs = [], calls = [], oppKeys = [], ropes = [];
  for (const w of tl.segs.filter((s) => s.type === 'work')) {
    let drill = drills[Math.floor(rng.next() * drills.length)];
    const circle = (dr) => dr.opp === 'centre';
    const D = Math.min(100, R - 5);
    let st = { x: 0, y: circle(drill) ? -D : 0, h: 0, sw };
    let opp = { x: 0, y: circle(drill) ? 0 : 125 };
    oppKeys.push({ t: w.t0, x: opp.x, y: opp.y, jump: true });
    segs.push({ t0: w.t0, t1: w.t0, st0: st, st1: st, from: feetOf(st), to: feetOf(st), still: true });
    let t = w.t0 + 1.2, rep = 0, inDrill = 0;
    const moveOpp = (x, y, at, dur = 0.6) => { oppKeys.push({ t: at, x: opp.x, y: opp.y }); opp = { x, y }; oppKeys.push({ t: at + dur, x, y }); };
    const runToks = (toks, kind) => {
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
          const n = tok.split('-').length;
          segs.push({ t0, t1: t0 + n * 0.3 / tempo, st0: st, st1: st, from: feetOf(st), to: feetOf(st), still: true, punch: tok, callT: t });
          t = t0 + n * 0.3 / tempo + 0.15 / tempo;
        } else {
          segs.push({ t0, t1: t0 + 0.4 / tempo, st0: st, st1: st, from: feetOf(st), to: feetOf(st), still: true, upper: tok, callT: t });
          t = t0 + 0.45 / tempo;
        }
      }
    };
    while (true) {
      // mixed sessions change drill every 4 reps
      if (drills.length > 1 && inDrill >= 4) {
        const next = drills.filter((x) => x !== drill && circle(x) === circle(drill));
        if (next.length) { drill = next[Math.floor(rng.next() * next.length)]; inDrill = 0; rep = 0; calls.push({ t, text: drill.title, show: drill.title, kind: 'title', drill: drill.id }); t += 1.4; }
      }
      let toks = parseSeq(drill.seq);
      if (drill.alt && rep % 2 === 1) toks = toks.map(flipTok);
      if (sw) toks = toks.map(flipTok);
      // how long this rep takes (roughly), so it fits in the round
      const est = toks.reduce((s, k) => s + (FOOT_MOVES[k] ? FOOT_MOVES[k].dur : 0.45) / tempo + 0.5, 0);
      if (t + est > w.t1 - 1) break;
      if (drill.ctx) ropes.push({ t, ctx: drill.ctx, st });
      runToks(toks, 'rep');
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
          if (t + back.length * 0.9 > w.t1 - 1) break;
          runToks(back, 'reset');
          t += 0.4 / tempo;
          if (!circle(drill)) { const f = rot([0, 125], st.h); moveOpp(st.x + f[0], st.y + f[1], t - 0.4, 0.6); }
        }
      }
    }
  }
  segs.sort((a, b) => a.t0 - b.t0);
  calls.sort((a, b) => a.t - b.t);
  oppKeys.sort((a, b) => a.t - b.t);
  return { drills, tl, segs, calls, oppKeys, ropes, R };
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
  const act = s.punch || s.upper ? (t >= s.t0 && t < s.t1 ? { tok: s.punch || s.upper, u: (t - s.t0) / (s.t1 - s.t0), punch: !!s.punch } : null) : null;
  // the opponent, eased between keyframes
  const K = plan.oppKeys;
  let o = K[0] || { x: 0, y: 125 };
  for (let j = 0; j < K.length; j++) {
    if (K[j].t > t) { const a = K[j - 1]; if (a && !K[j].jump) { const v = ease((t - a.t) / Math.max(1e-6, K[j].t - a.t)); o = { x: lerp(a.x, K[j].x, v), y: lerp(a.y, K[j].y, v) }; } break; }
    o = K[j];
  }
  const sw = (t >= s.t1 ? s.st1 : s.st0).sw;
  return { feet, c, h, sw, opp: o, next, act, seg: s, u };
}

// Every foot move's room-frame displacement, in order (for the space rule in the tests).
export function moveTrail(plan) {
  return plan.segs.filter((s) => !s.still).map((s) => ({ t: s.t0, tok: s.tok, d: sub([s.st1.x, s.st1.y], [s.st0.x, s.st0.y]), at: [s.st1.x, s.st1.y] }));
}
