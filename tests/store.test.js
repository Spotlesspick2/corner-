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

function withStorage(t, setItem) {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem } });
  t.after(() => {
    S._reset();
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
    else delete globalThis.localStorage;
  });
}

test('backup code round-trips and detects tampering', t => {
  withStorage(t, () => {});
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

test('flush saves only pending edits and reports write failures', t => {
  S._reset();
  const calls = [];
  withStorage(t, (key, json) => {
    if (calls.length) throw new Error('quota');
    calls.push(JSON.parse(json));
  });
  const saved = [];
  t.after(S.onChange(ok => saved.push(ok)));
  S.toggleFav('jab');
  S.flushPending();
  S.flushPending();
  assert.deepEqual(calls[0].progress.favs, ['jab']);
  S.toggleFav('cross');
  S.flushPending();
  assert.deepEqual(saved, [true, false]);
  assert.ok(S.isFav('cross'));
});

test('failed restore keeps current data and pending changes', t => {
  S._reset();
  const backup = S.makeBackup();
  S.toggleFav('jab');
  let full = true, stored;
  withStorage(t, (key, json) => {
    if (full) throw new Error('quota');
    stored = JSON.parse(json);
  });
  assert.throws(() => S.restoreBackup(backup), /storage/);
  assert.ok(S.isFav('jab'));
  full = false;
  S.flushPending();
  assert.deepEqual(stored.progress.favs, ['jab']);
});

test('well-checksummed backups with malformed progress are rejected before writing', t => {
  S._reset();
  S.progress().diary = 'bad';
  const code = S.makeBackup();
  S._reset();
  let writes = 0;
  withStorage(t, () => writes++);
  assert.throws(() => S.restoreBackup(code), /Invalid backup/);
  assert.equal(writes, 0);
  assert.deepEqual(S.progress().diary, []);
});

test('restoring a profile cannot silently turn on the camera or TV tracking', t => {
  withStorage(t, () => {});
  S._reset();
  Object.assign(S.settings(), { trackMode: 'camera', cameraNotice: 1, tvMirror: true });
  const code = S.makeBackup();
  S.restoreBackup(code);
  assert.equal(S.settings().trackMode, 'auto');
  assert.equal(S.settings().tvMirror, false);
  assert.equal(S.settings().reviewCamera, true);
});

test('invalid ages preserve the previous age and recommendations', () => {
  S._reset();
  S.applyAge(9);
  for (const value of ['abc', 10.5, 101, -1]) {
    assert.equal(S.applyAge(value), null);
    assert.equal(S.settings().age, 9);
    assert.equal(S.settings().roundLen, 60);
  }
});

test('a private practice backup restores the focus, review queue, space and mixed log only once', t => {
  withStorage(t, () => {});
  S._reset();
  S.setSetting('limitedSpace', true);
  S.setSetting('trainingGoal', 'catch');
  S.progress().iq.range = { correct: false, attempts: 2, at: 123 };
  S.markDone('feet:mixed', { kind: 'footwork', ids: ['feet:a', 'feet:b'], rounds: 2, mins: 3 });
  const code = S.makeBackup();
  S._reset();
  S.restoreBackup(code);
  assert.equal(S.settings().trainingGoal, 'catch');
  assert.ok(S.settings().limitedSpace);
  assert.deepEqual(S.progress().iq.range, { correct: false, attempts: 2, at: 123 });
  assert.equal(S.progress().log.length, 1);
  assert.ok(S.isDone('feet:a') && S.isDone('feet:b') && !S.isDone('feet:c'));
});

test('legacy backups gain empty IQ history and invalid nested records cannot replace progress', t => {
  let writes = 0;
  withStorage(t, () => writes++);
  S._reset();
  delete S.progress().iq;
  delete S.settings().limitedSpace;
  S.restoreBackup(S.makeBackup());
  assert.deepEqual(S.progress().iq, {});
  assert.equal(S.settings().limitedSpace, false);
  for (const change of [
    () => { S.progress().iq.range = { correct: 'maybe', attempts: 1, at: 123 }; },
    () => { S.progress().log.push(null); },
    () => { S.progress().log.push({ id: 'x', date: '2026-03-04', mins: -20 }); },
    () => { S.settings().limitedSpace = 'false'; },
  ]) {
    change();
    const code = S.makeBackup();
    S._reset();
    S.toggleFav('jab');
    assert.throws(() => S.restoreBackup(code), /Invalid backup/);
    assert.ok(S.isFav('jab'));
  }
  assert.equal(writes, 1);
});
