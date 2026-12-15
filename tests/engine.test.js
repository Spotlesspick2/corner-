// The pad engine can perform every drill: finite poses, sensible timing, positions inside the space.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessons } from '../js/content/library.js';
import { createScene, scheduleRep, jointsAt } from '../js/engine/choreo.js';

test('every drill choreographs cleanly', () => {
  for (const l of lessons()) {
    for (const beats of l.alts) {
      const sc = createScene({ guard: l.guard });
      const end = scheduleRep(sc, beats, 0.5, { pace: l.pace, reaction: 0.6, arrows: true });
      assert.ok(Number.isFinite(end) && end > 0.5 && end < 0.5 + beats.length * 2.5 + 4, `${l.id}: rep length ${end}`);
      for (let t = 0; t <= end + 0.5; t += 0.1) {
        for (const tr of [sc.me, sc.coach]) {
          const J = jointsAt(tr, t);
          for (const k of ['head', 'lHand', 'rHand', 'hip', 'lAnk', 'rAnk']) assert.ok(J[k].every(Number.isFinite), `${l.id} NaN ${k} at ${t}`);
          const r = tr.rootAt(t);
          // a small ring is about 4.9 m across: one rep never leaves it
          assert.ok(Math.hypot(r.x, r.z - 50) < 245, `${l.id}: drifted to ${r.x},${r.z}`);
        }
      }
    }
  }
});

test('incoming punches give the boxer the configured reaction time', () => {
  const l = lessons().find((x) => x.id === 'hg-hook-block');
  for (const reaction of [0.35, 0.6, 1.2]) {
    const sc = createScene({ guard: 'high' });
    scheduleRep(sc, l.alts[0], 1, { reaction });
    const call = sc.calls.find((c) => c.kind === 'def');
    const thud = sc.sounds.find((s) => s.name === 'hitMe');
    assert.ok(call && thud);
    assert.ok(Math.abs(thud.t - call.t0 - reaction) < 1e-6, `reaction ${reaction}`);
  }
});

test('pads: straight body shots cross over like the head straights; body hooks and uppercuts stay on their side', async () => {
  const { presentInfo } = await import('../js/engine/poses.js');
  assert.equal(presentInfo('1b').hand, presentInfo('1').hand);
  assert.equal(presentInfo('2b').hand, presentInfo('2').hand);
  assert.notEqual(presentInfo('3b').hand, presentInfo('3').hand);
  assert.notEqual(presentInfo('4b').hand, presentInfo('4').hand);
  assert.equal(presentInfo('5b').hand, presentInfo('3b').hand);
});

test('catch hand Auto follows the guard: long guard lead, Philly rear, high guard both', async () => {
  const { catchLeadFor } = await import('../js/engine/poses.js');
  assert.equal(catchLeadFor('auto', 'long'), true);
  assert.equal(catchLeadFor('auto', 'philly'), false);
  const hi = Array.from({ length: 20 }, (_, i) => catchLeadFor('auto', 'high', i));
  assert.ok(hi.includes(true) && hi.includes(false));
  assert.equal(catchLeadFor('rear', 'long'), false);
  assert.equal(catchLeadFor('lead', 'philly'), true);
});

test('rolls: his hook really passes over the rolling head, which is at its lowest as it goes over', async () => {
  const { parseSequence } = await import('../js/core/notation.js');
  const loc = (root, p) => { const dx = p[0] - root.x, dz = p[2] - root.z, c = Math.cos(root.rot), s = Math.sin(root.rot); return [dx * c - dz * s, p[1], dx * s + dz * c]; };
  for (const seq of ['C: 3 → roll', 'C: 4 → roll', 'C: 3-4 → roll, roll → 2-3', 'C: 3 → roll out left → 3-2', 'C: 4-3 → roll, roll out left → 3-2']) {
    const sc = createScene({ guard: 'high' });
    scheduleRep(sc, parseSequence(seq).beats, 1, { reaction: 0.6 });
    const guardHead = jointsAt(sc.me, 0.9).head[1];
    for (const m of sc.fp.filter((f) => f.kind === 'def')) {
      let prev = null, crossed = null;
      for (let dt = -0.15; dt <= 0.2; dt += 0.01) {
        const t = m.tImpact + dt;
        const co = jointsAt(sc.coach, t), root = sc.coach.rootAt(t);
        const g = loc(root, m.attackHand === 'lh' ? co.lHand : co.rHand), h = loc(root, jointsAt(sc.me, t).head);
        const lat = g[0] - h[0];
        if (prev !== null && !crossed && Math.sign(lat) !== Math.sign(prev)) crossed = { up: g[1] - h[1], depth: g[2] - h[2], headY: h[1], dt };
        prev = lat;
      }
      assert.ok(crossed, `${seq} ${m.punch}: the glove never crosses the head`);
      assert.ok(crossed.up > 10, `${seq} ${m.punch}: glove only ${crossed.up.toFixed(0)} cm above the head`);
      assert.ok(Math.abs(crossed.depth) < 22, `${seq} ${m.punch}: glove ${crossed.depth.toFixed(0)} cm off the head's depth`);
      assert.ok(crossed.headY < guardHead - 15, `${seq} ${m.punch}: head only down to ${crossed.headY.toFixed(0)} from ${guardHead.toFixed(0)}`);
      assert.ok(Math.abs(crossed.dt) < 0.08, `${seq} ${m.punch}: crosses ${crossed.dt.toFixed(2)} s from the bottom of the roll`);
    }
  }
});

test('pads: the holder rests his pads between combos and brings them up as the cue', async () => {
  const { parseSequence } = await import('../js/core/notation.js');
  const sc = createScene({ guard: 'high' });
  const end = scheduleRep(sc, parseSequence('1-2').beats, 1.5, { reaction: 0.6 });
  const y = (t) => Math.min(jointsAt(sc.coach, t).lHand[1], jointsAt(sc.coach, t).rHand[1]);
  assert.ok(y(1.5) - y(0.4) > 12, `pads up ${y(1.5).toFixed(0)} vs rest ${y(0.4).toFixed(0)}`);
  assert.ok(y(end + 1.2) < y(1.5) - 10, 'pads down again after the combo');
});
