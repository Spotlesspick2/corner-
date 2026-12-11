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
import { guardPose, punchPose, defencePose, attackPose, coachWindPose, feintPose, isHook, isUpper, isBody } from './poses.js';
import { v, GLOVE_REACH } from './rig.js';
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
    this.sc = scene || createScene({ guard: this.myGuard, coachPose: base, coachBase: this.bot.guard,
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
  }

  // ---------- rounds ----------
  startRound(n, aggr) {
    this.round = n;
    this.aggr = aggr || 1;
    this.roundLog = [];
    this.log.push(this.roundLog);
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
    let end;
    // forced: off the ropes before anything else (Automatic mode does it for you; the corner calls it either way)
    if (s.myRopes && (this.rng.chance(0.55) || s.myCorner)) {
      this.shout(t, s.myCorner ? SPAR_SHOUTS.corner : SPAR_SHOUTS.ropes, 2);
      end = this.myPivotOut(t, s);
    } else {
      const w = {
        attack: B.lead * this.aggr * (s.myRopes ? 1.4 : 1) * (s.range === 'outside' ? 0.75 : 1),
        mine: (1 - B.lead) * (s.hisRopes ? 1.7 : 1) * (this.ghost ? 0.25 : 1),
        move: 0.6 + Math.min(1.2, Math.abs(s.dist - B.range) / 45),
        feint: T.feint * (B.feintMul || 1),
        clinch: B.clinch && s.dist < 118 ? 1.4 : 0,
        ropes: s.hisRopes && this.mistake('ropes') ? 1.2 : 0,
      };
      const kind = this.pickW(w);
      if (kind === 'attack') end = this.hisAttackChoice(t, s);
      else if (kind === 'mine') end = this.myAttackChoice(t, s);
      else if (kind === 'feint') end = this.hisFeint(t, s);
      else if (kind === 'clinch') end = this.clinch(t, s);
      else if (kind === 'ropes') end = this.punishRopes(t, s);
      else end = this.hisMove(t, s);
    }
    this.cornerTalk(t, this.state());
    const gap = this.rng.range(T.gap[0], T.gap[1]) / ((B.tempo || 1) * Math.max(0.7, this.aggr));
    // the Philly-shell man: slow, slow, then a sudden burst
    const k = B.bursts && this.rng.chance(0.25) ? 0.25 : 0.55;
    this.busyUntil = end;
    return end + gap * k;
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
  place(t, botTo, meTo, dur = 0.42, myDelay = 0.1) {
    const sc = this.sc;
    const b0 = sc.coach.lastRoot(), m0 = sc.me.lastRoot();
    const B = clampPos(botTo || b0), M = clampPos(meTo || m0);
    // never closer than a clinch, never further than a big step out of range
    const d = Math.hypot(M.x - B.x, M.z - B.z);
    if (d < 74) { const f = 74 / (d || 1); M.x = B.x + (M.x - B.x) * f; M.z = B.z + (M.z - B.z) * f; }
    const Bf = clampPos(B), Mf = clampPos(M);
    Bf.rot = near(b0.rot, faceRot(Bf, Mf));
    Mf.rot = near(m0.rot, faceRot(Mf, Bf));
    if (botTo || Math.abs(Bf.rot - b0.rot) > 0.02) sc.coach.moveRoot(t, dur, { x: Bf.x, z: Bf.z, rot: Bf.rot }, { lift: 6 });
    if (meTo || Math.abs(Mf.rot - m0.rot) > 0.02) sc.me.moveRoot(t + myDelay, dur, { x: Mf.x, z: Mf.z, rot: Mf.rot }, { lift: 5 });
    return t + myDelay + dur;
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
      const d = Math.max(18, Math.min(42, s.dist - (kind === 'pressure' ? RANGES.inside + 10 : B.range - 10)));
      const bot = A(s.bot, s.me, d);
      let me = null;
      // he walks me back: I give ground if I have it, otherwise I have to turn off the ropes
      if (kind === 'pressure' || s.dist - d < 105) me = s.behind > 40 ? A(s.me, s.bot, -Math.min(30, s.behind - 12)) : null;
      end = this.place(t, bot, me, 0.42, 0.12);
      const m = this.mistake('entry');
      if (m) end = this.punishWith(end - 0.25, m);
      else if (kind === 'pressure' && this.rng.chance(0.55 * this.aggr)) end = this.hisAttack(end + 0.05, this.comboFor(this.state()), {});
    } else if (kind === 'out') {
      const d = Math.min(38, s.hisBehind - 10);
      end = this.place(t, A(s.bot, s.me, -Math.max(12, d)), null, 0.4);
      // I follow him (take the centre) about half the time
      if (!this.ghost || true) {
        const s2 = this.state();
        if (s2.dist > (B.tags.includes('outboxer') ? 165 : 175) && this.rng.chance(0.65)) {
          end = this.place(end + 0.05, null, A(s2.me, s2.bot, Math.min(32, s2.dist - 140)), 0.36, 0);
          if (B.tags.includes('outboxer')) this.shout(t, SPAR_SHOUTS.cutOff, 1);
        }
      }
      const m = this.mistake('afterCombo', false) && null; void m;
    } else if (kind === 'circleL' || kind === 'circleR') {
      const dir = kind === 'circleL' ? 1 : -1;
      const sideStep = 34 * dir;
      const to = A(s.bot, s.me, s.dist - Math.max(110, Math.min(200, B.range)), sideStep);
      end = this.place(t, to, null, 0.44);
      const m = this.mistake('circle');
      if (m && m.dir === (dir > 0 ? 'L' : 'R')) end = this.punishWith(end - 0.1, m);
      else if (this.rng.chance(0.25)) this.shout(t + 0.2, SPAR_SHOUTS.turn, 1);
    } else if (kind === 'cut') {
      // cut off my escape: step forward and across to the side I have more room on
      const lft = A(s.me, s.bot, 0, 40), rgt = A(s.me, s.bot, 0, -40);
      const room = (p) => Math.min(LIMIT - Math.abs(p.x), LIMIT - Math.abs(p.z));
      const side = room(lft) > room(rgt) ? -1 : 1; // his side that covers my open side
      end = this.place(t, A(s.bot, s.me, Math.min(30, s.dist - 120), 24 * side), null, 0.42);
    } else {
      // still: rhythm, a touch of head movement, reading me
      this.sc.coach.add({ t0: t, rise: 0.25, hold: 0.3, fall: 0.3, pose: this.frame({ head: add3(this.botG.head, [this.rng.range(-4, 4), -2, 2]) }), ease: 'smooth', tag: 'idle' });
      end = t + 0.7;
    }
    return end;
  }
  // me: off the ropes / out of the corner, at an angle
  myPivotOut(t, s) {
    const A = Fight.along;
    const lft = A(s.me, s.bot, 6, 48), rgt = A(s.me, s.bot, 6, -48);
    const room = (p) => Math.min(LIMIT - Math.abs(p.x), LIMIT - Math.abs(p.z));
    const to = room(lft) >= room(rgt) ? lft : rgt;
    this.roundLog.push('pivot-out');
    // he follows to keep me there if he's smart
    const end = this.place(t, null, to, 0.5, 0);
    if (this.rng.chance(this.tier.ringIQ * 0.6)) {
      const s2 = this.state();
      return this.place(end, A(s2.bot, s2.me, Math.min(25, s2.dist - this.brain.range + 20), 0), null, 0.38);
    }
    return end;
  }
  myExit(t) {
    const s = this.state(), A = Fight.along;
    const mv = EXIT_MOVE[this.myGuard] || 'pivot left';
    let to;
    if (mv.startsWith('pivot') && s.behind > 30) to = A(s.me, s.bot, -8, mv === 'pivot left' ? 34 : -34);
    else to = A(s.me, s.bot, -Math.min(32, Math.max(0, s.behind - 10)), 0);
    return this.place(t, null, to, 0.4, 0);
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
    // last round of a competition: more and longer combinations
    let c = this.rng.pick(list);
    if (this.aggr > 1.2 && c.split('-').length < T.maxCombo && this.rng.chance(0.35)) {
      const more = this.rng.pick(B.attacks.mid.filter((x) => x.split('-').length <= T.maxCombo)) || '1-2';
      if (more.split('-').length > c.split('-').length) c = more;
    }
    return c;
  }
  hisAttackChoice(t, s) {
    const combo = this.comboFor(s);
    // set-up: feint first (higher tiers)
    if (this.rng.chance(this.tier.feint * 0.5)) t = this.hisFeint(t, s, true) + 0.05;
    return this.hisAttack(t, combo, {});
  }
  // his combination at me. o: { counter, mistake }
  hisAttack(t, combo, o = {}) {
    const sc = this.sc, me = sc.me, bot = sc.coach, T = this.tier, B = this.brain;
    combo = this.allowCombo(combo);
    if (!combo) return t + 0.3;
    const ps = combo.split('-');
    this.roundLog.push('A:' + combo);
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
      const landed = !this.ghost && !forced && !o.noLand && this.rng.chance(T.land * (o.counter ? 1.25 : 1) * Math.min(1.3, this.aggr));
      aim = [aim[0], aim[1], aim[2] - (landed ? 8 : 14)];
      const ap = attackPose(p, aim);
      const wind = coachWindPose(p);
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
      const hand = this.southpaw ? (ap.hand === 'lh' ? 'rh' : 'lh') : ap.hand;
      if (!this.labelsOff) bot.addFx(tStart, tImpact + 0.08, hand[0] + 'Glow', true);
      sc.sounds.push({ t: tImpact - 0.11, name: 'whoosh' });
      // my side: the punch as it arrives, in orthodox-vs-orthodox terms
      const myP = this.southpaw ? flipSide(p) : p;
      const def = forced ? m.def[this.myGuard] : this.myDefence(myP);
      if (!this.ghost) {
        if (landed) this.myHit(tImpact, myP);
        else this.myDefend(tImpact, def, myP);
      }
      if (!this.labelsOff && !this.ghost) sc.calls.push({ t0: tStart, t1: tImpact + 0.3, text: defenceCall(def) + '!', kind: 'def' });
      const zone = zoneOf(p, this.southpaw);
      sc.marks.push({ kind: 'def', t: tImpact, t0: tStart, punch: myP, his: p, defence: def, spar: true, landed, zone, attackHand: hand });
      if (!this.ghost) this.tallyHis(p, zone, landed, def);
      outcomes.push({ p, landed, tImpact });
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
        this.place(lastImpact + 0.25, Fight.along(s.bot, s.me, -32), null, 0.35);
      }
      this.noteMistake(m, (m.tell ? lastStart - 0.35 : lastStart), !this.ghost);
      if (!this.ghost) end = this.punishWith(lastImpact + 0.2, m, { already: true });
      return end;
    }
    // his exit, his way
    const s = this.state();
    if (B.tags.includes('outboxer') || (B.tags.includes('counter') && this.rng.chance(0.6))) {
      const side = (B.move.circleL || 0) >= (B.move.circleR || 0) ? 1 : -1;
      end = this.place(end, Fight.along(s.bot, s.me, -Math.min(36, s.hisBehind - 8), 22 * side), null, 0.38);
    } else if (B.tags.includes('volume') && this.rng.chance(0.5)) {
      end = this.place(end, Fight.along(s.bot, s.me, -22, this.rng.chance(0.5) ? 18 : -18), null, 0.36);
    }
    // Automatic mode: I answer some of his combinations with the textbook counter
    if (!this.ghost && !outcomes.some((x) => x.landed) && this.rng.chance(0.42)) {
      const last = this.southpaw ? flipSide(ps[ps.length - 1]) : ps[ps.length - 1];
      const rows = (COUNTERS[this.myGuard] || COUNTERS.high)[last] || COUNTERS.high['2'];
      const answer = this.rng.pick(rows[0][1]);
      end = this.myAttack(Math.max(end - 0.25, lastImpact + 0.12), answer, { quick: true });
    } else if (!this.ghost && outcomes.some((x) => x.landed)) {
      this.shout(end, this.rng.pick([SPAR_SHOUTS.handsUp, SPAR_SHOUTS.moveHead, SPAR_SHOUTS.chin, SPAR_SHOUTS.breathe]), 1);
    }
    return end;
  }
  // the defence my on-screen boxer uses: mostly the clean hand defence of my guard, sometimes the head
  myDefence(p) {
    const pickFrom = (a) => this.rng.pick(a);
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
    this.sc.sounds.push({ t, name: 'hitMe', power: isBody(p) ? 0.8 : 1 });
  }
  tallyHis(p, zone, landed, def) {
    const kind = PUNCH_KIND(p);
    this.count((x) => {
      x.his.thrown += 1; x.his.kinds[kind] = (x.his.kinds[kind] || 0) + 1;
      if (landed) { x.his.landed += 1; x.his.zones[zone] = (x.his.zones[zone] || 0) + 1; } else if (def) x.defences[def] = (x.defences[def] || 0) + 1;
    });
  }

  // ---------- his feints ----------
  hisFeint(t, s, setup = false) {
    const B = this.brain;
    const f = this.rng.pick(['hand', 'shoulder', 'foot', 'level', 'hand']);
    const fp = feintPose(this.botG, f);
    this.sc.coach.add({ t0: t, rise: 0.12, hold: 0.12, fall: 0.18, pose: this.frame(fp.pose), ease: 'smooth', tag: 'feint' });
    this.roundLog.push('F:' + f);
    let end = t + 0.42;
    // a flinch from me now and then: a feint works because you react to it
    if (!this.ghost && this.rng.chance(0.3)) {
      const g = guardPose(this.myGuard);
      this.sc.me.add({ t0: t + 0.1, rise: 0.1, hold: 0.06, fall: 0.18, pose: { lh: add3(g.lh, [0, 4, -4]), rh: add3(g.rh, [0, 4, -4]), head: add3(g.head, [0, -2, -2]) }, ease: 'smooth', tag: 'defence' });
      if (this.rng.chance(0.4)) this.shout(t + 0.3, SPAR_SHOUTS.feints, 1);
    }
    if (setup) return end;
    const m = this.mistake('feint');
    if (m) { this.noteMistake(m, t, !this.ghost); if (!this.ghost) end = this.punishWith(t + 0.12, m, { already: true }); return end; }
    if (this.rng.chance(0.55)) end = this.hisAttack(t + 0.32, this.comboFor(s), {});
    void B;
    return end;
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
    return this.place(end0 + 1.25, Fight.along(s2.bot, s2.me, -60), Fight.along(s2.me, s2.bot, -18), 0.42, 0.05);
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
    let combo = this.rng.pick(pool[r]);
    if (s.hisRopes) combo = this.rng.pick(['1-2-3', '1b-2-3', '2-3-2', '1-2-3b-3']);
    // the counter-puncher bites on feints: feint first and counter his counter
    const mf = this.mistake('myFeint');
    if (mf) return this.punishWith(t, mf);
    // stepping in on the check-hook man
    if (r !== 'inside' && this.mistake('stepIn')) return this.punishWith(t, this.brain.mistakes.find((x) => x.trigger === 'stepIn'));
    return this.myAttack(t, combo, {});
  }
  // o: { open (his mistake: lands), mistake, stepIn, quick, exit }
  myAttack(t, combo, o = {}) {
    const sc = this.sc, me = sc.me, bot = sc.coach, T = this.tier, B = this.brain;
    const ps = combo.split('-');
    this.roundLog.push('a:' + combo);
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
      last = tLand; lastP = p; end = tLand + 0.25;
    });
    // he answers if he made me miss
    if (anyDef && !o.open && this.rng.chance(T.counter * (B.tags.includes('counter') ? 1.25 : 1))) {
      const k = isBody(lastP) ? 'body' : isHook(lastP) || isUpper(lastP) ? 'hook' : 'straight';
      const c = this.rng.pick(B.counters[k] || ['2']);
      return this.hisAttack(last + 0.14, c, { counter: true });
    }
    // and I get out
    if (o.exit || (!o.quick && this.rng.chance(0.45))) end = this.myExit(end);
    return end;
  }
  // how he deals with one of my punches: { land, def, hand }
  hisDefence(p, o = {}, i = 0) {
    const T = this.tier, B = this.brain;
    if (o.open) return { land: this.rng.chance(0.9), def: 'block', hand: true };
    const pDef = Math.min(0.92, T.defence * (i === 0 ? 1.1 : Math.pow(0.86, i)) * (o.vsLive ? 1 : 1));
    if (!this.rng.chance(pDef)) return { land: true };
    const w = { ...B.defence };
    if (isBody(p)) return { land: false, def: this.rng.chance(0.8) ? 'elbow' : 'step', hand: true };
    if (isHook(p)) { delete w.slip; delete w.parry; delete w.catch; delete w.shoulder; }
    if (isUpper(p)) { delete w.slip; delete w.roll; delete w.shoulder; delete w.parry; }
    if (!isHook(p) && !isUpper(p)) delete w.roll;
    const k = this.pickW(Object.keys(w).length ? w : { block: 1 });
    const hand = ['block', 'catch', 'parry', 'shoulder', 'shell'].includes(k);
    return { land: false, def: k, hand };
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
      this.sc.sounds.push({ t, name: 'thud', power: isBody(p) ? 0.8 : 1 });
      return;
    }
    const d = out.def;
    if (d === 'step') {
      const s = this.state();
      this.place(t - 0.3, Fight.along(s.bot, s.me, -Math.min(34, s.hisBehind - 6)), null, 0.32);
      this.sc.sounds.push({ t, name: 'whoosh' });
      return;
    }
    const name = d === 'slip' ? (q[0] === '1' || q[0] === '3' ? 'slip right' : 'slip left') : d === 'shoulder' ? 'shoulder roll'
      : d === 'block' && isUpper(q) ? 'forearm' : d === 'elbow' ? 'elbow' : d;
    const dp = defencePose(this.botG, name, q);
    const rise = name.startsWith('roll') ? 0.24 : name === 'pull' ? 0.2 : 0.16;
    bot.add({ t0: t - rise + 0.02, rise, hold: 0.12, fall: 0.24, pose: this.frame(dp.pose), arc: dp.arc ? this.frame(dp.arc) : null, ease: 'smooth', tag: 'defence' });
    if (out.hand) this.sc.sounds.push({ t, name: 'hitMe', power: 0.4 });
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
    const out = open ? { land: this.rng.chance(0.85), def: 'block', hand: true } : busy && this.rng.chance(0.6) ? { land: true } : this.hisDefence(p, {}, 0);
    this.hisReaction(t + 0.04, p, out);
    this.count((x) => {
      x.mine.thrown += 1; x.mine.kinds[kind] = (x.mine.kinds[kind] || 0) + 1;
      if (out.land) { x.mine.landed += 1; x.mine.zones[zone] = (x.mine.zones[zone] || 0) + 1; }
    });
    if (open && out.land && this.openMistake) { const id = this.openMistake.id; this.count((x) => { x.punished[id] = (x.punished[id] || 0) + 1; }); this.openUntil = -1; }
    // he answers when he made you miss, if nothing of his is already on the way
    if (!out.land && t + 0.2 > this.busyUntil && this.rng.chance(this.tier.counter)) {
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
