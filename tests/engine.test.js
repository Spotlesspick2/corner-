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
