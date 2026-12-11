// Constant cues: contextual, never the same cue twice in a row, timed 15-40 s.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CueEngine, cuePools } from '../js/core/cues.js';
import { CUES } from '../data/cues.js';
import { makeRng } from '../js/core/rng.js';

test('never the same cue twice in a row', () => {
  const r = makeRng(42);
  const ce = new CueEngine({ rng: () => r.next() });
  let prev = null;
  for (let i = 0; i < 2000; i++) {
    const line = ce.pick({ guard: i % 2 ? 'philly' : 'high', types: new Set(['incoming']) });
    assert.notEqual(line, prev);
    prev = line;
  }
});

test('cues come every 15-40 seconds', () => {
  const r = makeRng(7);
  const ce = new CueEngine({ rng: () => r.next(), min: 15, max: 40 });
  const times = [];
  for (let t = 0; t < 1200; t += 0.05) if (ce.tick(t, { guard: 'high' })) times.push(t);
  for (let i = 1; i < times.length; i++) {
    const gap = times[i] - times[i - 1];
    assert.ok(gap >= 15 - 0.06 && gap <= 40 + 0.06, `gap ${gap}`);
  }
  assert.ok(times.length > 25);
});

test('cues fit the drill: Philly drills get Philly cues, defence drills get calm cues', () => {
  const pools = cuePools({ guard: 'philly', types: new Set(['incoming']) }).map(([k]) => k);
  assert.ok(pools.includes('philly') && pools.includes('calm') && pools.includes('general'));
  const r = makeRng(3);
  const ce = new CueEngine({ rng: () => r.next() });
  const seen = new Set();
  for (let i = 0; i < 400; i++) seen.add(ce.pick({ guard: 'philly' }));
  assert.ok([...seen].some((x) => CUES.philly.includes(x)));
  assert.ok(![...seen].some((x) => CUES.cuban.includes(x) && !CUES.philly.includes(x) && !CUES.general.includes(x)));
});
