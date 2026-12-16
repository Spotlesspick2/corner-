// CAPTURE SIMULATOR: a made-up boxer in front of a phone camera, so the camera-tracking maths can be measured
// without a camera. A 3D orthodox boxer (179 cm amateur proportions) throws real punches (timings after the
// punch-phase literature: a jab lands in ~0.11–0.16 s, a cross ~0.17–0.22 s, hooks and uppercuts ~0.22–0.27 s,
// fist speeds 5–10 m/s), slips, rolls, pulls, ducks, steps and pivots, with a guard that bounces and breathes.
// A pinhole phone camera (about 70° top to bottom) turns him into what MediaPipe Pose gives us: 33 picture
// landmarks with visibility and 33 world landmarks in metres around the hips, with the tracker's own errors:
// jitter, weak depth, motion blur on fast fists, a nose hidden behind a high guard, the odd left/right swap
// and dropped frames. Everything that really happened is kept as ground truth for scoring.
import { mulberry32 } from '../js/core/rng.js';

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  lerp: (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u],
};
export { V };
// person frame: x = his left, y = up, z = forward (towards the camera); rotations about y
const rotY = (p, a) => [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)];
const rotX = (p, a) => [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)];
const rotZ = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
const mj = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u)); // minimum-jerk
const bump = (u) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2);

export const BODY = { hipH: 0.9, hipW: 0.09, shH: 0.5, shW: 0.19, upper: 0.3, fore: 0.27, thigh: 0.45, shin: 0.43 };
const REACH = BODY.upper + BODY.fore;

// two-bone IK: elbow for a wrist target, bending towards the hint
function ik(S, T, hint, a = BODY.upper, b = BODY.fore) {
  let d = V.sub(T, S); let L = V.len(d);
  const maxL = (a + b) * 0.995;
  if (L > maxL) { d = V.mul(d, maxL / L); L = maxL; T = V.add(S, d); }
  const dir = V.norm(d);
  const ca = Math.max(-1, Math.min(1, (a * a + L * L - b * b) / (2 * a * L)));
  let perp = V.sub(hint, V.mul(dir, V.dot(hint, dir)));
  if (V.len(perp) < 1e-6) perp = [0, -1, 0];
  perp = V.norm(perp);
  const E = V.add(S, V.add(V.mul(dir, a * ca), V.mul(perp, a * Math.sqrt(1 - ca * ca))));
  return { E, W: T };
}

// ---------- the action library ----------
// every action: { kind, t0, dur, ...} and a function that changes the body parameters at phase u
const PUNCH = {
  // yaw: how far the shoulders turn, positive = the lead shoulder further forward (a lead hook closes the
  // stance, a cross opens it)
  1: { hand: 'lead', kind: 'straight', out: 0.13, dur: 0.38, yaw: 0.12 },
  2: { hand: 'rear', kind: 'straight', out: 0.19, dur: 0.46, yaw: -0.85 },
  3: { hand: 'lead', kind: 'hook', out: 0.24, dur: 0.52, yaw: 0.45 },
  4: { hand: 'rear', kind: 'hook', out: 0.26, dur: 0.56, yaw: -0.95 },
  5: { hand: 'lead', kind: 'upper', out: 0.25, dur: 0.52, yaw: 0.25 },
  6: { hand: 'rear', kind: 'upper', out: 0.26, dur: 0.56, yaw: -0.6 },
};

export class SimBoxer {
  constructor({ seed = 1, southpaw = false, guard = 'high', D = 2.6, camH = 1.15, aspect = 0.75, fps = 30, noise = 1, mpSwap = 0.004, drop = 0.02, speed = 1, full = false, pitch = 0 } = {}) {
    this.rng = mulberry32(seed);
    Object.assign(this, { southpaw, guard, D, camH, aspect, fps, noise, mpSwap, drop, speed, full, pitch });
    this.actions = [];
    this.truth = { punches: [], defences: [], steps: [] };
    this.root = { x: 0, z: 0, yaw: 0 };
    this.lp = null; // the tracker's own lag on fast points
    this.noiseState = new Map();
  }
  gauss() { let u = 0, v = 0; while (u === 0) u = this.rng(); v = this.rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  // ---- script ----
  punch(t, num, body = false) {
    const P = PUNCH[num], sp = this.speed * (0.85 + this.rng() * 0.3);
    const a = { ...P, type: 'punch', num: String(num), body, t0: t, dur: P.dur / sp, out: P.out / sp };
    this.actions.push(a);
    this.truth.punches.push({ punch: String(num) + (body ? 'b' : ''), hand: P.hand, kind: P.kind, body, t0: t, tImpact: t + a.out, t1: t + a.dur });
    return t + a.dur;
  }
  defence(t, kind) {
    const dur = { 'slip left': 0.55, 'slip right': 0.55, roll: 0.75, pull: 0.55, duck: 0.6, catch: 0.35, block: 0.4, shell: 0.6, cover: 1.4 }[kind] || 0.5;
    this.actions.push({ type: 'def', kind, t0: t, dur });
    this.truth.defences.push({ kind, t0: t, t1: t + dur, tPeak: t + dur * 0.45 });
    return t + dur;
  }
  step(t, kind) {
    const d = { 'step in': [0, 0.3], 'step back': [0, -0.3], 'side-step left': [0.34, 0], 'side-step right': [-0.34, 0] }[kind];
    const dur = 0.38;
    if (d) { this.actions.push({ type: 'step', kind, t0: t, dur, d }); this.truth.steps.push({ kind, t0: t, t1: t + dur, d }); }
    else if (kind === 'pivot left' || kind === 'pivot right') {
      const dy = kind === 'pivot left' ? 0.9 : -0.9;
      this.actions.push({ type: 'pivot', kind, t0: t, dur: 0.45, dy });
      this.truth.steps.push({ kind, t0: t, t1: t + 0.45, dy });
    }
    return t + dur;
  }
  // a seeded mixed round: combinations, defences, steps and guard time
  script(T = 60, { punches = true, defences = true, steps = true, defs = ['slip left', 'slip right', 'roll', 'pull', 'duck', 'catch', 'block'] } = {}) {
    let t = 1.5;
    const combos = [[1], [1, 2], [1, 1, 2], [1, 2, 3], [2, 3, 2], [3, 2], [1, 6, 3], [5, 2], [1, '2b'], ['3b', 3], [1, 2, 3, 2], [4], [6], ['1b', 2]];
    while (t < T - 2) {
      const r = this.rng();
      if (punches && r < 0.5) {
        const c = combos[Math.floor(this.rng() * combos.length)];
        for (const p of c) { const s = String(p); t = this.punch(t, +s[0], s.endsWith('b')) - (0.05 + this.rng() * 0.08); }
      } else if (defences && r < 0.75) t = this.defence(t, defs[Math.floor(this.rng() * defs.length)]);
      else if (steps && r < 0.88) t = this.step(t, ['step in', 'step back', 'side-step left', 'side-step right', 'pivot left', 'pivot right'][Math.floor(this.rng() * 6)]);
      t += 0.5 + this.rng() * 1.1;
    }
    this.T = T;
    return this;
  }

  // ---- the body at time t (person frame, metres; truth) ----
  pose(t) {
    const B = BODY, sx = this.southpaw ? -1 : 1;
    // the root: steps and pivots so far
    let rx = 0, rz = 0, ryaw = 0;
    for (const a of this.actions) {
      if (a.type === 'step') { const u = mj((t - a.t0) / a.dur); rx += a.d[0] * u; rz += a.d[1] * u; }
      if (a.type === 'pivot') ryaw += a.dy * mj((t - a.t0) / a.dur);
    }
    // the guard, breathing and the bounce
    let crouch = 0.07 + 0.012 * Math.sin(t * 2 * Math.PI * 1.9), torsoYaw = 0.55 * sx, lean = 0.12, tilt = 0, headX = 0, headY = 0, headZ = 0;
    // the WRIST points (what the tracker marks), about shoulder height: the glove itself sits ~9 cm higher,
    // at the cheekbone, on a forearm that stands nearly upright from an elbow tucked at the ribs
    const guardL = this.guard === 'philly' ? [0.16, -0.28, 0.12] : [0.09, 0.02, 0.24];
    const guardR = this.guard === 'philly' ? [-0.12, 0.03, 0.18] : [-0.1, 0.01, 0.17];
    // hands as offsets from the shoulder middle in the torso frame (x his left)
    const hand = { lead: guardL.map((v, i) => (i === 0 ? v * sx : v)), rear: guardR.map((v, i) => (i === 0 ? v * sx : v)) };
    hand.lead[1] += 0.008 * Math.sin(t * 3.1); hand.rear[1] += 0.008 * Math.sin(t * 2.7 + 1);
    // tired arms: after dropAt the gloves sink to the chest
    if (this.dropAt !== undefined && t > this.dropAt) {
      const k = mj((t - this.dropAt) / 0.5);
      hand.lead = V.lerp(hand.lead, [0.13 * sx, -0.2, 0.2], k); hand.rear = V.lerp(hand.rear, [-0.13 * sx, -0.22, 0.16], k);
    }
    // elbows tucked down by the ribs under the gloves, forearms near upright (not flared out in front)
    const hint = { lead: [0.3 * sx, -1, -0.45], rear: [-0.3 * sx, -1, -0.45] };
    let aim = null; // world-ish targets for straights are set in the root frame below
    const out = { lead: null, rear: null };
    for (const a of this.actions) {
      const u = (t - a.t0) / a.dur;
      if (u <= 0 || u >= 1) continue;
      if (a.type === 'def') {
        const k = bump(Math.min(1, u * 1.15));
        if (a.kind === 'slip left') { headX += 0.08 * k; tilt += 0.22 * k; crouch += 0.04 * k; }
        if (a.kind === 'slip right') { headX -= 0.08 * k; tilt -= 0.22 * k; crouch += 0.04 * k; }
        if (a.kind === 'duck') { crouch += 0.16 * k; lean += 0.15 * k; }
        if (a.kind === 'pull') { lean -= 0.3 * k; headZ -= 0.1 * k; }
        if (a.kind === 'roll') { const w = Math.sin(Math.PI * u); crouch += 0.15 * w; headX += sx * (0.16 - 0.32 * mj(u)) * w; lean += 0.12 * w; }
        // catch: the rear glove opens in front of the chin; block: both gloves pulled tight to the forehead
        // and temples, elbows in (the wrists end about a hand above the shoulders, close to the face)
        if (a.kind === 'catch') hand.rear = V.lerp(hand.rear, [-0.02 * sx, 0.07, 0.27], bump(u) * 0.8);
        // cover: gloves held tight to the head under pressure, chin down, for a second or more
        if (a.kind === 'cover') { const h = Math.min(1, u / 0.18, (1 - u) / 0.18); const k = h * h * (3 - 2 * h); hand.lead = V.lerp(hand.lead, [0.08 * sx, 0.11, 0.12], k); hand.rear = V.lerp(hand.rear, [-0.08 * sx, 0.11, 0.12], k); crouch += 0.03 * k; lean += 0.08 * k; }
        if (a.kind === 'block') { hand.lead = V.lerp(hand.lead, [0.09 * sx, 0.1, 0.13], bump(u)); hand.rear = V.lerp(hand.rear, [-0.09 * sx, 0.1, 0.13], bump(u)); }
      }
      if (a.type === 'punch') {
        const P = a, side = P.hand;
        const tOut = a.out / a.dur;
        const go = u < tOut ? mj(u / tOut) : 1 - mj((u - tOut) / (1 - tOut));
        torsoYaw += P.yaw * sx * go;
        if (P.kind === 'straight') out[side] = { k: go, body: a.body, kind: 'straight' };
        if (P.kind === 'hook') out[side] = { k: go, body: a.body, kind: 'hook', u: u < tOut ? u / tOut : 1 };
        if (P.kind === 'upper') { out[side] = { k: go, body: a.body, kind: 'upper', u: u < tOut ? u / tOut : 1 }; crouch += 0.05 * Math.sin(Math.PI * Math.min(1, u * 1.6)); }
        if (a.body) { crouch += 0.13 * go; lean += 0.1 * go; }
      }
    }
    // build the body: hips, spine, shoulders, head (person frame, then the root)
    const pelvis = [0, B.hipH - crouch, 0];
    // torsoYaw > 0 turns the left shoulder towards the camera (rotY turns it away, hence the minus)
    const tR = (p) => rotY(rotZ(rotX(p, lean), -tilt), -torsoYaw);
    const shMid = V.add(pelvis, tR([0, B.shH, 0]));
    const lSh = V.add(shMid, tR([B.shW, 0, 0])), rSh = V.add(shMid, tR([-B.shW, 0, 0]));
    const hipYaw = torsoYaw * 0.7;
    const lHip = V.add(pelvis, rotY([B.hipW, 0, 0], -hipYaw)), rHip = V.add(pelvis, rotY([-B.hipW, 0, 0], -hipYaw));
    const headC = V.add(V.add(shMid, tR([0, 0.19, 0.02])), [headX, headY, headZ]);
    const hR = (p) => rotY(rotZ(p, -tilt * 0.6), -torsoYaw * 0.35);
    // arms
    const wrist = {}, elbow = {};
    for (const side of ['lead', 'rear']) {
      const isL = (side === 'lead') !== this.southpaw;
      const S = isL ? lSh : rSh;
      // guard gloves live at the face: they turn with the head (about half the torso turn), not the whole torso
      // guard gloves live at the face, which looks at the opponent: they follow only part of a punch's turn
      const fR = (q) => rotY(rotZ(rotX(q, lean * 0.5), -tilt), -(0.12 * sx + (torsoYaw - 0.55 * sx) * 0.5));
      let T = V.add(shMid, fR(hand[side]));
      let H = tR(hint[side]);
      const o = out[side];
      if (o) {
        if (o.kind === 'straight') {
          const tgt = [0, shMid[1] - 0.03 - (o.body ? 0.32 : 0), 1.15];
          const dir = V.norm(V.sub(tgt, S));
          T = V.lerp(T, V.add(S, V.mul(dir, REACH * 0.98)), o.k);
          H = V.lerp(H, [isL ? 0.6 : -0.6, -1, 0], o.k);
        } else if (o.kind === 'hook') {
          // the fist comes round on an arc at shoulder height, elbow up and bent ~90°
          const sgn = isL ? 1 : -1;
          const end = [S[0] - sgn * 0.3, S[1] - 0.04 - (o.body ? 0.3 : 0), S[2] + 0.38];
          const wind = [S[0] + sgn * 0.12, S[1] - 0.02 - (o.body ? 0.25 : 0), S[2] + 0.28];
          const path = o.u < 0.45 ? V.lerp(T, wind, mj(o.u / 0.45)) : V.lerp(wind, end, mj((o.u - 0.45) / 0.55));
          T = V.lerp(T, path, Math.min(1, o.k * 1.4));
          H = V.lerp(H, [sgn, 0.25, -0.2], o.k);
        } else {
          const sgn = isL ? 1 : -1;
          // the fist drops a little with the body, then drives up the middle to the chin (or the ribs)
          const end = [S[0] - sgn * 0.12, S[1] + 0.05 - (o.body ? 0.3 : 0), S[2] + 0.32];
          const dip = [S[0] - sgn * 0.02, S[1] - 0.22, S[2] + 0.18];
          const path = o.u < 0.4 ? V.lerp(T, dip, mj(o.u / 0.4)) : V.lerp(dip, end, mj((o.u - 0.4) / 0.6));
          T = V.lerp(T, path, Math.min(1, o.k * 1.4));
          H = V.lerp(H, [sgn * 0.3, -1, -0.2], o.k);
        }
      }
      const r = ik(S, T, H);
      wrist[side] = r.W; elbow[side] = r.E;
    }
    // legs: the stance (lead foot forward), knees over the toes
    const ankL = [0.13 * sx, 0.08, 0.22 * sx], ankR = [-0.13 * sx, 0.08, -0.22 * sx];
    const lead = this.southpaw ? 'R' : 'L';
    const ank = lead === 'L' ? { L: ankL, R: ankR } : { L: [0.13, 0.08, -0.22], R: [-0.13, 0.08, 0.22] };
    if (!this.southpaw) { ank.L = [0.13, 0.08, 0.22]; ank.R = [-0.13, 0.08, -0.22]; }
    const kneeL = ik(lHip, ank.L, [0, 0, 1], B.thigh, B.shin).E, kneeR = ik(rHip, ank.R, [0, 0, 1], B.thigh, B.shin).E;
    const P = { pelvis, shMid, lSh, rSh, lHip, rHip, headC, hR, tilt, torsoYaw,
      lEl: elbow[this.southpaw ? 'rear' : 'lead'], rEl: elbow[this.southpaw ? 'lead' : 'rear'],
      lWr: wrist[this.southpaw ? 'rear' : 'lead'], rWr: wrist[this.southpaw ? 'lead' : 'rear'],
      lKn: kneeL, rKn: kneeR, lAn: ank.L, rAn: ank.R };
    // to the room: root yaw then position
    const R = (p) => { const q = rotY(p, ryaw); return [q[0] + rx, q[1], q[2] + rz]; };
    const room = {};
    for (const [k, v] of Object.entries(P)) if (Array.isArray(v) && v.length === 3 && typeof v[0] === 'number') room[k] = R(v);
    room.headFwd = rotY(hR([0, 0, 1]), ryaw);
    room.root = { x: rx, z: rz, yaw: ryaw };
    room.trunk = { tilt, lean, crouch }; // radians, radians, metres (+ = my left, forward, down)
    return room;
  }

  // the 33 MediaPipe points of a pose (person/room frame)
  landmarks33(P) {
    const pts = Array(33).fill(null);
    const hf = V.norm(P.headFwd), up = [0, 1, 0], hl = V.norm(V.cross(up, hf)); // head left
    const H = (x, y, z) => V.add(P.headC, V.add(V.add(V.mul(hl, x), V.mul(up, y)), V.mul(hf, z)));
    pts[0] = H(0, -0.01, 0.1);
    pts[1] = H(0.017, 0.02, 0.085); pts[2] = H(0.032, 0.02, 0.08); pts[3] = H(0.047, 0.02, 0.07);
    pts[4] = H(-0.017, 0.02, 0.085); pts[5] = H(-0.032, 0.02, 0.08); pts[6] = H(-0.047, 0.02, 0.07);
    pts[7] = H(0.075, 0.0, 0.0); pts[8] = H(-0.075, 0.0, 0.0);
    pts[9] = H(0.022, -0.045, 0.085); pts[10] = H(-0.022, -0.045, 0.085);
    pts[11] = P.lSh; pts[12] = P.rSh; pts[13] = P.lEl; pts[14] = P.rEl; pts[15] = P.lWr; pts[16] = P.rWr;
    for (const [i, w, e] of [[17, P.lWr, P.lEl], [18, P.rWr, P.rEl]]) {
      const d = V.norm(V.sub(w, e));
      pts[i] = V.add(w, V.mul(d, 0.07)); pts[i + 2] = V.add(w, V.mul(d, 0.085)); pts[i + 4] = V.add(w, V.mul(d, 0.045));
    }
    pts[23] = P.lHip; pts[24] = P.rHip; pts[25] = P.lKn; pts[26] = P.rKn; pts[27] = P.lAn; pts[28] = P.rAn;
    const foot = (an, k) => { const f = rotY([0, 0, 1], P.root.yaw); return k ? V.add(an, V.add(V.mul(f, 0.15), [0, -0.06, 0])) : V.add(an, V.add(V.mul(f, -0.05), [0, -0.05, 0])); };
    pts[29] = foot(P.lAn, 0); pts[30] = foot(P.rAn, 0); pts[31] = foot(P.lAn, 1); pts[32] = foot(P.rAn, 1);
    return pts;
  }

  // what the tracker gives for time t: { lm, wl } or null for a dropped frame. Also the truth.
  frame(t) {
    const P = this.pose(t);
    const pts = this.landmarks33(P);
    // camera frame: x = picture right (his left, facing the camera), y = down, z = away from the camera
    // (pitch: the phone tilted up by that many radians, as it is when propped low and aimed at the body)
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const toCam = (p) => { const y = this.camH - p[1], z = this.D - p[2]; return [p[0], y * cp + z * sp, -y * sp + z * cp]; };
    const cam = pts.map(toCam);
    // the tracker lags a little on fast points (motion blur at 30 fps) and smears them
    const dt = 1 / this.fps;
    if (!this.lp) this.lp = cam.map((p) => p.slice());
    const speedOf = cam.map((p, i) => V.len(V.sub(p, this.lp[i])) / dt);
    const tau = 0.022;
    const k = 1 - Math.exp(-dt / tau);
    this.lp = cam.map((p, i) => V.lerp(this.lp[i], p, k));
    const seen = this.lp;
    const F = 0.71; // focal length in picture heights
    const N = this.noise;
    const wob = (key, sd, rate = 0.85) => { const prev = this.noiseState.get(key) || 0; const v = prev * rate + this.gauss() * sd * Math.sqrt(1 - rate * rate); this.noiseState.set(key, v); return v; };
    // nose hidden by a glove: a glove between the nose and the camera, close to its line of sight
    const nose = seen[0];
    const covers = (w) => w[2] < nose[2] && Math.hypot(w[0] / w[2] - nose[0] / nose[2], (w[1] - 0.09) / w[2] - nose[1] / nose[2]) < 0.035; // the glove sits ~9 cm above the wrist point
    const noseHidden = covers(seen[15]) || covers(seen[16]);
    const lm = seen.map((p, i) => {
      const fast = speedOf[i] > 3.5;
      const sd = (i >= 15 && i <= 22 ? 0.006 : i >= 25 ? 0.005 : 0.0035) * N * (fast ? 2.2 : 1);
      const x = 0.5 + (F / this.aspect) * (p[0] / p[2]) + wob('x' + i, sd), y = 0.5 + F * (p[1] - 0) / p[2] - F * 0 + wob('y' + i, sd);
      let vis = 0.97 - (fast ? 0.35 : 0) - (i === 0 && noseHidden ? 0.6 : 0) - ((i >= 1 && i <= 10) && noseHidden ? 0.4 : 0);
      if (x < 0 || x > 1 || y < 0 || y > 1) vis = 0.05;
      if (!this.full && i >= 25) vis = Math.min(vis, y > 0.98 ? 0.1 : vis);
      return { x, y, z: (p[2] - seen[23][2]) * 0.3, visibility: Math.max(0.02, vis) };
    });
    // the picture is level with the camera: shift so the camera height maps to the middle
    // world landmarks: metres around the middle of the hips, depth squashed and noisy
    const hip = V.lerp(seen[23], seen[24], 0.5);
    const wl = seen.map((p, i) => {
      const fast = speedOf[i] > 3.5;
      const s = (i >= 15 && i <= 22 ? 0.02 : 0.012) * N * (fast ? 1.8 : 1);
      return { x: p[0] - hip[0] + wob('wx' + i, s), y: p[1] - hip[1] + wob('wy' + i, s), z: (p[2] - hip[2]) * 0.75 + wob('wz' + i, s * 2.2, 0.9), visibility: lm[i].visibility };
    });
    if (this.rng() < this.drop) return { t, lm: null, wl: null, P };
    if (this.rng() < this.mpSwap) {
      // the tracker swaps left and right for a frame
      const PAIRS = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]];
      for (const [a, b] of PAIRS) { [lm[a], lm[b]] = [lm[b], lm[a]]; [wl[a], wl[b]] = [wl[b], wl[a]]; }
    }
    return { t, lm, wl, P };
  }

  *frames(T = this.T || 30) {
    const n = Math.floor(T * this.fps);
    for (let i = 0; i < n; i++) yield this.frame(i / this.fps);
  }
}

// ---------- scoring an analyser against the truth ----------
// make: () => analyser. Runs the boxer through it and reports detection, classification, false alarms,
// latency, live-capture error and jitter.
export function evaluate(make, sim, { settle = 1.2 } = {}) {
  const an = make();
  an.keepPunches = 1e9; // score every punch of the round, not only the last 60
  const strikes = [];
  an.onStrike = (e) => strikes.push({ ...e, wall: curT });
  let curT = 0;
  const live = [];
  // defence questions are asked live, just after the moment, as the pad session does
  const asks = [];
  for (const d of sim.truth.defences) if (d.t0 > settle + 0.6 && /slip|roll|duck|pull/.test(d.kind)) asks.push({ t: d.tPeak, head: true });
  const busy = (t) => sim.actions.some((a) => t > a.t0 - 0.7 && t < a.t0 + a.dur + 0.5);
  for (let t = settle + 1; t < (sim.T || 30) - 0.5; t += 0.37) if (!busy(t)) asks.push({ t, head: false });
  asks.sort((x, y) => x.t - y.t);
  let ai = 0;
  for (const fr of sim.frames()) {
    curT = fr.t;
    if (fr.lm) an.push(fr.t, fr.lm, fr.wl);
    while (ai < asks.length && fr.t >= asks[ai].t + 0.12) { if (an.defended) asks[ai].r = an.ready ? an.defended(asks[ai].t, '1') : { seen: false }; ai++; }
    if (an.ready && an.live && fr.t > settle) {
      const P = fr.P, sh = V.lerp(P.lSh, P.rSh, 0.5);
      // truth in the analyser's units: cm, x = my left (picture right), y = up, z = towards the camera
      const tr = (w) => { const d = V.sub(w, sh); return [d[0] * 100, d[1] * 100, d[2] * 100]; };
      live.push({ t: fr.t, est: an.live, tru: { l: tr(P.lWr), r: tr(P.rWr) }, head: V.mul(V.sub(P.headC, sh), 100), root: P.root });
    }
  }
  const tp = sim.truth.punches.filter((p) => p.t0 > settle + 0.3);
  const used = new Set();
  let hit = 0, handOk = 0, kindOk = 0, bodyOk = 0, numOk = 0;
  const lat = [], misses = [], wrong = [];
  for (const p of tp) {
    let best = null;
    for (const q of an.punches) {
      if (used.has(q)) continue;
      const d = Math.abs(q.t - p.tImpact);
      if (d < 0.3 && (!best || d < Math.abs(best.t - p.tImpact))) best = q;
    }
    if (!best) { misses.push(p.punch + '@' + p.tImpact.toFixed(2)); continue; }
    used.add(best); hit++;
    if (best.punch !== p.punch) wrong.push(p.punch + '>' + best.punch);
    if (best.hand === p.hand) handOk++;
    if (best.kind === p.kind) kindOk++;
    if (best.body === p.body) bodyOk++;
    if (best.punch === p.punch) numOk++;
    const st = strikes.find((s) => Math.abs(s.t - best.t) < 1e-6);
    if (st) lat.push(st.wall - p.tImpact);
  }
  const fp = an.punches.filter((q) => !used.has(q) && q.t > settle + 0.3).length;
  // live capture: hand error against the truth, and jitter: how much the estimate shakes while the hand is
  // nearly still (the frame-to-frame change of the estimate minus that of the truth)
  const err = [], jit = [];
  for (let i = 1; i < live.length; i++) {
    const a = live[i], b = live[i - 1];
    if (a.t - b.t > 1.5 / sim.fps) continue;
    for (const s of ['l', 'r']) {
      const e = a.est.hand[s], tr = a.tru[s];
      err.push(Math.hypot(e[0] - tr[0], e[1] - tr[1], e[2] - tr[2]));
      const dT = V.sub(a.tru[s], b.tru[s]), dE = V.sub(a.est.hand[s], b.est.hand[s]);
      if (V.len(dT) / (a.t - b.t) < 30) jit.push(V.len(V.sub(dE, dT)));
    }
  }
  // head movement: every slip, roll, duck and pull should read as head movement; quiet guard time never should
  let headHit = 0, headN = 0, headFalse = 0, quietN = 0;
  for (const q of asks) {
    if (!q.r || !q.r.seen) continue;
    if (q.head) { headN++; if (q.r.how === 'head') headHit++; } else { quietN++; if (q.r.how === 'head' || q.r.how === 'step') headFalse++; }
  }
  // steps: the root should follow each real step (and not move without one)
  let stepOk = 0, stepN = 0;
  const rootAt = (t) => { let best = null; for (const x of live) if (!best || Math.abs(x.t - t) < Math.abs(best.t - t)) best = x; return best; };
  for (const st of sim.truth.steps) {
    if (!st.d || st.t0 < settle + 0.5) continue;
    const A = rootAt(st.t0 - 0.05), B = rootAt(st.t1 + 0.5);
    if (!A || !B) continue;
    stepN++;
    const dx = B.est.root[0] - A.est.root[0], dz = B.est.root[1] - A.est.root[1];
    const want = [st.d[0] * 100, st.d[1] * 100];
    if (Math.hypot(dx - want[0], dz - want[1]) < 16) stepOk++;
  }
  let drift = 0;
  if (live.length) {
    // drift: root error against the true root (after aligning the start)
    const r0 = live[0];
    for (const x of live) {
      const ex = x.est.root[0] - r0.est.root[0], ez = x.est.root[1] - r0.est.root[1];
      const tx = (x.root.x - r0.root.x) * 100, tz = (x.root.z - r0.root.z) * 100;
      drift = Math.max(drift, Math.hypot(ex - tx, ez - tz));
    }
  }
  // the mirror's reach: how far forward of its guard each fist is shown, against the truth. phantom = the
  // share of time a glove is shown well out (15 cm+) while the real fist is home (under 5 cm out)
  const fwdE = [];
  let phantom = 0, fwdN = 0;
  for (const s of ['l', 'r']) {
    const zs = live.map((x) => x.tru[s][2]).sort((a, b) => a - b);
    const gz = zs[Math.floor(zs.length * 0.4)] ?? 0;
    for (const x of live) {
      if (!x.est.fwd) continue;
      const tf = x.tru[s][2] - gz, ef = x.est.fwd[s];
      fwdE.push(Math.abs(ef - tf)); fwdN++;
      if (ef > 15 && tf < 5) phantom++;
    }
  }
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  const pct = (a, q) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  return {
    punches: tp.length, recall: hit / Math.max(1, tp.length), hand: handOk / Math.max(1, hit), kind: kindOk / Math.max(1, hit), body: bodyOk / Math.max(1, hit), exact: numOk / Math.max(1, tp.length),
    misses, wrong, falseAt: an.punches.filter((q) => !used.has(q) && q.t > settle + 0.3).map((q) => q.punch + '@' + q.t.toFixed(2)),
    fwdErr: mean(fwdE), phantom: fwdN ? phantom / fwdN : NaN,
    falseAlarms: fp, latency: mean(lat), latency90: pct(lat, 0.9), handErr: mean(err), handErr90: pct(err, 0.9), jitter: mean(jit), ready: an.ready,
    head: headN ? headHit / headN : NaN, headFalse: quietN ? headFalse / quietN : NaN, steps: stepN ? stepOk / stepN : NaN, rootErr: drift,
  };
}
