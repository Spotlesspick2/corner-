// Animation track for one actor: a base pose plus time-windowed pose actions and root moves.
// A pose is a pure function of time, so slow motion, replays and scrubbing come for free.
//
// Real-movement rules built in here:
//  - Punches run through the kinetic chain: feet and hips start first, the shoulders follow and the fist
//    arrives last, turning over in the final stretch. On the way back the
//    hand leads and snaps a touch past the guard before it settles.
//  - Footwork never slides a planted foot: during a root move each foot stays fixed on the floor until
//    its own turn to step (lead foot first going forward, rear foot first going back, the near foot first
//    going sideways), then lifts a few cm and is placed down again. Pivots turn on the ball of the
//    planted foot.
//  - Idle life: rhythm through the knees, a little weight shift and head movement, the lead hand pawing,
//    breathing in the shoulders.
import { BONES, lerp, ease, easeOut, bodyShift, localJoints } from './rig.js';

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const TAU = Math.PI * 2;

function blendInto(out, target, w, only) {
  for (const k in target) {
    if (only && !only(k)) continue;
    const tv = target[k];
    const ov = out[k];
    if (Array.isArray(tv)) {
      const base = Array.isArray(ov) ? ov : tv;
      out[k] = [lerp(base[0], tv[0], w), lerp(base[1], tv[1], w), lerp(base[2], tv[2], w)];
    } else if (typeof tv === 'number') {
      out[k] = lerp(typeof ov === 'number' ? ov : tv, tv, w);
    }
  }
}

function addInto(out, add, w) {
  for (const k in add) {
    const a = add[k];
    if (Array.isArray(a)) {
      const o = out[k] || [0, 0, 0];
      out[k] = [o[0] + a[0] * w, o[1] + a[1] * w, o[2] + a[2] * w];
    } else if (typeof a === 'number') out[k] = (out[k] || 0) + a * w;
  }
}

// ---- kinetic chain ----
const GROUP = {
  hip: 'lower', hipYaw: 'lower', lf: 'lower', rf: 'lower', lfa: 'lower', rfa: 'lower',
  yaw: 'torso', lean: 'torso', tilt: 'torso', lSh: 'torso', rSh: 'torso', head: 'torso',
  lh: 'hand', rh: 'hand', lElb: 'hand', rElb: 'hand',
  lRoll: 'roll', rRoll: 'roll',
};
// windows as fractions of the rise (r) and of the fall (f)
const CHAIN = {
  lower: { r: [0, 0.7], f: [0.15, 1] },
  torso: { r: [0.06, 0.9], f: [0.05, 0.95] },
  hand: { r: [0.15, 1], f: [0, 0.78] },
  roll: { r: [0.5, 1], f: [0, 0.6] },
};
const CHAIN_TAGS = new Set(['punch', 'attack']);
const bodyArc = u => (4 * u * (1 - u)) ** 2;
// Ease away from the guard without flattening the last part of a hook
// or uppercut. Those paths must still travel across or up at contact.
function gloveArc(u) {
  const launch = Math.min(1, 4 * u);
  return Math.sin(Math.PI * u) * launch * (2 - launch);
}
// Peak extension speed before contact, with some velocity left at the pad.
const punchCurve = (u) => u * u * (2.2 - 1.2 * u);
// return to guard with a small snap past it, then settle
const snapBack = (u) => 1 - ease(u) - 0.07 * Math.sin(Math.PI * u) * u * u;
// a struck mitt or a jolted body: quick give, a damped wobble back
const spring = (u) => Math.exp(-3.2 * u) * Math.cos(2.6 * Math.PI * u) * (1 - u);

// Rotate around the ball of the moving shoe, in the same local frame as
// the leg solver. The stance or step provides the reference heading.
function turnBoot(foot, from, to) {
  const radius = BONES.toeReach * BONES.ballFraction;
  foot[0] += radius * (Math.sin(from) - Math.sin(to));
  foot[2] += radius * (Math.cos(from) - Math.cos(to));
}

// At full stride the hips can outrun the rear leg. Roll onto the toes
// before the leg solver straightens the knee and drags the ankle inwards.
function rollHeel(foot, lift, x, y, z) {
  const reach = BONES.thigh + BONES.shin - 0.4;
  const vertical2 = reach * reach - (foot[0] - x) ** 2 - (foot[2] - z) ** 2;
  const height = y - BONES.ankle - foot[1];
  if (height * height <= vertical2) return;
  const extra = height - Math.sqrt(Math.max(0, vertical2));
  // Ease into the correction over the first half centimetre.
  const rise = extra < 0.5 ? extra * extra : extra - 0.25;
  foot[1] = Math.max(foot[1], Math.min(foot[1] + rise, (lift || 0) + BONES.maxHeelRise));
}

const toW = (r, p) => {
  const c = Math.cos(r.rot), s = Math.sin(r.rot);
  return [p[0] * c + p[2] * s + r.x, -p[0] * s + p[2] * c + r.z];
};
const toL = (r, w) => {
  const dx = w[0] - r.x, dz = w[1] - r.z;
  const c = Math.cos(r.rot), s = Math.sin(r.rot);
  return [dx * c - dz * s, dx * s + dz * c];
};
// world facing of each foot: left toe angle = +lfa, right = -rfa (local), plus the root turn
const angW = (b, f, r) => (f === 'lf' ? b.lfa : -b.rfa) + r.rot;

// Both feet pass through neutral while the guard changes sides. Bring
// both hands into cover through the middle of a long or low guard switch.
function switchGuard(plan, u) {
  const stance = { ...plan.b0 };
  blendInto(stance, plan.b1, ease(u));
  const cover = Math.sin(Math.PI * u) ** 2;
  for (const side of ['lh', 'rh']) {
    const hand = stance[side];
    hand[0] = lerp(hand[0], side === 'lh' ? 11 : -11, cover);
    hand[1] = lerp(hand[1], Math.max(hand[1], stance.hip[1] + 50), cover);
    hand[2] = lerp(hand[2], 28, cover);
  }
  return stance;
}

export class Track {
  constructor(base, root, opts = {}) {
    this.base = base;
    this.baseChanges = []; // {t, base}
    this.actions = [];
    this.roots = [{ t0: -1e9, dur: 0, from: { ...root }, to: { ...root } }];
    this.fx = []; // {t0, t1, key, value}
    this.bounce = opts.bounce ?? 2.2;
    this.bounceHz = opts.bounceHz ?? 1.9;
    this.bounces = []; // {t0, t1, amp, hz}
    this.phase = opts.phase || 0;
    this.sway = opts.sway ?? 1;
    // his rhythm (RHYTHMS): how much of the time he bounces, and his own head/upper-body motion
    this.rhythm = opts.rhythm || null;
    this.fatigue = 0; // 0..1: later rounds bounce less and the hands drift down (studies of elite bouts)
    // optional offset for the guard hands only ({lead, rear}); punches still land on their absolute targets.
    // First-person view uses it to sit the gloves a little lower and wider so you can see past them.
    this.handBias = null;
  }

  setBase(t, base) { this.baseChanges.push({ t, base }); this.baseChanges.sort((a, b) => a.t - b.t); }
  baseAt(t) {
    let b = this.base;
    for (const c of this.baseChanges) if (c.t <= t) b = c.base;
    return b;
  }

  // action: {t0, rise, hold, fall, pose, add, arc, ease:'out'|'smooth', fallEase:'spring', tag, meta}
  add(a) {
    const act = { rise: 0.15, hold: 0.05, fall: 0.2, ...a };
    act.t1 = act.t0 + act.rise + act.hold + act.fall;
    act.chain = act.chain ?? CHAIN_TAGS.has(act.tag);
    this.actions.push(act);
    return act;
  }

  addFx(t0, t1, key, value = true) { this.fx.push({ t0, t1, key, value }); }

  // Keep the discrete orientation for the hit target. Turn the visible
  // pad with its presenting arm and let it settle after the catch.
  addMitt(side, value, t0, rise, impact) {
    this.fx.push({ t0, t1: impact + 0.3, key: side + 'Mitt', value, rise, turn: side + 'Turn' });
  }

  addBounce(t0, t1, amp, hz) { this.bounces.push({ t0, t1, amp, hz }); }

  // Root move. to: {x,z,rot} absolute.
  moveRoot(t0, dur, to, opts = {}) {
    const from = this.rootAt(t0);
    const r = { t0, dur, from, to: { ...from, ...to }, lift: opts.lift ?? 7, pivot: opts.pivot || null, quiet: !!opts.quiet };
    if (opts.corner) r.corner = opts.corner;
    if (opts.quickLead) r.quickLead = true;
    this.roots.push(r);
    this.roots.sort((a, b) => a.t0 - b.t0);
    if (this.onMove && !r.quiet && dur > 0) this.onMove(r, this._stepPlan(r));
  }

  lastRoot() { return this.roots[this.roots.length - 1].to; }

  _moveAt(t) {
    let cur = this.roots[0];
    for (const r of this.roots) {
      if (r.t0 > t) break;
      cur = r;
    }
    return cur;
  }

  rootAt(t, cur = this._moveAt(t)) {
    const u = cur.dur > 0 ? Math.min(1, Math.max(0, (t - cur.t0) / cur.dur)) : 1;
    // Overlap the two weight transfers without stopping the hips at
    // the corner. Keep both endpoints and the scheduled arrival time.
    if (cur.corner && u < 1) {
      const back = ease(u / 0.64), across = ease((u - 0.19) / 0.81);
      const [x, z] = cur.corner;
      return {
        x: lerp(cur.from.x, x, back) + (cur.to.x - x) * across,
        z: lerp(cur.from.z, z, back) + (cur.to.z - z) * across,
        rot: lerp(cur.from.rot, cur.to.rot, across),
        stepU: u, lift: cur.lift,
      };
    }
    const e = ease(u);
    return {
      x: lerp(cur.from.x, cur.to.x, e),
      z: lerp(cur.from.z, cur.to.z, e),
      rot: lerp(cur.from.rot, cur.to.rot, e),
      stepU: u < 1 ? u : -1,
      lift: cur.lift || 0,
    };
  }

  // vertical bounce offset (cm, <= 0) at time t: cameras use it to steady first-person view
  bounceAt(t) {
    let amp = this.bounce, hz = this.bounceHz;
    const R = this.rhythm;
    if (R) { amp = R.amp; hz = R.hz; }
    for (const b of this.bounces) if (t >= b.t0 && t <= b.t1) { amp = b.amp; hz = b.hz; }
    if (R) {
      // real boxers don't bounce like a metronome: spells of bouncing on the balls of the feet alternate with
      // flatter, stepping spells (elite rounds: roughly a third of the time each), and they bounce less as
      // they tire
      const tt = t + this.phase * 7.3;
      const slow = 0.5 + 0.3 * Math.sin(tt * TAU * 0.071) + 0.2 * Math.sin(tt * TAU * 0.163 + 1.3);
      const on = smooth01((slow - (1 - R.share)) / 0.18 + 0.5);
      amp *= (R.flat ?? 0.3) + (1 - (R.flat ?? 0.3)) * on;
      amp *= 1 - 0.35 * this.fatigue;
    }
    // a bounce is a small hop: the body floats at the top and the knees absorb a quick dip at each landing
    const p = (((t + this.phase) * hz) % 1 + 1) % 1;
    // Zero vertical speed at both reversals. A squared cosine keeps the
    // float long without the old velocity spike at the bottom of the dip.
    const load = 0.5 + 0.5 * Math.cos(TAU * p);
    return -amp * load * load;
  }

  envelope(a, t) {
    if (t < a.t0 || t > a.t1) return 0;
    const r = t - a.t0;
    if (r < a.rise) {
      const u = r / a.rise;
      return a.ease === 'smooth' ? ease(u) : easeOut(u);
    }
    if (r < a.rise + a.hold) return 1;
    const u = (r - a.rise - a.hold) / a.fall;
    return a.fallEase === 'spring' ? spring(u) : 1 - ease(u);
  }

  // per-channel envelope for kinetic-chain actions
  chainEnv(a, t, group) {
    if (t < a.t0 || t > a.t1) return 0;
    const c = CHAIN[group];
    const r = t - a.t0;
    if (r < a.rise) {
      const u = clamp01((r / a.rise - c.r[0]) / (c.r[1] - c.r[0]));
      // Straight punches turn over before impact. Hooks continue turning
      // through the catch. Keep the authored arc and exact landing key.
      if (group === 'roll' && a.tag === 'punch' && /^[12]/.test(a.meta?.punch)) return ease(Math.min(1, u / 0.86));
      // As the elbow straightens, even a millimetre of extra reach
      // produces a large change in its angle. Ease through that last
      // part of a straight while retaining the exact contact time.
      if (group === 'hand' && a.tag === 'punch' && /^[12]/.test(a.meta?.punch)) return punchCurve(u) + 0.8 * u ** 4 * (1 - u);
      return group === 'hand' ? punchCurve(u) : ease(u);
    }
    if (r < a.rise + a.hold) return 1;
    const u = clamp01(((r - a.rise - a.hold) / a.fall - c.f[0]) / (c.f[1] - c.f[0]));
    return group === 'hand' ? snapBack(u) : 1 - ease(u);
  }

  poseAt(t) {
    const mv = this._moveAt(t), root = this.rootAt(t, mv);
    const plan = root.stepU >= 0 ? this._stepPlan(mv) : null;
    const base = plan?.switching ? switchGuard(plan, root.stepU) : this.baseAt(t);
    const pose = { ...base };
    for (const k in base) if (Array.isArray(base[k])) pose[k] = base[k].slice();
    // rhythm: a light bounce through the knees
    pose.hip = [pose.hip[0], pose.hip[1] + this.bounceAt(t), pose.hip[2]];
    let exhalation = 0;
    // idle life: weight shift, head movement, the lead hand pawing, breathing
    if (this.sway > 0) {
      const s = this.sway, tt = t + this.phase * 3.1;
      const sn = (hz, ph = 0) => Math.sin(tt * TAU * hz + ph);
      pose.hip[0] += 1.1 * s * sn(0.47, 0.4);
      pose.head = [pose.head[0] + 1.3 * s * sn(0.47, 1.1), pose.head[1] + 0.5 * s * sn(0.94, 0.3), pose.head[2] + 0.7 * s * sn(0.31, 2.0)];
      pose.yaw += 0.035 * s * sn(0.39, 0.7);
      if (pose.lh) pose.lh = [pose.lh[0] + 0.6 * s * sn(0.83, 2.2), pose.lh[1] + 1.0 * s * sn(0.83, 0.5), pose.lh[2] + 2.0 * s * sn(0.61, 1.3)];
      if (pose.rh) pose.rh = [pose.rh[0], pose.rh[1] + 0.6 * s * sn(0.71, 1.7), pose.rh[2] + 0.8 * s * sn(0.53, 0.2)];
      const phase = tt * TAU * 0.26 + 0.9;
      const breath = 0.45 * s * Math.sin(phase);
      // Air leaves as the shoulders descend. Keep this out of the scored pose.
      exhalation = Math.max(0, -Math.cos(phase));
      pose.lSh = (pose.lSh || 0) + breath; pose.rSh = (pose.rSh || 0) + breath;
      const R = this.rhythm;
      if (R && R.weave) {
        // the pressure fighter's bob and weave: a U under an imaginary rope, side to side, low through the
        // middle and up at each side. The whole body does it (knees, hips, trunk, guard), never the neck alone.
        const ph = sn(R.weaveHz || 0.55, 0.2);
        const dx = R.weave * s * ph, dy = -(R.weaveDip ?? R.weave * 0.6) * s * (1 - ph * ph);
        addInto(pose, bodyShift(dx, dy, -0.3 * dy), 1);
      }
      if (R && R.rock) {
        // the shoulder-roll man rocks his weight back and forth over the rear leg, reading you
        const k = R.rock * s * sn(R.rockHz || 0.45, 1.7);
        addInto(pose, bodyShift(-1.2 * k, 0, 3.2 * k, { guard: 0.5 }), 1);
        pose.yaw += 0.03 * k;
      }
      if (R && R.level) {
        // the Cuban's level changes and hand feints: a dip through the knees and a pawing lead hand every few seconds
        const k = Math.max(0, sn(R.levelHz || 0.21, 0.4)) ** 6 * R.level * s;
        addInto(pose, bodyShift(0, -6 * k, 2 * k, { guard: 0.6 }), 1);
        if (pose.lh) pose.lh = [pose.lh[0], pose.lh[1] - 2 * k, pose.lh[2] + 6 * k];
      }
      if (this.fatigue > 0 && pose.lh && pose.rh) {
        // hands drift down as the rounds go on
        pose.lh = [pose.lh[0], pose.lh[1] - 4 * this.fatigue, pose.lh[2]];
        pose.rh = [pose.rh[0], pose.rh[1] - 3 * this.fatigue, pose.rh[2]];
      }
    }
    let biasOf = null, guardPoseNow = null;
    if (this.handBias) {
      const leadK = pose.lh[2] >= pose.rh[2] ? 'lh' : 'rh';
      const sx = leadK === 'lh' ? 1 : -1;
      const B = this.handBias;
      biasOf = (k, p) => { const b = k === leadK ? B.lead : B.rear; return [p[0] + b[0] * sx, p[1] + b[1], p[2] + b[2]]; };
      pose.lh = biasOf('lh', pose.lh); pose.rh = biasOf('rh', pose.rh);
      guardPoseNow = { ...pose };
    }
    const active = [];
    for (const a of this.actions) {
      if (t < a.t0 || t > a.t1) continue;
      active.push(a);
    }
    active.sort((a, b) => a.t0 - b.t0);
    let striking = false, stepIn = 0;
    for (const a of active) {
      if (a.chain) {
        let ap = a.pose;
        if (ap && CHAIN_TAGS.has(a.tag)) striking = true;
        // the hand that is not striking keeps its guard offset
        if (ap && biasOf && a.strike) {
          const k = a.strike === 'lh' ? 'rh' : 'lh';
          if (ap[k]) ap = { ...ap, [k]: biasOf(k, ap[k]) };
        }
        // The guard hand shares the timing of the striking glove, but
        // the knees and head move earlier. Follow that vertical difference
        // through loading and recovery. First-person has its own offset.
        const free = !guardPoseNow && a.strike && (a.strike === 'lh' ? 'rh' : 'lh');
        const ride = free && ap?.[free] && ap.head;
        const startHip = ride ? pose.hip[1] : 0, startHead = ride ? pose.head[1] : 0;
        let handWeight = 0;
        if (ap) for (const g of ['lower', 'torso', 'hand', 'roll']) {
          const w = this.chainEnv(a, t, g);
          if (ride && g === 'hand') handWeight = w;
          if (a.stepIn && g === 'lower') stepIn = lerp(stepIn, 1, w);
          if (w !== 0) blendInto(pose, ap, w, (k) => (GROUP[k] || 'torso') === g);
        }
        if (a.add) addInto(pose, a.add, this.envelope(a, t));
        if (a.arc) {
          const r = t - a.t0;
          if (r < a.rise) {
            for (const k in a.arc) {
              const c = CHAIN[GROUP[k] || 'torso'];
              const u = clamp01((r / a.rise - c.r[0]) / (c.r[1] - c.r[0]));
              const arc = k === 'hip' || k === 'head' ? bodyArc(u) : gloveArc(u);
              addInto(pose, { [k]: a.arc[k] }, arc);
            }
          }
        }
        if (ride) {
          const dh = pose.hip[1] - lerp(startHip, ap.hip?.[1] ?? startHip, handWeight);
          const dn = pose.head[1] - lerp(startHead, ap.head[1], handWeight);
          pose[free][1] += dh + dn;
        }
        continue;
      }
      const w = this.envelope(a, t);
      if (a.pose) blendInto(pose, a.pose, w);
      if (a.add) addInto(pose, a.add, w);
      if (a.arc) {
        const r = t - a.t0;
        const u = r < a.rise ? r / a.rise : 1;
        const s = a.tag === 'defence' ? bodyArc(u) : Math.sin(Math.PI * u) * (r < a.rise ? 1 : 0);
        addInto(pose, a.arc, s);
      }
    }
    // First person: the hand that is not punching stays on the chin, and the chin goes forward with the punch
    // (a cross moves the head ~20 cm). Left where the guard was, that glove would end up a hand's width from your
    // eyes, filling the picture; riding with the face it stays where you see it in your guard.
    if (guardPoseNow) {
      const strike = active.filter((a) => a.strike && t < a.t0 + a.rise + a.hold + a.fall).pop();
      if (strike) {
        const other = strike.strike === 'lh' ? 'rh' : 'lh';
        const h1 = localJoints(pose).head, h0 = localJoints(guardPoseNow).head;
        const d = [h1[0] - h0[0], h1[1] - h0[1], h1[2] - h0[2]];
        const o = pose[other];
        if (o) pose[other] = [o[0] + d[0] * 0.9, o[1] + d[1] * 0.7, o[2] + d[2] * 0.9];
      }
    }
    // Keep the strike's local turn through a travelling step. Applying it
    // after placement also keeps the heel continuous at both step edges.
    const left = striking ? pose.lfa - base.lfa : 0;
    const right = striking ? pose.rfa - base.rfa : 0;
    if (root.stepU >= 0) {
      // Only the scheduled stride loads the knees. A view-only follower
      // offset shares the original hip and must keep its target height.
      if (plan.dip) pose.hip[1] -= plan.dip * (4 * root.stepU * (1 - root.stepU)) ** 2;
      this._plantFeet(pose, t, root, mv, plan);
      pose.lfa += left;
      pose.rfa += right;
    }
    // The holder steps onto the lead foot and then brings it back.
    // Both ends of the short step are planted, including the catch.
    if (stepIn > 0) {
      const lift = 8 * stepIn * (1 - stepIn);
      pose.lf[2] += 14 * stepIn;
      pose.lf[1] += lift;
      pose.lLift = (pose.lLift || 0) + lift;
    }
    if (left) turnBoot(pose.lf, pose.lfa - left, pose.lfa);
    if (right) turnBoot(pose.rf, right - pose.rfa, -pose.rfa);
    if (pose.lf && pose.rf && Number.isFinite(pose.hipYaw)) {
      const dx = BONES.hipHalf * Math.cos(pose.hipYaw);
      const dz = BONES.hipHalf * Math.sin(pose.hipYaw);
      const [x, y, z] = pose.hip;
      rollHeel(pose.lf, pose.lLift, x + dx, y, z + dz);
      rollHeel(pose.rf, pose.rLift, x - dx, y, z - dz);
    }
    const fx = {};
    for (const f of this.fx) if (t >= f.t0 && t <= f.t1) {
      fx[f.key] = f.value;
      if (f.turn) {
        // A second presentation may start while the first is releasing.
        // Rebuild both weights from scene time, including on reverse seeks.
        const weight = ease(Math.min((t - f.t0) / f.rise, (f.t1 - 0.04 - t) / 0.2));
        fx[f.turn] = { value: f.value, weight, previous: weight < 1 ? fx[f.turn] : null };
      }
    }
    return { pose, root, fx, active, exhalation, fatigue: this.fatigue };
  }

  // Reuse the same contact windows for sound and motion. Live sparring
  // can shift both endpoints between frames, so check their identities.
  _stepPlan(mv) {
    const b0 = this.baseAt(mv.t0), b1 = this.baseAt(mv.t0 + mv.dur - 1e-6);
    const from = mv.from, to = mv.to;
    const prev = this.lastPlan;
    if (prev && prev.from === from && prev.to === to && prev.b0 === b0 && prev.b1 === b1) return prev;
    const switching = (b0.lf[2] >= b0.rf[2]) !== (b1.lf[2] >= b1.rf[2]);
    const dRot = to.rot - from.rot;
    const travel = toL(from, [to.x, to.z]);
    // A 90 degree pivot can carry the hips more than 45 cm. Identify
    // a planted forefoot from its endpoints rather than hip travel alone.
    const radius = BONES.toeReach * BONES.ballFraction;
    const ball = (r, b, f) => {
      const [x, z] = toW(r, b[f]), a = angW(b, f, r);
      return [x + Math.sin(a) * radius, z + Math.cos(a) * radius];
    };
    let anchor;
    if (Math.abs(dRot) > 0.25) {
      for (const f of ['lf', 'rf']) {
        const a = ball(from, b0, f), b = ball(to, b1, f);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.1) {
          anchor = { foot: f, a, b };
          break;
        }
      }
    }
    // An angled exit can turn as far as a short pivot. Only keep a
    // boot down when the ball of that foot really stays in place.
    const pivot = !switching && !!anchor;
    const leadKey = b0.lf[2] >= b0.rf[2] ? 'lf' : 'rf';
    const rearKey = leadKey === 'lf' ? 'rf' : 'lf';
    let first;
    if (mv.corner) first = rearKey;
    else if (pivot) first = anchor.foot;
    else if (Math.abs(travel[1]) >= Math.abs(travel[0])) first = travel[1] >= 0 ? leadKey : rearKey;
    else first = travel[0] >= 0 ? 'lf' : 'rf';
    // Step and follow: put the first forefoot down before the second
    // leaves. A quick stance exchange keeps its brief overlap.
    // Exiting towards the lead side leaves the rear boot behind.
    // Gather it after the lead foot lands, rather than crossing the
    // feet by moving the rear boot directly to its final position.
    const gather = mv.corner && (travel[0] > 0) === (leadKey === 'lf') ? [0.68, 1] : null;
    // When following a straight with a long advance for a hook,
    // land the front foot earlier. Otherwise the hips outrun the
    // planted rear leg before it has a chance to push off.
    const win = gather ? { [first]: [0, 0.26], other: [0.26, gather[0]] }
      : pivot ? { [first]: [0, 1], other: [0.12, 1] }
      : switching ? { [first]: [0, 0.62], other: [0.36, 1] }
      : mv.quickLead ? { [first]: [0, 0.39], other: [0.39, 1] }
      : { [first]: [0, 0.5], other: [0.5, 1] };
    // Bend through the knees as a long stride opens the stance. At
    // the widest point the rear ankle must still be within leg reach.
    const dip = pivot || switching ? 0 : Math.min(3, Math.max(0, Math.hypot(...travel) - 16) * 0.1875);
    this.lastPlan = { b0, b1, from, to, dRot, anchor, pivot, switching, first, win, dip, gather };
    return this.lastPlan;
  }

  // Feet stay where they are on the floor until it is their turn to step.
  // mv: the root move being stepped (by default the one at time t); a follower's extra step can pass its own
  _plantFeet(pose, t, root, mv = this._moveAt(t), plan = null) {
    if (!(mv.dur > 0)) return;
    const u = root.stepU;
    const { b0, b1, from, to, dRot, anchor, pivot, first, win, gather } = plan || this._stepPlan(mv);
    const radius = BONES.toeReach * BONES.ballFraction;
    const lift = Math.min(6, (mv.lift ?? 7) * 0.84);
    for (const f of ['lf', 'rf']) {
      const follow = gather && f === first && u >= gather[0];
      const w = follow ? gather : win[f] || win.other;
      const uf = clamp01((u - w[0]) / (w[1] - w[0]));
      const e = ease(uf);
      const p0 = toW(from, b0[f]), p1 = toW(to, b1[f]);
      let heading = angW(b1, f, to);
      if (gather && f === first) {
        // Set the rear shoe down behind its old position. It keeps
        // its heading until the final short recovery step.
        const back = follow ? p0 : p1;
        back[0] = p0[0] + (mv.corner[0] - from.x) * 0.7;
        back[1] = p0[1] + (mv.corner[1] - from.z) * 0.7;
        if (!follow) heading = angW(b0, f, from);
      }
      const moved = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const pw = [lerp(p0[0], p1[0], e), lerp(p0[1], p1[1], e)];
      const facing = lerp(angW(b0, f, from), heading, e);
      if (mv.corner && !gather && f === first) {
        // On a rear-side exit the opening step also clears the lane.
        const back = e * (1 - e);
        pw[0] += (mv.corner[0] - from.x) * back;
        pw[1] += (mv.corner[1] - from.z) * back;
      }
      if (anchor?.foot === f) {
        // Sweep the heel around the ball rather than cutting through the arc.
        pw[0] = lerp(anchor.a[0], anchor.b[0], e) - Math.sin(facing) * radius;
        pw[1] = lerp(anchor.a[1], anchor.b[1], e) - Math.cos(facing) * radius;
      } else if (anchor && b0 === b1) {
        // A straight chord across a quarter turn pulls the rear boot
        // nearly 18 cm inward. Swing it around the same planted point.
        const x = p0[0] - anchor.a[0], z = p0[1] - anchor.a[1];
        const c = Math.cos(dRot * e), s = Math.sin(dRot * e);
        pw[0] = lerp(anchor.a[0], anchor.b[0], e) + x * c + z * s;
        pw[1] = lerp(anchor.a[1], anchor.b[1], e) - x * s + z * c;
      }
      const pl = toL(root, pw);
      // Zero vertical velocity at takeoff and landing, including when
      // scrubbing across either edge of the stepping window.
      // A broad arc keeps daylight under the sole for more of the
      // stride. Small range corrections stay low. Lead with the heel
      // at release and touch the ball down before settling the heel.
      const arc = (4 * uf * (1 - uf)) ** 2;
      const up = moved > 3 && !(pivot && f === first) ? arc * lift * Math.min(1, moved / 20) : 0;
      const heel = anchor?.foot === f ? 1.25 * arc : up * (1.2 - 0.6 * uf) * (1 - arc);
      const cur = pose[f] || b0[f];
      const liftKey = f === 'lf' ? 'lLift' : 'rLift';
      if (pose[liftKey] && !plan?.switching) {
        // An airborne foot feint may overlap a step out to the side.
        pl[0] += cur[0] - b0[f][0];
        pl[1] += cur[2] - b0[f][2];
      }
      pose[liftKey] = (pose[liftKey] || 0) + up;
      pose[f] = [pl[0], Math.max(cur[1], heel) + up, pl[1]];
      const a = facing - root.rot;
      if (f === 'lf') pose.lfa = a; else pose.rfa = -a;
    }
  }

  prune(t, keep = 6) {
    const cut = t - keep;
    this.actions = this.actions.filter((a) => a.t1 > cut);
    this.fx = this.fx.filter((f) => f.t1 > cut);
    this.bounces = this.bounces.filter((b) => b.t1 > cut);
    if (this.roots.length > 8) {
      const idx = this.roots.findIndex((r) => r.t0 + r.dur > cut);
      if (idx > 1) this.roots = this.roots.slice(idx - 1);
    }
    if (this.baseChanges.length > 4) {
      const last = this.baseChanges.filter((c) => c.t <= cut).pop();
      this.baseChanges = this.baseChanges.filter((c) => c.t > cut);
      if (last) this.base = last.base;
    }
  }
}
