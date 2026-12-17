import test from 'node:test';
import assert from 'node:assert/strict';
import { STYLES } from '../data/course.js';
import { stylePool } from '../js/content/library.js';
import { padLesson, padRounds, practiceTime, repPace } from '../js/core/pads.js';

test('Auto Coach preserves tiny pools and never fills an empty style with harder drills', () => {
  for (const style of STYLES) {
    const all = stylePool(style.id, 4);
    assert.ok(all.length);
    for (const level of [1, 2, 3, 4]) {
      assert.deepEqual(stylePool(style.id, level), all.filter(l => l.level <= level));
    }
  }
  assert.equal(stylePool('philly', 1).length, 1);
  assert.equal(stylePool('cuban', 1).length, 0);
});

test('a steady pad session keeps the requested pace through every segment and cue', () => {
  const lesson = { continuous: true, pace: 'fast' };
  for (const level of [1, 2, 3, 4]) for (const pace of level <= 2 ? ['medium', 'slow'] : ['slow']) {
    const settings = { level, pace, roundLen: 60, restLen: 45 };
    for (const options of [{ auto: true }, { defence: {} }, { rounds: 3 }]) {
      const tl = padRounds(settings, options);
      assert.equal(tl.rounds, 3);
      assert.equal(tl.total, 5 + 180 + 90);
      for (const s of [...tl.segs, ...padLesson(settings, lesson).segs]) {
        assert.notEqual(s.next, 'FAST');
        if (s.type !== 'work') continue;
        assert.equal(s.pace, pace);
        assert.equal(repPace(settings, lesson, s, s.dur - 1, options.auto), pace);
      }
    }
  }
});

test('regular pads retain speed changes and explicit session lengths', () => {
  const settings = { level: 3, pace: 'medium', roundLen: 120, restLen: 60 };
  const auto = padRounds(settings, { auto: true });
  assert.equal(auto.rounds, 30);
  assert.equal(repPace(settings, {}, auto.segs[1], 70, true), 'medium');
  assert.equal(repPace(settings, {}, auto.segs[1], 95, true), 'fast');
  const explicit = padRounds(settings, { work: 90, rest: 45, rounds: 2 });
  assert.equal(explicit.total, 230);
  assert.equal(explicit.segs.at(-1).pace, 'fast');
  assert.equal(padLesson(settings, {}).segs[3].pace, 'fast');
});

test('only elapsed segments count, with no credit for skipped work or waiting to calibrate', () => {
  const tl = padRounds({}, { rounds: 2, work: 60, rest: 30 });
  assert.deepEqual(practiceTime(tl, -2, new Map()), { mins: 0, work: 0, rounds: 0, complete: false });
  assert.deepEqual(practiceTime(tl, 75, new Map()), { mins: 1.25, work: 60, rounds: 1, complete: false });
  assert.deepEqual(practiceTime(tl, 200, new Map([[0, 5], [2, 30]])),
    { mins: 2, work: 120, rounds: 2, complete: true });
  assert.deepEqual(practiceTime(tl, 155, new Map([[1, 45], [2, 15]])),
    { mins: 95 / 60, work: 75, rounds: 1, complete: false });
  const all = new Map(tl.segs.map((s, i) => [i, s.dur]));
  assert.deepEqual(practiceTime(tl, tl.total, all), { mins: 0, work: 0, rounds: 0, complete: false });
});
