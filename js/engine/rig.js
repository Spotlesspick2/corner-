// One shared 2D character rig for every person in CORNER.
// Poses are described in a simple 3D body space (cm) so the same pose renders from two cameras:
//   FIRST-PERSON (perspective, through the boxer's eyes) and SIDE-ON (orthographic profile).
// Local space: x+ = the character's LEFT, y+ = up, z+ = where the character faces.
// World: characters have a root {x, z, rot}. rot = 0 faces +z, rot = PI faces -z.

export const BONES = {
  spine: 52, neckToHead: 14, shoulderHalf: 20, shoulderDrop: 7, hipHalf: 10.5,
  upperArm: 28, foreArm: 32, thigh: 43, shin: 44.5, ankle: 7, toeReach: 14, ballFraction: 0.72, maxHeelRise: 11.5,
  headR: 11, gloveR: 6.8, mittR: 10.5, handR: 4.5,
};

// ---------- vector helpers ----------
export const v = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const easeOut = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) * (1 - t));
export const easeIn = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t);

// Two-bone IK: returns [mid, end] with end clamped to reach.
export function ik2(root, target, l1, l2, pole) {
  let d = v.sub(target, root);
  let dist = v.len(d);
  const maxR = l1 + l2 - 0.01;
  const minR = Math.abs(l1 - l2) + 0.5;
  let end = target;
  if (dist > maxR) { d = v.mul(v.norm(d), maxR); dist = maxR; end = v.add(root, d); }
  if (dist < minR) { d = v.mul(v.norm(d), minR); dist = minR; end = v.add(root, d); }
  const dir = v.norm(d);
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  // perpendicular component of pole relative to dir
  let p = v.sub(pole, v.mul(dir, v.dot(pole, dir)));
  if (v.len(p) < 1e-4) p = [0, -1, 0];
  p = v.norm(p);
  const mid = v.add(v.add(root, v.mul(dir, a)), v.mul(p, h));
  return [mid, end];
}

// ---------- pose → joints (local) ----------
const DEFAULT_POSE = {
  hip: [-4, 92, 0], yaw: 0.6, hipYaw: 0.7, lean: 0.08, tilt: 0,
  head: [0, -2, 3], lh: [5, 149, 44], rh: [-8, 145, 29],
  lf: [5, 0, 24], rf: [-17, 0, -22], lfa: 0.25, rfa: 1.0, lLift: 0, rLift: 0,
  lElb: 0.1, rElb: 0.1, lSh: 0, rSh: 0, lMitt: 0, rMitt: 0, lHand: 0, rHand: 0,
  // fist turn: 0 = thumb up (palm facing the midline), PI/2 = palm down, negative = palm toward yourself
  lRoll: 0.3, rRoll: 0.4,
};
export { DEFAULT_POSE };

// Kit geometry the choreography needs to land punches exactly.
export const GLOVE_REACH = 10.5; // wrist (hand joint) to the knuckle face of a 10-12 oz glove, cm
export const MITT_FACE = 4;      // mitt hand joint to the pad face, cm
export const PAD_GIVE = 1.5;     // how far a glove sinks into the pad on impact

// Which way a focus mitt's pad faces. orient 0: at the boxer; 1: turned for hooks (facing the side the
// hook comes from); 2: facing down for uppercuts. J: the holder's world joints; side: 'l' | 'r'.
// orient: 0 a straight (the face turned a little across his body, toward the hand that throws it),
// 1 a head hook (turned across his face to meet a hook from the other side: his left mitt takes the
// boxer's lead hook), 2 an uppercut (face down), 3 a body hook (turned out at his own ribs),
// 4 a body straight (turned a little outward), 5 a head hook on the other mitt (turned out at his cheek).
const HOOK_TURN = 1;
const UP_TILT = 0.8;
export function mittNormal(orient, side, J, rootRot) {
  const fwd = [Math.sin(rootRot), 0, Math.cos(rootRot)];
  if (orient === 2) return v.norm([fwd[0] * UP_TILT, -1, fwd[2] * UP_TILT]);
  const left = v.norm([J.lSh[0] - J.rSh[0], 0, J.lSh[2] - J.rSh[2]]);
  const inward = side === 'l' ? v.mul(left, -1) : left; // across his own body
  // hook mitts are turned ~45° off his facing (not off his bladed shoulder line, which would turn the left
  // mitt flatter than the right): square to a hook landing from the side and a little in front, as it does
  const lr = [Math.cos(rootRot), 0, -Math.sin(rootRot)];
  const inR = side === 'l' ? v.mul(lr, -1) : lr;
  if (orient === 1) return v.norm(v.add(inR, v.mul(fwd, HOOK_TURN)));
  if (orient === 3) return v.norm(v.add(v.mul(inR, -1), v.mul(fwd, HOOK_TURN)));
  // 5: a head hook taken on the other mitt, turned out at his own cheek (his jab hand is busy: the check
  // hook or slip-hook comes round onto his right mitt from where I've moved to)
  if (orient === 5) return v.norm(v.add(v.mul(inward, -1), v.mul(fwd, 1.2)));
  // straights (head or body) face a little across, toward the hand they come from
  return v.norm(v.add(fwd, v.mul(inward, 0.3)));
}

// Render a continuous catch while the scoring and contact code keeps
// its original target. The two 3D rigs share this normal. Only the
// lightweight rig reflects the joint coordinates before posing.
export function mittFacing(fx, side, J, rot, mirror = false) {
  function facing(code) {
    // Inside/outside hook targets use root axes. Other targets already
    // follow the reflected shoulder line or face straight down.
    const flip = mirror && (code === 1 || code === 3);
    return mittNormal(code, flip ? (side === 'l' ? 'r' : 'l') : side, J, rot);
  }
  function blend(turn) {
    if (!turn) return facing(0);
    if (turn.weight === 1) return facing(turn.value);
    if (turn.weight === 0 || (!turn.value && !turn.previous)) return blend(turn.previous);
    return v.norm(v.lerp(blend(turn.previous), facing(turn.value), turn.weight));
  }
  const turn = fx[side + 'Turn'];
  return turn ? blend(turn) : facing(fx[side + 'Mitt'] || 0);
}

// Camera tracking: my real glove stops at the pad. A punch the tracker carries on through the mitt, or a
// hook that swings on round past it, is held where it meets the pad face (a view-only correction, like a
// real pad the glove can't go through).
// pose: my local pose (x = my left, y up, z forward); root: my root; cJ: his world joints; cs: his pose.
export function padStop(pose, root, cJ, cs) {
  const c = Math.cos(root.rot), sn = Math.sin(root.rot);
  const toL = (W) => { const dX = W[0] - root.x, dZ = W[2] - root.z; return [dX * c - dZ * sn, W[1], dX * sn + dZ * c]; };
  const dirL = (D) => [D[0] * c - D[2] * sn, D[1], D[0] * sn + D[2] * c];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const J = localJoints(pose);
  let out = null;
  for (const s of ['l', 'r']) {
    if (cs.fx && (cs.fx[s + 'Atk'] || cs.fx[s + 'Red'])) continue; // his punch on its way (my counter goes past it)
    const orient = (cs.fx && cs.fx[s + 'Mitt']) || 0;
    const hookPad = orient === 1 || orient === 3 || orient === 5;
    const nW = mittNormal(orient, s, cJ, cs.root.rot);
    const hW = cJ[s + 'Hand'];
    const F = toL([hW[0] + nW[0] * MITT_FACE, hW[1] + nW[1] * MITT_FACE, hW[2] + nW[2] * MITT_FACE]);
    const n = dirL(nW);
    // a pad held out for my punches, not one at my face (his punches meet my guard by the choreography)
    if (Math.hypot(F[0] - J.head[0], F[1] - J.head[1], F[2] - J.head[2]) < 20) continue;
    for (const k of ['lh', 'rh']) {
      const H = (out || pose)[k];
      if (!H) continue;
      const S = k === 'lh' ? J.lSh : J.rSh, E = k === 'lh' ? J.lEl : J.rEl;
      const fl = Math.hypot(H[0] - E[0], H[1] - E[1], H[2] - E[2]) || 1;
      const fd = [(H[0] - E[0]) / fl, (H[1] - E[1]) / fl, (H[2] - E[2]) / fl];
      // wrist to the part of the glove that meets the pad: the knuckles on a straight, the side on a hook
      const gap = Math.max(BONES.gloveR, GLOVE_REACH * Math.abs(dot(fd, n))) - PAD_GIVE;
      const dH = dot([H[0] - F[0], H[1] - F[1], H[2] - F[2]], n);
      if (dH >= gap) continue; // not up to the pad
      // my arm comes from the pad's side, and the glove has gone in through it (not round its edge)
      const dS = dot([S[0] - F[0], S[1] - F[1], S[2] - F[2]], n), dE = dot([E[0] - F[0], E[1] - F[1], E[2] - F[2]], n);
      if (Math.max(dS, dE) < gap + 3 || dH < gap - 40) continue;
      // a straight is held back along the line it came in on (shoulder to fist); a hook comes round across
      // the pad's face, so it is pushed straight back out of it
      let P;
      if (!hookPad && dS > gap + 10) { const u = (gap - dS) / (dH - dS); P = [S[0] + (H[0] - S[0]) * u, S[1] + (H[1] - S[1]) * u, S[2] + (H[2] - S[2]) * u]; }
      else if (Math.abs(n[0]) > 0.3) {
        // a hook comes round level across me: held back the way it came (sideways) until it's at the pad face
        const back = (gap - dH) / Math.abs(n[0]);
        P = [H[0] + Math.sign(n[0]) * back, H[1], H[2]];
      } else P = [H[0] + n[0] * (gap - dH), H[1] + n[1] * (gap - dH), H[2] + n[2] * (gap - dH)];
      const K = [P[0] + fd[0] * GLOVE_REACH * 0.6 - F[0], P[1] + fd[1] * GLOVE_REACH * 0.6 - F[1], P[2] + fd[2] * GLOVE_REACH * 0.6 - F[2]];
      const kn = dot(K, n);
      if (Math.hypot(K[0] - n[0] * kn, K[1] - n[1] * kn, K[2] - n[2] * kn) > BONES.mittR + 5) continue;
      out = out || { ...pose };
      out[k] = P;
    }
  }
  return out || pose;
}

// Camera tracking: his punch stops on my real glove. A jab I catch, or a hook I block, with the glove where it
// really is: his mitt is held where it meets my glove, on its way in from his shoulder, instead of carrying
// on through it into my face. View-only. cs: his pose ({ pose, root, fx }); cJ: his world joints; mJ: mine.
// Returns cs itself when nothing touches, else a copy with the punching hand held at the glove.
export function gloveStop(cs, cJ, mJ) {
  if (!cs.fx) return cs;
  let out = cs;
  for (const s of ['l', 'r']) {
    const p = cs.fx[s + 'Atk'];
    // straight punches only: a hook comes round the side of my guard (the drill lands it on the glove I
    // block it with), an uppercut comes up under it
    if (!p || (typeof p === 'string' && /^[3-6]/.test(p))) continue;
    const n = mittNormal(0, s, cJ, cs.root.rot);
    const H = cJ[s + 'Hand'], S = cJ[s + 'Sh'];
    const M = [H[0] + n[0] * MITT_FACE, H[1] + n[1] * MITT_FACE, H[2] + n[2] * MITT_FACE];
    const D = [M[0] - S[0], M[1] - S[1], M[2] - S[2]];
    const a = D[0] * D[0] + D[1] * D[1] + D[2] * D[2];
    if (a < 1) continue;
    let best = 1;
    const len = Math.sqrt(a), d = [D[0] / len, D[1] / len, D[2] / len];
    const disc = BONES.mittR * 0.7; // the padded face of the mitt
    for (const g of ['l', 'r']) {
      // my glove: its middle, a little past the wrist along the forearm
      const W = mJ[g + 'Hand'], E = mJ[g + 'El'];
      const fl = Math.hypot(W[0] - E[0], W[1] - E[1], W[2] - E[2]) || 1;
      const G = [W[0] + (W[0] - E[0]) / fl * 5, W[1] + (W[1] - E[1]) / fl * 5, W[2] + (W[2] - E[2]) / fl * 5];
      // where my glove sits along his punch, and how far off its line
      const sG = (G[0] - S[0]) * d[0] + (G[1] - S[1]) * d[1] + (G[2] - S[2]) * d[2];
      const lat = Math.hypot(G[0] - S[0] - d[0] * sG, G[1] - S[1] - d[1] * sG, G[2] - S[2] - d[2] * sG);
      if (lat >= disc + BONES.gloveR) continue; // the pad goes past it
      const over = Math.max(0, lat - disc);
      const stop = sG - Math.sqrt(BONES.gloveR * BONES.gloveR - over * over) + PAD_GIVE; // the face meets the glove
      const u = stop / len;
      if (u > 0.3 && u < best) best = u;
    }
    if (best >= 1) continue;
    const M2 = [S[0] + D[0] * best, S[1] + D[1] * best, S[2] + D[2] * best];
    const H2 = [M2[0] - n[0] * MITT_FACE, M2[1] - n[1] * MITT_FACE, M2[2] - n[2] * MITT_FACE];
    // into his own pose space (the hand target the arm reaches for)
    const r = cs.root, c = Math.cos(r.rot), sn = Math.sin(r.rot);
    const dX = H2[0] - r.x, dZ = H2[2] - r.z;
    if (out === cs) out = { ...cs, pose: { ...cs.pose } };
    out.pose[s + 'h'] = [dX * c - dZ * sn, H2[1], dX * sn + dZ * c];
  }
  return out;
}

export function localJoints(p, scale = 1) {
  const s = scale;
  const hip = v.mul(p.hip, s);
  const lean = p.lean, tilt = p.tilt;
  const spineDir = v.norm([Math.sin(tilt), Math.cos(tilt) * Math.cos(lean), Math.sin(lean)]);
  const neck = v.add(hip, v.mul(spineDir, BONES.spine * s));
  const sa = [Math.cos(p.yaw), 0, Math.sin(p.yaw)];
  const ha = [Math.cos(p.hipYaw), 0, Math.sin(p.hipYaw)];
  const lSh = v.add(v.add(neck, v.mul(sa, BONES.shoulderHalf * s)), [0, (-BONES.shoulderDrop + (p.lSh || 0)) * s, 0]);
  const rSh = v.add(v.add(neck, v.mul(sa, -BONES.shoulderHalf * s)), [0, (-BONES.shoulderDrop + (p.rSh || 0)) * s, 0]);
  const lHip = v.add(hip, v.mul(ha, BONES.hipHalf * s));
  const rHip = v.add(hip, v.mul(ha, -BONES.hipHalf * s));
  const head = v.add(v.add(neck, v.mul(spineDir, BONES.neckToHead * s)), v.mul(p.head, s));
  // arms
  const lElbPole = v.norm(v.add(v.mul([0, -1, -0.35], 1 - p.lElb), v.mul([1, 0.45, -0.1], p.lElb + 0.25)));
  const rElbPole = v.norm(v.add(v.mul([0, -1, -0.35], 1 - p.rElb), v.mul([-1, 0.45, -0.1], p.rElb + 0.25)));
  const [lEl, lHand] = ik2(lSh, v.mul(p.lh, s), BONES.upperArm * s, BONES.foreArm * s, lElbPole);
  const [rEl, rHand] = ik2(rSh, v.mul(p.rh, s), BONES.upperArm * s, BONES.foreArm * s, rElbPole);
  // legs (ankle above foot)
  const lAnk = v.add(v.mul(p.lf, s), [0, BONES.ankle * s, 0]);
  const rAnk = v.add(v.mul(p.rf, s), [0, BONES.ankle * s, 0]);
  const lKp = v.norm([Math.sin(p.lfa) * 0.6 + 0.1, 0, Math.cos(p.lfa)]);
  const rKp = v.norm([-Math.sin(p.rfa) * 0.6 - 0.1, 0, Math.cos(p.rfa)]);
  const [lKn, lA] = ik2(lHip, lAnk, BONES.thigh * s, BONES.shin * s, lKp);
  const [rKn, rA] = ik2(rHip, rAnk, BONES.thigh * s, BONES.shin * s, rKp);
  // A stepping foot clears the canvas as a unit. A punch or pivot lifts
  // the heel only, leaving the front of the boot in contact with the floor.
  const reach = BONES.toeReach * s;
  const toe = (ank, ang, lift) => [ank[0] + Math.sin(ang) * reach, (0.5 + lift) * s, ank[2] + Math.cos(ang) * reach];
  const lToe = toe(lA, p.lfa, p.lLift || 0);
  const rToe = toe(rA, -p.rfa, p.rLift || 0);
  return {
    hip, neck, head, lSh, rSh, lHip, rHip, lEl, rEl, lHand, rHand, lKn, rKn,
    lAnk: lA, rAnk: rA, lToe, rToe, lHeel: [lA[0], (0.5 + p.lf[1]) * s, lA[2]], rHeel: [rA[0], (0.5 + p.rf[1]) * s, rA[2]],
    spineDir, sa,
  };
}

export function toWorld(local, root, mirror) {
  const c = Math.cos(root.rot), s = Math.sin(root.rot);
  const out = {};
  for (const k in local) {
    const p = local[k];
    if (!Array.isArray(p)) continue;
    const x = mirror ? -p[0] : p[0];
    out[k] = [x * c + p[2] * s + root.x, p[1] + (root.y || 0), -x * s + p[2] * c + root.z];
  }
  return out;
}

// ---------- cameras ----------
// First-person perspective camera.
export function makeFPCamera(pos, yawFwd, pitch, f, cx, cy) {
  // yawFwd: forward = (sin, 0, cos)
  const fx = Math.sin(yawFwd), fz = Math.cos(yawFwd);
  const rx = -fz, rz = fx; // right vector = (-cos, 0, sin)
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return {
    kind: 'fp', pos, f, cx, cy,
    project(p) {
      const dx = p[0] - pos[0], dy = p[1] - pos[1], dz = p[2] - pos[2];
      const xc = dx * rx + dz * rz;
      const z0 = dx * fx + dz * fz;
      const yc = dy * cp + z0 * sp;
      const zc = z0 * cp - dy * sp;
      if (zc < 4) return null;
      const k = f / zc;
      return { x: cx + xc * k, y: cy - yc * k, s: k, d: zc };
    },
    toCam(p) {
      const dx = p[0] - pos[0], dy = p[1] - pos[1], dz = p[2] - pos[2];
      const xc = dx * rx + dz * rz;
      const z0 = dx * fx + dz * fz;
      return [xc, dy * cp + z0 * sp, z0 * cp - dy * sp];
    },
    fromCam(c) {
      const k = f / c[2];
      return { x: cx + c[0] * k, y: cy - c[1] * k, s: k, d: c[2] };
    },
  };
}

// Side-on orthographic camera. axis = unit vector (x,z) pointing screen-right along the floor.
// d = distance from the camera (bigger = farther). mirror flips which side we look from.
export function makeSideCamera(scale, cx, groundY, center, axis, mirror = false) {
  const ax = axis[0], az = axis[1];
  const nx = -az, nz = ax; // normal pointing toward the camera
  const sgn = mirror ? 1 : -1;
  return {
    kind: 'side', scale,
    project(p) {
      const dx = p[0] - center[0], dz = p[2] - center[1];
      return { x: cx + (dx * ax + dz * az) * scale, y: groundY - p[1] * scale, s: scale, d: sgn * (dx * nx + dz * nz) };
    },
  };
}

// ---------- drawing ----------
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = clamp(Math.round(r + amt * 255), 0, 255);
  g = clamp(Math.round(g + amt * 255), 0, 255);
  b = clamp(Math.round(b + amt * 255), 0, 255);
  return `rgb(${r},${g},${b})`;
}
export { shade };

// Builds a depth-sorted list of primitives for one character.
export function characterPrims(J, cam, style, fx = {}) {
  const prims = [];
  const P = (k) => cam.project(J[k]);
  const cap = (a, b, r, color, extra) => {
    const pa = P(a), pb = P(b);
    if (!pa || !pb) return;
    prims.push({ t: 'cap', a: pa, b: pb, r, color, d: (pa.d + pb.d) / 2 + (extra || 0) });
  };
  const sleeve = style.sleeves ? style.top : style.skin;
  const thigh = style.longPants ? style.shorts : style.shorts;
  const shin = style.longPants ? style.shorts : style.skin;
  const bulk = style.build || 1;
  // legs
  cap('lHip', 'lKn', 8.2 * bulk, thigh);
  cap('rHip', 'rKn', 8.2 * bulk, thigh);
  cap('lKn', 'lAnk', 6.2, shin);
  cap('rKn', 'rAnk', 6.2, shin);
  cap('lHeel', 'lToe', 4.2, style.shoes, -0.5);
  cap('rHeel', 'rToe', 4.2, style.shoes, -0.5);
  // torso polygon
  const ts = ['lSh', 'rSh', 'rHip', 'lHip'].map(P);
  if (ts.every(Boolean)) {
    const d = ts.reduce((s, p) => s + p.d, 0) / 4;
    prims.push({ t: 'torso', pts: ts, color: style.top, trim: style.trim, d: d + 2, bare: style.bare, skin: style.skin });
    // shorts band
    const hb = ['lHip', 'rHip'].map(P);
    prims.push({ t: 'cap', a: hb[0], b: hb[1], r: 9.5 * bulk, color: style.shorts, d: d + 1.5 });
  }
  cap('neck', 'head', 5.5, style.skin, 1);
  // arms
  cap('lSh', 'lEl', 6.2 * bulk, sleeve);
  cap('rSh', 'rEl', 6.2 * bulk, sleeve);
  cap('lEl', 'lHand', 5.2, style.skin);
  cap('rEl', 'rHand', 5.2, style.skin);
  // head
  const ph = P('head');
  if (ph) prims.push({ t: 'head', p: ph, color: style.skin, style, d: ph.d, J, cam });
  // hands: gloves, mitts or bare
  for (const side of ['l', 'r']) {
    const hp = P(side + 'Hand');
    if (!hp) continue;
    const kind = style.mitts ? 'mitt' : style.gloves ? 'glove' : 'hand';
    prims.push({
      t: kind, p: hp, side, color: kind === 'mitt' ? style.mittColor || '#1d1d1f' : style.gloves || style.skin,
      orient: side === 'l' ? fx.lMitt || 0 : fx.rMitt || 0,
      glow: fx[side + 'Glow'], label: fx[side + 'Label'], red: fx[side + 'Red'], pop: fx[side + 'Pop'],
      d: hp.d - 3, J, cam,
    });
  }
  return prims;
}

export function drawPrims(ctx, prims, cam, opts = {}) {
  prims.sort((a, b) => b.d - a.d);
  for (const p of prims) drawPrim(ctx, p, cam, opts);
}

function drawPrim(ctx, p, cam, opts) {
  if (p.t === 'cap') {
    ctx.strokeStyle = p.color;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, p.r * 2 * (p.a.s + p.b.s) / 2);
    ctx.beginPath();
    ctx.moveTo(p.a.x, p.a.y);
    ctx.lineTo(p.b.x, p.b.y);
    ctx.stroke();
    return;
  }
  if (p.t === 'torso') {
    const [a, b, c, d] = p.pts;
    ctx.fillStyle = p.bare ? p.skin : p.color;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 12 * a.s;
    ctx.strokeStyle = p.bare ? p.skin : p.color;
    ctx.stroke();
    if (p.trim && !p.bare) {
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = Math.max(1, 2.2 * a.s);
      ctx.beginPath();
      ctx.moveTo((a.x + d.x) / 2, (a.y + d.y) / 2);
      ctx.lineTo((b.x + c.x) / 2, (b.y + c.y) / 2);
      ctx.stroke();
    }
    return;
  }
  if (p.t === 'head') return drawHead(ctx, p, cam, opts);
  if (p.t === 'glove') {
    const r = BONES.gloveR * p.p.s;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.p.x, p.p.y, r, 0, Math.PI * 2); ctx.fill();
    if (!opts.lowPower) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(p.p.x - r * 0.3, p.p.y - r * 0.35, r * 0.38, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(p.p.x - r * 0.55, p.p.y + r * 0.55, r * 1.1, r * 0.28);
    return;
  }
  if (p.t === 'hand') {
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.p.x, p.p.y, BONES.handR * p.p.s, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (p.t === 'mitt') return drawMitt(ctx, p, cam, opts);
}

function drawHead(ctx, p, cam, opts) {
  const { style } = p;
  const r = BONES.headR * p.p.s;
  const x = p.p.x, y = p.p.y;
  if (style.headgear) {
    ctx.fillStyle = style.headgear;
    ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = p.color;
  ctx.beginPath(); ctx.ellipse(x, y, r * 0.92, r, 0, 0, Math.PI * 2); ctx.fill();
  if (style.headgear) {
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.15, r * 0.62, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  }
  // hair
  if (!style.headgear && style.hairStyle !== 'bald') {
    ctx.fillStyle = style.hair || '#1b1b1b';
    ctx.beginPath();
    if (style.hairStyle === 'cap') {
      ctx.fillStyle = style.cap || style.trim || '#222';
      ctx.ellipse(x, y - r * 0.45, r * 1.0, r * 0.6, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - r * (cam.kind === 'side' ? 0 : 0.9), y - r * 0.5, r * (cam.kind === 'side' ? 1.5 : 1.8), r * 0.18);
    } else if (style.hairStyle === 'curly') {
      for (let i = -2; i <= 2; i++) { ctx.moveTo(x + i * r * 0.38 + r * 0.3, y - r * 0.7); ctx.arc(x + i * r * 0.38, y - r * 0.72, r * 0.3, 0, Math.PI * 2); }
      ctx.fill();
    } else if (style.hairStyle === 'bun') {
      ctx.ellipse(x, y - r * 0.4, r * 0.95, r * 0.65, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y - r * 1.05, r * 0.35, 0, Math.PI * 2); ctx.fill();
    } else {
      // short / buzz
      ctx.ellipse(x, y - r * 0.38, r * 0.96, r * (style.hairStyle === 'buzz' ? 0.55 : 0.68), 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
  }
  if (style.beard) {
    ctx.fillStyle = style.hair || '#1b1b1b';
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.45, r * 0.7, r * 0.45, 0, 0, Math.PI);
    ctx.fill();
  }
  if (!style.faceless && cam.kind === 'fp') {
    ctx.fillStyle = 'rgba(15,15,20,0.85)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.33, y - r * 0.02, r * 0.1, r * 0.075, 0, 0, Math.PI * 2);
    ctx.ellipse(x + r * 0.33, y - r * 0.02, r * 0.1, r * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p.style.blink) { /* reserved */ }
  } else if (!style.faceless && cam.kind === 'side') {
    const J = p.J;
    const a = cam.project(J.lHeel), b = cam.project(J.lToe);
    const dir = a && b && b.x < a.x ? -1 : 1;
    ctx.fillStyle = 'rgba(15,15,20,0.85)';
    ctx.beginPath(); ctx.ellipse(x + dir * r * 0.55, y - r * 0.05, r * 0.09, r * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawMitt(ctx, p, cam, opts) {
  const s = p.p.s;
  const R = BONES.mittR * s;
  let rx = R, ry = R * 1.1;
  if (cam.kind === 'fp') {
    if (p.orient === 1) { rx = R * 0.42; }
    else if (p.orient === 2) { ry = R * 0.5; }
  } else {
    if (p.orient === 0) { rx = R * 0.42; }
    else if (p.orient === 2) { ry = R * 0.42; }
  }
  const x = p.p.x, y = p.p.y;
  if (p.glow && !opts.lowPower) {
    const g = ctx.createRadialGradient(x, y, R * 0.3, x, y, R * 2.2);
    g.addColorStop(0, p.red ? 'rgba(255,60,60,0.7)' : 'rgba(255,214,90,0.75)');
    g.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, R * 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = p.red ? '#d61f2c' : p.color;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  // pad face
  const face = p.pop ? '#fff6c8' : p.glow ? '#ffd65a' : '#e8e2d4';
  ctx.fillStyle = p.red ? '#ff6b6b' : face;
  ctx.beginPath(); ctx.ellipse(x, y, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = p.red ? '#7a0b12' : '#b3262e';
  ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.beginPath(); ctx.ellipse(x, y, rx * 0.36, ry * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
  if (p.label) {
    const fs = Math.max(12, Math.min(rx, ry) * 1.25);
    ctx.font = `900 ${fs}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = fs * 0.14;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.save();
    ctx.translate(x, y + fs * 0.04);
    if (opts.mirror) ctx.scale(-1, 1);
    ctx.strokeText(p.label, 0, 0);
    ctx.fillStyle = p.red ? '#fff' : '#111';
    ctx.fillText(p.label, 0, 0);
    ctx.restore();
  }
}

export function drawShadow(ctx, J, cam, alpha = 0.35) {
  const a = cam.project([J.lAnk[0], 0, J.lAnk[2]]);
  const b = cam.project([J.rAnk[0], 0, J.rAnk[2]]);
  if (!a || !b) return;
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  const w = Math.abs(a.x - b.x) / 2 + 30 * a.s;
  ctx.beginPath(); ctx.ellipse(cx, cy, w, Math.max(3, 9 * a.s), 0, 0, Math.PI * 2); ctx.fill();
}

// ---------- whole-body head movement ----------
// A boxer never moves just his head. To take the head (dx, dy, dz) cm (x = his own left, y = up,
// z = forward) the knees bend and the hips drop (the legs do the dipping), the hips slide under the
// weight, the trunk bends sideways and turns toward the side the head goes, the waist hinges a little
// forward as he dips, the neck stays nearly in line, and the gloves ride with the face (the guard
// never gets left behind). Returns an additive pose for Track.add() or for adding straight in.
// Split used (from slip / bob-and-weave coaching: "bend the knees, not the waist; move the body,
// not the head"): ~40% of the side travel from the hips, ~50% from trunk side-bend, ~10% neck;
// ~90% of the dip from the knees; forward travel mostly trunk lean.
export function bodyShift(dx, dy = 0, dz = 0, o = {}) {
  const S = BONES.spine + BONES.neckToHead;
  const down = Math.min(0, dy), up = Math.max(0, dy);
  const hip = [dx * 0.4, down * 0.88 + up * 0.9, dz * 0.22];
  const tilt = (dx * 0.5) / S;
  const lean = (dz * 0.68) / S - down * 0.0045;
  const yaw = -dx * (o.turn ?? 0.016);
  const hipYaw = -dx * 0.006;
  const head = [dx * 0.1, down * 0.04, dz * 0.1 - down * 0.08];
  const g = o.guard ?? 0.9; // how much the gloves follow the face
  const hand = [dx * g, dy * g, dz * 0.7 * g];
  // the shoulder on the side he bends toward dips, the other rises a touch
  const sh = dx * 0.15;
  return { hip, tilt, lean, yaw, hipYaw, head, lh: hand.slice(), rh: hand.slice(), lSh: -sh, rSh: sh };
}
