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
  // head movement: slips tilt the spine, ducks bend the knees and fold forward, pulls lean back
  const hx = live.head[0] * sx * k, hy = live.head[1] * k, hz = live.head[2] * k;
  p.tilt = clamp((guard.tilt || 0) + hx / 55, -0.5, 0.5);
  const down = clamp(-hy, 0, 45), up = clamp(hy, 0, 20);
  const crouch = clamp((live.crouch || 0) * k, -6, 32);
  p.hip = [guard.hip[0] + hx * 0.12, guard.hip[1] - Math.max(crouch, down * 0.55), guard.hip[2]];
  p.lean = clamp(guard.lean + down * 0.006 - up * 0.01 + hz * 0.007, -0.4, 0.65);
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
    // left/right and up/down straight from my body; forward from how far my wrist has moved, so the
    // guard depth stays his and a punch reaches as far as mine did
    const x = shM[0] + h[0] * sx * k;
    const y = shM[1] + h[1] * k;
    const fwdP = Math.max(live.handZ[side] || 0, (live.ext[side] || 0) * 46) * k;
    const z = g[2] + (shM[2] - g0[2]) + fwdP;
    return [x, y, z];
  };
  p.lh = hand('lh', lead);
  p.rh = hand('rh', rear);
  // hooks lift the elbow; straights turn the fist over
  p.lElb = clamp(Math.max(guard.lElb || 0, (live.elbowUp[lead] || 0) * 0.95), 0, 1);
  p.rElb = clamp(Math.max(guard.rElb || 0, (live.elbowUp[rear] || 0) * 0.95), 0, 1);
  const eL = live.ext[lead] || 0, eR = live.ext[rear] || 0;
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
