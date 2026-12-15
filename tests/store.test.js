// Mastery spaced repetition and backup/restore.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/core/store.js';

test('low ratings come back soon, high ratings later; needs-work list', () => {
  S._reset();
  const d = new Date('2026-12-01T12:00:00');
  assert.equal(S.rateMastery('a', 1, d).due, '2026-12-02');
  assert.equal(S.rateMastery('b', 5, d).due, '2026-12-31');
  S.rateMastery('c', 3, d);
  const nw = S.needsWork('2026-12-10');
  assert.ok(nw.includes('a') && nw.includes('c') && !nw.includes('b'));
  assert.equal(nw[0], 'a');
});

test('backup code round-trips and detects tampering', () => {
  S._reset();
  S.toggleFav('ph-roll-fire');
  S.markDone('ph-roll-fire', { mins: 5, rounds: 3 });
  const code = S.makeBackup();
  assert.match(code, /^CORNER1\./);
  S._reset();
  assert.equal(S.isFav('ph-roll-fire'), false);
  S.restoreBackup(code);
  assert.equal(S.isFav('ph-roll-fire'), true);
  assert.equal(S.isDone('ph-roll-fire'), true);
  assert.throws(() => S.restoreBackup(code.slice(0, -3) + 'zzz'));
  assert.throws(() => S.restoreBackup('hello'));
});

test('age box: young children get the slow feed and short rounds, youth boxers full speed and 3-minute rounds', () => {
  S._reset();
  assert.equal(S.ageSettings(9).padSpeed, 0.5);
  assert.equal(S.ageSettings(9).roundLen, 60);
  assert.equal(S.ageSettings(18).padSpeed, 1);
  assert.equal(S.ageSettings(18).roundLen, 180);
  assert.equal(S.ageSettings('abc'), null);
  S.applyAge(9);
  assert.equal(S.settings().padSpeed, 0.5);
  assert.equal(S.settings().age, 9);
  S.setSetting('padSpeed', 1); // still changeable after
  assert.equal(S.settings().padSpeed, 1);
});
