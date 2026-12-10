// Timers are accurate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeline, stateAt, events, eventsBetween, makeTimeline } from '../js/core/timer.js';

test('timeline length is exact', () => {
  const tl = buildTimeline({ rounds: 3, work: 180, rest: 60, prep: 10 });
  assert.equal(tl.total, 10 + 3 * 180 + 2 * 60);
  assert.equal(tl.rounds, 3);
});

test('state at the boundaries', () => {
  const tl = buildTimeline({ rounds: 2, work: 120, rest: 30, prep: 5 });
  assert.equal(stateAt(tl, 0).seg.type, 'prep');
  assert.equal(stateAt(tl, 5).seg.type, 'work');
  assert.equal(stateAt(tl, 5).round, 1);
  assert.equal(stateAt(tl, 5 + 120 - 1e-6).seg.type, 'work');
  assert.equal(stateAt(tl, 125).seg.type, 'rest');
  assert.equal(stateAt(tl, 155).round, 2);
  assert.ok(Math.abs(stateAt(tl, 200).remaining - 75) < 1e-9);
  assert.equal(stateAt(tl, 275).done, true);
});

test('bells, clapper and countdown land on exact times', () => {
  const tl = buildTimeline({ rounds: 3, work: 180, rest: 60, prep: 10 });
  const ev = events(tl);
  const bells = ev.filter((e) => e.name === 'bell');
  assert.deepEqual(bells.map((e) => e.t), [10, 190, 250, 430, 490, 670]);
  assert.deepEqual(ev.filter((e) => e.name === 'clapper').map((e) => e.t), [180, 420, 660]);
  assert.deepEqual(ev.filter((e) => e.name === 'countdown').map((e) => e.t), [7, 8, 9, 247, 248, 249, 487, 488, 489]);
  // simulate a ticking loop with jittery frames and make sure every event fires exactly once
  let t = 0, last = -1;
  const fired = [];
  while (t < tl.total + 1) { const dt = 0.005 + Math.random() * 0.03; t += dt; fired.push(...eventsBetween(ev, last, t)); last = t; }
  assert.equal(fired.length, ev.length);
});

test('custom segment timelines (pad lessons) add up', () => {
  const tl = makeTimeline([{ type: 'prep', dur: 4 }, { type: 'work', dur: 60 }, { type: 'rest', dur: 20 }, { type: 'work', dur: 60 }]);
  assert.equal(tl.total, 144);
  assert.equal(tl.rounds, 2);
  assert.equal(stateAt(tl, 90).round, 2);
});
