// Camera tracking maths, fed with made-up body frames (no camera needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MoveAnalyser, SessionScore } from '../js/track/moves.js';
import { puppetPose } from '../js/track/puppet.js';
import { guardPose } from '../js/engine/poses.js';

// A boxer facing the camera in guard. Image coords 0..1 (x grows to the boxer's left), world metres.
function body({ nose = [0.5, 0.3], lw = null, rw = null, lwW = null, rwW = null, scale = 1 } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.99 }));
  const wl = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  const S = (x, y) => ({ x: 0.5 + (x - 0.5) * scale, y: 0.3 + (y - 0.3) * scale, z: 0, visibility: 0.99 });
  lm[0] = S(nose[0], nose[1]);
  lm[11] = S(0.58, 0.42); lm[12] = S(0.42, 0.42);
  lm[13] = S(0.62, 0.55); lm[14] = S(0.38, 0.55);
  lm[15] = S(...(lw || [0.55, 0.34])); lm[16] = S(...(rw || [0.45, 0.36]));
  lm[23] = S(0.55, 0.75); lm[24] = S(0.45, 0.75);
  wl[11] = { x: 0.19, y: -0.5, z: 0 }; wl[12] = { x: -0.19, y: -0.5, z: 0 };
  wl[13] = { x: 0.26, y: -0.27, z: -0.12 }; wl[14] = { x: -0.26, y: -0.27, z: -0.12 };
  wl[15] = lwW || { x: 0.1, y: -0.58, z: -0.25 }; wl[16] = rwW || { x: -0.1, y: -0.56, z: -0.2 };
  return [lm, wl];
}
function run(an, t0, n, fn) { for (let i = 0; i < n; i++) { const t = t0 + i / 30; an.push(t, ...fn(i, t)); } return t0 + n / 30; }

test('calibrates on a still guard, then sees a jab with the lead hand', () => {
  const an = new MoveAnalyser({ aspect: 1 });
  let t = run(an, 0, 20, () => body());
  assert.ok(an.ready);
  // jab: lead (left) wrist shoots towards the camera and the arm straightens
  t = run(an, t, 6, (i) => { const k = Math.min(1, (i + 1) / 3); return body({ lw: [0.55, 0.36], lwW: { x: 0.12, y: -0.52, z: -0.25 - 0.4 * k } }); });
  t = run(an, t, 8, () => body());
  const r = an.takePunch('1', t - 0.4, 1, 1);
  assert.ok(r.thrown, 'jab detected');
  assert.ok(r.handOk && r.kindOk, JSON.stringify({ kind: r.p && r.p.kind, hand: r.p && r.p.hand }));
});

test('a rear hook is a hook with the rear hand', () => {
  const an = new MoveAnalyser({ aspect: 1 });
  let t = run(an, 0, 20, () => body());
  // rear (right) hand swings across to the boxer's left in the image, elbow bent
  t = run(an, t, 6, (i) => { const k = Math.min(1, (i + 1) / 3); return body({ rw: [0.45 + 0.2 * k, 0.36], rwW: { x: -0.1 + 0.25 * k, y: -0.56, z: -0.2 - 0.12 * k } }); });
  t = run(an, t, 8, () => body());
  const r = an.takePunch('4', t - 0.4, 1, 1);
  assert.ok(r.thrown && r.handOk && r.kindOk, JSON.stringify(r.p));
});

test('a slip counts as a defence; standing still with hands low gets you hit', () => {
  const an = new MoveAnalyser({ aspect: 1 });
  let t = run(an, 0, 20, () => body());
  t = run(an, t, 10, (i) => body({ nose: [0.5 - 0.012 * Math.min(i, 6), 0.3] }));
  const d = an.defended(t - 0.05, '1');
  assert.ok(d.seen && d.ok && d.how === 'head', JSON.stringify(d));
  const an2 = new MoveAnalyser({ aspect: 1 });
  let t2 = run(an2, 0, 20, () => body());
  t2 = run(an2, t2, 20, () => body({ lw: [0.6, 0.7], rw: [0.4, 0.7] }));
  const d2 = an2.defended(t2 - 0.05, '3');
  assert.ok(d2.seen && !d2.ok, JSON.stringify(d2));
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

test('the puppet moves my on-screen glove forward when I punch', () => {
  const g = guardPose('high');
  const live = { hand: { l: [0, 0, 10], r: [0, 0, 0] }, ext: { l: 1, r: 0 }, head: [0, 0], root: [0, 0] };
  const p = puppetPose(g, live).pose;
  assert.ok(p.lh[2] > g.lh[2] + 40, 'lead glove goes out');
  assert.ok(Math.abs(p.rh[2] - g.rh[2]) < 5, 'rear glove stays home');
  const slip = puppetPose(g, { ...live, ext: { l: 0, r: 0 }, hand: { l: [0, 0, 0], r: [0, 0, 0] }, head: [14, 0] }).pose;
  assert.ok(slip.tilt > g.tilt + 0.15, 'slip tilts the body');
});
