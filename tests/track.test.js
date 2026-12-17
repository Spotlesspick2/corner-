// Camera tracking maths, fed with made-up body frames (no camera needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MoveAnalyser, SessionScore } from '../js/track/moves.js';
import { puppetPose, PoseSmoother } from '../js/track/puppet.js';
import { guardPose } from '../js/engine/poses.js';
import { localJoints } from '../js/engine/rig.js';
import { SimBoxer, evaluate } from './capsim.js';

// A boxer facing the camera in guard. Image coords 0..1 (x grows to the boxer's left), world metres.
function body({ nose = [0.5, 0.3], lw = null, rw = null, lwW = null, rwW = null, scale = 1 } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.99 }));
  const wl = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  const S = (x, y) => ({ x: 0.5 + (x - 0.5) * scale, y: 0.3 + (y - 0.3) * scale, z: 0, visibility: 0.99 });
  // head and trunk points sit in 3D where the picture puts them (0.42 picture units per metre)
  const W = (x, y) => ({ x: (x - 0.5) / 0.42, y: -0.5 + (y - 0.42) / 0.42, z: 0 });
  const put = (i, x, y) => { lm[i] = S(x, y); wl[i] = W(x, y); };
  put(2, 0.52, 0.28); put(5, 0.48, 0.28); put(7, 0.55, 0.3); put(8, 0.45, 0.3);
  put(23, 0.55, 0.75); put(24, 0.45, 0.75);
  lm[0] = S(nose[0], nose[1]); wl[0] = W(0.5, 0.3);
  lm[11] = S(0.58, 0.42); lm[12] = S(0.42, 0.42);
  lm[13] = S(0.62, 0.55); lm[14] = S(0.38, 0.55);
  lm[15] = S(...(lw || [0.55, 0.34])); lm[16] = S(...(rw || [0.45, 0.36]));
  wl[11] = { x: 0.19, y: -0.5, z: 0 }; wl[12] = { x: -0.19, y: -0.5, z: 0 };
  wl[13] = { x: 0.26, y: -0.27, z: -0.12 }; wl[14] = { x: -0.26, y: -0.27, z: -0.12 };
  wl[15] = lwW || { x: 0.1, y: -0.58, z: -0.25 }; wl[16] = rwW || { x: -0.1, y: -0.56, z: -0.2 };
  return [lm, wl];
}
function run(an, t0, n, fn) { for (let i = 0; i < n; i++) { const t = t0 + i / 30; an.push(t, ...fn(i, t)); } return t0 + n / 30; }

// The capture simulator (tests/capsim.js): a 3D boxer in front of a phone camera with the tracker's own
// errors (jitter, shallow depth, blur on fast fists, the nose hidden by the gloves, swaps, dropped frames).
const sim = (o, T = 40, parts) => new SimBoxer({ seed: 7, ...o }).script(T, parts);
const runSim = (s, o = {}) => evaluate(() => new MoveAnalyser({ aspect: 0.75, southpaw: !!s.southpaw, ...o }), s);

test('high guard (nose behind the gloves): calibrates, sees the punches, the right hand and the kind', () => {
  const r = runSim(sim({ guard: 'high' }));
  assert.ok(r.ready, 'calibrated');
  assert.ok(r.recall >= 0.85, 'recall ' + r.recall);
  assert.ok(r.hand >= 0.9, 'hand ' + r.hand);
  assert.ok(r.kind >= 0.75, 'kind ' + r.kind);
  assert.ok(r.falseAlarms <= 4, 'false punches ' + r.falseAlarms);
  assert.ok(r.latency < 0.15, 'strike latency ' + r.latency);
});

test('Philly shell and southpaw read as well', () => {
  const p = runSim(sim({ guard: 'philly' }));
  assert.ok(p.ready && p.recall >= 0.85 && p.hand >= 0.9 && p.falseAlarms <= 4, JSON.stringify(p));
  const sp = runSim(sim({ guard: 'high', southpaw: true }));
  assert.ok(sp.ready && sp.recall >= 0.78 && sp.hand >= 0.9, JSON.stringify(sp));
});

test('no phantom punches while slipping, rolling and stepping', () => {
  const r = runSim(sim({ guard: 'high' }, 60, { punches: false }));
  assert.ok(r.falseAlarms <= 4, 'false punches in a minute: ' + r.falseAlarms);
});

test('blocking, catching and covering up are not punches, and the mirrored gloves stay home', () => {
  for (const guard of ['high', 'philly']) {
    const s = sim({ guard }, 45, { punches: false, steps: false, defs: ['block', 'catch', 'cover'] });
    const r = runSim(s);
    assert.ok(r.ready);
    assert.ok(r.falseAlarms <= 3, `${guard}: false punches while blocking in 45 s: ${r.falseAlarms}`);
    assert.ok(r.phantom < 0.03, `${guard}: glove shown far out while home ${r.phantom}`);
  }
});

test('the mirror eases at the screen rate: calm when still, a punch still arrives in a few frames', () => {
  const sm = new PoseSmoother();
  const pose = (z, y = 140) => ({ pose: { lh: [10, y, z], rh: [-10, 140, 20], yaw: 0 }, root: [0, 0] });
  let out = sm.f(pose(20), 0);
  // a camera wobble of 1.5 cm every other frame barely shows
  let maxWob = 0;
  for (let i = 1; i <= 30; i++) { out = sm.f(pose(20, 140 + (i % 2 ? 1.5 : -1.5)), i / 60); maxWob = Math.max(maxWob, Math.abs(out.pose.lh[1] - 140)); }
  assert.ok(maxWob < 0.9, `wobble shown ${maxWob}`);
  // a 45 cm punch: most of the way there within 3 frames (50 ms) at 60 fps
  for (let i = 31; i <= 33; i++) out = sm.f(pose(65), i / 60);
  assert.ok(out.pose.lh[2] > 55, `punch only reached ${out.pose.lh[2]}`);
});

test('slips, rolls, ducks and pulls count as head movement; a still guard does not', () => {
  const r = runSim(sim({ guard: 'high' }, 60, { punches: false }));
  assert.ok(r.head >= 0.9, 'head movement seen ' + r.head);
  assert.ok(r.headFalse <= 0.02, 'phantom head movement ' + r.headFalse);
  // ducks and rolls bend the knees (the hips drop with the head): they count too, also with a tilted phone
  for (const pitch of [0, 0.3]) {
    const s = new SimBoxer({ seed: 9, guard: 'philly', pitch, camH: pitch ? 0.8 : 1.15 }).script(60, { punches: false, defs: ['duck', 'roll'] });
    const q = runSim(s);
    assert.ok(q.head >= 0.9 && q.headFalse <= 0.02, `pitch ${pitch}: ducks and rolls seen ${q.head}, phantom ${q.headFalse}`);
  }
});

test('steps move me; standing still with the hands down gets me hit', () => {
  const r = runSim(sim({ guard: 'high' }, 60));
  assert.ok(r.steps >= 0.9, 'steps followed ' + r.steps);
  // with a shaky picture too: a wobble the tracker takes for a punch must not swallow the step around it
  let noisy = 0;
  for (const seed of [3, 5, 21]) noisy += runSim(new SimBoxer({ seed, guard: 'high', noise: 1.6 }).script(60)).steps / 3;
  assert.ok(noisy >= 0.75, 'steps followed with a shaky picture ' + noisy.toFixed(2));
  const s = new SimBoxer({ seed: 3 }); s.dropAt = 3; s.T = 6;
  const an = new MoveAnalyser({ aspect: 0.75 });
  let d = null;
  for (const fr of s.frames(6)) { if (fr.lm) an.push(fr.t, fr.lm, fr.wl); if (fr.t > 5.5 && !d) d = an.defended(fr.t, '3'); }
  assert.ok(an.ready && d.seen && !d.ok, JSON.stringify(d));
});

test('score out of 100 with tips', () => {
  const s = new SessionScore();
  s.punch('1', { thrown: true, handOk: true, kindOk: true, bodyOk: true, dt: 0, p: { kind: 'straight', ext: 0.95, elbow: 170, back: 0.2 } });
  s.punch('2', { thrown: false });
  s.defence('slip right', { seen: true, ok: false });
  const r = s.result({ low: 0.3, chinUp: 0 });
  assert.ok(r.score >= 0 && r.score <= 100);
  assert.ok(r.tips.length >= 1 && r.defence.hit === 1);
});

test('the puppet: his hands go where mine are, his head moves with mine', () => {
  const g = guardPose('high');
  const live = { hand: { l: [10, 5, 30], r: [-10, 3, 25] }, handZ: { l: 40, r: 0 }, ext: { l: 1, r: 0 }, elbowUp: { l: 0, r: 0 }, yaw: 0, hipYaw: 0, head: [0, 0, 0], crouch: 0, root: [0, 0], scale: 1 };
  const p = puppetPose(g, live).pose;
  assert.ok(p.lh[2] > g.lh[2] + 38, 'lead glove goes out as far as mine');
  assert.ok(Math.abs(p.rh[2] - g.rh[2]) < 5, 'rear glove stays home');
  assert.ok(p.lh[0] > p.rh[0] + 15, 'left hand on his left, right hand on his right');
  const slip = puppetPose(g, { ...live, ext: { l: 0, r: 0 }, handZ: { l: 0, r: 0 }, head: [14, 0, 0] }).pose;
  assert.ok(slip.tilt > g.tilt + 0.15, 'slip tilts the body');
  const sp = puppetPose(g, live, { southpaw: true }).pose;
  assert.ok(sp.rh[2] > g.rh[2] + 30 || sp.lh[2] < g.lh[2] + 10, 'southpaw: my right hand is his lead');
});

// a whole body, shifted / turned / further away, for the step tests
function bodyAt({ dx = 0, scale = 1, turn = 0, lwZ = -0.25, rwZ = -0.2 } = {}) {
  const [lm, wl] = body({ scale, lwW: { x: 0.1, y: -0.58, z: lwZ }, rwW: { x: -0.1, y: -0.56, z: rwZ } });
  for (const q of lm) q.x += dx;
  // turning the shoulders (a cross squares them, a jab turns them more side-on): the picture narrows
  if (turn) {
    const c = Math.cos(turn);
    const mx = (lm[11].x + lm[12].x) / 2;
    lm[11].x = mx + (lm[11].x - mx) * c; lm[12].x = mx + (lm[12].x - mx) * c;
    wl[11] = { x: 0.19 * c, y: -0.5, z: -0.19 * Math.sin(turn) }; wl[12] = { x: -0.19 * c, y: -0.5, z: 0.19 * Math.sin(turn) };
  }
  return [lm, wl];
}

test('motion capture: punching and turning the shoulders never moves my feet', () => {
  const an = new MoveAnalyser({ aspect: 1 });
  let t = run(an, 0, 20, () => bodyAt());
  assert.ok(an.ready);
  // a cross: rear hand flies out, shoulders turn 35 degrees, upper body leans in a little
  for (let rep = 0; rep < 4; rep++) {
    t = run(an, t, 6, (i) => { const k = Math.min(1, (i + 1) / 3); return bodyAt({ turn: 0.6 * k, dx: 0.02 * k, rwZ: -0.2 - 0.45 * k }); });
    t = run(an, t, 10, (i) => bodyAt({ turn: 0.6 * Math.max(0, 1 - i / 4) }));
  }
  const r = an.liveBody().root;
  assert.ok(Math.abs(r[0]) < 3 && Math.abs(r[1]) < 6, 'no phantom step: ' + JSON.stringify(r));
});

test('motion capture: a real step to my left moves me left; stepping in moves me forward', () => {
  const an = new MoveAnalyser({ aspect: 1 });
  let t = run(an, 0, 20, () => bodyAt());
  // step to my left = to the right of the (unmirrored) picture
  t = run(an, t, 30, (i) => bodyAt({ dx: 0.12 * Math.min(1, i / 8) }));
  const r1 = an.liveBody().root;
  assert.ok(r1[0] > 15, 'moved left: ' + JSON.stringify(r1));
  assert.ok(Math.abs(r1[1]) < 10, 'not forward/back: ' + JSON.stringify(r1));
  // step in: I get bigger in the picture
  t = run(an, t, 30, (i) => bodyAt({ dx: 0.12, scale: 1 + 0.25 * Math.min(1, i / 8) }));
  const r2 = an.liveBody().root;
  assert.ok(r2[1] > 15, 'moved forward: ' + JSON.stringify(r2));
});

// An iPhone can report the camera's size before it has turned the picture upright: picture x and y in
// different units stretch every reach. The tracker follows the real shape of the frames it reads.
test('the real picture shape is followed: a wrong size at the start is put right', () => {
  const wide = sim({ guard: 'high', aspect: 4 / 3 });
  const mk = (switchAt) => () => {
    const an = new MoveAnalyser({ aspect: 0.75 });
    const push = an.push.bind(an);
    let n = 0;
    an.push = (t, lm, wl) => { if (++n === switchAt) assert.equal(an.setAspect(4 / 3), true); return push(t, lm, wl); };
    return an;
  };
  const r = evaluate(mk(45), wide);
  assert.ok(r.ready, 'calibrated again on the real shape');
  assert.ok(r.recall >= 0.6 && r.hand >= 0.9, `recall ${r.recall}, hand ${r.hand}`);
  const an = new MoveAnalyser({ aspect: 0.75 });
  assert.equal(an.setAspect(0.751), false, 'a rounding change does nothing');
});

test('camera mode: my guard is shown where the app puts that guard, not where the camera saw my wrists', () => {
  for (const gname of ['high', 'philly']) {
    const s = new SimBoxer({ seed: 7, guard: gname }).script(30);
    const an = new MoveAnalyser({ aspect: 0.75 });
    const g = guardPose(gname);
    const busy = (t) => s.truth.punches.some((p) => t > p.t0 - 0.2 && t < p.t0 + 1.2) || (s.truth.defences || []).some((d) => t > d.t0 - 0.2 && t < d.t0 + 1.2);
    const err = [];
    for (const fr of s.frames()) {
      if (fr.lm) an.push(fr.t, fr.lm, fr.wl);
      if (!an.ready || !an.live || fr.t < 4 || busy(fr.t)) continue;
      const p = puppetPose(g, an.live).pose;
      for (const k of ['lh', 'rh']) err.push(Math.hypot(p[k][0] - g[k][0], p[k][1] - g[k][1]));
    }
    err.sort((a, b) => a - b);
    assert.ok(err.length > 200, gname + ' frames ' + err.length);
    assert.ok(err[err.length >> 1] < 4, `${gname}: a still guard sits on the rig guard (median ${err[err.length >> 1].toFixed(1)} cm)`);
  }
});

// My whole upper body drives his: the spine bends with mine (side bend on a slip, forward into a duck,
// back on a pull), the knees with mine, the head on the neck. Scored on where his head (the first-person
// camera) goes against where mine really went, both from the guard.
test('camera mode: my trunk moves his: slips bend him the right way, pulls lean him back, ducks fold him forward', () => {
  for (const hips of [true, false]) {
    const res = {};
    for (const [guard, seed] of [['high', 1], ['philly', 2], ['high', 3]]) {
      const s = new SimBoxer({ seed, guard });
      const kinds = ['slip left', 'slip right', 'duck', 'pull', 'roll'];
      let t = 3; const acts = [];
      while (t < 38) { const k = kinds[Math.floor(s.rng() * kinds.length)]; s.defence(t, k); acts.push({ k, t }); t += 1.6 + s.rng(); }
      const an = new MoveAnalyser({ aspect: 0.75 });
      const g = guardPose(guard), J0 = localJoints(g);
      let h0 = null;
      for (const fr of s.frames(40)) {
        if (fr.lm) { if (!hips) { fr.lm[23].visibility = 0.1; fr.lm[24].visibility = 0.1; } an.push(fr.t, fr.lm, fr.wl); }
        const L = an.liveBody(); if (!L || fr.t < 2.5) continue;
        if (!h0) h0 = fr.P.headC;
        const a = acts.find((x) => fr.t >= x.t + 0.2 && fr.t < x.t + 0.35);
        const key = a ? a.k : acts.some((x) => fr.t >= x.t - 0.1 && fr.t < x.t + 1.5) ? null : 'still';
        if (!key) continue;
        const pp = puppetPose(g, L).pose, J = localJoints(pp);
        const r = res[key] || (res[key] = { me: [0, 0, 0], his: [0, 0, 0], n: 0, tilt: 0, his2: [] });
        const me = fr.P.headC.map((x, i) => (x - h0[i]) * 100), his = J.head.map((x, i) => x - J0.head[i]);
        for (let i = 0; i < 3; i++) { r.me[i] += me[i]; r.his[i] += his[i]; }
        r.tilt += pp.tilt - g.tilt; r.n++; r.his2.push(his);
      }
    }
    const M = (r, k) => r[k].map((x) => x / r.n);
    const tag = hips ? 'hips in view: ' : 'no hips: ';
    const sl = res['slip left'], sr = res['slip right'], pu = res.pull, du = res.duck, st = res.still;
    assert.ok(sl.tilt / sl.n > 0.1 && sr.tilt / sr.n < -0.1, tag + 'slips bend him to their side');
    for (const [k, r] of [['slip left', sl], ['slip right', sr]]) {
      const me = M(r, 'me'), his = M(r, 'his');
      assert.ok(Math.sign(his[0]) === Math.sign(me[0]) && Math.abs(his[0] - me[0]) < 7, tag + k + ': head across ' + his[0].toFixed(1) + ' vs mine ' + me[0].toFixed(1));
    }
    assert.ok(M(pu, 'his')[2] < -8, tag + 'a pull takes his head back ' + M(pu, 'his')[2].toFixed(1));
    assert.ok(M(du, 'his')[1] < -12, tag + 'a duck takes his head down ' + M(du, 'his')[1].toFixed(1));
    if (hips) {
      assert.ok(M(du, 'his')[2] > 3, 'a duck folds him forward ' + M(du, 'his')[2].toFixed(1));
      assert.ok(Math.abs(M(pu, 'his')[2] - M(pu, 'me')[2]) < 9, 'pull: head back ' + M(pu, 'his')[2].toFixed(1) + ' vs mine ' + M(pu, 'me')[2].toFixed(1));
    }
    // a still guard stays still (his head is the first-person camera)
    const sd = [0, 1, 2].map((i) => { const m = st.his2.reduce((a, x) => a + x[i], 0) / st.n; return Math.sqrt(st.his2.reduce((a, x) => a + (x[i] - m) ** 2, 0) / st.n); });
    assert.ok(Math.max(...sd) < 2.2, tag + 'still guard sway ' + sd.map((x) => x.toFixed(2)).join(' '));
  }
});

// A phone propped low and tilted up: my shoulders seem to sink or rise as I step in and out. Steps must
// never read as a crouch, and a real duck still must.
test('camera mode: with the phone tilted, stepping in and out is not a crouch; a duck still is', () => {
  for (const pitch of [0.15, 0.3]) {
    const s = new SimBoxer({ seed: 4, guard: 'high', pitch, camH: 0.8 });
    let t = 3; const ducks = [];
    while (t < 52) {
      t = s.step(t, s.rng() < 0.5 ? 'step in' : 'step back') + 1.0;
      if (t > 30 && s.rng() < 0.5) { ducks.push(t); t = s.defence(t, 'duck') + 1.2; }
    }
    const an = new MoveAnalyser({ aspect: 0.75 });
    const still = [], duck = [];
    for (const fr of s.frames(54)) {
      if (fr.lm) an.push(fr.t, fr.lm, fr.wl);
      const L = an.liveBody(); if (!L || fr.t < 3) continue;
      if (ducks.some((d) => fr.t >= d + 0.2 && fr.t < d + 0.35)) duck.push(L.crouch);
      else if (!ducks.some((d) => fr.t >= d - 0.1 && fr.t < d + 1.2)) still.push(L.crouch);
    }
    still.sort((a, b) => a - b);
    const p95 = still[Math.floor(still.length * 0.95)], mDuck = duck.reduce((a, x) => a + x, 0) / duck.length;
    assert.ok(p95 < 4, `pitch ${pitch}: stepping read as a crouch of ${p95.toFixed(1)} cm`);
    assert.ok(duck.length > 5 && mDuck > 8, `pitch ${pitch}: a duck reads ${mDuck.toFixed(1)} cm`);
  }
});

test('a lost picture interrupts calibration and cannot join two halves of a punch', () => {
  const an = new MoveAnalyser({ aspect: 1 });
  run(an, 0, 8, () => body());
  run(an, 2, 6, () => body());
  assert.equal(an.ready, false);
  run(an, 2.2, 16, () => body());
  assert.ok(an.ready);
  an.push(4, ...body());
  assert.equal(an.frames.length, 1);
  assert.equal(an.arm.l.hist.length, 1);
  assert.deepEqual(an.takePunch('1', 3), { thrown: false, seen: false });
});

test('unseen calls are unscored, including one missing glove in either stance', () => {
  for (const southpaw of [false, true]) {
    const an = new MoveAnalyser({ aspect: 1, southpaw });
    run(an, 0, 60, () => body());
    for (const f of an.frames) if (Math.abs(f.t - 1.3) <= 0.15) f.arms[an.lead].ok = false;
    const s = new SessionScore();
    assert.equal(s.punch('1', an.takePunch('1', 1.3)), null);
    assert.equal(s.punch('2', an.takePunch('2', 1.3)), 0);
    assert.equal(s.p.missed, 1);
    assert.deepEqual(s.result().punches, { thrown: 0, of: 1, skipped: 1 });
    assert.match(s.result().tips[0], /camera/);
  }
});

test('a detected punch with partial credit still counts as one detected punch', () => {
  const score = new SessionScore();
  score.punch('1', { thrown: true, handOk: true, kindOk: false, bodyOk: true, dt: 0, p: { kind: 'hook', back: 0.2 } });
  assert.equal(score.result().score, 60);
  assert.equal(score.result().punches.thrown, 1);
});

test('invalid or empty poses do not poison the next guard calibration', () => {
  const a = new MoveAnalyser({ aspect: 1 });
  const [lm, wl] = body();
  assert.equal(a.push(NaN, lm, wl), false);
  assert.equal(a.push(1, lm.slice(0, 25), wl), false);
  assert.equal(a.push(1, lm, wl.slice(0, 12)), false);
  assert.equal(a.push(1, lm, wl.map((w, i) => i === 15 ? { ...w, z: NaN } : w)), false);
  assert.equal(a.push(1, lm.map(() => lm[0]), wl), false);
  assert.equal(a.frames.length, 0);
  run(a, 0, 25, () => [lm.map((p, i) => i < 11 ? { ...p, visibility: 0 } : p), wl]);
  assert.equal(a.ready, false);
  run(a, 1, 15, () => body());
  assert.ok(a.ready && a.live.hand.l.every(Number.isFinite));
});

test('recalibration drops old calls and requires a fresh guard even after a long session', () => {
  const a = new MoveAnalyser({ aspect: 1 });
  run(a, 0, 60, () => body());
  assert.ok(a.ready && a.live);
  a.punches.push({ t: 1.8, hand: 'lead', kind: 'straight' });
  a.calTries = 55;
  a.recalibrate();
  assert.equal(a.visible(2), false);
  assert.equal(a.liveBody(), null);
  assert.equal(a.frames.length, 0);
  assert.equal(a.punches.length, 0);
  assert.equal(a.eur.l.x, null);
  run(a, 2, 14, () => {
    const [lm, wl] = body();
    lm[16].visibility = 0;
    return [lm, wl];
  });
  assert.equal(a.ready, false);
  run(a, 2.5, 18, () => body());
  assert.ok(a.ready);
  assert.equal(a.defended(2.05, '3').seen, false);
  a.setAspect(1.4);
  assert.equal(a.ready, false);
  assert.equal(a.bone.l.f2.length, 0);
});

test('a missing glove cannot count as a failed defence, in either stance', () => {
  for (const southpaw of [true, false]) {
    const a = new MoveAnalyser({ aspect: 1, southpaw });
    run(a, 0, 60, () => body());
    const side = southpaw ? 'l' : 'r';
    const score = new SessionScore();
    for (const f of a.frames) f.arms[side].ok = false;
    for (const punch of ['3', '2b']) assert.equal(score.defence('cover', a.defended(1.5, punch)), null);
    for (const f of a.frames) f.arms[a.lead].ok = false;
    assert.equal(score.defence('cover', a.defended(1.5, '1')), null);
    assert.deepEqual(score.result().defence, { made: 0, of: 0, hit: 0, skipped: 3 });
    assert.match(score.result().tips[0], /camera/);
  }
});
