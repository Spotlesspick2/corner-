// Seeded randomness is reproducible; reaction signals are truly random.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng, trueRandom, trueRange, freshSeed } from '../js/core/rng.js';

test('seeded generator is reproducible and seeds differ', () => {
  const a = makeRng(123), b = makeRng(123), c = makeRng(124);
  const sa = Array.from({ length: 20 }, () => a.next());
  const sb = Array.from({ length: 20 }, () => b.next());
  const sc = Array.from({ length: 20 }, () => c.next());
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
});

test('reaction signals are truly random: uniform, unpredictable, never repeating sequences', () => {
  const N = 20000, bins = new Array(10).fill(0);
  for (let i = 0; i < N; i++) { const x = trueRandom(); assert.ok(x >= 0 && x < 1); bins[Math.floor(x * 10)]++; }
  const exp = N / 10;
  const chi = bins.reduce((s, o) => s + (o - exp) ** 2 / exp, 0);
  assert.ok(chi < 30, `chi-square ${chi}`); // df=9, p≈0.0005 critical ≈ 29.7
  const s1 = Array.from({ length: 12 }, () => trueRange(0.6, 1.0));
  const s2 = Array.from({ length: 12 }, () => trueRange(0.6, 1.0));
  assert.notDeepEqual(s1, s2);
  for (const x of s1) assert.ok(x >= 0.6 && x <= 1.0);
  assert.notEqual(freshSeed(), freshSeed());
});
