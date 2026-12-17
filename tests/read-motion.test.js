import { test } from 'node:test';
import assert from 'node:assert/strict';
import { READS } from '../js/core/academy.js';
import { cueDuration, readPose } from '../js/core/read-motion.js';

test('the gold range line agrees with the correct decision for every action', () => {
  for (const card of READS) {
    const end = cueDuration(card.id);
    const start = readPose(card.id, 0), peak = readPose(card.id, end);
    const catchPose = readPose(card.id, end, true);
    assert.equal(peak.glove[1] + 15 >= 168, card.catch, card.id);
    assert.equal(start.glove[1] + 15 < 168, true);
    assert.deepEqual(peak.guard, start.guard, 'the answer is not signalled by blue');
    assert.equal(Math.hypot(...catchPose.guard.map((v, i) => v - peak.glove[i])) < 31, card.catch);
    const recovered = readPose(card.id, end + 680, true);
    assert.equal(recovered.glove[1] - recovered.y, 33);
    assert.equal(recovered.turn, 0);
    assert.deepEqual(recovered.guard, start.guard);
  }
});

test('short and stepping jabs have equal reach but start outside range', () => {
  const short = readPose('short', 440), step = readPose('step', 440);
  assert.equal(readPose('step', 0).y, short.y);
  assert.equal(short.glove[1] - short.y, step.glove[1] - step.y);
  assert.equal(step.y - short.y, 38);
  assert.deepEqual(step.glove, readPose('jab', 440).glove);
});

test('shoulder feint holds the glove, hand feint moves it and the double jab recovers between beats', () => {
  const start = readPose('shoulder', 0);
  assert.deepEqual(readPose('shoulder', 440).glove, start.glove);
  assert.notDeepEqual(readPose('shoulder', 440).shoulder, start.shoulder);
  assert.ok(readPose('feint', 440).glove[1] > start.glove[1]);
  assert.deepEqual(readPose('repeat', 320).glove, readPose('repeat', 1050).glove);
  assert.deepEqual(readPose('repeat', 610).glove, start.glove);
});
