// THE FIGHT BRAIN: runs a sparring round between me and a bot in a virtual ring.
// A state machine weighted by the bot's style, his tier and the round's game plan. Each decision
// schedules real animation on both fighters (the same punches, defences and footwork as the pads),
// keeps both inside the ring, and keeps score.
//  - Ranges: inside (~100 cm between us), mid (~140), outside (~180). Every punch is thrown from its real
//    range: if he is further away, the puncher steps in with it.
//  - He moves (in, out, circles, cuts the ring off, walks me to the ropes), feints, attacks with his style's
//    combinations, defends my punches his way and counters them, and clinches if that's his style.
//  - His known mistakes show at their moment (more often at the lower tiers) and the corner calls the counter.
//  - Automatic mode: it also throws my punches on a schedule and defends for me (a few of his get through).
//  - Camera tracking (ghost): my real body is the boxer; he reacts to my real punches (onMyPunch) and the
//    tracker decides whether his punches land. My feet still follow the ring (the corner calls the moves).
import { fwdOf, leftOf, worldToLocal, jointsAt, mirrorPose, mirrorPartial, createScene } from './choreo.js';
import { guardPose, punchPose, defencePose, feintPose, isHook, isUpper, isBody, RHYTHMS } from './poses.js';
import { v, GLOVE_REACH, bodyShift } from './rig.js';
import { BOTS, BRAINS, tierOf, SPAR_SHOUTS, STYLE_TIPS } from '../../data/bots.js';
import { COUNTERS, EXIT_MOVE } from '../../data/counters.js';
import { handDefence } from '../../data/defence.js';
import { speakCombo, defenceCall } from '../core/notation.js';

export const RING_HALF = 245; // the ropes (same as the 3D ring)
export const LIMIT = RING_HALF - 34; // a fighter's centre stays this far inside the ropes
const REACH = { straight: 116, body: 112, hook: 100, upper: 96 }; // root-to-root distance each punch lands from
export const RANGES = { inside: 100, mid: 140, outside: 180 };

export function reachOf(p) { return isHook(p) ? REACH.hook : isUpper(p) ? REACH.upper : isBody(p) ? REACH.body : REACH.straight; }
// the same punch seen from the other stance (a southpaw's lead hook arrives where an orthodox rear hook would)
export function flipSide(p) { return ({ 1: '2', 2: '1', 3: '4', 4: '3', 5: '6', 6: '5' })[p[0]] + (isBody(p) ? 'b' : ''); }
// where a punch lands on the receiver, from the receiver's own point of view (l = their left)
// What each feint sets up: feint, read the reaction, hit where it opened (coaching and fight breakdowns, see
// docs/animation-research.md). A jab feint brings his guard up and forward (the cross behind it, or under to the
// body); a body feint brings the hands down (upstairs); a rear-shoulder twitch has him bracing for the right (the
// lead hook or the jab); a stamp of the lead foot freezes him (the jab); a head feint in draws his jab (the counter).
export const FEINT_SETS = {
  hand: ['2', '1b-2', '1-2', '2-3', '1-1'],
  level: ['3', '1-2', '2-3', '3-2'],
  shoulder: ['3', '1', '3-2', '1-2'],
  foot: ['1', '1-1', '1-2'],
  head: ['1-2', '2-3', '3-2'],
};
export function zoneOf(punch, southpawThrower = false) {
  const k = punch[0];
  let side = 'c';
  if (k === '3') side = southpawThrower ? 'l' : 'r';
  else if (k === '4') side = southpawThrower ? 'r' : 'l';
  return (isBody(punch) ? 'body-' : 'head-') + side;
}
export const PUNCH_KIND = (p) => (isBody(p) ? 'body' : p[0] === '1' ? 'jab' : p[0] === '2' ? 'right' : p[0] === '3' ? 'lhook' : p[0] === '4' ? 'rhook' : 'upper');
export const KIND_SAY = { jab: 'the jab', right: 'the right hand', lhook: 'the lead hook', rhook: 'the rear hook', upper: 'the uppercut', body: 'body shots' };

const TAU = Math.PI * 2;
const near = (cur, a) => { while (a - cur > Math.PI) a -= TAU; while (a - cur < -Math.PI) a += TAU; return a; };
const faceRot = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const clampPos = (p) => ({ ...p, x: Math.max(-LIMIT, Math.min(LIMIT, p.x)), z: Math.max(-LIMIT, Math.min(LIMIT, p.z)) });
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const emptySide = () => ({ thrown: 0, landed: 0, zones: {}, kinds: {} });
const newStats = () => ({ his: emptySide(), mine: emptySide(), defences: {}, mistakes: {}, punished: {}, ropes: 0, hisRopes: 0, clinches: 0 });

// free space behind a fighter (along the line away from the other one) before the ropes
export function spaceBehind(me, other) {
  let ux = me.x - other.x, uz = me.z - other.z;
  const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
  let s = 999;
  if (ux > 1e-6) s = Math.min(s, (LIMIT - me.x) / ux); else if (ux < -1e-6) s = Math.min(s, (-LIMIT - me.x) / ux);
  if (uz > 1e-6) s = Math.min(s, (LIMIT - me.z) / uz); else if (uz < -1e-6) s = Math.min(s, (-LIMIT - me.z) / uz);
  return Math.max(0, s);
}
const inCorner = (p) => Math.abs(p.x) > LIMIT - 60 && Math.abs(p.z) > LIMIT - 60;
// room to the nearest rope from a point
const roomAt = (p) => Math.min(LIMIT - Math.abs(p.x), LIMIT - Math.abs(p.z));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- punch mix (pro data bank + elite amateur notation) ----------
// Elite amateurs: the lead straight is the most-thrown punch (~33-39% of all punches), ~11-13% go to the body,
// body shots land far more often than head shots (~2 in 3 vs ~2 in 5) and winners land ~30-39% overall
// (Martusciello 2025, doi:10.3390/jfmk10030350; Chen 2026, doi:10.1371/journal.pone.0359509; Dunn 2017,
// doi:10.1371/journal.pone.0188675). Styles shift it: elite jabbers throw 52-65% jabs, a pressure fighter few jabs
// and half his power shots to the body (CompuBox / Boxing Science fight breakdowns, docs/animation-research.md).
export const DEFAULT_MIX = { jab: 0.37, body: 0.12 };
const isJabP = (p) => p[0] === '1';
const share = (c, f) => { const ps = c.split('-'); return ps.filter(f).length / ps.length; };
// how far under (+) or over (-) the target he is, as a fraction of the target (0 until there is enough to judge)
export function mixNeed(st, mix) {
  if (!st || st.n < 6) return { jab: 0, body: 0 };
  return { jab: clamp((mix.jab - st.jab / st.n) / Math.max(0.05, mix.jab), -1, 1.5), body: clamp((mix.body - st.body / st.n) / Math.max(0.05, mix.body), -1, 1.5) };
}
// pick a combination from the list, leaning toward the ones that bring his mix back to his style's target
export function pickByMix(rng, list, mix, st) {
  const n = mixNeed(st, mix);
  const w = list.map((c) => Math.max(0.1, 1 + 5 * n.jab * (share(c, isJabP) - mix.jab) + 5 * n.body * (share(c, isBody) - mix.body)));
  let r = rng.next() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
  return list[list.length - 1];
}
export function tallyMix(st, ps) {
  if (!st) return;
  for (const p of ps) { st.n += 1; if (isJabP(p)) st.jab += 1; if (isBody(p)) st.body += 1; }
}
// reshape it when the list alone can't: a step-in jab in front (the way in), or a level change that takes one power
// shot to the body and leaves the last one upstairs (body, then head)
export function shapeByMix(rng, combo, mix, st, maxCombo) {
  const n = mixNeed(st, mix);
  let ps = combo.split('-');
  // well short of his jabs: a lone range-finding jab or a double jab instead (singles are ~40-50% of attacks)
  if (n.jab > 0.12 && rng.chance(Math.min(0.4, 0.9 * n.jab))) return rng.chance(0.6) || maxCombo < 2 ? '1' : '1-1';
  if (n.jab > 0.08 && !isJabP(ps[0]) && rng.chance(Math.min(0.9, 2 * n.jab))) {
    if (ps.length < maxCombo) ps = ['1', ...ps];
    else ps[0] = '1';
  }
  if (n.body > 0.1 && rng.chance(Math.min(0.85, 1.6 * n.body))) {
    const idx = ps.map((p, i) => (!isBody(p) && /^[2346]$/.test(p) ? i : -1)).filter((i) => i >= 0);
    const pick = idx.length > 1 ? idx.filter((i) => i < ps.length - 1) : idx;
    if (pick.length) { const i = rng.pick(pick); ps[i] = ps[i] + 'b'; }
  }
  return ps.join('-');
}
// a point rotated round a centre by angle a (radians, + = anticlockwise seen from above)
// the turn round the other man (angle, radians) that leaves the most ring behind the mover: a small turn
// off a rope, a big one out of a corner
const bestTurn = (mover, other, r) => {
  let best = null;
  for (const a of [0.55, 0.75, 0.95, 1.2, 1.45, 1.7]) {
    for (const dir of [1, -1]) {
      const p = clampPos(turnAbout(mover, other, dir * a, r));
      const sc = Math.min(160, spaceBehind(p, other)) + Math.min(60, roomAt(p)) - a * 25;
      if (!best || sc > best.sc) best = { a: dir * a, sc };
    }
  }
  return best;
};
const turnAbout = (p, c, a, r = null) => {
  const dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz) || 1, k = r ? r / l : 1;
  const cs = Math.cos(a), sn = Math.sin(a);
  return { x: c.x + (dx * cs + dz * sn) * k, z: c.z + (-dx * sn + dz * cs) * k };
};

export class Fight {
  constructor({ botId, tier, guard = 'high', rng, ghost = false, labelsOff = false, callMistakes = true, scene = null, punches = null }) {
    // the punches he may throw: null = anything (his natural game), else a list like ['1', '2', '3b']
    this.allowed = punches && punches.length ? new Set(punches) : null;
    this.bot = BOTS[botId] || BOTS.hlynenko;
    this.brain = BRAINS[this.bot.id];
    this.tier = tierOf(tier);
    this.rng = rng;
    this.ghost = ghost;
    this.labelsOff = labelsOff;
    this.callMistakes = callMistakes;
    this.southpaw = this.bot.stance === 'southpaw';
    this.myGuard = guard === 'philly' ? 'philly' : 'high';
    this.botG = guardPose(this.bot.guard); // his guard in his own (orthodox) frame
    const base = this.southpaw ? mirrorPose(this.botG) : this.botG;
    const start = Math.max(160, this.brain.range); // the opening bell: centre of the ring, out of range
    this.sc = scene || createScene({ guard: this.myGuard, coachPose: base, coachBase: this.bot.guard, coachRhythm: RHYTHMS[this.brain.rhythm] || RHYTHMS.standard,
      myRhythm: this.myGuard === 'philly' ? RHYTHMS.philly : RHYTHMS.standard, myBounce: 1.9,
      myRoot: { x: 0, z: start / 2, rot: Math.PI }, coachRoot: { x: 0, z: -start / 2, rot: 0 } });
    this.stats = { ...newStats(), rounds: [] };
    this.round = 0;
    this.aggr = 1;
    this.lastShout = -99;
    this.busyUntil = 0;
    this.openUntil = -1;
    this.openMistake = null;
    this.log = [];
    this.roundLog = [];
    this.hisTimes = []; // impact times of his punches (work rate)
    this.lastHis = 0;
    this.roundT0 = 0;
    this.myTimes = []; // and mine (Automatic mode)
    this.myCircle = this.rng.chance(0.5) ? 1 : -1;
    this.autoUntil = -1; // camera mode: when the app's last automatic ring move for me ends
    this.userUntil = -1; // camera mode: you are moving yourself until then (the app keeps its hands off)
  }
  // his style's punch rate this round (punches a minute), and the longest he goes without throwing
  targetRate() { return (this.brain.rate || 20) * (this.tier.rateMul || 1) * clamp(this.aggr, 0.8, 1.35); }
  maxIdle() { return clamp(130 / this.targetRate(), 3, 9); }
  recentRate(t) {
    const win = Math.min(20, Math.max(6, t - this.roundT0));
    const n = this.hisTimes.filter((x) => x > t - win && x <= t + 1).length;
    return (60 * n) / win;
  }
  styleIs(tag) { return this.brain.tags.includes(tag); }
  // how far under (>1) or over (<1) his style's punch rate he is right now
  rk() { return this.rateK ?? 1; }
  // ---------- me (Automatic mode): a boxer of the level you picked, not a punching bag ----------
  // My punch rate is an elite amateur's (~20-26 a minute: Davis 2015, Dunn 2017), scaled by the level like his;
  // the shell fighter throws a little less and counters more. My range: just outside his reach (a boxer's).
  myTarget() { return (this.myGuard === 'philly' ? 18 : 23) * (this.tier.rateMul || 1); }
  myRecent(t) {
    const win = Math.min(20, Math.max(6, t - this.roundT0));
    return (60 * this.myTimes.filter((x) => x > t - win && x <= t + 1).length) / win;
  }
  myRange() { return this.myGuard === 'philly' ? 132 : 150; }
  // the side (+1 = my left) with more ring behind it
  myOpenSide(s) { const A = Fight.along; return roomAt(A(s.me, s.bot, -10, 45)) >= roomAt(A(s.me, s.bot, -10, -45)) ? 1 : -1; }
  // a point on the circle round him (radius r), a step to my left (+1) or right (-1)
  around(p, c, dir, step, r) {
    const q = Fight.along(p, c, 0, step * dir);
    const dx = q.x - c.x, dz = q.z - c.z, l = Math.hypot(dx, dz) || 1;
    return { x: c.x + (dx * r) / l, z: c.z + (dz * r) / l };
  }

  // ---------- rounds ----------
  startRound(n, aggr) {
    this.round = n;
    // his pacing over the rounds: the readers start slower and build (they figure you out first), the pressure man
    // starts fastest and pays for it late (pro output curves, Boxing Science / CompuBox breakdowns)
    const pace = this.styleIs('pressure') && !this.styleIs('volume') ? [1.06, 1, 0.96, 0.95] : this.styleIs('counter') || this.styleIs('outboxer') || this.brain.switchy ? [0.92, 1, 1.06, 1.08] : [1, 1, 1, 1];
    this.aggr = (aggr || 1) * pace[Math.min(pace.length - 1, Math.max(0, n - 1))];
    this.headOff = (this.styleIs('pressure') || this.styleIs('counter') ? 0.55 : 0.2) * (0.4 + 0.6 * (this.tier.ringIQ ?? 0.5));
    // later rounds: less bounce, hands a little lower (more so at the lower levels)
    this.sc.coach.fatigue = Math.min(1, (n - 1) * 0.3 * (1.3 - (this.tier.ringIQ ?? 0.5)));
    this.roundT0 = this.busyUntil || 0;
    this.lastHis = this.roundT0;
    this.roundLog = [];
    this.log.push(this.roundLog);
    this.hisMix = { n: 0, jab: 0, body: 0 };
    this.myMix = { n: 0, jab: 0, body: 0 };
    this.rs = newStats();
    this.stats.rounds.push(this.rs);
  }
  // both sides' tallies go into the round and the session
  count(fn) { fn(this.rs || (this.rs = newStats())); fn(this.stats); }

  // ---------- where are we ----------
  state() {
    const me = this.sc.me.lastRoot(), bot = this.sc.coach.lastRoot();
    const dist = Math.hypot(me.x - bot.x, me.z - bot.z);
    const behind = spaceBehind(me, bot), hisBehind = spaceBehind(bot, me);
    return { me, bot, dist, behind, hisBehind, myRopes: behind < 46, myCorner: behind < 60 && inCorner(me), hisRopes: hisBehind < 46,
      range: dist < 118 ? 'inside' : dist < 160 ? 'mid' : 'outside' };
  }

  // ---------- the brain: one decision ----------
  // Schedules the next action at time t and returns when the following decision is due.
  decide(t) {
    t = Math.max(t, this.busyUntil);
    const B = this.brain, T = this.tier, s = this.state();
    if (s.myRopes) this.count((x) => { x.ropes += 1; });
    if (s.hisRopes) this.count((x) => { x.hisRopes += 1; });
    const press = this.styleIs('pressure');
    // work rate: real fighters keep throwing (elite amateurs ~20 punches a minute, pressure men more).
    // Below his style's rate he looks for the attack more; above it, less.
    const rateK = this.rateK = clamp(this.targetRate() / Math.max(4, this.recentRate(t)), 0.3, 2.6);
    const myK = this.myKv = clamp(this.myTarget() / Math.max(4, this.myRecent(t)), 0.3, 2.6);
    const iq = T.ringIQ ?? 0.5;
    const ropesHabit = this.brain.mistakes.some((m) => m.trigger === 'ropes');
    let end;
    const idle = t - this.lastHis > this.maxIdle();
    if (s.hisRopes && (idle || (!(ropesHabit && this.rng.chance(T.mistake)) && this.rng.chance(0.45 + 0.55 * T.ringIQ)))) {
      // he never stays on the ropes: off them at an angle, straight away
      end = this.hisOffRopes(t, s);
    } else if (s.myRopes && !this.ghost && (s.myCorner || this.rng.chance(0.3 + 0.6 * iq))) {
      // off the ropes at an angle (the better you are, the sooner)
      this.shout(t, s.myCorner ? SPAR_SHOUTS.corner : SPAR_SHOUTS.ropes, 2);
      end = this.myPivotOut(t, s);
    } else if (this.ghost && (s.myRopes || s.behind < 70) && t > this.autoUntil + 0.5 && t > this.userUntil) {
      // camera tracking: you can't walk round a ring in your room, so the app does the ring craft for you (sideways
      // off the ropes and out of corners, never a step back: that one is yours). Your own pivot cancels it.
      this.shout(t, s.myCorner ? SPAR_SHOUTS.corner : SPAR_SHOUTS.ropes, 2);
      end = Math.max(t + 0.3, this.myAutoRing(t, s) - 0.25);
    } else if (t - this.lastHis > this.maxIdle() && !s.hisRopes) {
      // too long without a punch: he lets one go (a feint first, sometimes)
      end = this.hisAttackChoice(t, s, true);
    } else {
      if (s.myRopes && this.ghost) this.shout(t, s.myCorner ? SPAR_SHOUTS.corner : SPAR_SHOUTS.ropes, 2);
      const w = {
        attack: B.lead * this.aggr * rateK * (s.myRopes ? (press ? 2.6 : 1.5) : 1) * (s.range === 'outside' && !press ? 0.75 : 1),
        mine: (1 - B.lead) * (s.hisRopes ? 1.7 : 1) * (this.ghost ? 0.25 : 1.3 * myK),
        myMove: this.ghost ? (t > this.userUntil && t > this.autoUntil + 1.5 ? 0.35 : 0) : s.dist < this.myRange() - 28 ? 0.9 + 0.9 * iq : s.behind < 95 ? 0.8 : 0.2 + 0.3 * iq,
        move: 0.5 + Math.min(1.2, Math.abs(s.dist - B.range) / 45) * (press && s.dist > B.range ? 1.6 : 1),
        feint: T.feint * (B.feintMul || 1) * (0.7 + 0.8 * iq),
        // the switch-hitter changes stance to change every angle on you (at distance, never in the pocket)
        switch: B.switchy && iq >= 0.5 && s.dist > 135 && !s.hisRopes && t - (this.lastSwitch ?? -99) > 12 ? 0.22 * B.switchy * iq : 0,
        clinch: B.clinch && s.dist < 118 ? 1.4 : 0,
        ropes: s.hisRopes && this.mistake('ropes') ? 1.2 : 0,
      };
      const kind = this.pickW(w);
      if (kind === 'attack') end = this.hisAttackChoice(t, s);
      else if (kind === 'mine') end = this.myAttackChoice(t, s);
      else if (kind === 'myMove') end = this.myFootwork(t, s);
      else if (kind === 'feint') end = this.hisFeint(t, s);
      else if (kind === 'switch') end = this.hisSwitch(t, s);
      else if (kind === 'clinch') end = this.clinch(t, s);
      else if (kind === 'ropes') end = this.punishRopes(t, s);
      else end = this.hisMove(t, s);
    }
    this.cornerTalk(t, this.state());
    const gap = this.rng.range(T.gap[0], T.gap[1]) / ((B.tempo || 1) * Math.max(0.7, this.aggr));
    // the Philly-shell man: slow, slow, then a sudden burst
    const k = B.bursts && this.rng.chance(0.25) ? 0.25 : 0.55;
    this.busyUntil = end;
    // between actions his feet never stop: small steps that keep his range and his angle
    const next = end + gap * k;
    if (next - end > 0.42) {
      this.rhythm(end + 0.04, next);
      if (!this.ghost) this.myRhythm(end + 0.1, next);
    }
    return next;
  }
  // footwork between the actions, in his style. Real boxers are never still: they bounce or step the whole
  // round (elite: ~50-60 vertical hip movements a minute, ~1.4-1.6 actions a second all told).
  rhythm(t0, t1) {
    const B = this.brain, A = Fight.along, foot = this.tier.foot || 1;
    const press = this.styleIs('pressure'), out = this.styleIs('outboxer'), counter = this.styleIs('counter');
    // the volume man's pendulum step: in and out on the edge of range, never still (the high-guard jabbers' rhythm)
    const pend = this.styleIs('volume');
    let t = t0, n = 0;
    // the measuring lead hand: the jabbers paw, touch and blind with it between punches, half out, no shoulder turn
    if ((B.mix?.jab ?? 0) >= 0.38 && t1 - t0 > 0.8 && this.state().dist > 132 && this.rng.chance(0.3 + (out ? 0.2 : 0) + (B.mix.jab - 0.38))) {
      const g = this.botG, reach = this.rng.range(16, 26);
      const paw = { lh: [g.lh[0] * 0.4, g.lh[1] + 1, Math.min(66, Math.max(g.lh[2] + reach, 48))], lElb: 0, lRoll: (g.lRoll || 0) + 0.25 };
      const tp = t0 + this.rng.range(0.05, Math.max(0.06, t1 - t0 - 0.75));
      this.sc.coach.add({ t0: tp, rise: 0.17, hold: this.rng.range(0.1, 0.28), fall: 0.22, pose: this.frame(paw), ease: 'smooth', tag: 'paw' });
      this.roundLog.push('paw');
    }
    while (t1 - t > 0.36 && n < 2) {
      const s = this.state();
      const off = s.dist - B.range;
      let fwd, side;
      if (pend) { this.pendDir = -(this.pendDir || 1); fwd = clamp(off * 0.5, -8, 10) + this.pendDir * this.rng.range(9, 15); side = this.rng.range(-6, 6); }
      else if (press) { fwd = clamp(off * 0.6, -4, 18); side = this.rng.range(-12, 12); }
      else if (out) { fwd = clamp(off * 0.45, -16, 10); side = this.circleDir() * this.rng.range(8, 18); }
      else if (counter) { fwd = clamp(off * 0.35, -9, 9) + (this.rng.chance(0.5) ? 7 : -7); side = this.rng.range(-7, 7); }
      else { fwd = clamp(off * 0.45, -12, 14) + this.rng.range(-5, 5); side = this.rng.range(-12, 12); }
      // never a step toward the ropes, never into a clinch
      if (fwd < 0 && s.hisBehind + fwd < 80) fwd = Math.max(0, fwd + 10);
      if (s.dist - fwd < 92) fwd = Math.min(fwd, s.dist - 92);
      let to = A(s.bot, s.me, fwd, side);
      if (roomAt(to) < 45) to = A(s.bot, s.me, Math.max(0, fwd), -side);
      const dur = this.rng.range(0.24, 0.3) * foot;
      this.place(t, to, null, dur, 0, true);
      // the head moves with the feet: the pressure man bobs, the counter-puncher rocks, everyone dips now and then
      const lr = side >= 0 ? 1 : -1;
      if (press && this.rng.chance(0.6)) {
        this.sc.coach.add({ t0: t, rise: 0.16, hold: 0.04, fall: 0.2, add: this.frame(bodyShift(9 * lr, -8, 3)), ease: 'smooth', tag: 'rhythm' });
      } else if (counter && this.rng.chance(0.5)) {
        const back = fwd < 0 ? 1 : -1;
        this.sc.coach.add({ t0: t, rise: 0.18, hold: 0.06, fall: 0.22, add: this.frame({ ...bodyShift(-2, -2, 6 * -back), yaw: 0.06 - 0.032 }), ease: 'smooth', tag: 'rhythm' });
      } else if (this.rng.chance(0.25)) {
        this.sc.coach.add({ t0: t, rise: 0.15, hold: 0.03, fall: 0.18, add: this.frame(bodyShift(3 * lr, -5, 2)), ease: 'smooth', tag: 'rhythm' });
      }
      t += dur + this.rng.range(0.06, 0.22);
      n++;
    }
  }
  // the way he circles (his habit, else away from the ropes)
  circleDir() {
    const B = this.brain;
    const l = B.move.circleL || 0, r = B.move.circleR || 0;
    const s = this.state(), A = Fight.along;
    const open = roomAt(A(s.bot, s.me, 0, 40)) >= roomAt(A(s.bot, s.me, 0, -40)) ? 1 : -1;
    if (roomAt(s.bot) < 100) return open; // near the ropes he always turns toward the open ring
    if (Math.abs(l - r) > 0.6) return l > r ? 1 : -1;
    return open;
  }
  // a step back that never ends on the ropes: what he cannot take straight back he takes sideways
  retreat(s, back, side = 0) {
    const A = Fight.along;
    const can = Math.max(0, s.hisBehind - 78);
    const b = Math.min(back, can);
    let sd = side;
    if (b < back * 0.7) {
      const dir = side ? Math.sign(side) : this.circleDir();
      const better = roomAt(A(s.bot, s.me, -b, 40 * dir)) + 15 >= roomAt(A(s.bot, s.me, -b, -40 * dir)) ? dir : -dir;
      sd = better * Math.max(Math.abs(side), 26 + (back - b) * 0.7);
    }
    return A(s.bot, s.me, -b, sd);
  }
  // off the ropes: a touch (jab or feint) to freeze you, then two quick steps that turn the angle so the
  // ropes are behind YOU (the pressure man walks forward through it, the boxer steps out)
  hisOffRopes(t, s) {
    const foot = this.tier.foot || 1;
    this.roundLog.push('off-ropes');
    let tt = t;
    const quiet = t - this.lastHis > this.maxIdle() * 0.8;
    if (quiet || this.rng.chance(0.55)) {
      if ((quiet || this.rng.chance(0.5)) && (!this.allowed || this.allowed.has('1'))) tt = this.hisAttack(t, quiet ? this.rng.pick(['1', '1-2', '1-1']) : '1', { quiet: true }) - 0.12;
      else tt = this.hisFeint(t, s, true) - 0.05;
    }
    const s1 = this.state();
    const press = this.styleIs('pressure');
    // the turn that puts the most ring behind him, the smaller the better (in a corner he has to go further round)
    const r0 = press ? Math.max(100, s1.dist - 15) : Math.max(125, s1.dist + 10);
    const best = bestTurn(s1.bot, s1.me, r0);
    const steps = Math.abs(best.a) > 1.0 ? 3 : 2;
    let end = tt;
    for (let i = 1; i <= steps; i++) {
      const r = s1.dist + (r0 - s1.dist) * (i / steps);
      end = this.place(end - (i > 1 ? 0.02 : 0), turnAbout(s1.bot, s1.me, best.a * (i / steps), r), null, 0.29 * foot, 0, true);
    }
    return end;
  }
  pickW(w) {
    const tot = Object.values(w).reduce((a, b) => a + b, 0);
    let r = this.rng.next() * tot;
    for (const [k, x] of Object.entries(w)) { r -= x; if (r <= 0) return k; }
    return Object.keys(w)[0];
  }
  // the bot's mistake for a trigger, if it shows this time
  mistake(trigger, need = true) {
    const list = this.brain.mistakes.filter((m) => m.trigger === trigger);
    if (!list.length) return null;
    if (need && !this.rng.chance(this.tier.mistake)) return null;
    return this.rng.pick(list);
  }
  noteMistake(m, t, punished) {
    this.count((x) => { x.mistakes[m.id] = (x.mistakes[m.id] || 0) + 1; if (punished) x.punished[m.id] = (x.punished[m.id] || 0) + 1; });
    this.roundLog.push('M:' + m.id);
    if (this.callMistakes) this.shout(t, m.call, 3);
    if (this.ghost) { this.openUntil = t + 1.3; this.openMistake = m; }
  }

  // ---------- corner ----------
  // priority: 3 = his mistake, 2 = ropes/corner, 1 = general. Nothing within 3.5 s of the last shout
  // unless it matters more.
  shout(t, text, pr = 1) {
    if (t - this.lastShout < (pr >= 3 ? 1.2 : pr === 2 ? 2.2 : 4.5) && pr <= (this.lastPr || 0)) return;
    if (t - this.lastShout < 1.0) return;
    this.lastShout = t; this.lastPr = pr;
    this.sc.speech.push({ t, text, kind: 'corner' });
    if (!this.labelsOff && pr >= 2) this.sc.calls.push({ t0: t, t1: t + 1.4, text: text.replace(/!.*$/, '!').toUpperCase(), kind: 'info' });
  }
  cornerTalk(t, s) {
    if (t - this.lastShout < 6) return;
    const S = SPAR_SHOUTS, B = this.brain;
    if (s.hisRopes) { this.shout(t + 0.2, S.hisRopes, 2); return; }
    if (!this.rng.chance(0.35)) return;
    const tags = B.tags;
    const pool = [S.handsUp, S.breathe, S.chin, S.jab, S.relax];
    if (tags.includes('pressure')) pool.push(S.turn, S.stayLong, S.jab);
    if (tags.includes('outboxer')) pool.push(S.cutOff, S.body, S.inside);
    if (tags.includes('counter')) pool.push(S.feintGo, S.feints, S.doubleJab);
    if (tags.includes('volume')) pool.push(S.answer, S.moveHead);
    if (tags.includes('boxer-puncher')) pool.push(S.moveHead, S.body);
    if (this.lastMine && t - this.lastMine < 3) pool.push(S.stillAfter, S.exhale);
    this.shout(t + 0.3, this.rng.pick(pool), 1);
  }

  // ---------- movement ----------
  // move one or both fighters; both always end facing each other, inside the ropes
  // dur: the step's length at a normal pace (his tier makes his quicker or slower; exact: already his)
  // With the camera my real feet place me, so only he moves.
  place(t, botTo, meTo, dur = 0.42, myDelay = 0.1, exact = false) {
    const sc = this.sc;
    if (this.ghost) meTo = null;
    const b0 = sc.coach.lastRoot(), m0 = sc.me.lastRoot();
    const B = clampPos(botTo || b0), M = clampPos(meTo || m0);
    const bDur = exact ? dur : dur * (this.tier.foot || 1);
    // never closer than a clinch, never further than a big step out of range
    const d = Math.hypot(M.x - B.x, M.z - B.z);
    if (d < 74) {
      const f = 74 / (d || 1);
      if (meTo) { M.x = B.x + (M.x - B.x) * f; M.z = B.z + (M.z - B.z) * f; } else { B.x = M.x + (B.x - M.x) * f; B.z = M.z + (B.z - M.z) * f; }
    }
    const Bf = clampPos(B), Mf = clampPos(M);
    Bf.rot = near(b0.rot, faceRot(Bf, Mf));
    Mf.rot = near(m0.rot, faceRot(Mf, Bf));
    if (botTo || Math.abs(Bf.rot - b0.rot) > 0.02) sc.coach.moveRoot(t, bDur, { x: Bf.x, z: Bf.z, rot: Bf.rot }, { lift: bDur < 0.32 ? 4 : 6 });
    if (this.ghost) return t + bDur;
    if (meTo || Math.abs(Mf.rot - m0.rot) > 0.02) sc.me.moveRoot(t + myDelay, dur, { x: Mf.x, z: Mf.z, rot: Mf.rot }, { lift: 5 });
    return Math.max(t + bDur, meTo ? t + myDelay + dur : 0);
  }
  // a point d cm from a toward/away from b, plus a sideways shift (+ = a's own left)
  static along(a, b, d, side = 0) {
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const fx = (b.x - a.x) / l, fz = (b.z - a.z) / l;
    // a's left when facing b: (fz, -fx) in this world (x+ is the left of someone facing +z)
    return { x: a.x + fx * d + fz * side, z: a.z + fz * d - fx * side };
  }
  hisMove(t, s) {
    const B = this.brain, T = this.tier;
    const w = { ...B.move };
    // range keeping: get back to his distance
    if (s.dist > B.range + 30) { w.in = (w.in || 0) + 3; w.out = 0; }
    if (s.dist < B.range - 30) { w.out = (w.out || 0) + 2.5; w.pressure = 0; w.in = 0; }
    if (s.hisBehind < 60) { w.out = 0; w.circleL = (w.circleL || 0) + 1.5; w.circleR = (w.circleR || 0) + 1.5; }
    if (s.myRopes || s.behind < 80) w.cut = (w.cut || 0) + 3 * T.ringIQ;
    const kind = this.pickW(w);
    this.roundLog.push('m:' + kind);
    const A = Fight.along;
    let end = t + 0.5;
    if (kind === 'in' || kind === 'pressure') {
      const press = this.styleIs('pressure');
      const want = kind === 'pressure' ? RANGES.inside + 8 : B.range - 10;
      // a long way out he takes two steps; the pressure man comes in behind his head movement
      const steps = s.dist - want > 60 ? 2 : 1;
      let tt = t, s1 = s;
      for (let i = 0; i < steps; i++) {
        const d = Math.max(16, Math.min(40, (s1.dist - want) / (steps - i)));
        const lr = this.rng.chance(0.5) ? 1 : -1;
        if (press) this.sc.coach.add({ t0: tt, rise: 0.17, hold: 0.04, fall: 0.2, add: this.frame(bodyShift(11 * lr, -10, 4)), ease: 'smooth', tag: 'rhythm' });
        let me = null;
        // he walks me down: the better I am, the more I take an angle instead of giving ground in a straight line
        if (kind === 'pressure' || s1.dist - d < 105) {
          const iq = T.ringIQ ?? 0.5;
          if (this.rng.chance(0.2 + 0.65 * iq) || s1.behind < 70) me = this.around(s1.me, s1.bot, this.myOpenSide(s1), 30 + 14 * iq, Math.max(112, s1.dist - d * 0.4));
          else me = s1.behind > 40 ? A(s1.me, s1.bot, -Math.min(26, s1.behind - 12)) : null;
        }
        tt = this.place(tt, A(s1.bot, s1.me, d, press ? 8 * lr : 0), me, 0.36, 0.12) - 0.04;
        s1 = this.state();
      }
      end = tt;
      const m = this.mistake('entry');
      if (m) end = this.punishWith(end - 0.25, m);
      else if ((kind === 'pressure' || press) && this.rng.chance(Math.min(0.9, 0.7 * Math.min(1.2, this.aggr) * this.rk()))) end = this.hisAttack(end + 0.03, this.comboFor(this.state()), {});
      else if (this.rng.chance(0.35 * Math.min(1, this.rk())) && (!this.allowed || this.allowed.has('1'))) end = this.hisAttack(end, '1', {});
    } else if (kind === 'out') {
      end = this.place(t, this.retreat(s, 38), null, 0.38);
      // I follow him (take the centre) about half the time
      const s2 = this.state();
      if (s2.dist > (B.tags.includes('outboxer') ? 165 : 175) && this.rng.chance(0.65)) {
        end = this.place(end + 0.05, null, A(s2.me, s2.bot, Math.min(32, s2.dist - 140)), 0.36, 0);
        if (B.tags.includes('outboxer')) this.shout(t, SPAR_SHOUTS.cutOff, 1);
      }
    } else if (kind === 'circleL' || kind === 'circleR') {
      let dir = kind === 'circleL' ? 1 : -1;
      const toward = (dd) => A(s.bot, s.me, s.dist - Math.max(110, Math.min(200, B.range)), 34 * dd);
      // never circle into the ropes: the other way if that side is closed
      if (roomAt(toward(dir)) < 50 && roomAt(toward(-dir)) > roomAt(toward(dir))) dir = -dir;
      end = this.place(t, toward(dir), null, 0.4);
      // the quick ones take a second step, and turn you
      if (this.tier.ringIQ >= 0.55 && this.rng.chance(0.5)) {
        const s2 = this.state();
        const p2 = turnAbout(s2.bot, s2.me, dir * 0.32, Math.max(120, Math.min(200, B.range)));
        if (roomAt(p2) > 50) end = this.place(end - 0.03, p2, null, 0.32);
      }
      const m = this.mistake('circle');
      if (m && m.dir === (dir > 0 ? 'L' : 'R')) end = this.punishWith(end - 0.1, m);
      else if (this.rng.chance(0.25)) this.shout(t + 0.2, SPAR_SHOUTS.turn, 1);
    } else if (kind === 'cut') {
      // cut off my escape: step forward and across to the side I have more room on
      const lft = A(s.me, s.bot, 0, 40), rgt = A(s.me, s.bot, 0, -40);
      const side = roomAt(lft) > roomAt(rgt) ? -1 : 1; // his side that covers my open side
      end = this.place(t, A(s.bot, s.me, Math.max(0, Math.min(30, s.dist - 120)), 26 * side), null, 0.38);
      if (this.styleIs('pressure') && this.rng.chance(0.45 * Math.min(1.4, this.rk()))) end = this.hisAttack(end, this.comboFor(this.state()), {});
    } else {
      // set: reading you, weight rocking, a little head movement, a half step (never stood like a statue)
      const lr = this.rng.chance(0.5) ? 1 : -1;
      this.sc.coach.add({ t0: t, rise: 0.22, hold: 0.18, fall: 0.26, add: this.frame(bodyShift(5 * lr, -3, this.rng.range(-3, 3))), ease: 'smooth', tag: 'idle' });
      const s2 = this.state();
      const half = A(s2.bot, s2.me, clamp((s2.dist - B.range) * 0.4, -8, 10), this.rng.range(-8, 8));
      if (roomAt(half) > 45) this.place(t + 0.12, half, null, 0.28);
      end = t + 0.6;
    }
    return end;
  }
  // ---------- my feet (Automatic mode) ----------
  // between the exchanges I'm never still either: small steps that hold my range and keep changing the angle,
  // in and out, a half step to the side; never backwards onto the ropes (what can't go back goes sideways)
  myRhythm(t0, t1) {
    const foot = this.tier.foot || 1, iq = this.tier.ringIQ ?? 0.5, A = Fight.along;
    let t = t0, n = 0;
    while (t1 - t > 0.4 && n < 2) {
      const s = this.state();
      let fwd = clamp((s.dist - this.myRange()) * 0.45, -16, 14);
      let side = this.myCircle * this.rng.range(5, 14) * (0.6 + iq);
      if (fwd < 0 && s.behind + fwd < 90) { side = this.myOpenSide(s) * Math.max(Math.abs(side), 20); fwd = Math.min(0, Math.max(fwd, 90 - s.behind)); }
      if (s.dist - fwd < 96) fwd = Math.min(fwd, s.dist - 96);
      let to = A(s.me, s.bot, fwd, side);
      if (roomAt(to) < 45) to = A(s.me, s.bot, Math.max(0, fwd), -side);
      const dur = this.rng.range(0.24, 0.3) * foot;
      this.place(t, null, to, dur, 0);
      if (this.rng.chance(0.35)) this.sc.me.add({ t0: t, rise: 0.15, hold: 0.04, fall: 0.2, add: bodyShift(Math.sign(side) * this.rng.range(3, 7), -this.rng.range(2, 5), 1), ease: 'smooth', tag: 'rhythm' });
      t += dur + this.rng.range(0.08, 0.24);
      n++;
    }
    if (this.rng.chance(0.1 + 0.12 * iq)) this.myCircle = -this.myCircle; // not the same way every time
  }
  // footwork with a purpose: when he crowds me I take an angle (pivot, L-step, side-step) or fight short and
  // move; only the lower levels just walk backwards. Too far: in behind the jab.
  myFootwork(t, s) {
    const iq = this.tier.ringIQ ?? 0.5, A = Fight.along, foot = this.tier.foot || 1;
    if (this.ghost) return this.myAutoCircle(t, s);
    const close = s.dist < this.myRange() - 28;
    const open = this.myOpenSide(s);
    const k = this.pickW({
      pivot: close ? 0.6 + 1.2 * iq : 0.25 * iq,
      lstep: close ? 0.3 + 0.8 * iq : 0.1,
      side: 0.4 + 0.4 * iq,
      back: (close ? Math.max(0.1, 0.9 - 0.8 * iq) : 0.15) * (s.behind > 110 ? 1 : 0.05),
      clinch: s.dist < 105 ? 0.35 * (1 - 0.5 * iq) : 0,
      fight: close ? (0.5 + 0.7 * iq) * Math.min(1.3, this.myKv ?? 1) : 0,
      inn: s.dist > this.myRange() + 25 ? 1.6 * Math.min(1.2, this.myKv ?? 1) : 0,
      // a feint on the move (a stamp, a shoulder, a dip) to freeze him or read him, then reset: top boxers do it constantly
      feint: this.tier.feint * (1 + 3 * iq),
    });
    this.roundLog.push('my:' + k);
    if (k === 'feint') {
      const f = this.pickW({ foot: 1.5, hand: 2, shoulder: 1, level: 1 });
      this.roundLog.push('myF:' + f);
      const e = this.feintOn(this.sc.me, guardPose(this.myGuard), f, t, false);
      if (this.rng.chance(0.5 - 0.3 * iq)) {
        const bg = this.botG, up = f === 'level' ? [0, -7, 3] : [0, 4, -3];
        this.sc.coach.add({ t0: t + 0.1, rise: 0.1, hold: 0.06, fall: 0.2, pose: this.frame({ lh: add3(bg.lh, up), rh: add3(bg.rh, up), head: add3(bg.head, [0, -2, -2]) }), ease: 'smooth', tag: 'defence' });
      }
      // and a step with it now and then: feint and move, so he's reacting to where I was
      return this.rng.chance(0.5) ? this.place(e - 0.16, null, A(s.me, s.bot, -2, 26 * open), 0.3 * foot, 0) : e;
    }
    if (k === 'pivot') return this.myPivot(t, s, this.rng.chance(0.75) ? open : -open);
    if (k === 'lstep') {
      const e = this.place(t, null, A(s.me, s.bot, -Math.min(24, Math.max(0, s.behind - 80)), 0), 0.26 * foot, 0);
      const s2 = this.state();
      return this.place(e - 0.02, null, A(s2.me, s2.bot, 0, 34 * open), 0.28 * foot, 0);
    }
    if (k === 'side') return this.place(t, null, A(s.me, s.bot, -4, 32 * open), 0.32 * foot, 0);
    if (k === 'back') return this.place(t, null, A(s.me, s.bot, -Math.min(30, Math.max(0, s.behind - 60))), 0.34 * foot, 0);
    if (k === 'clinch') return this.clinch(t, s);
    if (k === 'fight') return this.myAttack(t, this.rng.pick(this.myGuard === 'philly' ? ['3-2', '2b-3', '6-3', '2-3'] : ['3-2', '3b-3', '6-3', '5-2-3', '2-3', '1-6-3']), { quick: true, exit: true });
    return this.myAttack(t, this.rng.pick(['1', '1-2', '1-1-2', '1b-2']), {});
  }
  // a pivot off the lead foot: the rear foot swings, the body turns, and he has to turn to find me again
  myPivot(t, s, dir) {
    const iq = this.tier.ringIQ ?? 0.5, foot = this.tier.foot || 1;
    const r = Math.max(108, s.dist);
    const p = this.around(s.me, s.bot, dir, 34 + 18 * iq, r);
    if (roomAt(p) < 40) dir = -dir;
    this.sc.me.add({ t0: t, rise: 0.14, hold: 0.06, fall: 0.22, add: bodyShift(6 * dir, -4, 0), ease: 'smooth', tag: 'rhythm' });
    return this.place(t, null, this.around(s.me, s.bot, dir, 34 + 18 * iq, r), 0.32 * foot, 0);
  }
  // his answer to my moving: the good ones turn with me straight away
  // camera mode: ring generalship done for you, a step or two round him toward the open ring (never back)
  myAutoCircle(t, s) {
    let dir = roomAt(s.me) < 110 ? this.myOpenSide(s) : this.myCircle;
    const r = Math.max(110, s.dist);
    let p = this.around(s.me, s.bot, dir, 26, r);
    if (roomAt(p) < 50) { dir = -dir; p = this.around(s.me, s.bot, dir, 26, r); }
    this.roundLog.push('auto-circle');
    let e = this.moveMe(t, p, 0.3);
    if (this.rng.chance(0.5)) { const s2 = this.state(); const p2 = this.around(s2.me, s2.bot, dir, 24, r); if (roomAt(p2) > 50) e = this.moveMe(e - 0.02, p2, 0.3); }
    if (this.rng.chance(0.15)) this.myCircle = -this.myCircle;
    return e;
  }
  // camera mode: the app moves me in the ring (sideways and round him only)
  myAutoRing(t, s) {
    const r = Math.max(118, s.dist);
    const best = bestTurn(s.me, s.bot, r);
    const steps = Math.abs(best.a) > 1.0 ? 3 : 2;
    let tt = t;
    for (let i = 1; i <= steps; i++) tt = this.moveMe(tt - (i > 1 ? 0.02 : 0), turnAbout(s.me, s.bot, (best.a * i) / steps, r), 0.3);
    return tt;
  }
  moveMe(t, to, dur) {
    const m0 = this.sc.me.lastRoot(), b = this.sc.coach.lastRoot();
    const M = clampPos(to);
    M.rot = near(m0.rot, faceRot(M, b));
    this.sc.me.moveRoot(t, dur, { x: M.x, z: M.z, rot: M.rot }, { lift: 5 });
    this.autoUntil = Math.max(this.autoUntil, t + dur);
    return t + dur;
  }
  // me: off the ropes / out of the corner, at an angle
  myPivotOut(t, s) {
    // a real pivot / turn: I go round him so the ropes end up behind HIM, not along the ropes
    const r = Math.max(118, s.dist);
    const a = bestTurn(s.me, s.bot, r).a;
    this.roundLog.push('pivot-out');
    let end = this.place(t, null, turnAbout(s.me, s.bot, a * 0.55, r), 0.3, 0);
    end = this.place(end - 0.03, null, turnAbout(s.me, s.bot, a, r), 0.3, 0);
    // he follows to keep me there if he's smart
    if (this.rng.chance(this.tier.ringIQ * 0.6)) {
      const s2 = this.state();
      return this.place(end, Fight.along(s2.bot, s2.me, Math.max(0, Math.min(25, s2.dist - this.brain.range + 20)), 0), null, 0.34);
    }
    return end;
  }
  // after my combination I don't stay in front of him: pivot, L-step, roll and step out, or (lower levels) back
  myExit(t) {
    const s = this.state(), A = Fight.along, iq = this.tier.ringIQ ?? 0.5, foot = this.tier.foot || 1;
    const open = this.myOpenSide(s);
    const k = this.pickW({ pivot: 0.4 + 1.0 * iq, lstep: 0.25 + 0.6 * iq, roll: 0.2 + 0.4 * iq, back: Math.max(0.15, 0.8 - 0.7 * iq) * (s.behind > 90 ? 1 : 0.05), side: 0.35 });
    this.roundLog.push('my-exit:' + k);
    if (k === 'pivot') return this.myPivot(t, s, this.rng.chance(0.7) ? open : -open);
    if (k === 'roll') {
      // under his return hook and out the side
      const g = guardPose(this.myGuard), dp = defencePose(g, open > 0 ? 'roll left' : 'roll right', open > 0 ? '4' : '3');
      this.sc.me.add({ t0: t, rise: 0.22, hold: 0.06, fall: 0.24, pose: dp.pose, arc: dp.arc, ease: 'smooth', tag: 'defence' });
      return this.place(t + 0.16, null, A(s.me, s.bot, -6, 30 * open), 0.3 * foot, 0);
    }
    if (k === 'lstep') {
      const e = this.place(t, null, A(s.me, s.bot, -Math.min(22, Math.max(0, s.behind - 70)), 0), 0.26 * foot, 0);
      const s2 = this.state();
      return this.place(e - 0.02, null, A(s2.me, s2.bot, 0, 32 * open), 0.28 * foot, 0);
    }
    if (k === 'side') return this.place(t, null, A(s.me, s.bot, -6, 32 * open), 0.32 * foot, 0);
    return this.place(t, null, A(s.me, s.bot, -Math.min(32, Math.max(0, s.behind - 10)), 0), 0.36 * foot, 0);
  }

  // ---------- his attacks ----------
  // ---------- the punches you let him throw ----------
  // His own combination if every punch in it is allowed; else the allowed part of it ("1-2-3" with only
  // 1 and 2 ticked is "1-2"); else a new one made of allowed punches. null = nothing he can throw.
  allowCombo(c) {
    if (!this.allowed) return c;
    const ps = c.split('-');
    if (ps.every((p) => this.allowed.has(p))) return c;
    const kept = ps.filter((p) => this.allowed.has(p));
    if (kept.length && this.rng.chance(0.6)) return kept.join('-');
    return this.makeCombo(ps.length);
  }
  makeCombo(n) {
    const pool = [...this.allowed];
    if (!pool.length) return null;
    const lead = (p) => ['1', '3', '5'].includes(p[0]);
    n = Math.max(1, Math.min(n || this.rng.int(1, 3), this.tier.maxCombo));
    const out = [this.rng.pick(pool.filter((p) => p[0] === '1').length && this.rng.chance(0.5) ? pool.filter((p) => p[0] === '1') : pool)];
    while (out.length < n) {
      // real combinations swap hands: the next punch comes off the other hand when it can
      const other = pool.filter((p) => lead(p) !== lead(out[out.length - 1]));
      out.push(this.rng.pick(other.length && this.rng.chance(0.85) ? other : pool));
    }
    return out.join('-');
  }
  comboFor(s) {
    const B = this.brain, T = this.tier;
    const r = s.dist < 118 ? 'inside' : s.dist < 165 ? 'mid' : 'outside';
    let list = B.attacks[r] || B.attacks.mid;
    list = list.filter((c) => c.split('-').length <= T.maxCombo);
    if (this.allowed) {
      const ok = list.filter((c) => c.split('-').every((p) => this.allowed.has(p)));
      if (ok.length && this.rng.chance(0.7)) list = ok;
      else return this.allowCombo(this.rng.pick(list.length ? list : ['1-2'])) || '1';
    }
    if (!list.length) list = ['1'];
    // his style's punch mix (jab share, body share) steers the choice, as the round goes on
    const mix = B.mix || DEFAULT_MIX;
    let c = pickByMix(this.rng, list, mix, this.hisMix);
    // last round of a competition: more and longer combinations
    if (this.aggr > 1.2 && c.split('-').length < T.maxCombo && this.rng.chance(0.35)) {
      const more = this.rng.pick(B.attacks.mid.filter((x) => x.split('-').length <= T.maxCombo)) || '1-2';
      if (more.split('-').length > c.split('-').length) c = more;
    }
    return c;
  }
  hisAttackChoice(t, s, force = false) {
    let combo = this.comboFor(s);
    // set-up: a feint first (the better he is, the more often), and then the shot that feint opens
    const iq = this.tier.ringIQ ?? 0.5;
    if (this.rng.chance(this.tier.feint * (0.5 + 0.7 * iq) * (this.brain.feintMul || 1))) {
      t = this.hisFeint(t, s, true) - 0.1;
      const c = this.feintFollow(this.lastFeint.f);
      if (this.allowCombo(c)) combo = c;
    }
    return this.hisAttack(t, combo, { force });
  }
  // the shot a feint sets up; at the top level it often keeps going (hands alternate: lead, rear, lead...)
  feintFollow(f) {
    const T = this.tier;
    const pool = (FEINT_SETS[f] || ['1-2']).filter((c) => c.split('-').length <= T.maxCombo);
    let c = this.rng.pick(pool.length ? pool : ['1']);
    if (c.split('-').length < T.maxCombo && this.rng.chance(0.3 * (T.ringIQ ?? 0.5))) {
      const last = c.split('-').pop();
      c += '-' + (['1', '3', '5'].includes(last[0]) ? '2' : '3');
    }
    return c;
  }
  // his combination at me. o: { counter, mistake }
  hisAttack(t, combo, o = {}) {
    const sc = this.sc, me = sc.me, bot = sc.coach, T = this.tier, B = this.brain;
    combo = this.allowCombo(combo);
    if (!combo) return t + 0.3;
    // pacing: well over his style's rate he holds back (a feint or footwork instead), as real fighters pace a round
    if (!o.counter && !o.mistake && !o.quiet && !o.force && this.recentRate(t) > 1.2 * this.targetRate() && this.rng.chance(0.75)) {
      this.roundLog.push('hold');
      this.rhythm(t, t + 0.75);
      return t + 0.75;
    }
    // his style's mix: a jab in front, or one shot taken downstairs, when he is short of them (not on a mistake or a set piece)
    if (!o.mistake && !o.quiet && !this.allowed) combo = shapeByMix(this.rng, combo, B.mix || DEFAULT_MIX, this.hisMix, T.maxCombo);
    const ps = combo.split('-');
    this.roundLog.push('A:' + combo);
    tallyMix(this.hisMix, ps);
    const react = (T.reaction / Math.min(1.3, Math.max(0.85, this.aggr))) * (o.counter ? 0.72 : 1);
    // which mistake shows on this combination?
    let m = o.mistake || null;
    if (!m) {
      const trig = [];
      if (ps[0] === '1') trig.push('jab');
      if (ps.some((p) => p === '2')) trig.push('cross');
      if (ps.some((p) => p === '3')) trig.push('hook');
      if (ps.some((p) => isBody(p))) trig.push('body');
      if (ps.length >= 3) trig.push('after3');
      if (ps.length >= 2) trig.push('afterCombo');
      for (const tr of this.rng.shuffle(trig)) { m = this.mistake(tr); if (m) break; }
    }
    // a long way out: a step to get there first (two-stage entry), the pressure man bobbing in behind it
    {
      const s0 = this.state(), need0 = reachOf(ps[0]);
      if (s0.dist > need0 + 52 && !o.counter) {
        if (this.styleIs('pressure')) { const lr = this.rng.chance(0.5) ? 1 : -1; bot.add({ t0: t, rise: 0.16, hold: 0.04, fall: 0.2, add: this.frame(bodyShift(11 * lr, -10, 4)), ease: 'smooth', tag: 'rhythm' }); }
        t = this.place(t, Fight.along(s0.bot, s0.me, Math.min(42, s0.dist - need0 - 40)), null, 0.32) - 0.08;
      }
    }
    const mIdx = !m ? -1 : m.trigger === 'jab' ? 0 : m.trigger === 'cross' ? ps.indexOf('2') : m.trigger === 'hook' ? ps.indexOf('3')
      : m.trigger === 'body' ? ps.findIndex((p) => isBody(p)) : ps.length - 1;
    let lastImpact = -1, lastStart = -1, end = t;
    const outcomes = [];
    ps.forEach((p, i) => {
      let tStart, tImpact;
      if (i === 0) { tStart = t; tImpact = t + react; } else {
        tImpact = lastImpact + (isHook(p) || isUpper(p) ? 0.36 : 0.3) / Math.min(1.15, Math.max(0.9, B.tempo || 1));
        tStart = Math.max(lastStart + 0.12, tImpact - react * 0.75);
      }
      // the tell before the punch (his dip, his loaded shoulder)
      if (m && i === mIdx && m.tell) {
        bot.add({ t0: tStart - 0.3, rise: 0.16, hold: 0.08, fall: 0.18, pose: this.frame({ hip: add3(this.botG.hip, [0, -5, -3]), yaw: this.botG.yaw + 0.18, rSh: -2 }), ease: 'smooth', tag: 'tell' });
      }
      // into range: he steps in with the first punch, and a little for hooks after straights
      const cr = bot.rootAt(tStart), mr = me.rootAt(tStart);
      const dist = Math.hypot(mr.x - cr.x, mr.z - cr.z);
      const need = reachOf(p);
      if (dist > need + 4) {
        const d = Math.min(dist - need, i === 0 ? 75 : 22);
        const to = Fight.along(cr, mr, d);
        to.rot = near(cr.rot, faceRot(to, mr));
        bot.moveRoot(Math.max(tStart, tImpact - 0.34), 0.3, clampPos(to), { lift: 5 });
      }
      // aim: my head or body where it is when he lets it go
      const myJ = jointsAt(me, tStart);
      const aimW = isBody(p) ? v.lerp(myJ.hip, myJ.neck, 0.45) : isUpper(p) ? v.add(myJ.head, [0, -8, 0]) : myJ.head;
      const cRoot = bot.rootAt(tImpact);
      let aim = worldToLocal(cRoot, aimW);
      if (this.southpaw) aim = [-aim[0], aim[1], aim[2]];
      if (p[0] === '3') aim = [aim[0] + 8, aim[1], aim[2]];
      if (p[0] === '4') aim = [aim[0] - 8, aim[1], aim[2]];
      // does it land? (Automatic mode decides now; with the camera, your real defence decides)
      const forced = m && i === mIdx && m.def;
      const kindK = isBody(p) ? 1.5 : p[0] === '1' ? 0.85 : 1;
      const landed = !this.ghost && !forced && !o.noLand && this.rng.chance(T.land * kindK * (o.counter ? 1.25 : 1) * Math.min(1.3, this.aggr));
      // a real punch, the same kinetic chain as mine (feet, hips, shoulders, then the fist), at his wrist target
      aim = [aim[0], aim[1], aim[2] - (landed ? 9 : 15) - GLOVE_REACH];
      const ap = { ...punchPose(this.botG, p, aim), hand: ['1', '3', '5'].includes(p[0]) ? 'lh' : 'rh' };
      ap.pose = { ...ap.pose };
      // the load before it is small at this level (a weight shift, not a wind-up)
      const g0 = this.botG;
      const wind = p[0] === '3' ? { hip: add3(g0.hip, [2, -2, 0]), yaw: g0.yaw - 0.06 } : p[0] === '4' || p[0] === '2' ? { hip: add3(g0.hip, [-2, -1, -1]), yaw: g0.yaw + 0.05 }
        : isUpper(p) ? { hip: add3(g0.hip, [0, -4, 0]) } : { hip: add3(g0.hip, [0, -1, 0]) };
      // his mistakes, visible in the punch itself
      if (m && i === mIdx) {
        if (m.id === 'jab-drop' || m.id === 'jab-low') ap.pose.rh = [-11, 121, 27];
        if (m.id === 'low-lead') wind.lh = [11, 108, 30];
        if (m.id === 'jab-reach' || m.id === 'hook-lean' || m.id === 'left-lean') { ap.pose.lean = (ap.pose.lean || 0) + 0.16; ap.pose.hip = add3(ap.pose.hip, [0, -2, 8]); }
        if (m.id === 'elbow-hook') { wind.lh = [26, 150, 20]; wind.lElb = 1.2; }
      }
      const strike = isHook(p) ? 0.2 : isUpper(p) ? 0.19 : 0.16;
      const windDur = Math.max(0.06, Math.min(0.14, tImpact - strike - tStart));
      bot.add({ t0: tStart, rise: windDur, hold: Math.max(0, tImpact - strike - tStart - windDur), fall: strike, pose: this.frame(wind), ease: 'smooth', tag: 'wind' });
      bot.add({ t0: tImpact - strike, rise: strike, hold: 0.06, fall: 0.24, pose: this.frame(ap.pose), arc: ap.arc ? this.frame(ap.arc) : null, tag: 'attack', meta: { punch: p } });
      // the head never stays on the centre line when he punches (pre-slip on the jab, over the lead knee on the right)
      if (!isBody(p) && (p[0] === '1' || p[0] === '2') && this.rng.chance(this.headOff)) {
        const dx = p[0] === '1' ? -this.rng.range(3, 5) : this.rng.range(3, 5);
        bot.add({ t0: tImpact - strike, rise: strike, hold: 0.08, fall: 0.26, add: this.frame(bodyShift(dx, -2, 2)), ease: 'smooth', tag: 'headoff' });
      }
      const hand = this.southpaw ? (ap.hand === 'lh' ? 'rh' : 'lh') : ap.hand;
      if (!this.labelsOff) bot.addFx(tStart, tImpact + 0.08, hand[0] + 'Glow', true);
      sc.sounds.push({ t: tImpact - 0.11, name: 'whoosh' });
      // my side: the punch as it arrives, in orthodox-vs-orthodox terms
      const myP = this.southpaw ? flipSide(p) : p;
      const def = forced ? m.def[this.myGuard] : o.myDef && i === 0 ? o.myDef : this.myDefence(myP, i);
      if (!this.ghost) {
        if (landed) this.myHit(tImpact, myP);
        else this.myDefend(tImpact, def, myP);
      }
      if (!this.labelsOff && !this.ghost) sc.calls.push({ t0: tStart, t1: tImpact + 0.3, text: defenceCall(def) + '!', kind: 'def' });
      const zone = zoneOf(p, this.southpaw);
      sc.marks.push({ kind: 'def', t: tImpact, t0: tStart, punch: myP, his: p, defence: def, spar: true, landed, zone, attackHand: hand });
      if (!this.ghost) this.tallyHis(p, zone, landed, def);
      outcomes.push({ p, landed, tImpact });
      this.hisTimes.push(tImpact);
      if (this.hisTimes.length > 80) this.hisTimes.splice(0, 40);
      this.lastHis = Math.max(this.lastHis, tImpact);
      lastImpact = tImpact; lastStart = tStart; end = tImpact + 0.3;
    });
    // after his combination
    if (m) {
      if (['afterCombo', 'after3'].includes(m.trigger) || m.id === 'stops-after-body') {
        // squares up / stands there / stays low
        const low = m.id === 'stops-after-body';
        bot.add({ t0: lastImpact + 0.22, rise: 0.15, hold: 0.55, fall: 0.25, pose: this.frame(low ? { hip: add3(this.botG.hip, [0, -9, 2]), lean: this.botG.lean + 0.15, head: add3(this.botG.head, [0, -8, 5]) }
          : { yaw: 0.1, hipYaw: 0.1, lh: [9, 132, 30], rh: [-9, 134, 28] }), ease: 'smooth', tag: 'mistake' });
      }
      if (m.id === 'straight-back') {
        const s = this.state();
        this.place(lastImpact + 0.25, Fight.along(s.bot, s.me, -Math.max(0, Math.min(32, s.hisBehind - 50))), null, 0.35);
      }
      this.noteMistake(m, (m.tell ? lastStart - 0.35 : lastStart), !this.ghost);
      if (!this.ghost) end = this.punishWith(lastImpact + 0.2, m, { already: true });
      return end;
    }
    // his exit, his way. The good ones finish on an angle (pivot, L-step, out past your lead foot): winners at
    // elite level pivot and shift back far more than losers (Martusciello 2025), so the champion does it most.
    const s = this.state();
    const iq = T.ringIQ ?? 0.5;
    if (this.rng.chance((0.15 + 0.6 * iq) * (B.tags.includes('pressure') ? 0.6 : 1))) {
      end = this.hisAngle(end, s);
    } else if (B.tags.includes('outboxer') || (B.tags.includes('counter') && this.rng.chance(0.6))) {
      end = this.place(end, this.retreat(s, 34, 22 * this.circleDir()), null, 0.36);
    } else if (B.tags.includes('volume') && this.rng.chance(0.5)) {
      end = this.place(end, this.retreat(s, 22, this.rng.chance(0.5) ? 18 : -18), null, 0.34);
    }
    // Automatic mode: I answer some of his combinations with the textbook counter
    if (!this.ghost && !outcomes.some((x) => x.landed) && this.rng.chance(Math.min(0.6, 0.42 * this.myKv))) {
      const last = this.southpaw ? flipSide(ps[ps.length - 1]) : ps[ps.length - 1];
      const rows = (COUNTERS[this.myGuard] || COUNTERS.high)[last] || COUNTERS.high['2'];
      const answer = this.rng.pick(rows[0][1]);
      end = this.myAttack(Math.max(end - 0.25, lastImpact + 0.12), answer, { quick: true });
    } else if (!this.ghost && outcomes.some((x) => x.landed)) {
      this.shout(end, this.rng.pick([SPAR_SHOUTS.handsUp, SPAR_SHOUTS.moveHead, SPAR_SHOUTS.chin, SPAR_SHOUTS.breathe]), 1);
    }
    return end;
  }
  // his angle out: pivot round me off his lead foot, an L-step (back, then across), out past my lead foot, or
  // (pressure / peekaboo) roll under and come up on the side. Returns when his feet are set again.
  hisAngle(t, s) {
    const B = this.brain, A = Fight.along, iq = this.tier.ringIQ ?? 0.5, foot = this.tier.foot || 1;
    const press = this.styleIs('pressure');
    const open = roomAt(A(s.bot, s.me, -10, 45)) >= roomAt(A(s.bot, s.me, -10, -45)) ? 1 : -1;
    // outside my lead foot: my lead side is my left, which is his right (-1) as he faces me
    const outside = -1;
    const k = this.pickW({ pivot: 1 + iq, lstep: B.tags.includes('outboxer') || B.tags.includes('counter') ? 1.2 : 0.5, outside: 0.6 + 0.6 * iq, roll: press ? 1.4 : 0.2 });
    this.roundLog.push('angle:' + k);
    const sc = this.sc;
    if (k === 'pivot') {
      let dir = this.rng.chance(0.65) ? open : -open;
      const r = Math.max(100, s.dist);
      let p = this.around(s.bot, s.me, dir, 30 + 20 * iq, r);
      if (roomAt(p) < 45) { dir = -dir; p = this.around(s.bot, s.me, dir, 30 + 20 * iq, r); }
      sc.coach.add({ t0: t, rise: 0.14, hold: 0.05, fall: 0.22, add: this.frame(bodyShift(6 * dir, -4, 0)), ease: 'smooth', tag: 'rhythm' });
      return this.place(t, p, null, 0.3 * foot, 0, true);
    }
    if (k === 'lstep') {
      const e = this.place(t, this.retreat(s, 22), null, 0.26 * foot, 0, true);
      const s2 = this.state();
      return this.place(e - 0.02, A(s2.bot, s2.me, 0, 32 * open), null, 0.28 * foot, 0, true);
    }
    if (k === 'outside') {
      // a step forward and across past my lead foot, turning to face me from the side
      const p = A(s.bot, s.me, Math.min(12, Math.max(0, s.dist - 100)), 30 * outside);
      if (roomAt(p) > 45) return this.place(t, p, null, 0.3 * foot, 0, true);
      return this.place(t, this.retreat(s, 20, 24 * open), null, 0.3 * foot, 0, true);
    }
    // roll under and come up on the side (the bob-and-weave man's exit)
    const dir = this.rng.chance(0.5) ? 1 : -1;
    const dp = defencePose(this.botG, dir > 0 ? 'roll left' : 'roll right', dir > 0 ? '4' : '3');
    sc.coach.add({ t0: t, rise: 0.22, hold: 0.05, fall: 0.24, pose: this.frame(dp.pose), arc: dp.arc ? this.frame(dp.arc) : null, ease: 'smooth', tag: 'defence' });
    const p = this.around(s.bot, s.me, this.southpaw ? -dir : dir, 26, Math.max(100, s.dist));
    return this.place(t + 0.18, roomAt(p) > 45 ? p : this.retreat(s, 18, 20 * open), null, 0.3 * foot, 0, true);
  }
  // the defence my on-screen boxer uses: mostly the clean hand defence of my guard, sometimes the head
  myDefence(p, i = 0) {
    const pickFrom = (a) => this.rng.pick(a);
    // the good ones defend with their feet: shift back out of range or pivot away from the punching hand
    // (elite winners: shifting back ~23% + ~15% with a counter, pivots ~6%; losers parry. Martusciello 2025)
    const iq = this.tier.ringIQ ?? 0.5;
    if (i === 0 && !isBody(p) && this.rng.chance(0.1 + 0.45 * iq)) {
      const away = ['1', '3', '5'].includes(p[0]) ? 'pivot left' : 'pivot right';
      return this.pickW({ 'step back': 4, [away]: 1 + iq, 'l-step': 0.6 * iq });
    }
    if (this.rng.chance(0.3)) {
      const rows = (COUNTERS[this.myGuard] || COUNTERS.high)[p] || COUNTERS.high[p[0]];
      if (rows) return this.rng.pick(rows)[0];
    }
    return handDefence(this.myGuard, p, pickFrom);
  }
  myDefend(t, d, p) {
    const sc = this.sc;
    const g = guardPose(this.myGuard);
    if (['step back', 'pivot left', 'pivot right', 'l-step', 'side-step left', 'side-step right', 'step off left', 'step off right'].includes(d)) {
      const s = this.state(), A = Fight.along;
      const to = d === 'step back' ? A(s.me, s.bot, -Math.min(30, Math.max(0, s.behind - 8))) : A(s.me, s.bot, -6, d.endsWith('left') ? 32 : -32);
      this.place(t - 0.26, null, to, 0.36, 0);
      return;
    }
    const dp = defencePose(g, d, p);
    const rise = d.startsWith('roll') ? 0.26 : 0.18;
    sc.me.add({ t0: t - rise, rise, hold: 0.12, fall: 0.22, pose: dp.pose, arc: dp.arc, ease: 'smooth', tag: 'defence', meta: { defence: d, punch: p } });
    if (['block', 'catch', 'elbow', 'forearm', 'shell', 'parry'].includes(d)) sc.sounds.push({ t, name: 'hitMe', power: d === 'parry' ? 0.35 : d === 'catch' ? 0.5 : 0.65 });
    else if (d === 'shoulder roll') sc.sounds.push({ t, name: 'graze' });
  }
  // a clean shot on me: the head snaps, the view with it
  myHit(t, p) {
    const k = p[0];
    let add;
    if (isBody(p)) add = { hip: [0, -3, -3], lean: 0.09, head: [0, -3, 1] };
    else if (k === '3') add = { head: [-5, -1, -2], tilt: -0.07, yaw: -0.08 };
    else if (k === '4') add = { head: [5, -1, -2], tilt: 0.07, yaw: 0.08 };
    else if (isUpper(p)) add = { head: [0, 4, -3], lean: -0.06 };
    else add = { head: [0, 1, -5], lean: -0.05 };
    this.sc.me.add({ t0: t, rise: 0.05, hold: 0.03, fall: 0.4, fallEase: 'spring', add, tag: 'impact' });
    this.sc.sounds.push({ t, name: 'taken', body: isBody(p), punch: p });
  }
  tallyHis(p, zone, landed, def) {
    const kind = PUNCH_KIND(p);
    this.count((x) => {
      x.his.thrown += 1; x.his.kinds[kind] = (x.his.kinds[kind] || 0) + 1;
      if (landed) { x.his.landed += 1; x.his.zones[zone] = (x.his.zones[zone] || 0) + 1; } else if (def) x.defences[def] = (x.defences[def] || 0) + 1;
    });
  }

  // ---------- his feints ----------
  // A feint looks like the start of the real thing (the same shoulder, hip and knee), held for a beat. Better
  // fighters feint more, mix the kinds, double up (jab feint then body feint) and follow with the shot that
  // feint opened, or use it to cover a step out to an angle. A counter-puncher also "draws": drops his lead hand
  // to invite your jab and counters it.
  feintOn(track, g, f, t, his) {
    const fp = feintPose(g, f);
    let pose = fp.pose;
    // a body feint is a level change: the hands come down with the shoulders (they don't stay in the air)
    if (f === 'level') pose = { ...pose, lh: add3(g.lh, [0, -7, 3]), rh: add3(g.rh, [0, -7, 2]) };
    track.add({ t0: t, rise: 0.11, hold: 0.1, fall: 0.17, pose: his ? this.frame(pose) : pose, ease: 'smooth', tag: 'feint' });
    return t + 0.38;
  }
  hisFeint(t, s, setup = false) {
    const iq = this.tier.ringIQ ?? 0.5;
    const kinds = { hand: 3, level: 1.2 + iq, shoulder: 0.8 + iq, foot: 1, head: 0.4 + iq };
    if (!setup && s.range !== 'inside') kinds.draw = (this.styleIs('counter') ? 1.2 : 0.3) * iq;
    let f = this.pickW(kinds);
    if (f === 'draw') return this.hisDraw(t, s);
    let end = this.feintOn(this.sc.coach, this.botG, f, t, true);
    // a double feint at the top level: a second kind straight after the first
    if (iq > 0.6 && this.rng.chance(0.3 * iq)) {
      f = this.rng.pick(['hand', 'level', 'shoulder'].filter((x) => x !== f));
      end = this.feintOn(this.sc.coach, this.botG, f, end - 0.14, true);
    }
    this.roundLog.push('F:' + f);
    this.lastFeint = { f, t: end };
    // a flinch from me now and then: a feint works because you react to it (less often the better I am)
    if (!this.ghost && this.rng.chance(0.45 - 0.3 * iq)) {
      const g = guardPose(this.myGuard);
      const up = f === 'level' ? [0, -6, 2] : [0, 4, -4];
      this.sc.me.add({ t0: t + 0.1, rise: 0.1, hold: 0.06, fall: 0.18, pose: { lh: add3(g.lh, up), rh: add3(g.rh, up), head: add3(g.head, [0, -2, -2]) }, ease: 'smooth', tag: 'defence' });
      if (this.rng.chance(0.4)) this.shout(t + 0.3, SPAR_SHOUTS.feints, 1);
    }
    if (setup) return end;
    const m = this.mistake('feint');
    if (m) { this.noteMistake(m, t, !this.ghost); if (!this.ghost) end = this.punishWith(t + 0.12, m, { already: true }); return end; }
    if (this.rng.chance(Math.min(0.85, 0.55 * this.rk()))) {
      const c = this.feintFollow(f);
      end = this.hisAttack(end - 0.1, this.allowCombo(c) ? c : this.comboFor(this.state()), {});
    } else if (this.rng.chance(0.25 + 0.45 * iq)) end = this.hisAngle(end - 0.05, this.state());
    return end;
  }
  // a stance switch: a short step that swaps his feet (the stance changes halfway through it), from range
  hisSwitch(t, s) {
    this.southpaw = !this.southpaw;
    this.lastSwitch = t;
    const base = this.southpaw ? mirrorPose(this.botG) : this.botG;
    const dur = 0.36;
    this.sc.coach.setBase(t + dur * 0.5, base);
    const to = Fight.along(s.bot, s.me, this.rng.chance(0.5) ? 8 : -10, this.rng.range(-8, 8));
    this.place(t, to, null, dur, 0, true);
    this.roundLog.push('S:' + (this.southpaw ? 'southpaw' : 'orthodox'));
    this.shout(t + 0.25, this.southpaw ? SPAR_SHOUTS.switchSouth : SPAR_SHOUTS.switchOrth, 2);
    return t + dur + 0.08;
  }
  // the draw: his lead hand drops and he leans back a touch, inviting your jab, then he makes you pay for it
  hisDraw(t, s) {
    const g = this.botG;
    this.sc.coach.add({ t0: t, rise: 0.16, hold: 0.5, fall: 0.2, pose: this.frame({ ...feintPose(g, 'draw').pose, lean: g.lean - 0.04 }), ease: 'smooth', tag: 'feint' });
    this.roundLog.push('F:draw');
    this.drawUntil = t + 0.75;
    this.lastFeint = { f: 'draw', t: t + 0.7 };
    if (this.ghost) { if (this.rng.chance(0.3)) this.shout(t + 0.1, SPAR_SHOUTS.dontBite, 2); return t + 0.85; }
    // Automatic mode: I bite now and then (less the better I am) and he counters the jab
    const iq = this.tier.ringIQ ?? 0.5;
    if (s.range !== 'outside' && this.rng.chance(0.55 - 0.3 * iq)) return this.myAttack(t + 0.3, '1', { drawn: true });
    return t + 0.85;
  }

  // ---------- clinch (the tall out-boxer ties you up when you get inside) ----------
  clinch(t, s) {
    const sc = this.sc;
    this.roundLog.push('C');
    this.count((x) => { x.clinches += 1; });
    const m = this.mistake('clinch');
    let t1 = t;
    if (m && !this.ghost) { this.noteMistake(m, t, true); t1 = this.myAttack(t, m.mine, { open: true, mistake: m }); }
    else if (m) this.noteMistake(m, t, false);
    const end0 = this.place(t1, Fight.along(s.bot, this.state().me, Math.max(0, this.state().dist - 62)), null, 0.32);
    sc.coach.add({ t0: end0 - 0.1, rise: 0.2, hold: 1.0, fall: 0.3, pose: this.frame({ lh: [17, 140, 40], rh: [-17, 140, 40], lElb: 0.7, rElb: 0.7, lean: 0.16, head: [7, -7, 6] }), ease: 'smooth', tag: 'clinch' });
    if (!this.ghost) { const g = guardPose(this.myGuard); sc.me.add({ t0: end0 - 0.05, rise: 0.2, hold: 0.95, fall: 0.3, pose: { lh: [7, 141, 22], rh: [-7, 141, 21], lean: g.lean + 0.12, head: add3(g.head, [0, -4, 2]) }, ease: 'smooth', tag: 'clinch' }); }
    this.shout(end0, SPAR_SHOUTS.clinch, 2);
    const s2 = this.state();
    return this.place(end0 + 1.25, this.retreat(s2, 60), Fight.along(s2.me, s2.bot, -18), 0.42, 0.05);
  }

  // ---------- my attacks (Automatic mode; with the camera these are your real punches) ----------
  myAttackChoice(t, s) {
    if (this.ghost) {
      // the corner prompts you to lead; your real punches do the rest
      this.shout(t, this.rng.pick([SPAR_SHOUTS.jab, SPAR_SHOUTS.doubleJab, SPAR_SHOUTS.body, SPAR_SHOUTS.feintGo]), 1);
      return t + 0.8;
    }
    const g = this.myGuard;
    const pool = g === 'philly'
      ? { outside: ['1', '1b', '1-2', '1-1'], mid: ['1-2', '2', '1b-2', '2-3', '3-2', '1-2-3'], inside: ['3-2', '6-3', '2b-3', '3b-3'] }
      : { outside: ['1', '1-1', '1-2', '1b'], mid: ['1-2', '1-1-2', '1-2-3', '1b-2', '2-3-2', '1-2-3b'], inside: ['3-2', '3b-3', '6-3', '5-2-3'] };
    const r = s.dist < 118 ? 'inside' : s.dist < 165 ? 'mid' : 'outside';
    const myMixT = g === 'philly' ? { jab: 0.32, body: 0.14 } : DEFAULT_MIX;
    let combo = shapeByMix(this.rng, pickByMix(this.rng, pool[r], myMixT, this.myMix), myMixT, this.myMix, this.tier.maxCombo || 4);
    if (s.hisRopes) combo = this.rng.pick(['1-2-3', '1b-2-3', '2-3-2', '1-2-3b-3']);
    // At the higher levels I feint too, the same way he does: a feint, then the shot it opened (or I hold, draw his
    // lead and counter it). Champions feint a lot; club boxers hardly at all.
    const iq = this.tier.ringIQ ?? 0.5;
    if (r !== 'inside' && this.rng.chance(Math.min(0.7, this.tier.feint * (0.8 + 1.2 * iq)))) {
      if (this.rng.chance(0.2 * iq)) return this.myDraw(t, s);
      const f = this.pickW({ hand: 3, level: 1 + iq, shoulder: 0.8 + iq, foot: 1, head: 0.4 * iq });
      let tt = this.feintOn(this.sc.me, guardPose(g), f, t, false);
      if (iq > 0.7 && this.rng.chance(0.25)) tt = this.feintOn(this.sc.me, guardPose(g), this.rng.pick(['hand', 'level'].filter((x) => x !== f)), tt - 0.14, false);
      this.roundLog.push('myF:' + f);
      // he reacts to it sometimes (less the better he is): you see it work
      if (this.rng.chance(0.6 - 0.35 * iq)) {
        const bg = this.botG, up = f === 'level' ? [0, -7, 3] : [0, 4, -3];
        this.sc.coach.add({ t0: t + 0.1, rise: 0.1, hold: 0.06, fall: 0.2, pose: this.frame({ lh: add3(bg.lh, up), rh: add3(bg.rh, up), head: add3(bg.head, [0, -2, -2]) }), ease: 'smooth', tag: 'defence' });
      }
      return this.myAttack(tt - 0.12, this.feintFollow(f), { feinted: true });
    }
    // the counter-puncher bites on feints: feint first and counter his counter
    const mf = this.mistake('myFeint');
    if (mf) return this.punishWith(t, mf);
    // stepping in on the check-hook man
    if (r !== 'inside' && this.mistake('stepIn')) return this.punishWith(t, this.brain.mistakes.find((x) => x.trigger === 'stepIn'));
    return this.myAttack(t, combo, {});
  }
  // my draw: lead hand down, weight back, inviting his jab; he bites sometimes, I pull and counter it
  myDraw(t, s) {
    const g = guardPose(this.myGuard);
    this.sc.me.add({ t0: t, rise: 0.16, hold: 0.45, fall: 0.2, pose: { ...feintPose(g, 'draw').pose, lean: g.lean - 0.04 }, ease: 'smooth', tag: 'feint' });
    this.roundLog.push('myF:draw');
    const iq = this.tier.ringIQ ?? 0.5;
    if (s.range === 'outside' || !this.rng.chance(0.6 - 0.25 * iq)) return t + 0.8;
    // he jabs into it, I pull (or slip) it and come straight back with the right hand
    const e = this.hisAttack(t + 0.28, '1', { noLand: true, quiet: true, force: true, myDef: this.rng.chance(0.6) ? 'pull' : 'slip right' });
    return this.myAttack(Math.max(e - 0.32, t + 0.55), this.rng.pick(['2', '2-3', '1-2']), { quick: true, drawnHim: true });
  }
  // o: { open (his mistake: lands), mistake, stepIn, quick, exit, feinted, drawn (I bit on his draw), drawnHim }
  myAttack(t, combo, o = {}) {
    const sc = this.sc, me = sc.me, bot = sc.coach, T = this.tier, B = this.brain;
    const ps = combo.split('-');
    this.roundLog.push('a:' + combo);
    tallyMix(this.myMix, ps);
    this.lastMine = t;
    const g = guardPose(this.myGuard);
    let last = -1, anyDef = false, lastP = ps[0], end = t;
    if (!this.labelsOff) {
      sc.calls.push({ t0: t - 0.1, t1: t + 0.35 + ps.length * 0.3, text: combo.toUpperCase(), kind: 'hit' });
      sc.speech.push({ t: t - 0.3, text: speakCombo(ps), kind: 'combo' });
    }
    ps.forEach((p, i) => {
      const rise = isHook(p) || isUpper(p) ? 0.17 : 0.13;
      const tLand = i === 0 ? t + (o.quick ? 0.22 : 0.32) : last + (isHook(p) || isUpper(p) ? 0.33 : 0.27);
      // into range: a step with the first punch (a longer one if he is pulling straight back)
      const mr = me.rootAt(tLand - rise - 0.1), br = bot.rootAt(tLand - rise - 0.1);
      const dist = Math.hypot(mr.x - br.x, mr.z - br.z);
      const need = reachOf(p) - (o.stepIn && i === 0 ? 0 : 0);
      if (dist > need + 4 || (o.stepIn && i === 0)) {
        const d = Math.min(Math.max(dist - need, o.stepIn ? 26 : 0), i === 0 ? 75 : 22);
        const to = Fight.along(mr, br, d);
        to.rot = near(mr.rot, faceRot(to, br));
        me.moveRoot(tLand - rise - 0.14, 0.28, clampPos(to), { lift: 5 });
      }
      // his answer to this punch
      const out = this.hisDefence(p, o, i);
      if (!out.land) anyDef = true;
      this.lastFeetDef = !!out.feet;
      // aim: his head or body where it was when I let it go (a slip or a pull makes me miss)
      const J = jointsAt(bot, tLand);
      const tgt = isBody(p) ? v.lerp(J.hip, J.neck, 0.42) : isUpper(p) ? v.add(J.head, [0, -6, 0]) : J.head;
      const myRoot = me.rootAt(tLand);
      const local = worldToLocal(myRoot, tgt);
      const short = out.land ? (isBody(p) ? 13 : 10) : out.hand ? 22 : 8;
      local[2] -= short + GLOVE_REACH;
      const pp = punchPose(g, p, local);
      if (!this.ghost) {
        me.add({ t0: tLand - rise, rise, hold: 0.05, fall: 0.2, pose: pp.pose, arc: pp.arc, tag: 'punch', strike: (['1', '3', '5'].includes(p[0]) ? 'l' : 'r') + 'h', meta: { punch: p } });
        sc.fp.push({ kind: 'punch', hand: ['1', '3', '5'].includes(p[0]) ? 'l' : 'r', coachHand: null, punch: p, t0: tLand - rise, rise, hold: 0.04, fall: 0.18 });
        sc.sounds.push({ t: tLand - 0.07, name: 'exhale' });
      }
      this.hisReaction(tLand, p, out);
      this.tallyMine(p, out, tLand);
      this.myTimes.push(tLand);
      if (this.myTimes.length > 80) this.myTimes.splice(0, 40);
      last = tLand; lastP = p; end = tLand + 0.25;
    });
    // he answers if he made me miss
    if (o.drawn && anyDef) return this.hisAttack(last + 0.12, this.rng.pick(['2', '1-2', '2-3']), { counter: true });
    if (anyDef && !o.open && this.rng.chance(Math.min(0.92, T.counter * (B.tags.includes('counter') ? 1.25 : 1) * clamp(this.rk(), 0.6, 1.5) * (this.lastFeetDef ? 1.25 : 1)))) {
      const k = isBody(lastP) ? 'body' : isHook(lastP) || isUpper(lastP) ? 'hook' : 'straight';
      const c = this.rng.pick(B.counters[k] || ['2']);
      return this.hisAttack(last + 0.14, c, { counter: true });
    }
    // and I get out
    if (o.exit || (!o.quick && this.rng.chance(0.35 + 0.45 * (T.ringIQ ?? 0.5)))) end = this.myExit(end);
    return end;
  }
  // how he deals with one of my punches: { land, def, hand }
  hisDefence(p, o = {}, i = 0) {
    const T = this.tier, B = this.brain;
    // his mistake opened him up: a real chance, not a free hit
    if (o.open) { const q = T.ringIQ ?? 0.5; return this.rng.chance(i === 0 ? 0.55 + 0.25 * q : 0.4 + 0.2 * q) ? { land: true } : { land: false, def: 'block', hand: true }; }
    // you bit on his draw: he was waiting for exactly that jab
    if (o.drawn) return this.rng.chance(0.85) ? { land: false, def: this.rng.pick(['pull', 'slip', 'pull', 'parry']), hand: false } : { land: true };
    // my feint got a reaction out of him: the real shot finds him a beat late
    const bit = (o.feinted && this.rng.chance(0.75 - 0.45 * (T.ringIQ ?? 0.5))) || (o.drawnHim && i === 0 && this.rng.chance(0.7));
    // body shots land far more often than head shots (~2 in 3 vs ~2 in 5 at elite level) and the jab least of all
    const kindK = isBody(p) ? 0.62 : p[0] === '1' ? 1.08 : 1;
    const pDef = Math.min(0.92, T.defence * (i === 0 ? 1.1 : Math.pow(0.93, i)) * (bit ? 0.78 : 1) * kindK);
    // lower down, punches also just fall short or wide with nobody defending them (air shots: ~17-27% of punches
    // even at national level, Dunn 2017); at the top the distance is right almost every time
    const iq0 = T.ringIQ ?? 0.5;
    if (!bit && this.rng.chance(Math.max(0, 0.3 - 0.33 * iq0))) return { land: false, def: 'pull', hand: false, air: true };
    if (!this.rng.chance(pDef)) return { land: true };
    const w = { ...B.defence };
    const iq = T.ringIQ ?? 0.5;
    // elite winners defend with their feet (shift back, pivot) and counter; parrying is a loser's habit (Martusciello 2025)
    w.step = (w.step || 0) + 1.2 * iq;
    w.pivot = (w.pivot || 0) + 1.6 * iq;
    if (w.parry) w.parry *= 1.2 - 0.8 * iq;
    if (isBody(p)) return { land: false, def: this.rng.chance(0.7) ? 'elbow' : this.rng.chance(0.5) ? 'pivot' : 'step', hand: this.rng.chance(0.7) };
    if (isHook(p)) { delete w.slip; delete w.parry; delete w.catch; delete w.shoulder; }
    if (isUpper(p)) { delete w.slip; delete w.roll; delete w.shoulder; delete w.parry; }
    if (!isHook(p) && !isUpper(p)) delete w.roll;
    const k = this.pickW(Object.keys(w).length ? w : { block: 1 });
    const hand = ['block', 'catch', 'parry', 'shoulder', 'shell'].includes(k);
    return { land: false, def: k, hand, feet: k === 'step' || k === 'pivot' };
  }
  // his body answering my punch: a defence, or the punch landing
  hisReaction(t, p, out) {
    const bot = this.sc.coach;
    const q = this.southpaw ? flipSide(p) : p; // my punch as he sees it, in his own orthodox frame
    if (out.land) {
      const k = q[0];
      let add;
      if (isBody(q)) add = { hip: [0, -3, -4], lean: 0.13, head: [0, -4, 2] };
      else if (k === '3') add = { head: [7, -1, -2], tilt: 0.12, yaw: 0.12 };
      else if (k === '4') add = { head: [-7, -1, -2], tilt: -0.12, yaw: -0.12 };
      else if (isUpper(q)) add = { head: [0, 5, -4], lean: -0.1 };
      else add = { head: [0, 1, -7], lean: -0.07 };
      bot.add({ t0: t, rise: 0.05, hold: 0.03, fall: 0.38, fallEase: 'spring', add: this.frame(add), tag: 'impact' });
      this.sc.sounds.push({ t, name: 'land', body: isBody(q), punch: q });
      return;
    }
    const d = out.def;
    // live punches (camera) arrive as they land: his feet can't start before now
    const t0 = Math.max(t - 0.3, this.liveNow ?? -1e9);
    if (d === 'step') {
      const s = this.state();
      this.place(t0, this.retreat(s, 34), null, 0.3, 0, true);
      this.sc.sounds.push({ t, name: 'whoosh' });
      return;
    }
    if (d === 'pivot') {
      // off the line on his lead foot as it comes: it misses past him and he's at an angle to counter
      const s = this.state(), A = Fight.along;
      let dir = roomAt(A(s.bot, s.me, 0, 40)) >= roomAt(A(s.bot, s.me, 0, -40)) ? 1 : -1;
      if (this.rng.chance(0.3)) dir = -dir;
      const p = this.around(s.bot, s.me, dir, 34, Math.max(100, s.dist));
      bot.add({ t0, rise: 0.16, hold: 0.06, fall: 0.22, add: this.frame(bodyShift(7 * dir, -5, 0)), ease: 'smooth', tag: 'defence' });
      this.place(t0, roomAt(p) > 40 ? p : this.retreat(s, 26, 20 * dir), null, 0.28, 0, true);
      this.sc.sounds.push({ t, name: 'whoosh' });
      return;
    }
    const name = d === 'slip' ? (q[0] === '1' || q[0] === '3' ? 'slip right' : 'slip left') : d === 'shoulder' ? 'shoulder roll'
      : d === 'block' && isUpper(q) ? 'forearm' : d === 'elbow' ? 'elbow' : d;
    const dp = defencePose(this.botG, name, q);
    const rise = name.startsWith('roll') ? 0.24 : name === 'pull' ? 0.2 : 0.16;
    bot.add({ t0: t - rise + 0.02, rise, hold: 0.12, fall: 0.24, pose: this.frame(dp.pose), arc: dp.arc ? this.frame(dp.arc) : null, ease: 'smooth', tag: 'defence' });
    if (out.hand) this.sc.sounds.push({ t, name: 'blocked', punch: q });
    else this.sc.sounds.push({ t, name: 'whoosh' });
  }
  tallyMine(p, out, t) {
    const zone = zoneOf(p, false), kind = PUNCH_KIND(p);
    this.count((x) => {
      x.mine.thrown += 1; x.mine.kinds[kind] = (x.mine.kinds[kind] || 0) + 1;
      if (out.land) { x.mine.landed += 1; x.mine.zones[zone] = (x.mine.zones[zone] || 0) + 1; }
    });
    this.sc.marks.push({ kind: 'mine', t, punch: p, landed: !!out.land, def: out.def || null, zone });
  }

  // ---------- punishing his mistakes ----------
  // Automatic mode: my on-screen boxer does the counter the corner calls, and it lands.
  punishWith(t, m, o = {}) {
    if (!o.already) this.noteMistake(m, t, !this.ghost);
    if (this.ghost) return t + 0.6;
    const sc = this.sc;
    let tt = t;
    if (m.trigger === 'myFeint' || m.trigger === 'stepIn') {
      // feint (or a feint step in), he throws his counter, I defend it and counter the counter
      const g = guardPose(this.myGuard);
      const fp = feintPose(g, 'hand');
      sc.me.add({ t0: tt, rise: 0.12, hold: 0.1, fall: 0.18, pose: fp.pose, ease: 'smooth', tag: 'feint' });
      const his = m.trigger === 'stepIn' ? '3' : '2';
      tt = this.hisAttack(tt + 0.22, his, { mistake: { ...m, trigger: '_done' }, noLand: true, counter: true, quiet: true });
      return tt;
    }
    if (m.move) {
      const s = this.state(), A = Fight.along;
      tt = this.place(tt, null, A(s.me, s.bot, 6, m.move === 'step left' ? 28 : -28), 0.32, 0);
    }
    return this.myAttack(tt, m.mine, { open: true, stepIn: !!m.stepIn, exit: !!m.exit, quick: true });
  }
  punishRopes(t, s) {
    const m = this.mistake('ropes', false);
    this.noteMistake(m, t, !this.ghost);
    if (this.ghost) return t + 0.8;
    const g = guardPose(this.myGuard);
    this.sc.me.add({ t0: t, rise: 0.12, hold: 0.1, fall: 0.18, pose: feintPose(g, 'hand').pose, ease: 'smooth', tag: 'feint' });
    void s;
    return this.myAttack(t + 0.35, m.mine, { open: true, exit: true, quick: true });
  }

  // ---------- camera tracking: one of my real punches ----------
  // p: '1'..'6' with 'b' for body. fwd: how far forward the camera says I have moved (cm).
  onMyPunch(p, t, fwd = 0) {
    const s = { me: this.sc.me.rootAt(t), bot: this.sc.coach.rootAt(t) };
    const dist = Math.hypot(s.me.x - s.bot.x, s.me.z - s.bot.z) - Math.max(0, fwd);
    const zone = zoneOf(p, false), kind = PUNCH_KIND(p);
    if (dist > reachOf(p) + 26) {
      this.count((x) => { x.mine.thrown += 1; x.mine.kinds[kind] = (x.mine.kinds[kind] || 0) + 1; });
      return { short: true };
    }
    const open = t < this.openUntil;
    // he is mid-punch: counters land far more often
    const busy = this.sc.marks.some((m) => m.kind === 'def' && t > m.t0 - 0.05 && t < m.t + 0.1);
    const drawn = t < (this.drawUntil ?? -1) && !open;
    const out = open ? { land: this.rng.chance(0.85), def: 'block', hand: true } : busy && this.rng.chance(0.6) ? { land: true } : this.hisDefence(p, { drawn }, 0);
    this.liveNow = t;
    this.hisReaction(t + 0.04, p, out);
    this.liveNow = null;
    this.count((x) => {
      x.mine.thrown += 1; x.mine.kinds[kind] = (x.mine.kinds[kind] || 0) + 1;
      if (out.land) { x.mine.landed += 1; x.mine.zones[zone] = (x.mine.zones[zone] || 0) + 1; }
    });
    if (open && out.land && this.openMistake) { const id = this.openMistake.id; this.count((x) => { x.punished[id] = (x.punished[id] || 0) + 1; }); this.openUntil = -1; }
    // he answers when he made you miss, if nothing of his is already on the way
    if (!out.land && t + 0.2 > this.busyUntil && this.rng.chance(drawn ? 0.9 : this.tier.counter)) {
      const k = isBody(p) ? 'body' : isHook(p) || isUpper(p) ? 'hook' : 'straight';
      this.busyUntil = this.hisAttack(t + 0.22, this.rng.pick(this.brain.counters[k] || ['2']), { counter: true });
    }
    return out;
  }
  // camera tracking: one of his punches, judged by the tracker
  judged(mark, landed, how) {
    this.tallyHis(mark.his || mark.punch, mark.zone, landed, landed ? null : (how || mark.defence));
  }

  // ---------- frames ----------
  // a pose written in his own orthodox frame, put on his body (mirrored for the southpaw)
  frame(p) { return this.southpaw ? mirrorPartial(p) : p; }
}

// ---------- reports ----------
export function topKey(obj) { return Object.entries(obj || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || null; }
export function pct(a, b) { return b ? Math.round((100 * a) / b) : 0; }

// Between rounds: what he did most, the mistake he kept making, and two instructions.
export function cornerAdvice(fight, rs, guard) {
  const B = fight.brain, lines = [];
  const top = topKey(rs.his.kinds);
  if (top) lines.push(`He threw ${KIND_SAY[top]} most.`);
  const mId = topKey(rs.mistakes);
  const m = mId && B.mistakes.find((x) => x.id === mId);
  if (m) lines.push(`He keeps making one mistake: ${m.name.toLowerCase()}.`);
  const tips = [];
  if (m) tips.push(m.how[guard] || m.how.high);
  const zoneTop = topKey(rs.his.zones);
  if (zoneTop && rs.his.zones[zoneTop] >= 2) tips.push(ZONE_TIP[zoneTop]);
  if (rs.ropes >= 2) tips.push('Stay off the ropes: pivot out the moment you feel them.');
  tips.push(STYLE_TIP[B.tags[0]] || STYLE_TIP.counter);
  lines.push(`One: ${tips[0]}`);
  lines.push(`Two: ${tips.find((x, i) => i > 0 && x !== tips[0]) || 'Hands back to your face after every punch.'}`);
  return lines;
}
export const ZONE_TIP = {
  'head-r': 'Keep your right hand glued to your head for his lead hook.',
  'head-l': 'Lead glove up by your ear for his right hook.',
  'head-c': 'Move your head off the centre line after every combination.',
  'body-r': 'Keep your right elbow down on your liver.',
  'body-l': 'Keep your left elbow tight to your ribs.',
  'body-c': 'Bend your knees and take his body jab on the elbows.',
};
export const STYLE_TIP = STYLE_TIPS;
// every sentence the corner can say between rounds (for the pre-rendered voices)
export function adviceLines() {
  const out = new Set();
  for (const k of Object.values(KIND_SAY)) out.add(`He threw ${k} most.`);
  for (const b of Object.values(BRAINS)) for (const m of b.mistakes) {
    out.add(`He keeps making one mistake: ${m.name.toLowerCase()}.`);
    for (const g of ['high', 'philly']) out.add(`One: ${m.how[g]}`);
    out.add(m.call);
  }
  for (const x of [...Object.values(ZONE_TIP), ...Object.values(STYLE_TIP), 'Stay off the ropes: pivot out the moment you feel them.']) { out.add(`One: ${x}`); out.add(`Two: ${x}`); }
  out.add('Two: Hands back to your face after every punch.');
  return [...out];
}
export { fwdOf, leftOf };
