// Measure the JS movement analyser only. Build synthetic frames outside each timed run.
// For comparisons run this command at each revision on the same machine.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MoveAnalyser } from '../js/track/moves.js';
import { SimBoxer } from '../tests/capsim.js';

const frames = [...new SimBoxer({ seed: 71, guard: 'high' }).script(60).frames()].filter(f => f.lm);
function run(check = false) {
  const a = new MoveAnalyser();
  const hash = createHash('sha256');
  const start = performance.now();
  for (const { t, lm, wl } of frames) {
    a.push(t, lm, wl);
    if (check) hash.update(JSON.stringify(a.live || null));
  }
  const elapsed = performance.now() - start;
  assert.ok(a.ready && a.punches.length > 0);
  if (check) console.log('Live poses and punches', hash.update(JSON.stringify(a.punches)).digest('hex'));
  return elapsed;
}
run(true);
const ms = Array.from({ length: 5 }, () => run()).sort((a, b) => a - b);
console.log(frames.length, 'synthetic frames. Median of five runs (ms)', ms[2].toFixed(2), 'ms/frame', (ms[2] / frames.length).toFixed(4));
