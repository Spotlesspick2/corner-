// Every drill appears in the course map and in search; navigation shape is right.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessons, placesOf, search, module, unit, unitLessons, select, easyFirst } from '../js/content/library.js';
import { MODULES } from '../data/course.js';

test('home has the modules in order: working ones first', () => {
  assert.deepEqual(MODULES.map((m) => m.title), ['Today', 'Auto Coach', 'Drill Library', 'Defence Lab', 'Perfect Form', 'Guard Academies', 'Sparring Bots', 'Footwork', 'Shadow & Bag Rounds', 'Conditioning Camp', 'The Gym', 'Programmes', 'Mind & Calm', 'Timer, Diary & Progress']);
});

test('the drill library starts with the basics, then the six style folders', () => {
  assert.deepEqual(module('library').units.map((u) => u.title), ['Start here: the basics', 'Philly shell', 'High guard', 'Soviet · Uzbek · Kazakh', 'Cuban', 'Inside work', 'Counters']);
  for (const u of module('library').units) assert.ok(unitLessons(u, {}).length >= 10, u.id);
});

test('drill lists run easiest first: the jab, then the 1-2, before longer combinations', () => {
  const first = easyFirst(select(module('library').units[0].sections[0].match, {}));
  assert.equal(first[0].seq, '1');
  const i12 = first.findIndex((l) => l.seq === '1-2'), i1232 = first.findIndex((l) => l.seq === '1-2-3-2');
  assert.ok(i12 > 0 && i1232 > i12, `1-2 at ${i12}, 1-2-3-2 at ${i1232}`);
});

test('every lesson is in the course map (Home → module → unit → PLAY NOW: 3 taps)', () => {
  for (const l of lessons()) {
    const pl = placesOf(l);
    assert.ok(pl.length > 0, `${l.id} is not in the course map`);
    const u = unit(pl[0].module, pl[0].unit);
    assert.ok(module(pl[0].module) && u);
    assert.ok(unitLessons(u, {}).some((x) => x.id === l.id));
  }
});

test('every lesson can be found by searching its name', () => {
  for (const l of lessons()) {
    const r = search(l.name);
    assert.ok(r.some((x) => x.id === l.id), `search "${l.name}" misses ${l.id}`);
  }
});

test('searching "check hook" finds the check hook drills', () => {
  const r = search('check hook');
  assert.ok(r.length >= 1 && r[0].name.toLowerCase().includes('check hook'));
});

test('the Philly and high-guard academies have all six units', () => {
  for (const g of ['high', 'philly']) {
    const u = unit('guards', g);
    assert.equal(u.sections.length, 6);
  }
});
