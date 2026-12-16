// Exercise rig: the conditioning demonstrations (press-ups, slams, rolls, stretches...) are posed with joint
// ANGLES, not boxing hand targets, so a body can lie down, hang, go upside down or roll over. A pose is turned
// into the same joint positions every character in CORNER is drawn from (rig.js), plus the pelvis, head and foot
// "up" directions the skinning solver needs once the body is no longer upright.
//
// Pose (all angles in degrees; any field left out takes the standing default):
//   at:    [x, y, z] pelvis centre (cm). With ground: true the body is lowered/raised so its lowest
//          contact point (feet, knees, hands, bottom, back) rests on the floor.
//   rot:   [pitch, yaw, roll] of the pelvis. pitch + tips the top forward (90 = lying face down,
//          -90 = lying on the back), yaw + turns to the left, roll + leans over to the left.
//   spine: [flex, side, twist] chest relative to the pelvis (flex + = bends forward, side + = to the left,
//          twist + = turns the chest to the left).
//   neck:  [flex, side, twist] head relative to the chest.
//   lA/rA: [elevation, plane, elbow, bend twist] arm. elevation 0 = hanging, 90 = horizontal, 180 = overhead;
//          plane 90 = straight in front, 0 = out to the side, >90 = across the body, <0 = behind.
//          The elbow bends the forearm "up" the arm's elevation arc (a curl); bend twist turns that plane.
//   lL/rL: [flex, abd, knee, ankle, splay] leg. flex + = thigh forward, abd + = out to the side, knee + bends
//          the shin back, ankle + points the toes, splay + turns the knee and foot out.
//   lRoll/rRoll: fist turn as everywhere else (0 = palms facing each other, PI/2 = palms down).
import { BONES, v, ik2 } from './rig.js';

const D = Math.PI / 180;
const rotX = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
const rotY = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
const rotZ = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };
// a frame is three unit axes (x = the body's left, y = up the body, z = where it faces)
const frame = (X, Y, Z) => ({ X, Y, Z });
const apply = (f, p) => v.add(v.add(v.mul(f.X, p[0]), v.mul(f.Y, p[1])), v.mul(f.Z, p[2]));
// rotate frame f by local rotations: yaw (about its Y), pitch (about its X, + tips Y toward Z), roll (about its Z)
function turn(f, pitch = 0, yaw = 0, roll = 0) {
  const r = (p) => rotY(rotX(rotZ(p, -roll * D), pitch * D), yaw * D);
  return frame(apply(f, r([1, 0, 0])), apply(f, r([0, 1, 0])), apply(f, r([0, 0, 1])));
}

export const STAND = {
  at: [0, 94, 0], rot: [0, 0, 0], spine: [0, 0, 0], neck: [0, 0, 0],
  lA: [8, 20, 12, 0], rA: [8, 20, 12, 0], lL: [0, 6, 2, 0, 8], rL: [0, 6, 2, 0, 8], lRoll: 0, rRoll: 0, groundW: 0,
};
export const LIMB = { upper: BONES.upperArm, fore: BONES.foreArm, thigh: BONES.thigh, shin: BONES.shin, spine: BONES.spine };

function arm(J, ch, side, a, shY) {
  const s = side === 'l' ? 1 : -1;
  const [el, pl, eb, tw] = [a[0] ?? 0, a[1] ?? 90, a[2] ?? 0, a[3] ?? 0];
  const e = el * D, p = pl * D;
  const d = apply(ch, [s * Math.sin(e) * Math.cos(p), -Math.cos(e), Math.sin(e) * Math.sin(p)]);
  // the curl direction: up the elevation arc, turned by the bend twist about the upper arm
  let hint = apply(ch, [s * Math.cos(e) * Math.cos(p), Math.sin(e), Math.cos(e) * Math.sin(p)]);
  if (tw) { const side2 = v.cross(d, hint); hint = v.add(v.mul(hint, Math.cos(tw * D)), v.mul(side2, Math.sin(tw * D) * s)); }
  const sh = J[side + 'Sh'];
  // the shoulder blade rides up as the arm goes overhead
  const lift = Math.max(0, el - 100) / 80 * 3.5;
  J[side + 'Sh'] = v.add(sh, v.mul(shY, lift));
  const elbow = v.add(J[side + 'Sh'], v.mul(d, LIMB.upper));
  const fd = v.add(v.mul(d, Math.cos(eb * D)), v.mul(hint, Math.sin(eb * D)));
  J[side + 'El'] = elbow;
  J[side + 'Hand'] = v.add(elbow, v.mul(fd, LIMB.fore));
}

// hands: 'plant' = flat on the floor, fingers forward and a little out; 'grip' = round a bar, palms forward;
// ['plant', yaw] turns the fingers (degrees, + = out). Otherwise the fist turn (lRoll / rRoll) sets the hand.
const flat = (p) => { const l = Math.hypot(p[0], p[2]); return l > 1e-6 ? [p[0] / l, 0, p[2] / l] : null; };
function hand(J, ch, side, h) {
  if (!h) return;
  const kind = Array.isArray(h) ? h[0] : h, yaw = Array.isArray(h) ? h[1] || 0 : 0;
  const s = side === 'l' ? 1 : -1;
  if (kind === 'plant') {
    const y = Math.hypot(ch.Y[0], ch.Y[2]) > 0.5 ? flat(ch.Y) : flat(ch.Z) || [0, 0, 1];
    J[side + 'HandY'] = rotY(y, s * (15 + yaw) * D);
    J[side + 'HandZ'] = [0, 1, 0];
  } else if (kind === 'grip') {
    const f = v.norm(v.sub(J[side + 'Hand'], J[side + 'El']));
    J[side + 'HandY'] = f;
    J[side + 'HandZ'] = v.norm(v.sub(v.mul(ch.Z, -1), v.mul(f, v.dot(ch.Z, f) * -1)));
  }
}

function leg(J, pv, side, l) {
  const s = side === 'l' ? 1 : -1;
  const [fl, ab, kn, an, sp] = [l[0] ?? 0, l[1] ?? 0, l[2] ?? 0, l[3] ?? 0, l[4] ?? 0];
  const r = (p) => apply(pv, rotY(rotZ(rotX(p, -fl * D), s * ab * D), s * sp * D));
  const d = r([0, -1, 0]);
  const back = r([0, 0, -1]); // the knee folds the shin toward the back of the thigh
  const hint = v.norm(v.sub(back, v.mul(d, v.dot(back, d))));
  const shin = v.add(v.mul(d, Math.cos(kn * D)), v.mul(hint, Math.sin(kn * D)));
  const ant = v.norm(v.sub(v.mul(d, Math.sin(kn * D)), v.mul(hint, Math.cos(kn * D)))); // the shin's front
  const hip = J[side + 'Hip'];
  const knee = v.add(hip, v.mul(d, LIMB.thigh));
  const ank = v.add(knee, v.mul(shin, LIMB.shin));
  // the foot: toes 14 cm ahead of and 6.5 cm below the ankle when neutral; pointing them turns both
  const c = Math.cos(an * D), sn = Math.sin(an * D);
  const fwd = v.add(v.mul(ant, c), v.mul(shin, sn));
  const dn = v.sub(v.mul(shin, c), v.mul(ant, sn));
  J[side + 'Kn'] = knee;
  J[side + 'Ank'] = ank;
  J[side + 'Toe'] = v.add(v.add(ank, v.mul(fwd, 14)), v.mul(dn, 6.5));
  J[side + 'Heel'] = v.add(v.add(ank, v.mul(dn, 6.5)), v.mul(fwd, -3));
  J[side + 'FootUp'] = v.mul(dn, -1);
}

// pose -> joints, in the character's local space
export function exerciseJoints(pose) {
  const P = { ...STAND, ...pose };
  const at = P.at;
  const pv = turn(frame([1, 0, 0], [0, 1, 0], [0, 0, 1]), ...(P.rot || [0, 0, 0]));
  const ch = turn(pv, P.spine[0], P.spine[2], P.spine[1]);
  const hd = turn(ch, P.neck[0], P.neck[2], P.neck[1]);
  const J = {};
  J.hip = at.slice();
  J.lHip = v.add(at, v.mul(pv.X, BONES.hipHalf));
  J.rHip = v.add(at, v.mul(pv.X, -BONES.hipHalf));
  // the lower back carries a third of the bend, so the spine curves rather than hinging at the hip
  J.neck = v.add(at, v.mul(ch.Y, LIMB.spine));
  J.lSh = v.add(v.add(J.neck, v.mul(ch.X, BONES.shoulderHalf)), v.mul(ch.Y, -BONES.shoulderDrop));
  J.rSh = v.add(v.add(J.neck, v.mul(ch.X, -BONES.shoulderHalf)), v.mul(ch.Y, -BONES.shoulderDrop));
  J.head = v.add(v.add(J.neck, v.mul(hd.Y, BONES.neckToHead - 2)), v.mul(hd.Z, 3));
  J.pelvisUp = pv.Y;
  J.headUp = hd.Y;
  J.headFwd = hd.Z;
  J.spineDir = ch.Y;
  J.sa = ch.X;
  arm(J, ch, 'l', P.lA, ch.Y);
  arm(J, ch, 'r', P.rA, ch.Y);
  for (const sd of ['l', 'r']) hand(J, ch, sd, P[sd + 'Hand']);
  leg(J, pv, 'l', P.lL);
  leg(J, pv, 'r', P.rL);
  // planted hands and feet: two-bone IK to fixed points (local cm, floor at y = 0), so nothing slides
  for (const sd of ['l', 'r']) {
    const sg = sd === 'l' ? 1 : -1;
    const ht = P[sd + 'HandAt'];
    if (ht) {
      const pole = P[sd + 'ElbPole'] ? apply(ch, P[sd + 'ElbPole']) : apply(ch, [sg * 0.7, 0.15, -0.7]);
      const [el, hd2] = ik2(J[sd + 'Sh'], ht, LIMB.upper, LIMB.fore, pole);
      J[sd + 'El'] = el; J[sd + 'Hand'] = hd2;
      if (P[sd + 'Hand']) hand(J, ch, sd, P[sd + 'Hand']);
    }
    const ft = P[sd + 'FootAt'];
    if (ft) {
      const fwd = rotY(flat(pv.Z) || [0, 0, 1], sg * ((P[sd + 'FootOut'] ?? 10)) * D);
      const pole = v.norm(v.add(fwd, [0, 0.2, 0]));
      const [kn, an] = ik2(J[sd + 'Hip'], ft, LIMB.thigh, LIMB.shin, P[sd + 'KneePole'] ? apply(pv, P[sd + 'KneePole']) : pole);
      J[sd + 'Kn'] = kn; J[sd + 'Ank'] = an;
      // flat on the floor; heel up by FootPoint degrees (on the ball of the foot)
      const pt = (P[sd + 'FootPoint'] || 0) * D;
      const f = v.add(v.mul(fwd, Math.cos(pt)), [0, -Math.sin(pt), 0]);
      const dn = v.add(v.mul(fwd, Math.sin(pt)), [0, -Math.cos(pt), 0]);
      J[sd + 'Toe'] = v.add(v.add(an, v.mul(f, 14)), v.mul(dn, 6.5));
      J[sd + 'Heel'] = v.add(v.add(an, v.mul(dn, 6.5)), v.mul(f, -3));
      J[sd + 'FootUp'] = v.mul(dn, -1);
    }
  }
  // groundW (0..1, blends between keys) eases into ground contact for rolls and tumbles
  const gw = P.ground ? 1 : (P.groundW || 0);
  if (gw > 0) {
    // rest the lowest contact on the floor (0.5 cm sole/skin allowance)
    const pts = ['lToe', 'rToe', 'lHeel', 'rHeel', 'lKn', 'rKn', 'lHand', 'rHand', 'hip', 'neck', 'lEl', 'rEl', 'head'];
    const off = { hip: 9, neck: 8, head: 10, lKn: 5, rKn: 5, lHand: 3.5, rHand: 3.5, lEl: 4, rEl: 4 };
    let lo = Infinity;
    for (const k of pts) lo = Math.min(lo, J[k][1] - (off[k] || 0.5));
    const dy = ((typeof P.ground === 'number' ? P.ground : 0) - lo) * gw;
    for (const k in J) if (Array.isArray(J[k]) && J[k].length === 3 && !DIRS.test(k)) J[k] = [J[k][0], J[k][1] + dy, J[k][2]];
  }
  return J;
}

// ---------- animation: looping keyframes ----------
// keys: [{ t: 0..1 of the loop, ...pose fields }]; fields missing from a key carry over from the previous one.
const lerpA = (a, b, u) => (Array.isArray(a) ? a.map((x, i) => x + ((b[i] ?? x) - x) * u) : a + (b - a) * u);
const smooth = (u) => u * u * (3 - 2 * u);
export function poseAt(keys, u) {
  const full = [];
  let acc = { ...STAND };
  for (const k of keys) { acc = { ...acc, ...k, ease: k.ease }; full.push(acc); }
  u = ((u % 1) + 1) % 1;
  let i = 0;
  while (i < full.length - 1 && full[i + 1].t <= u) i++;
  const a = full[i], b = full[(i + 1) % full.length];
  const t0 = a.t, t1 = i + 1 < full.length ? b.t : 1 + full[0].t;
  const w = t1 > t0 ? (u - t0) / (t1 - t0) : 0;
  const e = (b.ease === 'lin' ? w : b.ease === 'in' ? w * w : b.ease === 'out' ? 1 - (1 - w) * (1 - w) : smooth(w));
  const out = {};
  const num = (x) => typeof x === 'number' || Array.isArray(x);
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === 't' || k === 'ease') continue;
    const x = a[k], y = b[k];
    if (x === undefined) { out[k] = e < 0.5 ? undefined : y; continue; }
    // numbers blend; anything else (a planted hand, IK switched on or off) changes halfway
    out[k] = num(x) && num(y) ? lerpA(x, y, e) : y === undefined || e < 0.5 ? x : y;
  }
  out._seg = { a, b, w: e, i };
  return out;
}

// local joints -> world: points are moved and turned with the root, directions only turned
const DIRS = /Up$|Fwd$|Dir$|^sa$|HandY$|HandZ$/;
export function exerciseWorld(J, root) {
  const c = Math.cos(root.rot || 0), s = Math.sin(root.rot || 0);
  const out = {};
  for (const k in J) {
    const p = J[k];
    if (!Array.isArray(p)) continue;
    const x = p[0] * c + p[2] * s, z = -p[0] * s + p[2] * c;
    out[k] = DIRS.test(k) ? [x, p[1], z] : [x + (root.x || 0), p[1] + (root.y || 0), z + (root.z || 0)];
  }
  return out;
}
