// CAMERA TRACKING · MOVEMENT ANALYSIS (pure: no camera, no DOM, so it can be tested with made-up frames).
// Input: one frame at a time from the pose tracker: 33 image landmarks (x, y in 0..1, visibility) and
// 33 world landmarks (metres, centred on the hips). Output: punches thrown, head movement, guard state,
// and the answers the pad session needs: "was this punch thrown?" and "did he defend this one?".
//
// MediaPipe body indices: 0 nose · 7/8 ears · 11/12 shoulders · 13/14 elbows · 15/16 wrists · 23/24 hips.
// "Left" is the boxer's own left, whichever way the camera image is flipped.

const ARM = { l: { sh: 11, el: 13, wr: 15 }, r: { sh: 12, el: 14, wr: 16 } };
const HIST = 2.5; // seconds of history kept

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const d3 = (a, b) => len(sub(a, b));
const w3 = (p) => [p.x, p.y, p.z];
const angle = (a, b, c) => { // angle at b, degrees
  const u = sub(a, b), v = sub(c, b);
  const k = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / ((len(u) * len(v)) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, k))) * 180) / Math.PI;
};

const PAIRS = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]];
function swapLR(a) {
  const o = a.slice();
  for (const [i, j] of PAIRS) { o[i] = a[j]; o[j] = a[i]; }
  return o;
}

export class MoveAnalyser {
  constructor({ southpaw = false, aspect = 0.75 } = {}) {
    this.lead = southpaw ? 'r' : 'l';
    this.aspect = aspect; // video width / height, so image x and y are in the same units
    this.frames = [];
    this.punches = [];
    this.base = null;
    this.calib = [];
    this.arm = { l: { state: 'idle' }, r: { state: 'idle' } };
    this.guard = { frames: 0, low: 0, chinUp: 0 };
    this.lastSeen = -1;
  }

  // 2D point in isotropic image units
  P(lm, i) { return [lm[i].x * this.aspect, lm[i].y]; }

  push(t, lm, wl) {
    if (!lm || !wl || lm.length < 25) return;
    // The tracker now and then swaps left and right. You face the camera, whose picture is not mirrored,
    // so your left shoulder and hip are on the right of the picture: if both are the other way round, swap back.
    if (lm[11].x < lm[12].x && lm[23].x < lm[24].x) { lm = swapLR(lm); wl = swapLR(wl); }
    const vis = (i) => (lm[i].visibility ?? 1) > 0.45;
    if (!vis(0) || !vis(11) || !vis(12)) return;
    this.lastSeen = t;
    const nose = this.P(lm, 0), ls = this.P(lm, 11), rs = this.P(lm, 12);
    const sw = Math.hypot(ls[0] - rs[0], ls[1] - rs[1]);
    const shMid = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
    const hipsOk = vis(23) && vis(24);
    const hipMid = hipsOk ? [(lm[23].x + lm[24].x) / 2 * this.aspect, (lm[23].y + lm[24].y) / 2] : [shMid[0], shMid[1] + sw * 1.35];
    const shW = [(wl[11].x + wl[12].x) / 2, (wl[11].y + wl[12].y) / 2, (wl[11].z + wl[12].z) / 2];
    const f = { t, nose, sw, shMid, hipMid, hipsOk, torso: Math.max(sw * 0.8, hipMid[1] - shMid[1]), arms: {} };
    for (const s of ['l', 'r']) {
      const A = ARM[s];
      const sh = w3(wl[A.sh]), el = w3(wl[A.el]), wr = w3(wl[A.wr]);
      const reach = d3(sh, el) + d3(el, wr) || 1;
      f.arms[s] = {
        ok: vis(A.wr) && vis(A.el),
        ext: d3(sh, wr) / reach, // 1 = arm fully straight
        elbow: angle(sh, el, wr),
        wr2: this.P(lm, A.wr), el2: this.P(lm, A.el), sh2: this.P(lm, A.sh),
        wr3: wr,
        rw: sub(wr, shW), // wrist from the middle of the shoulders, metres
      };
    }
    this.frames.push(f);
    while (this.frames.length && this.frames[0].t < t - HIST) this.frames.shift();
    if (!this.base) { this.calibrate(f); return; }
    this.trackGuard(f);
    for (const s of ['l', 'r']) this.trackArm(s, f);
  }

  // The first steady second in guard sets the baseline: where your head and hands live.
  calibrate(f) {
    const handsUp = ['l', 'r'].every((s) => f.arms[s].ok && f.arms[s].wr2[1] < f.shMid[1] + f.sw * 0.35);
    const still = this.calib.length && Math.hypot(f.nose[0] - this.calib[this.calib.length - 1].nose[0], f.nose[1] - this.calib[this.calib.length - 1].nose[1]) < f.sw * 0.25;
    if (!handsUp || (this.calib.length && !still)) { this.bad = (this.bad || 0) + 1; if (this.bad > 2) this.calib = []; return; }
    this.bad = 0;
    this.calib.push(f);
    if (this.calib.length < 8) return;
    const avg = (fn) => this.calib.reduce((a, x) => a + fn(x), 0) / this.calib.length;
    const sw = avg((x) => x.sw);
    this.base = {
      sw,
      nose: [avg((x) => x.nose[0]), avg((x) => x.nose[1])],
      chin: avg((x) => (x.shMid[1] - x.nose[1]) / x.sw), // how far the nose sits above the shoulders
      ext: { l: avg((x) => x.arms.l.ext), r: avg((x) => x.arms.r.ext) },
      wr: { l: [avg((x) => (x.arms.l.wr2[0] - x.nose[0]) / x.sw), avg((x) => (x.arms.l.wr2[1] - x.nose[1]) / x.sw)], r: [avg((x) => (x.arms.r.wr2[0] - x.nose[0]) / x.sw), avg((x) => (x.arms.r.wr2[1] - x.nose[1]) / x.sw)] },
      wz: { l: avg((x) => x.arms.l.wr3[2]), r: avg((x) => x.arms.r.wr3[2]) },
      rw: { l: [0, 1, 2].map((k) => avg((x) => x.arms.l.rw[k])), r: [0, 1, 2].map((k) => avg((x) => x.arms.r.rw[k])) },
      head: [avg((x) => (x.nose[0] - x.hipMid[0]) / x.sw), avg((x) => (x.nose[1] - x.hipMid[1]) / x.sw)],
      hip: [avg((x) => x.hipMid[0]), avg((x) => x.hipMid[1])],
    };
    this.live = null;
  }
  get ready() { return !!this.base; }
  recalibrate() { this.base = null; this.calib = []; this.live = null; }

  // Where my body is right now compared with my calibrated guard, for driving the on-screen boxer.
  // Local axes in cm: x = my own left, y = up, z = forward (towards the camera and the coach).
  liveBody() {
    const f = this.frames[this.frames.length - 1];
    if (!f || !this.base) return null;
    const B = this.base, SW = 40; // a shoulder width is about 40 cm
    const out = { hand: {}, ext: {} };
    for (const s of ['l', 'r']) {
      const a = f.arms[s];
      if (!a.ok) { out.hand[s] = this.live ? this.live.hand[s] : [0, 0, 0]; out.ext[s] = 0; continue; }
      const d = sub(a.rw, B.rw[s]);
      out.hand[s] = [d[0] * 100, -d[1] * 100, -d[2] * 100];
      out.ext[s] = Math.max(0, Math.min(1, (a.ext - B.ext[s]) / Math.max(0.15, 0.97 - B.ext[s])));
    }
    const hx = ((f.nose[0] - f.hipMid[0]) / f.sw - B.head[0]) * SW;
    const hy = -((f.nose[1] - f.hipMid[1]) / f.sw - B.head[1]) * SW;
    out.head = [hx, hy];
    const lat = ((f.hipMid[0] - B.hip[0]) / B.sw) * SW;
    const back = Math.max(-80, Math.min(120, 220 * (B.sw / f.sw - 1)));
    out.root = [lat, -back];
    // light smoothing: steady guard, quick punches
    const k = 0.55;
    if (this.live) {
      const mix = (a, b, kk = k) => a.map((v, i) => b[i] + (v - b[i]) * kk);
      for (const s of ['l', 'r']) { out.hand[s] = mix(out.hand[s], this.live.hand[s], 0.75); out.ext[s] = this.live.ext[s] + (out.ext[s] - this.live.ext[s]) * 0.75; }
      out.head = mix(out.head, this.live.head);
      out.root = mix(out.root, this.live.root, 0.3);
    }
    this.live = out;
    return out;
  }
  visible(t) { return t - this.lastSeen < 0.4; }

  rel(f, s) { const w = f.arms[s].wr2; return [(w[0] - f.nose[0]) / f.sw - this.base.wr[s][0], (w[1] - f.nose[1]) / f.sw - this.base.wr[s][1]]; }

  trackGuard(f) {
    const punching = this.arm.l.state === 'out' || this.arm.r.state === 'out';
    if (punching) return;
    this.guard.frames += 1;
    // hands low: a glove below the chin line by more than half a shoulder width
    const low = ['l', 'r'].some((s) => f.arms[s].ok && f.arms[s].wr2[1] > f.nose[1] + f.sw * 0.95);
    if (low) this.guard.low += 1;
    if ((f.shMid[1] - f.nose[1]) / f.sw > this.base.chin + 0.14) this.guard.chinUp += 1;
  }

  trackArm(s, f) {
    const a = this.arm[s], fa = f.arms[s];
    if (!fa.ok) return;
    const prev = this.frames[this.frames.length - 3];
    const speed = prev && prev.arms[s] ? d3(fa.wr3, prev.arms[s].wr3) / Math.max(0.02, f.t - prev.t) : 0;
    const r = this.rel(f, s);
    const dz = fa.wr3[2] - this.base.wz[s];
    const ext = fa.ext - this.base.ext[s];
    const out = ext > 0.17 || Math.hypot(r[0], r[1]) > 0.5 || dz < -0.13;
    const home = ext < 0.09 && Math.hypot(r[0], r[1]) < 0.32 && dz > -0.07;
    const reachScore = ext + Math.hypot(r[0], r[1]) * 0.5 - dz;
    if (a.state === 'idle') {
      if (out && speed > 1.1) Object.assign(a, { state: 'out', struck: false, t0: f.t, peak: reachScore, pf: { f, r, dz, ext: fa.ext, elbow: fa.elbow } });
    } else {
      if (reachScore > a.peak) Object.assign(a, { peak: reachScore, pf: { f, r, dz, ext: fa.ext, elbow: fa.elbow } });
      // the hand has just started coming back: that was the moment of impact
      else if (!a.struck && reachScore < a.peak * 0.93) {
        a.struck = true;
        if (this.onStrike) this.onStrike({ side: s, hand: s === this.lead ? 'lead' : 'rear', t: a.pf.f.t, punch: this.classify(s, a).punch });
      }
      if (home || f.t - a.t0 > 0.9) {
        this.emitPunch(s, a, f.t);
        a.state = 'idle';
      }
    }
  }

  // what kind of punch the arm threw, from its furthest point
  classify(s, a) {
    const { f, r, dz, ext, elbow } = a.pf;
    let kind = 'straight';
    if (r[1] < -0.32 && Math.abs(r[0]) < 0.45 && elbow < 135 && dz > -0.2) kind = 'upper';
    else if (Math.abs(r[0]) > 0.42 && elbow > 55 && elbow < 140 && ext < 0.86) kind = 'hook';
    const wy = f.arms[s].wr2[1];
    const body = wy > f.shMid[1] + f.torso * 0.32;
    const lead = s === this.lead;
    const num = { straight: lead ? 1 : 2, hook: lead ? 3 : 4, upper: lead ? 5 : 6 }[kind];
    return { kind, body, lead, num, punch: String(num) + (body ? 'b' : '') };
  }
  emitPunch(s, a, tHome) {
    const { f, r, ext, elbow } = a.pf;
    const across = s === 'l' ? -r[0] : r[0]; // towards the other side of the body (image x grows to the boxer's left)
    const { kind, body, lead, num } = this.classify(s, a);
    void f;
    this.punches.push({ t: a.pf.f.t, t0: a.t0, tHome, hand: lead ? 'lead' : 'rear', side: s, kind, body, punch: String(num) + (body ? 'b' : ''), ext, elbow, across, back: tHome - a.pf.f.t, used: false });
    if (this.punches.length > 60) this.punches.shift();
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
      let sc = (p.hand === (lead ? 'lead' : 'rear') ? 2 : 0) + (p.kind === kind ? 1 : 0) + (p.body === body ? 0.5 : 0) - Math.abs(p.t - t) * 0.5;
      if (sc > bestS) { bestS = sc; best = p; }
    }
    if (!best) return { thrown: false };
    best.used = true;
    const handOk = best.hand === (lead ? 'lead' : 'rear');
    return { thrown: true, handOk, kindOk: best.kind === kind, bodyOk: best.body === body, dt: best.t - t, p: best };
  }

  // Did he defend a punch landing at time t? How: head movement, stepping out, or a guard/cover in the way.
  defended(t, punch) {
    const fr = this.frames;
    if (!fr.length || !this.base) return { seen: false };
    const at = (tt) => { let best = fr[0]; for (const x of fr) if (Math.abs(x.t - tt) < Math.abs(best.t - tt)) best = x; return best; };
    const f0 = at(t - 0.55), f1 = at(t);
    if (Math.abs(f1.t - t) > 0.25) return { seen: false };
    let head = 0, shrink = 1;
    for (const x of fr) {
      if (x.t < t - 0.45 || x.t > t + 0.08) continue;
      head = Math.max(head, Math.hypot(x.nose[0] - f0.nose[0], x.nose[1] - f0.nose[1]) / f0.sw);
      shrink = Math.min(shrink, x.sw / f0.sw);
    }
    if (shrink < 0.88) return { seen: true, ok: true, how: 'step' };
    if (head > 0.26) return { seen: true, ok: true, how: 'head' };
    const body = String(punch).endsWith('b');
    const near = (s) => { const a = f1.arms[s]; return a.ok && Math.hypot(a.wr2[0] - f1.nose[0], a.wr2[1] - f1.nose[1]) / f1.sw < 0.8 && a.ext < this.base.ext[s] + 0.12; };
    if (body) {
      const elbowsIn = ['l', 'r'].every((s) => f1.arms[s].ok && f1.arms[s].el2[1] > f1.shMid[1] + f1.sw * 0.3);
      return { seen: true, ok: elbowsIn, how: elbowsIn ? 'cover' : null };
    }
    // a straight is stopped by a glove on the centre line; a hook by the glove on that side
    const p = String(punch)[0];
    const side = p === '3' || p === '5' ? 'r' : p === '4' || p === '6' ? 'l' : null; // his lead hook lands on my right side
    const mySide = this.lead === 'r' && side ? (side === 'l' ? 'r' : 'l') : side;
    const ok = mySide ? near(mySide) : near('l') || near('r');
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
  constructor() { this.p = { exp: 0, got: 0, wrongHand: 0, wrongKind: 0, missed: 0, late: 0, short: 0, wide: 0, slowBack: 0, missedBy: {} }; this.d = { exp: 0, got: 0, hit: 0, other: 0 }; }
  punch(expected, r) {
    this.p.exp += 1;
    if (!r.thrown) { this.p.missed += 1; this.p.missedBy[expected] = (this.p.missedBy[expected] || 0) + 1; return 0; }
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
    this.d.exp += 1;
    if (!r.seen) { this.d.exp -= 1; return null; } // he was out of view: not counted either way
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
      tips.push([P.missed / Math.max(1, P.exp), `${P.missed} called punches were not thrown${worst ? ` (most often the ${worst[0]})` : ''}. Stay in rhythm with the calls.`]);
    }
    if (P.wrongHand > 1) tips.push([P.wrongHand / Math.max(1, P.exp), `Wrong hand ${P.wrongHand} times. Odd numbers are your lead hand, even numbers your rear hand.`]);
    if (P.short > 2) tips.push([P.short / Math.max(1, P.exp), 'Straight punches are short. Turn the hip and the back foot and let the arm reach full length.']);
    if (P.wide > 1) tips.push([P.wide / Math.max(1, P.exp), 'Hooks are going wide. Keep the elbow bent about 90 degrees and turn your body, not just the arm.']);
    if (P.wrongKind > 2) tips.push([P.wrongKind / Math.max(1, P.exp), 'Some punches were the wrong type: a 3 is a hook, a 5 is an uppercut. Watch the call and the mitt.']);
    if (P.late > 2) tips.push([P.late / Math.max(1, P.exp), 'You are a beat late on the calls. Punch as you hear the number, not after.']);
    if (guard.chinUp > 0.2) tips.push([guard.chinUp, 'Chin is coming up. Tuck it and look through your eyebrows.']);
    if (D.other > 2) tips.push([0.05, 'You defended, but not always the way the drill asks. Try the called defence: it sets up the counter.']);
    tips.sort((a, b) => b[0] - a[0]);
    if (!tips.length) tips.push([0, 'Clean session. Next time, go a level up or turn the speed up.']);
    return { score, punches: { thrown: Math.round(P.got * 10) / 10, of: P.exp }, defence: { made: D.exp - D.hit, of: D.exp, hit: D.hit }, tips: tips.slice(0, 3).map((x) => x[1]) };
  }
}
