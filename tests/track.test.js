// Camera tracking maths, fed with made-up body frames (no camera needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MoveAnalyser, SessionScore } from '../js/track/moves.js';
import { puppetPose, PoseSmoother } from '../js/track/puppet.js';
import { guardPose } from '../js/engine/poses.js';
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
  assert.ok(r.head >= 0.6, 'head movement seen ' + r.head);
  assert.ok(r.headFalse <= 0.05, 'phantom head movement ' + r.headFalse);
});

test('steps move me; standing still with the hands down gets me hit', () => {
  const r = runSim(sim({ guard: 'high' }, 60));
  assert.ok(r.steps >= 0.6, 'steps followed ' + r.steps);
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
