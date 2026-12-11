// Defences move the head by real amounts (docs/animation-research.md): a slip takes the head about a
// head-width off the line, a roll drops it ~20-30 cm under the hook, a pull takes it back out of range,
// and each gets there in roughly 0.15-0.25 s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScene, scheduleRep } from '../js/engine/choreo.js';
import { parseSequence } from '../js/core/notation.js';
import { localJoints } from '../js/engine/rig.js';

function headPath(guard, seq) {
  const sc = createScene({ guard });
  const p = parseSequence('C: ' + seq);
  scheduleRep(sc, p.beats || p, 1, { pace: 'medium', labelsOff: true, speakCombos: false });
  const T = sc.marks.find((m) => m.kind === 'def').t;
  const h0 = localJoints(sc.me.poseAt(0.2).pose).head;
  let best = null;
  for (let t = T - 0.5; t <= T + 0.4; t += 0.01) {
    const h = localJoints(sc.me.poseAt(t).pose).head;
    const d = [h[0] - h0[0], h[1] - h0[1], h[2] - h0[2]];
    const m = Math.hypot(...d);
    if (!best || m > best.m) best = { t, m, d };
  }
  return { ...best, T };
}

for (const guard of ['high', 'philly']) {
  test(`${guard}: slips move the head a head-width, not a body-width`, () => {
    for (const [seq, side] of [['2 → slip left', 1], ['1 → slip right', -1]]) {
      const { d } = headPath(guard, seq);
      assert.ok(d[0] * side > 10 && d[0] * side < 24, `${seq}: ${d[0].toFixed(1)} cm sideways`);
      assert.ok(d[1] < -4 && d[1] > -16, `${seq}: ${d[1].toFixed(1)} cm down`);
    }
  });
  test(`${guard}: a roll drops ~20-30 cm, a pull goes back out of range`, () => {
    const r = headPath(guard, '3 → roll left');
    assert.ok(r.d[1] < -15 && r.d[1] > -32, `roll drop ${r.d[1].toFixed(1)}`);
    assert.ok(Math.abs(r.t - r.T) < 0.15, 'under the hook as it passes');
    const p = headPath(guard, '2 → pull');
    assert.ok(p.d[2] < -15 && p.d[2] > -30, `pull ${p.d[2].toFixed(1)}`);
  });
}
