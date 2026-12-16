// Camera framing: the set-up tells you exactly what is wrong with the picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SimBoxer } from './capsim.js';
import { framing, FRAMING } from '../js/track/framing.js';

const shot = (o, shift = 0) => {
  const s = new SimBoxer({ drop: 0, noise: 0, ...o });
  s.root.x = shift;
  let f = null;
  for (let t = 0.5; !f || !f.lm; t += 0.03) f = s.frame(t);
  return f.lm;
};

test('framing: a normal set-up is fine, upper body and whole body', () => {
  for (const D of [1.5, 2, 2.6, 3.5]) assert.equal(framing(shot({ D }), { mode: 'upper' }).code, 'ok', 'upper ' + D);
  for (const D of [2, 2.6, 3.5]) assert.equal(framing(shot({ D, full: true }), { mode: 'full' }).code, 'ok', 'full ' + D);
});

test('framing: too close, too far, head and feet out of shot', () => {
  assert.ok(['head', 'close'].includes(framing(shot({ D: 0.6 }), { mode: 'upper' }).code));
  assert.equal(framing(shot({ D: 0.6, full: true }), { mode: 'full' }).code, 'close');
  assert.equal(framing(shot({ D: 1.2, full: true }), { mode: 'full' }).code, 'feet');
  assert.equal(framing(shot({ D: 1.2, camH: 0.5 }), { mode: 'upper' }).code, 'head');
  assert.equal(framing(shot({ D: 7 }), { mode: 'upper' }).code, 'far');
  assert.equal(framing(shot({ D: 5, full: true }), { mode: 'full' }).code, 'far');
});

test('framing: off to one side says which way to step, and stepping that way fixes it', () => {
  const lm0 = shot({ D: 2.6 });
  // the camera picture is not mirrored: your left shoulder is on the right of the picture, so a step to
  // your left moves you right in the picture
  assert.ok(lm0[11].x > lm0[12].x);
  const moved = (dx) => lm0.map((p) => ({ ...p, x: p.x + dx }));
  assert.equal(framing(moved(-0.36), { mode: 'upper' }).code, 'left');
  assert.equal(framing(moved(0.36), { mode: 'upper' }).code, 'right');
  assert.equal(framing(moved(-0.36 + 0.3), { mode: 'upper' }).code, 'ok', 'a step to your left fixes it');
  assert.equal(framing(moved(0.12), { mode: 'upper' }).code, 'ok', 'a little off the middle is fine');
});

test('framing: nobody in the picture, dark or not, and every message is plain words', () => {
  assert.equal(framing(null, { luma: 0.05 }).code, 'dark');
  assert.equal(framing(null, { luma: 0.5 }).code, 'none');
  assert.equal(framing(null).code, 'none');
  for (const [k, m] of Object.entries(FRAMING)) if (k !== 'ok') assert.ok(m.length > 10 && m.length < 90 && /[.:]/.test(m), k);
});

import { FIX_CALLS, FIX_ORDER, punchFault } from '../data/cues.js';
test('live corrections: each punch fault has a call, and a clean punch has none', () => {
  assert.deepEqual([...FIX_ORDER].sort(), Object.keys(FIX_CALLS).sort());
  const clean = { thrown: true, handOk: true, kindOk: true, dt: 0.1, p: { kind: 'straight', ext: 0.95, back: 0.3 } };
  assert.equal(punchFault(clean), null);
  assert.equal(punchFault(null), 'missed');
  assert.equal(punchFault({ ...clean, thrown: false }), 'missed');
  assert.equal(punchFault({ ...clean, handOk: false }), 'hand');
  assert.equal(punchFault({ ...clean, kindOk: false }), 'kind');
  assert.equal(punchFault({ ...clean, p: { kind: 'straight', ext: 0.6 } }), 'short');
  assert.equal(punchFault({ ...clean, p: { kind: 'hook', elbow: 150 } }), 'wide');
  assert.equal(punchFault({ ...clean, p: { kind: 'hook', elbow: 95, back: 0.8 } }), 'back');
  assert.equal(punchFault({ ...clean, dt: 0.45 }), 'late');
  for (const t of Object.values(FIX_CALLS)) assert.ok(t.length < 60, t);
});
