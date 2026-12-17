// CAMERA TRACKING · MOVEMENT ANALYSIS (pure: no camera, no DOM, so it can be tested with made-up frames).
// Input: one frame at a time from the pose tracker: 33 picture landmarks (x, y in 0..1, visibility) and
// 33 world landmarks (metres, centred on the hips). Output: punches thrown, head movement, guard state,
// a live copy of my body for the boxer I play as, and the answers the pad session needs: "was this punch
// thrown?" and "did he defend this one?".
//
// How it reads a phone camera that sees you from the front:
//  · The tracker's picture points are precise; its depth is not (a jab at the camera moves the fist
//    40 cm towards the lens and the tracker's depth may show 10). So each arm is rebuilt in 3D from the
//    picture: an arm bone that looks short is pointing at the camera, and by how much it looks short
//    says how far (foreshortening, with each bone's length learned from you, and perspective corrected).
//  · Everything is measured from your own guard, learned when you stand still in it and kept up to date
//    while you box, so a high guard, a Philly shell or a long guard all read the same way.
//  · Your head is found from every face point the tracker trusts (eyes, ears, mouth, nose), so gloves in
//    front of your nose do not lose it.
//  · A punch is the fist leaving its guard spot fast, reaching its furthest point (the impact: that is
//    when the mitt pops) and coming back. Its kind comes from the path: straight out, round on a level
//    elbow, or up from below.
//
// MediaPipe body indices: 0 nose · 1-6 eyes · 7/8 ears · 9/10 mouth · 11/12 shoulders · 13/14 elbows ·
// 15/16 wrists · 23/24 hips · 27/28 ankles. "Left" is the boxer's own left, whichever way the picture is.

import { SampleWindow, GuardWindow } from './window.js';

const ARM = { l: { sh: 11, el: 13, wr: 15, hp: [17, 19, 21] }, r: { sh: 12, el: 14, wr: 16, hp: [18, 20, 22] } };
const FACE = [0, 2, 5, 7, 8, 9, 10];
const HIST = 2.5; // seconds of history kept
const PAIRS = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const d3 = (a, b) => len(sub(a, b));
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mid3 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const mid2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// a soft dead zone: nothing below about z, everything well above it passes whole
const softZone = (x, z) => Math.sign(x) * Math.max(0, Math.abs(x) - z * (1 - Math.min(1, Math.abs(x) / (z * 4))));
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const angle = (a, b, c) => { // angle at b, degrees
  const u = sub(a, b), v = sub(c, b);
  const k = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / ((len(u) * len(v)) || 1);
  return (Math.acos(clamp(k, -1, 1)) * 180) / Math.PI;
};

// How far a bone of length L points towards the camera when it looks d long in the picture:
// sqrt(L² - d²), softened where the bone lies flat in the picture so a centimetre of tracker jitter
// cannot swing it by ten (and scaled so a bone pointing straight at the camera still reads L).
let SOFT = 0.07;
function softDepth(L, d) {
  const q = Math.max(0, L * L - d * d);
  return ((Math.sqrt(q + SOFT * SOFT) - SOFT) * L) / (Math.sqrt(L * L + SOFT * SOFT) - SOFT);
}

// softmax over [straight, hook, upper, not a punch], trained on simulated rounds (punches, blocks, covers,
// catches, slips, steps) and on the real tracker run over rendered rounds; tools: dump4.mjs / train4.py
const KIND_MODEL = {
  mu: [0.1156, 0.0817, 0.1393, -0.068, -0.216, -0.0444, 0.4337, 0.6451, 0.0084, 0.5291, 0.702, -0.1818, 0.1799, 0.5545, 1.2754, 0.6399, 0.4493, -0.2835, 0.6173],
  sd: [0.4371, 0.3613, 0.2781, 0.1084, 0.1874, 0.2465, 0.4468, 0.3092, 0.2222, 0.3074, 0.398, 0.1662, 0.2672, 0.1824, 0.3694, 0.4447, 0.2465, 0.2032, 0.346],
  W: [[0.0312, 0.3054, 0.1187, -0.4553], [-0.1225, 0.2979, 0.0146, -0.19], [0.0746, -0.2463, 0.1405, 0.0311], [0.2031, 0.091, -0.603, 0.3089], [0.3062, 0.2303, -0.4756, -0.0609], [-0.1124, 0.4303, 0.2638, -0.5817], [0.1312, -0.5148, 0.7012, -0.3177], [0.4585, -0.343, 0.2199, -0.3355], [0.1008, -0.2037, 0.3007, -0.1978], [0.6012, -0.3411, 0.1337, -0.3937], [0.0119, 0.19, -0.2465, 0.0445], [-0.06, 0.7197, -0.6679, 0.0081], [0.1068, 0.1488, 0.126, -0.3816], [0.1857, 0.1198, -0.3114, 0.0059], [0.2234, 0.2567, -0.3004, -0.1797], [-0.5385, 0.3125, 0.4709, -0.2449], [-0.0703, 0.1184, 0.3219, -0.3699], [0.0999, 0.1864, -0.1292, -0.1571], [0.0052, -0.0957, -0.1206, 0.2112]],
  b: [0.2946, -0.1506, -0.4542, 0.3102],
};

function swapLR(a) {
  const o = a.slice();
  for (const [i, j] of PAIRS) { o[i] = a[j]; o[j] = a[i]; }
  return o;
}

// One Euro filter (Casiez et al., CHI 2012): smooth when still, quick when moving. Works on vectors, with
// one cutoff for the whole point so a fist's x, y and z never lag by different amounts.
export class Euro {
  constructor(minCut = 1.2, beta = 0.6, dCut = 1.2) { Object.assign(this, { minCut, beta, dCut }); this.x = null; this.dx = null; }
  static a(cut, dt) { const r = 2 * Math.PI * cut * dt; return r / (r + 1); }
  // boost: extra cutoff (Hz) for this sample, when something else already knows the point is moving fast
  f(v, dt, boost = 0) {
    if (!this.x || !(dt > 0)) { this.x = v.slice(); this.dx = v.map(() => 0); return this.x.slice(); }
    const ad = Euro.a(this.dCut, dt);
    this.dx = v.map((x, i) => this.dx[i] + ad * ((x - this.x[i]) / dt - this.dx[i]));
    const sp = Math.hypot(...this.dx);
    const a = Euro.a(this.minCut + this.beta * sp + boost, dt);
    this.x = v.map((x, i) => this.x[i] + a * (x - this.x[i]));
    return this.x.slice();
  }
  reset() { this.x = null; this.dx = null; }
}

export class MoveAnalyser {
  constructor({ southpaw = false, aspect = 0.75, mode = 'upper', focal = null, tune = null } = {}) {
    // detection thresholds (metres, m/s): tuned on simulated and real tracker data
    this.k = { on: 0.1, onN: 4, v0: 1.5, stop: 0.3, min: 0.15, ghost: 1.3, twin: 0.75, zw: 0.7, rise: 0, soft: 0.14, live: 'mix', lz: 0.5, anchor: 1, qv: 0.5, onMax: 0.2, m2: 0.06, vw: 0.25, ve: 0.1, zg0: 0.35, zgk: 2.2, dz: 3, hc: 0.8, hb: 0.5, hd: 3, hboost: 12, gp: 1, gx: 0, pn: 0.7, keep: 0, up: 1, upDip: 0.07, upV: 1.4, upRise: 0.08, frz: 2, ...(tune || {}) };
    SOFT = this.k.soft;
    this.lead = southpaw ? 'r' : 'l';
    this.mode = mode === 'full' ? 'full' : 'upper'; // upper body only, or the whole body with the feet
    this.aspect = aspect; // video width / height, so picture x and y are in the same units
    // focal length in picture heights: a phone front camera sees about 65 degrees along its long side
    this.F = focal || (aspect >= 1 ? 0.78 * aspect : 0.78);
    this.focalSet = !!focal;
    this.frames = [];
    this.punches = [];
    this.keepPunches = 60; // how many recent punches the pad session can still ask about
    this.base = null;
    this.calib = [];
    this.arm = { l: { state: 'idle' }, r: { state: 'idle' } };
    this.guard = { frames: 0, low: 0, chinUp: 0 };
    this.lastSeen = -1;
    this.lastT = null;
    this.swHist = new SampleWindow(300);
    const arm = () => ({ u: new SampleWindow(240), f: new SampleWindow(240),
      u2: new SampleWindow(600), f2: new SampleWindow(600) });
    this.bone = { l: arm(), r: arm() };
    this.sF = new Euro(0.8, 0.02); // body scale: slow, it only changes when I step
    this.eur = { l: new Euro(this.k.hc, this.k.hb, this.k.hd), r: new Euro(this.k.hc, this.k.hb, this.k.hd), head: new Euro(1.2, 2.5), el: { l: new Euro(1.2, 3), r: new Euro(1.2, 3) } };
  }

  // 2D point in isotropic picture units (picture heights)
  P(lm, i) { return [lm[i].x * this.aspect, lm[i].y]; }

  push(t, lm, wl) {
    // Never let a malformed frame poison a filter or advance the sample clock.
    if (!Number.isFinite(t) || !lm || !wl || lm.length < 33 || wl.length < 33) return false;
    for (let i = 0; i < 33; i++) {
      const p = lm[i], w = wl[i];
      if (!p || !w || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.visibility ?? 1)
        || !Number.isFinite(w.x) || !Number.isFinite(w.y) || !Number.isFinite(w.z)) return false;
    }
    if (lm[11].x === lm[12].x && lm[11].y === lm[12].y) return false;
    if (this.lastT !== null && t <= this.lastT) return false;
    const dt = this.lastT === null ? 1 / 30 : Math.min(0.25, t - this.lastT);
    const gap = this.lastT !== null && t - this.lastT > 0.25;
    this.lastT = t;
    if ((lm[11].visibility ?? 1) < 0.35 || (lm[12].visibility ?? 1) < 0.35) return false;
    if (this.lastSeen >= 0 && t - this.lastSeen >= 0.4) this.resetMotion();
    // The tracker now and then swaps left and right. Facing the camera (whose picture is not mirrored) my
    // left shoulder and hip are on the right of the picture, but a side-on stance turned further by a big
    // hook can really show them the other way round. So between frames go by continuity: a swap makes the
    // shoulders, elbows and hips all jump across at once, a turn moves them smoothly. Only on a fresh
    // start, or after the body has looked back-to-front for a good while, go by which way round they are.
    const hipVis = (lm[23].visibility ?? 1) > 0.5 && (lm[24].visibility ?? 1) > 0.5;
    const backwards = (L) => L[11].x < L[12].x && (!hipVis || L[23].x < L[24].x);
    let flip;
    const pv = this.prevLm;
    if (!pv || t - this.prevLmT > 0.4) flip = backwards(lm);
    else {
      const KEY = [11, 12, 13, 14, 23, 24];
      const cost = (L) => KEY.reduce((a, i) => a + Math.hypot(L[i].x - pv[i].x, L[i].y - pv[i].y), 0);
      const same = this.flipped ? swapLR(lm) : lm, other = this.flipped ? lm : swapLR(lm);
      flip = cost(other) < cost(same) * 0.55 ? !this.flipped : this.flipped;
      // back-to-front for over a second and a half, with the shoulders well apart: a stale swap, not a turn
      const L = flip ? swapLR(lm) : lm;
      this.backT = backwards(L) && Math.abs(L[11].x - L[12].x) > 0.03 ? (this.backT ?? t) : null;
      if (this.backT !== null && t - this.backT > 1.5) { flip = !flip; this.backT = null; }
    }
    this.flipped = flip;
    if (flip) { lm = swapLR(lm); wl = swapLR(wl); }
    this.prevLm = lm; this.prevLmT = t;
    // a fist crossing the body can be given to the wrong arm for a frame: each wrist goes with the elbow
    // that fits its forearm
    if (this.base) {
      const L = this.P(lm, 15), R = this.P(lm, 16), le = this.P(lm, 13), re = this.P(lm, 14);
      const own = d2(L, le) + d2(R, re), crossed = d2(L, re) + d2(R, le);
      const fs = this.base.fore2 || 0.1;
      if (crossed < own * 0.45 && own > fs * 2.6) {
        lm = lm.slice(); wl = wl.slice();
        [lm[15], lm[16]] = [lm[16], lm[15]]; [wl[15], wl[16]] = [wl[16], wl[15]];
      }
    }
    this.lastSeen = t;
    const f = this.measure(t, lm, wl, dt, gap);
    if (!this.base) f.raw = { lm, wl };
    this.frames.push(f);
    while (this.frames.length && this.frames[0].t < t - HIST) this.frames.shift();
    if (!this.base) { this.calibrate(f); return true; }
    this.adapt(f);
    this.trackGuard(f);
    for (const s of ['l', 'r']) this.trackArm(s, f);
    this.capture(f, dt);
    return true;
  }

  // ---------- one frame: scale, anchors, both arms rebuilt in 3D ----------
  measure(t, lm, wl, dt, gap) {
    const v = (i) => lm[i].visibility ?? 1;
    const ls = this.P(lm, 11), rs = this.P(lm, 12);
    const sw = d2(ls, rs);
    const shMid = mid2(ls, rs);
    const hipsOk = v(23) > 0.5 && v(24) > 0.5;
    const f = { t, sw, shMid, hipsOk, arms: {}, vis: {} };
    // my shoulder width in metres (the tracker's 3D, which is reliable across the body), kept as a median
    const swNow = Math.hypot(wl[11].x - wl[12].x, wl[11].y - wl[12].y, wl[11].z - wl[12].z);
    if (swNow > 0.2 && swNow < 0.6) this.swHist.push(swNow);
    if (this.swHist.length >= 5 && (!this.base || this.swHist.length % 15 === 0)) this.swW = this.swHist.rank();
    // the head: all face points the tracker trusts, each corrected by where it sits on the face
    f.face = {};
    for (const i of FACE) f.face[i] = this.P(lm, i);
    f.faceC = [FACE.reduce((a, i) => a + f.face[i][0], 0) / FACE.length, FACE.reduce((a, i) => a + f.face[i][1], 0) / FACE.length];
    f.head = this.headPoint(lm);
    f.nose = f.head; // older callers
    // how big I look (picture heights per metre) from the head and trunk, and so how far away I am
    const fit = this.fitScale(lm, wl);
    f.fit = fit;
    let s = fit ? fit.s : (this.s || sw / 0.36);
    if (gap) this.sF.reset();
    s = this.sF.f([s], dt)[0];
    this.s = s;
    f.s = s;
    f.Z = this.F / s; // metres from the camera to my body
    const hipMid = hipsOk ? mid2(this.P(lm, 23), this.P(lm, 24)) : [shMid[0], shMid[1] + 0.5 * s];
    f.hipMid = hipMid;
    f.torso = Math.max(sw * 0.8, hipMid[1] - shMid[1]);
    f.torsoX = shMid[0];
    // world points: shoulders and hips for the turn of the body, ankles for the feet
    const W = (i) => [wl[i].x, wl[i].y, wl[i].z];
    f.w = { ls: W(11), rs: W(12), lh: W(23), rh: W(24), la: W(27 < wl.length ? 27 : 23), ra: W(28 < wl.length ? 28 : 24), nose: W(0), lw: W(15), rw: W(16) };
    f.shYaw = Math.atan2(-(f.w.ls[2] - f.w.rs[2]), f.w.ls[0] - f.w.rs[0]);
    f.hipYaw = Math.atan2(-(f.w.lh[2] - f.w.rh[2]), f.w.lh[0] - f.w.rh[0]);
    f.swc = sw / Math.max(0.5, Math.abs(Math.cos(f.shYaw)));
    // the trunk: the spine from the middle of my hips to the middle of my shoulders, in the frame the boxer
    // leans in (facing the camera, which is his opponent). Across and up from the picture (precise), towards
    // the camera from the tracker's depth (rough). Side bend + = towards my left, forward lean + = towards
    // the camera; roll + = my left shoulder higher (a shrug behind a punch, or the body bending to my right).
    f.roll = Math.atan2(rs[1] - ls[1], Math.max(1e-3, ls[0] - rs[0]));
    if (hipsOk) {
      const shW = mid3(f.w.ls, f.w.rs), hpW = mid3(f.w.lh, f.w.rh);
      const up = Math.max(0.1, (hipMid[1] - shMid[1]) / s);
      f.side = Math.atan2((shMid[0] - hipMid[0]) / s, up);
      f.fl = Math.atan2(-(shW[2] - hpW[2]), up);
    } else { f.side = null; f.fl = null; }
    // the head forward of (+) or behind the shoulders, from the tracker's depth (a pull takes it back)
    const faceZ = FACE.reduce((a, i) => a + wl[i].z, 0) / FACE.length;
    f.neckZ = -(faceZ - (f.w.ls[2] + f.w.rs[2]) / 2);
    // and forward of the hips (turned side-on, a slip moves my head mostly towards or away from the camera)
    f.headZw = hipsOk ? -(faceZ - (f.w.lh[2] + f.w.rh[2]) / 2) : null;
    f.anklesOk = lm.length > 28 && v(27) > 0.5 && v(28) > 0.5;
    f.ankMid = f.anklesOk ? mid2(this.P(lm, 27), this.P(lm, 28)) : null;
    // metres in my own frame (x = my left = picture right, y = up, z = towards the camera) for a picture
    // point at a given distance from the camera
    const cx = this.aspect / 2;
    const toM = (p, Z) => [((p[0] - cx) * Z) / this.F, -((p[1] - 0.5) * Z) / this.F];
    f.toM = toM;
    // shoulders: their depth from the tracker's world points (a bladed stance has the lead one closer)
    const shZ = { l: f.Z + clamp(f.w.ls[2], -0.3, 0.3) * 0.8, r: f.Z + clamp(f.w.rs[2], -0.3, 0.3) * 0.8 };
    const S3 = {};
    for (const side of ['l', 'r']) { const p = toM(side === 'l' ? ls : rs, shZ[side]); S3[side] = [p[0], p[1], f.Z - shZ[side]]; }
    f.S3 = S3;
    f.sh3 = mid3(S3.l, S3.r);
    f.head3 = (() => { const p = toM(f.head, f.Z - 0.05); return [p[0], p[1], 0.05]; })();
    f.hip3 = (() => { const p = toM(hipMid, f.Z); return [p[0], p[1], 0]; })();
    for (const side of ['l', 'r']) {
      const A = ARM[side];
      const S2 = side === 'l' ? ls : rs, E2 = this.P(lm, A.el), W2 = this.P(lm, A.wr);
      // the glove: in boxing gloves the tracker's wrist point is its shakiest guess, and the fist sits a
      // hand's length past it. The middle of the wrist and the three hand points (pinky, index, thumb), each
      // as seen, is steadier and lands on the glove itself.
      let G2 = W2;
      if (this.k.gp > 0) {
        let sx = W2[0] * 1.0, sy = W2[1] * 1.0, sw = 1.0;
        for (const i of A.hp) { const w = (lm[i].visibility ?? 1) > 0.3 ? 1 : 0; if (!w) continue; const q = this.P(lm, i); sx += q[0]; sy += q[1]; sw += 1; }
        G2 = [W2[0] + (sx / sw - W2[0]) * this.k.gp, W2[1] + (sy / sw - W2[1]) * this.k.gp];
      }
      // the fist must be seen; the elbow only roughly (a bladed or Philly stance hides the rear elbow
      // behind the body while the fist at the chin is in plain view, and the tracker's guess for it is fair)
      const ok = v(A.wr) > this.k.vw && v(A.el) > this.k.ve;
      // learn the bones: the tracker's own 3D lengths, and the longest they ever look in the picture
      const bw = this.bone[side];
      if (ok) {
        const u = d3(W(A.sh), W(A.el)), fo = d3(W(A.el), W(A.wr));
        if (u > 0.12 && u < 0.45) bw.u.push(u);
        if (fo > 0.12 && fo < 0.45) bw.f.push(fo);
      }
      let du = 0, df = 0;
      const Lu = this.boneLen(side, 'u'), Lf = this.boneLen(side, 'f');
      // the tracker's depth hints: is the elbow in front of the shoulder, the wrist in front of the elbow?
      const zE = -(wl[A.el].z - wl[A.sh].z), zW = -(wl[A.wr].z - wl[A.el].z);
      const S = S3[side];
      let fu = 0, ff = 0, E = null, Wr = null;
      for (let it = 0; it < 3; it++) {
        const Ze = f.Z - (S[2] + fu);
        const e = toM(E2, Ze);
        du = Math.hypot(e[0] - S[0], e[1] - S[1]);
        fu = softDepth(Lu, du) * (zE < -0.2 ? -1 : 1);
        E = [e[0], e[1], S[2] + fu];
        const Zw = f.Z - (E[2] + ff);
        const w = toM(W2, Zw);
        df = Math.hypot(w[0] - E[0], w[1] - E[1]);
        ff = softDepth(Lf, df);
        Wr = [w[0], w[1], E[2] + ff];
      }
      if (ok && v(A.wr) > 0.6 && v(A.el) > 0.6) { bw.u2.push(du); bw.f2.push(df); }
      const rel = sub(Wr, f.sh3), relE = sub(E, f.sh3);
      f.arms[side] = {
        ok, vis: Math.min(v(A.wr), v(A.el)),
        wr2: W2, el2: E2, sh2: S2, gl2: G2,
        W: rel, E: relE, S: sub(S, f.sh3), // metres, my frame, from the middle of my shoulders
        ext: d3(Wr, S) / (Lu + Lf), // 1 = arm fully straight
        elbow: angle(S, E, Wr),
        fwd: Wr[2] - S[2], // how far the fist is in front of its shoulder
        L: Lu + Lf,
      };
    }
    f.fore2 = (this.boneLen('l', 'f') + this.boneLen('r', 'f')) / 2 * s;
    return f;
  }

  // A bone's length: the tracker's 3D estimate, but never shorter than the bone has looked in the picture.
  boneLen(side, k) {
    const bw = this.bone[side];
    const m = bw[k].length >= 8 ? bw[k].rank() : 0.29;
    const seen = bw[k + '2'].length >= 30 ? bw[k + '2'].rank(0.92) : 0;
    // body proportions: the upper arm is about 0.8 and the forearm about 0.7 of the shoulder width (the
    // tracker's 3D arms come out short, its shoulders do not)
    const prior = this.swW ? this.swW * (k === 'u' ? 0.8 : 0.7) : 0;
    return clamp(Math.max(m, seen, prior), 0.2, 0.42);
  }

  // The head point: a weighted mix of the face points, each moved to where the nose would be
  // (offsets learned at calibration), so a glove in front of the nose or a hidden ear moves nothing.
  headPoint(lm) {
    let x = 0, y = 0, w = 0;
    const off = this.faceOff, ks = off && this.s ? this.s / off.s : 1;
    for (const i of FACE) {
      const vi = lm[i].visibility ?? 1;
      if (vi < 0.3) continue;
      const k = vi * vi;
      const o = off && off[i] ? [off[i][0] * ks, off[i][1] * ks] : [0, 0];
      x += (lm[i].x * this.aspect + o[0]) * k; y += (lm[i].y + o[1]) * k; w += k;
    }
    if (w > 0.15) { const h = [x / w, y / w]; this.lastHead = h; return h; }
    // no face at all: where it was, carried with the shoulders
    return this.lastHead || [mid2(this.P(lm, 11), this.P(lm, 12))[0], lm[11].y - 0.12];
  }

  fitScale(lm, wl) {
    const P = [], Q = [], Wt = [];
    for (const i of [2, 5, 7, 8, 9, 10, 11, 12, 23, 24]) {
      const vi = lm[i].visibility ?? 1;
      if (vi < 0.5 || !wl[i]) continue;
      P.push([lm[i].x * this.aspect, lm[i].y]); Q.push([wl[i].x, wl[i].y]); Wt.push(vi);
    }
    if (P.length < 4) return null;
    const sw = Wt.reduce((a, x) => a + x, 0);
    const c = (A) => [A.reduce((a, x, k) => a + x[0] * Wt[k], 0) / sw, A.reduce((a, x, k) => a + x[1] * Wt[k], 0) / sw];
    const pc = c(P), qc = c(Q);
    let num = 0, den = 0;
    for (let k = 0; k < P.length; k++) {
      const px = P[k][0] - pc[0], py = P[k][1] - pc[1], qx = Q[k][0] - qc[0], qy = Q[k][1] - qc[1];
      num += (px * qx + py * qy) * Wt[k]; den += (qx * qx + qy * qy) * Wt[k];
    }
    if (den < 1e-4 || num <= 0) return null;
    const s = num / den; // picture heights per metre
    const hips = (lm[23].visibility ?? 1) > 0.5 && (lm[24].visibility ?? 1) > 0.5;
    const x = hips ? (lm[23].x + lm[24].x) / 2 * this.aspect : (lm[11].x + lm[12].x) / 2 * this.aspect;
    return { s, x, hips, Z: this.F / s };
  }

  // ---------- calibration: a still guard ----------
  // Shoulders and some of the face in view, both fists up in front of the body (any guard: high, Philly,
  // long), and still for about a third of a second.
  calibrate(f) {
    // an arm the tracker can hardly see (the far arm of a Philly shell, behind the front one) does not
    // hold calibration up: it is learned from what the tracker gives and corrected while you box
    const seen = ['l', 'r'].filter((s) => f.arms[s].vis > 0.3);
    this.calTries = (this.calTries || 0) + 1;
    const handsUp = (seen.length === 2 || (seen.length === 1 && this.calTries > 45)) && seen.every((s) => f.arms[s].wr2[1] < f.hipMid[1] - f.torso * 0.12);
    const prev = this.calib[this.calib.length - 1];
    const still = !prev || (d2(f.head, prev.head) < f.sw * 0.08 && seen.every((s) => d2(f.arms[s].wr2, prev.arms[s].wr2) < f.sw * 0.12));
    const feetOk = this.mode !== 'full' || f.anklesOk;
    const headOk = FACE.some(i => (f.raw.lm[i].visibility ?? 1) >= 0.3);
    if (!headOk || !handsUp || !feetOk || !still) { this.bad = (this.bad || 0) + 1; if (this.bad > 2) this.calib = []; return; }
    this.bad = 0;
    this.calib.push(f);
    if (this.calib.length < 10) return;
    // the bones are learned by now: rebuild the calibration frames with them
    const C = this.calib.map((x) => this.measure(x.t, x.raw.lm, x.raw.wl, 1 / 30, false));
    const avg = (fn) => C.reduce((a, x) => a + fn(x), 0) / C.length;
    const avg3 = (fn) => [0, 1, 2].map((k) => avg((x) => fn(x)[k]));
    const B = {
      sw: avg((x) => x.sw),
      s: avg((x) => x.s),
      Z: avg((x) => x.Z),
      fore2: avg((x) => x.fore2),
      yaw: avg((x) => x.shYaw),
      hipYaw: C.every((x) => x.hipsOk) ? avg((x) => x.hipYaw) : null,
      torsoX: avg((x) => x.torsoX),
      swc: avg((x) => x.swc),
      // head over the hips (metres, my frame)
      head: avg3((x) => sub(x.head3, x.hip3)),
      headSh: avg3((x) => sub(x.head3, x.sh3)),
      hip: [avg((x) => x.hipMid[0]), avg((x) => x.hipMid[1])],
      // the trunk in my guard: its side bend, forward lean, the roll of my shoulders and their height
      side: C.every((x) => x.side !== null) ? avg((x) => x.side) : null,
      fl: C.every((x) => x.fl !== null) ? avg((x) => x.fl) : null,
      roll: avg((x) => x.roll),
      shY: avg((x) => x.sh3[1]),
      neckZ: avg((x) => x.neckZ),
      torsoLen: avg((x) => x.torso / x.s),
      g: {}, ext: {}, elDrop: {},
    };
    for (const s of ['l', 'r']) {
      B.g[s] = avg3((x) => x.arms[s].W);
      B.ext[s] = avg((x) => x.arms[s].ext);
      B.elDrop[s] = avg((x) => (x.arms[s].S[1] - x.arms[s].E[1]) * 100);
    }
    const swW = avg((x) => d3(x.w.ls, x.w.rs));
    B.swCm = clamp(swW * 100, 28, 48);
    B.scale = 40 / B.swCm; // his shoulders are 40 cm apart
    B.D0 = B.Z * 100;
    const fits = C.map((x) => x.fit).filter(Boolean);
    B.fit = fits.length >= 4 ? { Z: fits.reduce((a, x) => a + x.Z, 0) / fits.length, x: fits.reduce((a, x) => a + x.x, 0) / fits.length, s: fits.reduce((a, x) => a + x.s, 0) / fits.length } : null;
    const feet = C.every((x) => x.anklesOk);
    B.ank = feet ? [avg((x) => x.ankMid[0]), avg((x) => x.ankMid[1])] : null;
    B.ankY = feet ? B.ank[1] : null;
    B.feet = feet ? { l: avg3((x) => sub(x.w.la, mid3(x.w.la, x.w.ra))), r: avg3((x) => sub(x.w.ra, mid3(x.w.la, x.w.ra))), hip: avg3((x) => sub(mid3(x.w.lh, x.w.rh), mid3(x.w.la, x.w.ra))) } : null;
    // the rest noise of each fist (metres), so the punch thresholds fit this camera and this light
    B.noise = {};
    for (const s of ['l', 'r']) {
      const d = C.map((x) => d3(x.arms[s].W, B.g[s]));
      B.noise[s] = clamp(Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length), 0.005, 0.05);
    }
    // where each face point sits against the middle of the face, so the head point never jumps when the
    // tracker loses sight of some of them (a glove in front of the nose)
    this.faceOff = { s: B.s };
    for (const i of FACE) {
      this.faceOff[i] = [avg((x) => x.faceC[0] - x.face[i][0]), avg((x) => x.faceC[1] - x.face[i][1])];
    }
    B.rest = { l: new GuardWindow(90), r: new GuardWindow(90) };
    for (const x of C) for (const s of ['l', 'r']) B.rest[s].push(x.arms[s].W);
    this.base = B;
    this.root = null;
    this.live = null;
    this.idleSince = { l: f.t, r: f.t };
  }
  get ready() { return !!this.base; }
  // The camera picture changed shape: a phone turned, or a browser (iPhone Safari) that gives the size of
  // the picture before it has turned it upright. Picture x and y must stay in the same units, else every
  // reach across the picture is stretched (or squashed) and the guard learned so far is wrong: learn again.
  setAspect(a) {
    if (!(a > 0) || Math.abs(a / this.aspect - 1) < 0.02) return false;
    this.aspect = a;
    if (!this.focalSet) this.F = a >= 1 ? 0.78 * a : 0.78;
    for (const s of ['l', 'r']) { this.bone[s].u2.clear(); this.bone[s].f2.clear(); } // bone lengths seen in the picture
    this.recalibrate();
    return true;
  }
  // A gap ends any in-flight punch, step or head movement. Retain learned
  // proportions and aggregate session counts, never interpolate over a gap.
  resetMotion() {
    this.frames = [];
    this.punches = [];
    this.prevLm = this.backT = this.det = this.root = this.live = this.lastHead = null;
    this.calib = [];
    this.calTries = this.bad = 0;
    this.arm = { l: { state: 'idle' }, r: { state: 'idle' } };
    this.sF.reset();
    this.eur.head.reset();
    this.eur.trunk?.reset();
    for (const s of ['l', 'r']) {
      this.eur[s].reset();
      this.eur.el[s].reset();
    }
  }
  recalibrate() {
    this.resetMotion();
    this.lastSeen = -1;
    this.base = this.gLive = this.tiltFit = this.zg = this.faceOff = this.s = null;
  }

  // While I box, my guard drifts (tired arms, a different stance): every quiet moment nudges the guard
  // spots towards where my fists really rest.
  adapt(f) {
    const B = this.base;
    // the head over the hips as calibrated: no slip, duck or pull under way
    const hd = sub(sub(f.head3, f.hip3), B.head);
    const headHome = Math.hypot(hd[0], hd[1]) < 0.06;
    for (const s of ['l', 'r']) {
      const a = this.arm[s], fa = f.arms[s];
      if (a.state !== 'idle' || !fa.ok) { this.idleSince[s] = f.t; continue; }
      if (f.t - this.idleSince[s] < 0.35 || !headHome) continue;
      // the fist as the punch detector sees it (from the head), only while it is quiet
      const h = a.hist || [];
      const recent = h.filter((x) => x.t > f.t - 0.25);
      if (recent.length < 4 || !recent.every((x) => d3(x.W, recent[0].W) < 0.06)) continue;
      const Wh = sub(fa.W, sub(sub(f.head3, f.sh3), B.headSh));
      const buf = B.rest[s];
      buf.push(Wh);
      // the guard is the middle of where the fist has rested lately: one odd moment (a hand held out
      // in a catch, a lean) cannot drag it, but a real change of guard takes over in a few seconds
      if (buf.length >= 12) {
        const m = buf.median();
        B.g[s] = add(B.g[s], mul(sub(m, B.g[s]), 0.1));
      }
      B.ext[s] += (fa.ext - B.ext[s]) * 0.02;
    }
  }

  // ---------- MOTION CAPTURE: my body drives the boxer I play as ----------
  // Kept in this.live (cm, my own frame: x = my left, y = up, z = forward toward the camera):
  //  hand[l|r]  where each wrist is, from the middle of my shoulders
  //  handZ      how far each wrist has come forward from its guard spot
  //  ext, elbowUp, yaw / hipYaw (torso and hip turn), head (head movement), crouch, feet, root (my steps).
  // Steps (root) never come from punches or slips: the root only moves when the whole body (or the feet,
  // in full-body mode) moves outside a dead zone, never while a punch is in the air, and never in one frame.
  capture(f, dt) {
    const B = this.base;
    const C = 100;
    const prev = this.live;
    const out = { hand: {}, guard: {}, handZ: {}, fwd: {}, ext: {}, elbowUp: {}, scale: B.scale, mode: this.mode };
    for (const s of ['l', 'r']) {
      const a = f.arms[s];
      if (!a.ok) {
        out.hand[s] = prev ? prev.hand[s] : mul(B.g[s], C); out.handZ[s] = prev ? prev.handZ[s] * 0.8 : 0; out.fwd[s] = prev ? (prev.fwd[s] || 0) * 0.8 : 0;
        out.ext[s] = prev ? prev.ext[s] * 0.8 : 0; out.elbowUp[s] = prev ? prev.elbowUp[s] * 0.8 : 0;
        out.guard[s] = prev && prev.guard[s] ? prev.guard[s] : mul(B.g[s], C);
        continue;
      }
      // One Euro on the rebuilt fist: steady in the guard, no lag on a punch
      // where the fist is: left/right and up/down from the rebuilt arm (the picture is precise there);
      // depth mixes the rebuilt arm with the tracker's own 3D, which is steadier but too shallow
      const mw = f.w[s === 'l' ? 'lw' : 'rw'], ms = mid3(f.w.ls, f.w.rs);
      const zw = -(mw[2] - ms[2]);
      const mode = this.k.live;
      const raw = mode === 'world' ? [mw[0] - ms[0], -(mw[1] - ms[1]), zw] : mode === 'mix' ? [a.W[0], a.W[1], a.W[2] * this.k.lz + zw * (1 - this.k.lz)] : a.W.slice();
      // Depth is the weak part of a picture: the guess for a still arm can flip by 20-30 cm in a frame,
      // which would shove his glove out and back like a punch. So depth may only change as fast as the arm
      // visibly moves on the picture (even a jab straight at the camera lifts the elbow off the ribs).
      const zs = this.zg || (this.zg = {});
      const rel2 = (p) => [p[0] - a.sh2[0], p[1] - a.sh2[1]];
      const w2 = rel2(a.wr2), e2 = rel2(a.el2);
      const st = zs[s];
      if (st && f.t - st.t < 0.2) {
        const mv = (Math.hypot(w2[0] - st.w2[0], w2[1] - st.w2[1]) + Math.hypot(e2[0] - st.e2[0], e2[1] - st.e2[1])) * (f.Z / this.F);
        const lim = this.k.zg0 * (f.t - st.t) + this.k.zgk * mv;
        raw[2] = st.z + clamp(raw[2] - st.z, -lim, lim);
      }
      zs[s] = { z: raw[2], w2, e2, t: f.t };
      if (this.k.gp > 0) { const k = f.Z / this.F; raw[0] += (a.gl2[0] - a.wr2[0]) * k; raw[1] -= (a.gl2[1] - a.wr2[1]) * k; }
      if (this.k.gx > 0) { const fo = sub(a.W, a.E), L = len(fo) || 1; for (let i = 0; i < 3; i++) raw[i] += (fo[i] / L) * this.k.gx; }
      // a punch under way (the detector has it out): let the glove fly with the fist
      const W = this.eur[s].f(raw, dt, this.arm[s].state === 'out' ? this.k.hboost : this.arm[s].state === 'back' ? this.k.hboost * 0.5 : 0);
      out.hand[s] = mul(W, C);
      // where this fist rests in its guard (left/right, up/down and depth), learnt while it is quiet
      const gl = this.gLive || (this.gLive = { l: { buf: new GuardWindow(120), g: null }, r: { buf: new GuardWindow(120), g: null } });
      const G = gl[s];
      if (!G.g) G.g = W.slice();
      const quiet = this.arm[s].state === 'idle' && prev && prev.hand[s] && d3(mul(prev.hand[s], 1 / C), W) < 0.012;
      if (quiet) { G.buf.push(W); if (G.buf.length >= 8) G.g = G.buf.median(); }
      // my own guard, the one the boxer's guard stands for: learnt over the first second of quiet after
      // calibrating, then kept (so a guard that drops later shows as dropping)
      if (!G.anchor && G.buf.length >= 30) G.anchor = G.g.slice();
      out.guard[s] = mul(G.anchor || G.g, C);
      // how far forward of (or, covering up, back from) the guard: a soft dead zone so a guard that breathes
      // stays still, but every real reach comes through whole
      const fz = (W[2] - G.g[2]) * C;
      const dz = this.k.dz;
      out.fwd[s] = clamp(Math.sign(fz) * Math.max(0, Math.abs(fz) - dz * (1 - Math.min(1, Math.abs(fz) / (dz * 4)))), -14, 75);
      out.handZ[s] = Math.max(0, out.fwd[s]);
      out.ext[s] = clamp((a.ext - B.ext[s]) / Math.max(0.15, 0.97 - B.ext[s]), 0, 1);
      // elbow lifted toward shoulder height = a hook
      const E = this.eur.el[s].f(a.E, dt);
      const drop = (a.S[1] - E[1]) * C; // cm the elbow hangs below the shoulder
      out.elbowUp[s] = clamp((B.elDrop[s] - drop) / Math.max(10, B.elDrop[s] * 0.8), 0, 1);
    }
    out.yaw = wrapA(f.shYaw - B.yaw);
    out.hipYaw = f.hipsOk && B.hipYaw !== null ? wrapA(f.hipYaw - B.hipYaw) : out.yaw * 0.6;
    const head = this.eur.head.f(sub(f.head3, f.sh3), dt);
    out.head = mul(sub(head, B.headSh), C);
    // the trunk (radians, from my guard): side bend (+ = towards my left) and forward lean (+ = forward),
    // and the neck (cm, + = head forward of the shoulders past what the lean explains). Without the hips in the picture the side bend comes from the roll of my shoulders (a body bent to my
    // left drops my left shoulder), but only while both fists are home: behind a punch the roll is the
    // shoulder lifting to cover the chin, not the body bending.
    const quietArms = this.arm.l.state === 'idle' && this.arm.r.state === 'idle';
    const roll = wrapA(f.roll - B.roll);
    let tilt;
    if (f.side !== null && B.side !== null) tilt = wrapA(f.side - B.side);
    // (a turned body shows its shoulders shortened across the picture, which steepens their roll)
    else tilt = quietArms ? -Math.atan(Math.tan(roll) * Math.max(0.3, Math.cos(f.shYaw))) : (prev ? this.tiltRaw ?? 0 : 0);
    this.tiltRaw = tilt;
    // (the tracker's depth reads about three quarters of a real lean, or of any depth)
    const leanRaw = f.fl !== null && B.fl !== null ? wrapA(f.fl - B.fl) : null;
    const nz = ((f.neckZ - B.neckZ) * C - 20 * Math.sin(leanRaw || 0)) * 1.2;
    // All three are filtered together (in units like cm: 0.1 rad = 3), so a real slip, duck or pull, which
    // moves them fast, comes through whole and at once while the tracker's slow wander is held still, and a
    // soft dead zone keeps a still guard from swaying.
    const tf = this.eur.trunk || (this.eur.trunk = new Euro(0.5, 0.12));
    if (!prev) tf.reset();
    const [tF, lF, nF] = tf.f([tilt * 30, leanRaw !== null ? leanRaw * 1.2 * 30 : 0, nz], dt);
    out.bodyTilt = clamp(softZone(tF / 30, 0.03), -0.6, 0.6);
    out.bodyLean = leanRaw !== null ? clamp(softZone(lF / 30, 0.06), -0.5, 0.7) : null;
    out.neckZ = clamp(softZone(nF, 3), -14, 10);
    // crouch (cm): knees bending drop my shoulders in the picture, as metres at my distance (the part a
    // lean or a side bend explains is the trunk's, not the knees'). Before the hips are in the picture,
    // the trunk shortening towards them.
    const spine = clamp(B.torsoLen, 0.35, 0.7);
    const bendDrop = spine * (1 - Math.cos(out.bodyLean || 0) * Math.cos(out.bodyTilt));
    // A phone tilted up or down makes my shoulders seem to rise or sink as I step towards it or away. By how
    // much is learnt from my own steps while I stand in my guard (shoulder height against distance), and
    // taken off, so a step is never a crouch.
    const tl = this.tiltFit || (this.tiltFit = { n: 0, z: 0, y: 0, zz: 0, zy: 0 });
    const calm = quietArms && Math.abs(out.bodyTilt) < 0.05 && Math.abs(out.bodyLean || 0) < 0.06 && Math.hypot(out.head[0], out.head[1]) < 5;
    if (calm) {
      const dz = f.Z - B.Z, dy = f.sh3[1] - B.shY, k = 0.998;
      tl.n = tl.n * k + 1; tl.z = tl.z * k + dz; tl.y = tl.y * k + dy; tl.zz = tl.zz * k + dz * dz; tl.zy = tl.zy * k + dz * dy;
    }
    let slope = 0;
    if (tl.n > 60) {
      const mz = tl.z / tl.n, vz = tl.zz / tl.n - mz * mz;
      if (vz > 0.01) slope = clamp((tl.zy / tl.n - mz * (tl.y / tl.n)) / vz, -0.6, 0.6) * Math.min(1, (vz - 0.01) / 0.01);
    }
    f.shDrop = B.shY + slope * (f.Z - B.Z) - f.sh3[1]; // metres my shoulders are under their guard height
    const drop = (f.shDrop - bendDrop) * C;
    const shrink = f.hipsOk ? (B.torsoLen - f.torso / f.s) * C : 0;
    out.crouch = clamp(Math.abs(drop) < 2.5 ? Math.max(0, shrink) : Math.max(drop, shrink), -6, 30);
    if (this.mode === 'full' && f.anklesOk && B.feet) {
      const W = f.w, am = mid3(W.la, W.ra);
      const my = (a) => [a[0] * C, -a[1] * C, -a[2] * C];
      out.feet = { l: my(sub(sub(W.la, am), B.feet.l)), r: my(sub(sub(W.ra, am), B.feet.r)), hip: my(sub(sub(mid3(W.lh, W.rh), am), B.feet.hip)) };
    }
    out.root = this.trackRoot(f);
    if (prev) {
      const mix = (a, b, k) => a.map((x, i) => b[i] + (x - b[i]) * k);
      for (const s of ['l', 'r']) out.elbowUp[s] = prev.elbowUp[s] + (out.elbowUp[s] - prev.elbowUp[s]) * 0.6;
      out.yaw = prev.yaw + (out.yaw - prev.yaw) * 0.6;
      out.hipYaw = prev.hipYaw + (out.hipYaw - prev.hipYaw) * 0.5;
      out.crouch = prev.crouch + (out.crouch - prev.crouch) * 0.4;
      if (out.feet && prev.feet) for (const k of ['l', 'r', 'hip']) out.feet[k] = mix(out.feet[k], prev.feet[k], 0.5);
    }
    out.t = f.t; // when the camera took this frame (for smooth playback: track/interp.js)
    this.live = out;
  }

  // My steps: [left/right, forward/back] in cm from where I calibrated.
  trackRoot(f) {
    const B = this.base, R = this.root || (this.root = { pos: [0, 0], hist: [], since: [null, null] });
    const full = this.mode === 'full' && f.anklesOk && B.ank;
    const cx = this.aspect / 2;
    let lat = null, depth = null;
    if (f.fit && B.fit) {
      const Z = clamp(f.Z, 0.6, 8);
      depth = (B.Z - Z) * 100; // + = closer to the camera = forward
      lat = ((f.fit.x - cx) / f.s - (B.fit.x - cx) / B.s) * 100;
    } else {
      lat = ((f.torsoX - B.torsoX) / B.sw) * B.swCm;
      depth = B.D0 - B.D0 * (B.swc / f.swc);
    }
    if (full) {
      lat = (((f.ankMid[0] - cx) / f.s) - ((B.ank[0] - cx) / B.s)) * 100;
      if (B.ankY !== null && Math.abs(B.ankY - 0.5) > 0.12 && Math.abs(f.ankMid[1] - 0.5) > 0.06) {
        // feet on the floor: lower in the picture = closer (camera roughly level)
        const D = B.Z * 100;
        depth = D - D * ((B.ankY - 0.5) / (f.ankMid[1] - 0.5));
      }
    }
    R.meas = [lat, depth, f.shYaw, f.Z];
    // punches turn and lean the body, they are not steps: while a punch is out (or just back) a step has to
    // hold twice as long to count. (frz 1 froze the feet outright, which lost a step taken behind a jab, and
    // every step while the tracker mistook a wobble for a punch.)
    const punching = ['l', 'r'].some((s) => this.arm[s].state !== 'idle') || f.t - (this.lastPunchT || -9) < 0.3;
    if (punching && this.k.frz === 1) { R.since = [null, null]; R.moving = [false, false]; return R.pos.slice(); }
    R.hist.push([lat, depth, f.t]);
    while (R.hist.length > 9 || (R.hist.length > 3 && R.hist[0][2] < f.t - 0.45)) R.hist.shift();
    if (R.hist.length < 3) return R.pos.slice();
    const med = (k) => R.hist.map((x) => x[k]).sort((a, b) => a - b)[R.hist.length >> 1];
    // a step only counts when I am outside the dead zone and stay there for a moment: a real step lands
    // and holds, a lean or a wobble in the tracker comes straight back
    const band = full ? [5, 9] : [9, 16], hold = full ? [0.1, 0.14] : [0.16, 0.24];
    const tgt = R.pos.slice();
    R.moving = R.moving || [false, false];
    for (const k of [0, 1]) {
      const m = med(k), d = m - R.pos[k];
      if (R.moving[k]) { tgt[k] = m; if (Math.abs(d) < 2.5) R.moving[k] = false; continue; }
      if (Math.abs(d) <= band[k]) { R.since[k] = null; continue; }
      if (R.since[k] === null) R.since[k] = f.t;
      if (f.t - R.since[k] >= hold[k] * (punching && this.k.frz === 2 ? 2 : 1)) { R.moving[k] = true; R.since[k] = null; tgt[k] = m; }
    }
    // no teleports: a real step covers at most ~2.5 m/s
    const dt = Math.max(0.016, Math.min(0.2, f.t - (R.t ?? f.t - 0.033)));
    R.t = f.t;
    for (const k of [0, 1]) {
      const d = tgt[k] - R.pos[k], m = 250 * dt;
      R.pos[k] += Math.max(-m, Math.min(m, d * 0.6));
    }
    R.pos[0] = clamp(R.pos[0], -220, 220);
    R.pos[1] = clamp(R.pos[1], -160, 140);
    return R.pos.slice();
  }
  liveBody() { return this.base ? this.live || null : null; }
  visible(t) { return this.lastSeen >= 0 && t >= this.lastSeen && t - this.lastSeen < 0.4; }

  trackGuard(f) {
    if (this.arm.l.state !== 'idle' || this.arm.r.state !== 'idle') return;
    this.guard.frames += 1;
    // hands low: a fist well below its own guard spot
    const low = ['l', 'r'].some((s) => f.arms[s].ok && f.arms[s].W[1] < this.base.g[s][1] - 0.15);
    if (low) this.guard.low += 1;
    // chin up: the head higher over the shoulders than in my guard
    if (f.head3[1] - f.sh3[1] > this.base.headSh[1] + 0.05) this.guard.chinUp += 1;
  }

  // ---------- PUNCHES ----------
  // reach: how far the fist is from its guard spot (metres)
  trackArm(s, f) {
    const a = this.arm[s], fa = f.arms[s], B = this.base;
    if (!fa.ok) { if (a.state !== 'idle' && f.t - a.t0 > 0.9) this.endPunch(s, a, f.t); return; }
    // a light One Euro on the fist for detection: kills single-frame jumps, costs no punch speed
    // measured from the head: a guard fist stays at the face while the shoulders turn under it (a cross
    // turns them a quarter turn) and while the head slips, so only a punching fist goes far from home
    const hr = sub(sub(f.head3, f.sh3), B.headSh);
    const Wh = sub(fa.W, hr);
    const Wd = (this.det || (this.det = { l: new Euro(3, 8), r: new Euro(3, 8) }))[s].f(Wh, Math.max(0.008, f.t - (a.lastT ?? f.t - 1 / 30)));
    a.lastT = f.t;
    // reach is measured from where this fist last rested (frozen while a punch is out): the depth the
    // camera reads for a resting fist wanders from guard to guard, a punch is a fast trip away from it
    if (this.k.anchor && a.state === 'idle') {
      const p = a.hist && a.hist[a.hist.length - 1];
      const quiet = p && d3(Wd, p.W) / Math.max(0.008, f.t - p.t) < this.k.qv;
      if (quiet) { a.quiet = (a.quiet || 0) + 1; if (a.quiet >= 2) a.anchor = a.anchor ? add(a.anchor, mul(sub(Wd, a.anchor), 0.35)) : Wd; }
      else a.quiet = 0;
      if (a.anchor && d3(a.anchor, B.g[s]) > 0.35) a.anchor = undefined; // lost: back to the guard
    }
    // (an uppercut under way is measured from the bottom of its dip: see below)
    const home = (this.k.anchor && a.anchor) || B.g[s];
    const ref = a.state !== 'idle' && a.ref ? a.ref : home;
    const rOf = (W) => { const d = sub(W, ref); return Math.hypot(d[0], d[1], d[2] * this.k.zw); };
    const r = rOf(Wd);
    const hist = a.hist || (a.hist = []);
    const cur = { t: f.t, r, W: Wd, E: fa.E, ext: fa.ext, elbow: fa.elbow, fwd: fa.fwd, f };
    hist.push(cur);
    while (hist.length > 30) hist.shift();
    // the fist's velocity over the last ~2 frames: its speed, and how much of it is away from home (vr)
    // (about 65 ms back, whatever the frame rate)
    let bi = hist.length - 1;
    while (bi > 0 && f.t - hist[bi].t < 0.06) bi--;
    const back = hist[bi];
    const dtb = Math.max(0.02, f.t - back.t);
    const vel = mul(sub(Wd, back.W), 1 / dtb), sp = len(vel);
    const vr = (r - rOf(back.W)) / dtb;
    cur.sp = sp;
    const K = this.k, on = Math.min(K.onMax, Math.max(K.on, B.noise[s] * K.onN));
    if (a.state === 'idle') {
      if (r > on && vr > K.v0) {
        // the punch started a frame or two ago: walk back to where the reach began to grow
        let k = hist.length - 1;
        while (k > 0 && hist[k - 1].r < hist[k].r && hist[k - 1].r > on * 0.3) k--;
        Object.assign(a, { state: 'out', t0: hist[k].t, start: hist[k], peak: cur, struck: false, vmax: sp, path: hist.slice(k), ref: null, up: false });
        a.dip = null;
        return;
      }
      // An uppercut dips the fist (with the knees) and then drives it up and in, to end close to where it
      // started: its reach from home never grows fast, and the drive in towards the camera is the depth the
      // picture reads worst. So it is seen as its own shape, a fast rise out of a dip, and measured from the
      // bottom of that dip.
      if (K.up) {
        const below = home[1] - Wd[1];
        if (below > K.upDip && (!a.dip || Wd[1] < a.dip.W[1])) a.dip = cur;
        if (a.dip && f.t - a.dip.t > 0.4) a.dip = null;
        if (a.dip && vel[1] > K.upV && Wd[1] - a.dip.W[1] > K.upRise) {
          const dip = a.dip, k = Math.max(0, hist.indexOf(dip));
          const d0 = sub(Wd, dip.W);
          cur.r = Math.hypot(d0[0], d0[1], d0[2] * K.zw);
          for (const h of hist.slice(k)) { const dd = sub(h.W, dip.W); h.r = Math.hypot(dd[0], dd[1], dd[2] * K.zw); }
          Object.assign(a, { state: 'out', t0: dip.t, start: dip, peak: cur, struck: false, vmax: sp, path: hist.slice(k), ref: dip.W, up: true });
          a.dip = null;
        }
      }
      return;
    }
    a.path.push(cur);
    if (r > a.peak.r) a.peak = cur;
    a.vmax = Math.max(a.vmax, sp);
    if (a.state === 'out') {
      // the impact: the fist has stopped at the end of its path, or is plainly on its way home
      const stopped = sp < a.vmax * K.stop && r >= a.peak.r * 0.7 && a.vmax > 1.2;
      const home = vr < -0.6 * sp && vr < -0.5 && r < a.peak.r * 0.9;
      if (stopped || home || r < a.peak.r * 0.6 || f.t - a.t0 > 0.6) {
        a.state = 'back';
        if (a.peak.r < K.min || a.peak.t - a.t0 < K.rise) { a.state = 'idle'; return; } // a twitch, a feint or a tracker jump, not a punch
        // a real punch moves the arm on the picture too (even a jab straight at the camera lifts the elbow
        // from the ribs); the depth the camera guesses for a still arm can flip in one frame
        a.m2 = this.move2(s, a);
        if (K.m2 && a.m2 < K.m2) { a.state = 'idle'; return; }
        // the other fist is throwing a much bigger punch right now: this one only moved with the body
        const o = this.arm[s === 'l' ? 'r' : 'l'];
        if (o.state !== 'idle' && o.peak && o.peak.r > a.peak.r * K.ghost && Math.abs(o.t0 - a.t0) < 0.3) { a.ghost = true; return; }
        a.ghost = false;
        a.struck = true;
        const c = this.classify(s, a);
        if (this.k.keep) (this.cands || (this.cands = [])).push({ t: a.peak.t, side: s, x: c.x, feat: c.feat, pNone: c.pNone });
        // the model says this was no punch (a cover-up, a catch, a hand that only moved with the body)
        if (c.none) { a.ghost = true; return; }
        if (this.onStrike) this.onStrike({ side: s, hand: s === this.lead ? 'lead' : 'rear', t: a.peak.t, punch: c.punch, kind: c.kind, body: c.body });
      }
      return;
    }
    // coming back: home, or a second punch from part way back (a double jab). An uppercut is home when the
    // fist is back at its guard (its own reach is measured from the bottom of its dip, below the guard).
    const rHome = a.up ? Math.hypot(...[0, 1, 2].map((i) => (Wd[i] - home[i]) * (i === 2 ? K.zw : 1))) : r;
    if (rHome < Math.max(on * 0.8, a.up ? 0 : a.peak.r * 0.3) || (a.up && f.t - a.peak.t > 0.35 && vr < 0.3) || f.t - a.t0 > 1.1) { this.endPunch(s, a, f.t); return; }
    const low = a.low === undefined || r < a.low.r ? (a.low = cur) : a.low;
    if (low && r - low.r > 0.08 && vr > 1.1 && low.r < a.peak.r * 0.75) {
      this.endPunch(s, a, low.t);
      Object.assign(a, { state: 'out', t0: low.t, start: low, peak: cur, struck: false, vmax: sp, path: [low, cur], low: undefined });
    }
  }
  // how far the elbow and fist moved on the picture (metres at my distance, from the shoulder) between the
  // start of a punch and its peak
  move2(s, a) {
    const f0 = a.start.f, k = this.F / f0.Z;
    const rel = (f, p) => [(p[0] - f.arms[s].sh2[0]), (p[1] - f.arms[s].sh2[1])];
    const w0 = rel(f0, f0.arms[s].wr2), e0 = rel(f0, f0.arms[s].el2);
    let m = 0;
    for (const p of a.path) {
      if (p.t > a.peak.t + 1e-6) break;
      const f = p.f, w = rel(f, f.arms[s].wr2), e = rel(f, f.arms[s].el2);
      m = Math.max(m, (Math.hypot(w[0] - w0[0], w[1] - w0[1]) + Math.hypot(e[0] - e0[0], e[1] - e0[1])) / k);
    }
    return m;
  }
  endPunch(s, a, tHome) {
    if (a.peak && a.peak.r >= this.k.min && !a.ghost) this.emitPunch(s, a, tHome);
    a.ghost = false;
    a.state = 'idle'; a.low = undefined; a.ref = null; a.up = false; a.dip = null;
    this.lastPunchT = tHome;
  }

  // What kind of punch the arm threw, from its path: straight out at the target, round on a raised elbow
  // across the body, or up from below. All in metres in my own frame, from the fist's guard spot.
  classify(s, a) {
    const B = this.base, pk = a.peak, g = B.g[s];
    const sx = s === 'l' ? 1 : -1; // + = towards my own left
    const L = pk.f.arms[s].L || 0.6;
    const d = sub(pk.W, g);
    const across = -d[0] * sx; // towards the other side of my body
    const fwd = d[2], up = d[1];
    let minUp = 0, maxE = -9, maxAcross = 0;
    for (const p of a.path) {
      minUp = Math.min(minUp, p.W[1] - g[1]);
      if (p.t <= pk.t) { maxE = Math.max(maxE, p.E[1] - p.f.arms[s].S[1]); maxAcross = Math.max(maxAcross, -(p.W[0] - g[0]) * sx); }
    }
    const Ewh = pk.E[1] - pk.f.arms[s].S[1]; // elbow height against its shoulder (0 = level, - = below)
    const elbOut = (pk.E[0] - pk.f.arms[s].S[0]) * sx; // elbow out to the side
    const fore = sub(pk.W, pk.E);
    const foreUp = fore[1] / (len(fore) || 1); // 1 = forearm pointing straight up
    const x = [fwd / L, across / L, up / L, minUp / L, Ewh / L, elbOut / L, foreUp, pk.ext, 0, pk.elbow / 180, (pk.t - a.t0) * 5, maxE / L, maxAcross / L, pk.r / L];
    const fistH0 = pk.W[1] - pk.f.arms[s].S[1] * 0.5 - pk.f.arms[s === 'l' ? 'r' : 'l'].S[1] * 0.5;
    x[8] = fistH0 / B.torsoLen;
    // what tells a punch from a cover-up, a catch or the other hand moving with a punch: how fast it went,
    // how much it moved on the picture, whether it ended at my own head, and whether the other arm went
    // further at the same moment
    const hd = sub(pk.W, B.headSh);
    const o = this.arm[s === 'l' ? 'r' : 'l'];
    const oR = o.peak && Math.abs(o.peak.t - pk.t) < 0.3 ? o.peak.r : o.hist && o.hist.length ? Math.max(...o.hist.filter((h) => h.t > pk.t - 0.3).map((h) => h.r), 0) : 0;
    x.push(Math.min(a.vmax, 12) / 3, (a.m2 ?? this.move2(s, a)) / L, Math.hypot(hd[0], hd[1]) / L, hd[1] / L, Math.min(3, oR / Math.max(0.05, pk.r)));
    const M = KIND_MODEL;
    const KINDS = ['straight', 'hook', 'upper', 'none'].slice(0, M.b.length);
    const sc = KINDS.map((_, k) => M.b[k] + M.mu.reduce((acc, m, i) => acc + ((x[i] - m) / M.sd[i]) * M.W[i][k], 0));
    const mx = Math.max(...sc), ps = sc.map((v) => Math.exp(v - mx)), tot = ps.reduce((u, v) => u + v, 0);
    const pr = ps.map((v) => v / tot);
    // not a punch: only when the model is sure (a missed punch costs more than a stray one)
    const none = KINDS.length > 3 && pr[3] > this.k.pn;
    const best3 = sc.slice(0, 3);
    const kind = KINDS[best3.indexOf(Math.max(...best3))];
    // to the body: the fist lands low, counting the knees. A body shot is thrown by bending the knees as
    // much as by dropping the fist, so against my own shoulders (which dip with it) it may be only a few cm
    // lower than a head shot; against my shoulders' height in my guard it is clearly low. (An uppercut's
    // fist starts low and finishes at the chin, so it must end lower still.)
    const fistH = fistH0, fistAbs = fistH0 - (pk.f.shDrop || 0);
    const body = fistAbs < -(B.torsoLen * (kind === 'upper' ? 0.55 : 0.18));
    const lead = s === this.lead;
    const num = { straight: lead ? 1 : 2, hook: lead ? 3 : 4, upper: lead ? 5 : 6 }[kind];
    return { kind, body, lead, num, punch: String(num) + (body ? 'b' : ''), sc, none, pNone: KINDS.length > 3 ? pr[3] : 0, x, feat: { fwd, across, up, minUp, Ewh, elbOut, foreUp, ext: pk.ext, fistH, fistAbs, L, elbow: pk.elbow, dur: pk.t - a.t0, maxE, maxAcross, reach: pk.r, torso: B.torsoLen } };
  }
  emitPunch(s, a, tHome) {
    const pk = a.peak;
    const c = this.classify(s, a);
    // a smaller twin on the other arm at the same moment was the body turning with this punch
    const os = s === 'l' ? 'r' : 'l';
    this.punches = this.punches.filter((q) => !(q.side === os && Math.abs(q.t - pk.t) < 0.2 && q.reach < pk.r * this.k.twin && !q.used));
    this.punches.push({ t: pk.t, t0: a.t0, tHome, hand: c.lead ? 'lead' : 'rear', side: s, kind: c.kind, body: c.body, punch: c.punch, ext: pk.ext, elbow: pk.elbow, across: c.feat.across, reach: pk.r, back: tHome - pk.t, used: false, feat: c.feat, m2: a.m2 });
    if (this.punches.length > this.keepPunches) this.punches.shift();
  }

  // ---------- questions the pad session asks ----------

  // Was this punch thrown around time t (seconds, tracker clock)? Takes the best unused match.
  takePunch(punch, t, before = 0.65, after = 0.5) {
    const lead = ['1', '3', '5'].includes(punch[0]);
    const kind = { 1: 'straight', 2: 'straight', 3: 'hook', 4: 'hook', 5: 'upper', 6: 'upper' }[punch[0]];
    const body = punch.endsWith('b');
    let best = null, bestS = -1;
    for (const p of this.punches) {
      if (p.used || p.t < t - before || p.t > t + after) continue;
      const sc = (p.hand === (lead ? 'lead' : 'rear') ? 2 : 0) + (p.kind === kind ? 1 : 0) + (p.body === body ? 0.5 : 0) - Math.abs(p.t - t) * 0.5;
      if (sc > bestS) { bestS = sc; best = p; }
    }
    if (!best) {
      // A missing detection can only be evaluated if the expected hand was
      // visible before, through and after the target time. Ignore stale calls.
      const hand = lead ? this.lead : (this.lead === 'l' ? 'r' : 'l');
      let previous = null;
      for (const frame of this.frames) {
        if (frame.t < t - 0.35 || !frame.arms[hand].ok) continue;
        if (previous === null && frame.t > t - 0.12) break;
        if (previous !== null && frame.t - previous > 0.2) break;
        previous = frame.t;
        if (frame.t >= t + 0.12) return { thrown: false, seen: true };
      }
      return { thrown: false, seen: false };
    }
    best.used = true;
    const handOk = best.hand === (lead ? 'lead' : 'rear');
    return { thrown: true, handOk, kindOk: best.kind === kind, bodyOk: best.body === body, dt: best.t - t, p: best };
  }

  // Did he defend a punch landing at time t? How: head movement, stepping out, or a guard/cover in the way.
  defended(t, punch) {
    const fr = this.frames;
    if (!fr.length || !this.base) return { seen: false };
    const at = (tt) => { let best = fr[0]; for (const x of fr) if (Math.abs(x.t - tt) < Math.abs(best.t - tt)) best = x; return best; };
    const f0 = at(t - 0.6), f1 = at(t);
    if (Math.abs(f1.t - t) > 0.25 || Math.abs(f0.t - (t - 0.6)) > 0.25) return { seen: false };
    // the head against the hips (a slip or a pull moves the head, not the hips), in metres; and how high the
    // head is against my guard (a duck or a roll drops the hips with it, by bending the knees: the shoulders'
    // drop from their guard height, the camera's tilt taken off, counts it)
    const rel = (x) => {
      const d = sub(x.head3, x.hip3);
      if (typeof x.shDrop === 'number') d[1] = x.head3[1] - x.sh3[1] - x.shDrop;
      if (typeof x.headZw === 'number') d[2] = x.headZw;
      return d;
    };
    // moved from where it was just before, and from where it settles in my guard (the middle of the last few
    // seconds): coming back up out of a roll is not a new defence
    const h0 = rel(f0);
    const past = fr.filter((x) => x.t >= t - 3 && x.t < t - 0.45).map(rel);
    const med = (k) => { const a = past.map((d) => d[k]).sort((p, q) => p - q); return a[a.length >> 1]; };
    const hm = past.length >= 10 ? [med(0), med(1), med(2)] : h0;
    const away = (d) => Math.hypot(d[0], d[1] * 1.2, d[2] * 0.6);
    let head = 0, shrink = 1;
    for (const x of fr) {
      if (x.t < t - 0.45 || x.t > t + 0.1) continue;
      const r = rel(x);
      head = Math.max(head, Math.min(away(sub(r, h0)), away(sub(r, hm))));
      shrink = Math.min(shrink, x.s / f0.s);
    }
    if (shrink < 0.9) return { seen: true, ok: true, how: 'step' };
    if (head > 0.09) return { seen: true, ok: true, how: 'head' };
    const body = String(punch).endsWith('b');
    // a glove in its guard spot (or closer to the face) covers that side
    const near = (s) => { const a = f1.arms[s]; return a.ok && d3(a.W, sub(f1.head3, f1.sh3)) < 0.25; };
    if (body) {
      if (!f1.arms.l.ok || !f1.arms.r.ok) return { seen: false };
      const elbowsIn = ['l', 'r'].every((s) => f1.arms[s].ok && f1.arms[s].E[1] < f1.arms[s].S[1] - 0.12);
      return { seen: true, ok: elbowsIn, how: elbowsIn ? 'cover' : null };
    }
    // a straight is stopped by a glove on the centre line; a hook by the glove on that side
    const p = String(punch)[0];
    const side = p === '3' || p === '5' ? 'r' : p === '4' || p === '6' ? 'l' : null; // his lead hook lands on my right side
    const mySide = this.lead === 'r' && side ? (side === 'l' ? 'r' : 'l') : side;
    const ok = mySide ? near(mySide) : near('l') || near('r');
    // A visible cover can earn credit. A missing glove cannot establish a miss.
    if (!ok && (mySide ? !f1.arms[mySide].ok : !f1.arms.l.ok || !f1.arms.r.ok)) return { seen: false };
    return { seen: true, ok, how: ok ? 'cover' : null };
  }

  guardReport() {
    const n = Math.max(1, this.guard.frames);
    return { low: this.guard.low / n, chinUp: this.guard.chinUp / n };
  }
}

// ---------- scoring a session ----------
const HEAD_DEF = /slip|roll|pull|dip|lean|duck|weave/;
const STEP_DEF = /step|pivot|l-step|side-step/;
export class SessionScore {
  constructor() { this.p = { exp: 0, detected: 0, skipped: 0, got: 0, wrongHand: 0, wrongKind: 0, missed: 0, late: 0, short: 0, wide: 0, slowBack: 0, missedBy: {} }; this.d = { exp: 0, skipped: 0, got: 0, hit: 0, other: 0 }; }
  punch(expected, r) {
    if (r.seen === false) { this.p.skipped++; return null; }
    this.p.exp += 1;
    if (!r.thrown) { this.p.missed += 1; this.p.missedBy[expected] = (this.p.missedBy[expected] || 0) + 1; return 0; }
    this.p.detected++;
    let c = r.handOk ? (r.kindOk ? 1 : 0.6) : 0.3;
    if (r.handOk && !r.bodyOk) c -= 0.15;
    if (!r.handOk) this.p.wrongHand += 1; else if (!r.kindOk) this.p.wrongKind += 1;
    if (r.dt > 0.3) { this.p.late += 1; c -= 0.1; }
    if (r.p.kind === 'straight' && r.p.ext < 0.8) this.p.short += 1;
    if (r.p.kind === 'hook' && r.p.elbow > 125) this.p.wide += 1;
    if (r.p.back > 0.55) this.p.slowBack += 1;
    c = Math.max(0, c);
    this.p.got += c;
    return c;
  }
  defence(expectedDef, r) {
    if (!r.seen) { this.d.skipped++; return null; }
    this.d.exp += 1;
    if (!r.ok) { this.d.hit += 1; return 0; }
    const want = HEAD_DEF.test(expectedDef || '') ? 'head' : STEP_DEF.test(expectedDef || '') ? 'step' : 'cover';
    const c = !expectedDef || want === r.how || (want === 'step' && r.how === 'head') ? 1 : 0.75;
    if (c < 1) this.d.other += 1;
    this.d.got += c;
    return c;
  }
  result(guard = { low: 0, chinUp: 0 }) {
    const tot = this.p.exp + this.d.exp;
    let score = tot ? (100 * (this.p.got + this.d.got)) / tot : 0;
    score -= Math.min(15, guard.low * 30) + Math.min(6, guard.chinUp * 12);
    score = Math.max(0, Math.min(100, Math.round(score)));
    const tips = [];
    const P = this.p, D = this.d;
    if (D.hit) tips.push([D.hit / Math.max(1, D.exp), `You got hit ${D.hit} time${D.hit > 1 ? 's' : ''}. Eyes on his chest, and move or cover the moment his shoulder turns.`]);
    if (guard.low > 0.15) tips.push([guard.low, 'Hands are dropping between punches. Gloves back to the cheekbones every time.']);
    if (P.slowBack > 2) tips.push([P.slowBack / Math.max(1, P.exp), 'Bring every punch straight back to your face: it comes home as fast as it went out.']);
    if (P.missed > 1) {
      const worst = Object.entries(P.missedBy).sort((a, b) => b[1] - a[1])[0];
      tips.push([P.missed / Math.max(1, P.exp), `${P.missed} called punches were not detected${worst ? ` (most often the ${worst[0]})` : ''}. Stay in rhythm with the calls.`]);
    }
    if (P.wrongHand > 1) tips.push([P.wrongHand / Math.max(1, P.exp), `Wrong hand ${P.wrongHand} times. Odd numbers are your lead hand, even numbers your rear hand.`]);
    if (P.short > 2) tips.push([P.short / Math.max(1, P.exp), 'Some straights looked short. Check your range and stay balanced. Keep the elbow soft.']);
    if (P.wide > 1) tips.push([P.wide / Math.max(1, P.exp), 'Hooks are going wide. Keep the elbow bent about 90 degrees and turn your body, not just the arm.']);
    if (P.wrongKind > 2) tips.push([P.wrongKind / Math.max(1, P.exp), 'Some punches were the wrong type: a 3 is a hook, a 5 is an uppercut. Watch the call and the mitt.']);
    if (P.late > 2) tips.push([P.late / Math.max(1, P.exp), 'You are a beat late on the calls. Punch as you hear the number, not after.']);
    if (guard.chinUp > 0.2) tips.push([guard.chinUp, 'Chin is coming up. Tuck it and look through your eyebrows.']);
    if (D.other > 2) tips.push([0.05, 'You defended, but not always the way the drill asks. Try the called defence: it sets up the counter.']);
    tips.sort((a, b) => b[0] - a[0]);
    if (P.skipped || D.skipped || !tot) tips.unshift([1, 'The camera missed part of the session. Check that both gloves stay in frame.']);
    if (!tips.length) tips.push([0, 'Review your balance and guard before increasing the pace.']);
    return { score, punches: { thrown: P.detected, of: P.exp, skipped: P.skipped }, defence: { made: D.exp - D.hit, of: D.exp, hit: D.hit, skipped: D.skipped }, tips: tips.slice(0, 3).map((x) => x[1]) };
  }
}
