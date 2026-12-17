import test from 'node:test';
import assert from 'node:assert/strict';
import { SampleWindow, GuardWindow } from '../js/track/window.js';
import { mulberry32 } from '../js/core/rng.js';

test('rolling camera ranks match full sorting across repeated values, wraparound and reset', () => {
  const random = mulberry32(29);
  for (const n of [1, 2, 9, 90, 120, 240, 300, 600]) {
    const history = new SampleWindow(n);
    const reference = [];
    for (let i = 0; i < 4 * n + 5; i++) {
      if (i === 2 * n + 1) { history.clear(); reference.length = 0; }
      const x = Math.floor(random() * 80) - 40;
      reference.push(x);
      if (reference.length > n) reference.shift();
      history.push(x);
      history.push(NaN);
      assert.equal(reference.length, history.length);
      const sorted = reference.slice().sort((a, b) => a - b);
      for (const q of [0, 0.5, 0.92, 1]) {
        assert.equal(history.rank(q), sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]);
      }
    }
  }
});

test('guard position uses the last observations independently on each axis', () => {
  const g = new GuardWindow(3);
  for (const p of [[10, 10, 10], [0, 1, 2], [2, 0, 1], [1, 2, 0]]) g.push(p);
  assert.equal(g.length, 3);
  assert.deepEqual(g.median(), [1, 1, 1]);
});
