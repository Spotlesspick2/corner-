// Isolate the cue scheduler from rendering, speech and wall-clock waits.
import assert from 'node:assert/strict';
import { roundsPlan } from '../js/ui/rounds.js';
import { roundCursor } from '../js/core/rounds.js';

const { calls, tl } = roundsPlan('jab', 'shadow', { rounds: 8, work: 180, rest: 60 }, 17);
const ticks = Math.ceil(tl.total * 60);
function time(useCursor) {
  const cursor = roundCursor(calls);
  const delivered = [];
  const emit = item => delivered.push(item);
  let previous = -1;
  const start = performance.now();
  for (let i = 0; i < ticks; i++) {
    const t = i / 60;
    if (useCursor) cursor.advance(t, t + 0.12, emit);
    else for (const item of calls) if (item.t > previous && item.t <= t + 0.12) emit(item);
    previous = t + 0.12;
  }
  const ms = performance.now() - start;
  assert.deepEqual(delivered, calls);
  return ms;
}
time(false);
time(true);
const scan = [], cursor = [];
for (let i = 0; i < 5; i++) {
  scan.push(time(false));
  cursor.push(time(true));
}
const median = samples => +samples.sort((a, b) => a - b)[2].toFixed(2);
console.log({ ticks, calls: calls.length, scanMs: median(scan), cursorMs: median(cursor) });
