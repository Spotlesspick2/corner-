// CAMERA TRACKING · PUPPET: turns my tracked body (MoveAnalyser.liveBody) into the pose of the boxer
// I see through, so my real punches, slips, ducks and steps move him. Pure maths on the pose format
// of engine/rig.js (local cm: x = own left, y = up, z = forward).
import { localJoints } from '../engine/rig.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// guard: the pose the boxer is in right now without me (his guard, breathing and bounce).
// live: MoveAnalyser.liveBody(). I AM this boxer: his hands go where my hands are (scaled to his size),
// his shoulders and hips turn as mine do, my slips, ducks and pulls move his head, my knees bend his.
// Returns { pose, root: [x, z] local offset in cm (my steps) } or null when nothing is tracked yet.
export function puppetPose(guard, live, { southpaw = false } = {}) {
  if (!live) return null;
  const sx = southpaw ? -1 : 1; // the world is mirrored for southpaws, so mirror my movement first
  const lead = southpaw ? 'r' : 'l', rear = southpaw ? 'l' : 'r';
  const k = live.scale || 1;
  const p = { ...guard };
  // torso and hips turn exactly as mine do (from my calibrated guard)
  p.yaw = clamp(guard.yaw + live.yaw * sx, -0.6, 1.5);
  p.hipYaw = clamp(guard.hipYaw + live.hipYaw * sx, -0.5, 1.3);
  // the trunk and the head. My spine bends his (side bend from a slip or a roll, a lean forward into a duck
  // or back on a pull), my knees bend his, my shoulders lift his; my head moving past where my trunk
  // carries it (the neck) moves his head on his neck. With no trunk measured (hips out of the picture,
  // an older analyser) the head alone steers the spine, as before.
  const hx = live.head[0] * sx * k, hy = live.head[1] * k;
  const down = clamp(-hy, 0, 45), up = clamp(hy, 0, 20);
  const crouch = clamp((live.crouch || 0) * k, -6, 32);
  const trunk = typeof live.bodyTilt === 'number';
  if (trunk) {
    const bt = clamp(live.bodyTilt * sx, -0.55, 0.55);
    p.tilt = clamp((guard.tilt || 0) + bt, -0.6, 0.6);
    p.lean = clamp(guard.lean + (typeof live.bodyLean === 'number' ? live.bodyLean : down * 0.006 - up * 0.01), -0.45, 0.7);
    // the neck: what my head did beyond the bend (the head sits ~20 cm above the middle of the shoulders)
    const nx = clamp(hx - 20 * Math.sin(bt), -10, 10), ny = clamp(hy, -10, 4);
    const gh = guard.head || [0, 0, 0];
    p.head = [gh[0] + nx, gh[1] + ny, gh[2] + clamp((live.neckZ || 0) * k, -12, 8)];
  } else {
    p.tilt = clamp((guard.tilt || 0) + hx / 55, -0.5, 0.5);
    p.lean = clamp(guard.lean + down * 0.006 - up * 0.01, -0.4, 0.65);
  }
  p.hip = [guard.hip[0] + hx * 0.12, guard.hip[1] - Math.max(crouch, trunk ? 0 : down * 0.55), guard.hip[2]];
  // full body: my feet and my weight over them
  if (live.feet) {
    const F = live.feet;
    const fx = (a) => [a[0] * sx * k, a[1] * k, a[2] * k];
    const lf = fx(F[lead === 'l' ? 'l' : 'r']), rf = fx(F[lead === 'l' ? 'r' : 'l']), hp = fx(F.hip);
    p.lf = [guard.lf[0] + lf[0], Math.max(0, guard.lf[1] + lf[1]), guard.lf[2] + lf[2]];
    p.rf = [guard.rf[0] + rf[0], Math.max(0, guard.rf[1] + rf[1]), guard.rf[2] + rf[2]];
    p.hip = [p.hip[0] + clamp(hp[0], -25, 25), p.hip[1], p.hip[2] + clamp(hp[2], -25, 25)];
  }
  // hands: where mine are, measured from the middle of my shoulders, put on his shoulders
  const J1 = localJoints(p);
  const shM = mid(J1.lSh, J1.rSh);
  const g0 = mid(localJoints(guard).lSh, localJoints(guard).rSh);
  const hand = (key, side) => {
    const h = live.hand[side] || [0, 0, 0];
    const g = guard[key];
    // left/right and up/down: how far my hand is from my own guard, from his guard (my guard IS his guard,
    // whatever height I hold mine at), carried with his shoulders when my body moves; without a learnt
    // guard yet, straight from my body. Forward from how far my wrist has moved, so the guard depth stays
    // his and a punch reaches as far as mine did
    const hg = live.guard && live.guard[side];
    const x = hg ? g[0] + (shM[0] - g0[0]) + (h[0] - hg[0]) * sx * k : shM[0] + h[0] * sx * k;
    const y = hg ? g[1] + (shM[1] - g0[1]) + (h[1] - hg[1]) * k : shM[1] + h[1] * k;
    // forward/back from the guard as measured (a dead zone keeps a breathing guard still; covering up pulls
    // the gloves back to the face). Never a guess from how straight the arm looks: that flickers.
    const fwdP = (live.fwd ? live.fwd[side] || 0 : Math.max(live.handZ[side] || 0, (live.ext[side] || 0) * 46)) * k;
    const z = g[2] + (shM[2] - g0[2]) + fwdP;
    return [x, y, z];
  };
  p.lh = hand('lh', lead);
  p.rh = hand('rh', rear);
  // hooks lift the elbow; straights turn the fist over
  p.lElb = clamp(Math.max(guard.lElb || 0, (live.elbowUp[lead] || 0) * 0.95), 0, 1);
  p.rElb = clamp(Math.max(guard.rElb || 0, (live.elbowUp[rear] || 0) * 0.95), 0, 1);
  const eL = live.ext[lead] || 0, eR = live.ext[rear] || 0;
  // the punching shoulder lifts to cover the chin (as in his own punches: 3 cm on a straight, 4 on a hook)
  p.lSh = Math.min(10, (guard.lSh || 0) + Math.max(eL * 3, p.lElb * 4));
  p.rSh = Math.min(10, (guard.rSh || 0) + Math.max(eR * 3, p.rElb * 4));
  p.lRoll = guard.lRoll + (1.45 - guard.lRoll) * eL;
  p.rRoll = guard.rRoll + (1.45 - guard.rRoll) * eR;
  const r = live.root || [0, 0];
  return { pose: p, root: [clamp(r[0] * sx, -220, 220), clamp(r[1], -160, 140)] };
}

// move a root by a local offset (x own left, z forward)
export function offsetRoot(root, off) {
  if (!off) return root;
  const c = Math.cos(root.rot), s = Math.sin(root.rot);
  return { ...root, x: root.x + off[0] * c + off[1] * s, z: root.z - off[0] * s + off[1] * c };
}

// Smooths the puppet at the screen's frame rate. The camera sends a new body 15-30 times a second and the
// screen draws 60: without this the boxer moves in little steps. Each part eases toward its latest target
// with a time constant that shrinks as the gap grows, so a still guard is calm and a punch still arrives
// within a frame or two.
const VEC = ['lh', 'rh', 'hip', 'lf', 'rf', 'head'];
const SCAL = ['yaw', 'hipYaw', 'tilt', 'lean', 'lElb', 'rElb', 'lRoll', 'rRoll'];
const CM = ['lSh', 'rSh'];
export class PoseSmoother {
  constructor({ tau = 0.06, gap = 8 } = {}) { Object.assign(this, { tau, gap }); this.p = null; this.root = null; this.t = null; }
  reset() { this.p = null; this.root = null; this.t = null; }
  f(r, t) {
    if (!r) return r;
    if (!this.p || this.t === null || t - this.t > 0.5 || t <= this.t) {
      this.p = { ...r.pose }; this.root = r.root ? r.root.slice() : null; this.t = t;
      return r;
    }
    const dt = t - this.t; this.t = t;
    const ease = (d) => 1 - Math.exp(-dt / (this.tau / (1 + d / this.gap)));
    const out = { ...r.pose };
    for (const k of VEC) {
      const a = this.p[k], b = r.pose[k];
      if (!a || !b) continue;
      const e = ease(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
      out[k] = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
    }
    for (const k of SCAL) {
      const a = this.p[k], b = r.pose[k];
      if (typeof a !== 'number' || typeof b !== 'number') continue;
      out[k] = a + (b - a) * ease(Math.abs(b - a) * 40); // 0.1 rad counts like 4 cm
    }
    for (const k of CM) {
      const a = this.p[k], b = r.pose[k];
      if (typeof a !== 'number' || typeof b !== 'number') continue;
      out[k] = a + (b - a) * ease(Math.abs(b - a));
    }
    let root = r.root;
    if (root && this.root) {
      const e = ease(Math.hypot(root[0] - this.root[0], root[1] - this.root[1]) * 0.5);
      root = [this.root[0] + (root[0] - this.root[0]) * e, this.root[1] + (root[1] - this.root[1]) * e];
    }
    this.p = out; this.root = root ? root.slice() : null;
    return { ...r, pose: out, root };
  }
}
