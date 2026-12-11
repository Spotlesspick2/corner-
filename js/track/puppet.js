// CAMERA TRACKING · PUPPET: turns my tracked body (MoveAnalyser.liveBody) into the pose of the boxer
// I see through, so my real punches, slips, ducks and steps move him. Pure maths on the pose format
// of engine/rig.js (local cm: x = own left, y = up, z = forward).
import { localJoints } from '../engine/rig.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// guard: the pose the boxer is in right now without me (his guard, breathing and bounce).
// Returns { pose, root: [x, z] local offset in cm } or null when nothing is tracked yet.
export function puppetPose(guard, live, { southpaw = false } = {}) {
  if (!live) return null;
  const sx = southpaw ? -1 : 1; // the world is mirrored for southpaws, so mirror my movement first
  const lead = southpaw ? 'r' : 'l', rear = southpaw ? 'l' : 'r';
  const p = { ...guard };
  // head movement: slips tilt the spine to the side, ducks bend the knees and fold forward, pulls lean back
  const hx = live.head[0] * sx, hy = live.head[1];
  p.tilt = clamp((guard.tilt || 0) + hx / 62, -0.5, 0.5);
  const down = clamp(-hy, 0, 40), up = clamp(hy, 0, 20);
  p.hip = [guard.hip[0] + hx * 0.15, guard.hip[1] - down * 0.6, guard.hip[2]];
  p.lean = clamp(guard.lean + down * 0.007 - up * 0.012, -0.35, 0.6);
  // punches turn the shoulders and hips: the rear hand squares them up, the jab turns them a little more side-on
  const eL = live.ext[lead], eR = live.ext[rear];
  p.yaw = guard.yaw * (1 - 0.85 * eR) + 0.12 * eL;
  p.hipYaw = guard.hipYaw * (1 - 0.6 * eR) + 0.06 * eL;
  // hands ride with the body, then add what my wrists did relative to my shoulders
  const J0 = localJoints(guard), J1 = localJoints(p);
  const shift = sub(mid(J1.lSh, J1.rSh), mid(J0.lSh, J0.rSh));
  const hand = (key, side) => {
    const d = live.hand[side] || [0, 0, 0];
    const e = live.ext[side] || 0;
    const fwd = Math.max(d[2], e * 48);
    const g = guard[key];
    return [g[0] + shift[0] + d[0] * sx * 1.1, g[1] + shift[1] + d[1] * 1.1, g[2] + shift[2] + fwd];
  };
  p.lh = hand('lh', lead);
  p.rh = hand('rh', rear);
  // hooks lift the elbow; straights turn the fist over
  const wide = (side) => clamp((Math.abs((live.hand[side] || [0])[0]) - 8) / 22, 0, 1) * (1 - (live.ext[side] || 0));
  p.lElb = clamp((guard.lElb || 0) + wide(lead) * 0.85, 0, 1);
  p.rElb = clamp((guard.rElb || 0) + wide(rear) * 0.85, 0, 1);
  p.lRoll = guard.lRoll + (1.45 - guard.lRoll) * eL;
  p.rRoll = guard.rRoll + (1.45 - guard.rRoll) * eR;
  return { pose: p, root: [clamp(live.root[0] * sx, -90, 90), clamp(live.root[1], -90, 60)] };
}

// move a root by a local offset (x own left, z forward)
export function offsetRoot(root, off) {
  if (!off) return root;
  const c = Math.cos(root.rot), s = Math.sin(root.rot);
  return { ...root, x: root.x + off[0] * c + off[1] * s, z: root.z - off[0] * s + off[1] * c };
}
