// Every drill's beats are valid, every drill has a full teaching script.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessons, baseDrills, DRILL_SOURCES, breakdown } from '../js/content/library.js';
import { validateBeat, parseSequence, splitAlternatives } from '../js/core/notation.js';

test('every lesson parses with no errors and every beat is valid', () => {
  const all = lessons();
  assert.ok(all.length > 0);
  for (const l of all) {
    assert.deepEqual(l.errors, [], `${l.id}: ${l.seq}`);
    assert.ok(l.alts.length >= 1, l.id);
    for (const beats of l.alts) {
      assert.ok(beats.length >= 1, `${l.id} has an empty sequence`);
      for (const b of beats) assert.deepEqual(validateBeat(b), [], `${l.id}: bad beat ${JSON.stringify(b)}`);
    }
  }
});

test('lesson ids are unique', () => {
  const ids = lessons().map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every written drill has name, school, guard, level 1-4 and a full script', () => {
  for (const src of Object.values(DRILL_SOURCES)) {
    for (const d of src) {
      for (const k of ['id', 'name', 'school', 'guard', 'seq', 'mistake', 'cue', 'why', 'fight', 'timing']) assert.ok(d[k], `${d.id} missing ${k}`);
      assert.ok(d.level >= 1 && d.level <= 4, `${d.id} level`);
      assert.equal(d.key.length, 3, `${d.id} needs 3 key points`);
      for (const v of d.vars || []) if (typeof v === 'object') {
        for (const s of splitAlternatives(v.seq)) assert.deepEqual(parseSequence(s).errors, [], `${d.id}-${v.suf}`);
        assert.ok(v.name && v.note, `${d.id}-${v.suf} needs a name and a note`);
      }
    }
  }
});

test('every lesson has a full breakdown with the core sections', () => {
  for (const l of baseDrills()) {
    const titles = breakdown(l).map((s) => s.title);
    for (const t of ['Purpose', 'Timing', 'Feet', 'Hands', 'Breathing', 'Back to guard', 'Mistakes']) assert.ok(titles.includes(t), `${l.id} breakdown missing ${t}`);
  }
});

test('all phase-1 seed drills are present', () => {
  const ids = new Set(lessons().map((l) => l.id));
  const seeds = ['ph-rhythm', 'ph-roll-fire', 'ph-pull-counter', 'ph-pull-body', 'ph-catch-shoot', 'ph-check-hook', 'ph-lead-upper', 'ph-jab-body', 'ph-lead-right', 'ph-elbow-return', 'ph-ropes', 'ph-feint-pot', 'ph-roll-hook', 'ph-step-back',
    'hg-in-out-in', 'hg-hook-block', 'hg-right-block', 'hg-double-block', 'hg-exchange-angle', 'hg-three-roll', 'hg-double-jab', 'hg-body-head', 'hg-shell-pivot', 'hg-through-guard',
    'cj-slip-jab', 'cj-parry-jab', 'cj-level-jab', 'cj-cross-counter', 'cj-exchange', 'cj-double-jab-def', 'cj-retreat-jab'];
  for (const s of seeds) assert.ok(ids.has(s), `missing seed ${s}`);
});

test('simultaneous beats exist where the drill says "at the same time"', () => {
  for (const id of ['cj-slip-jab', 'cj-parry-jab', 'cj-level-jab', 'cj-cross-counter', 'cj-retreat-jab']) {
    const l = lessons().find((x) => x.id === id);
    assert.ok(l.types.has('simultaneous') || l.alts.flat().some((b) => b.type === 'move'), id);
  }
});
