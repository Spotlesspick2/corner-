// Perfect-form demos: combo reader, freeze-frame steps and the Technique drills.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comboToNotation, DEF_ATTACK } from '../js/content/combo.js';
import { formSteps, GUARD_FORM } from '../js/content/form.js';
import { createScene, scheduleRep } from '../js/engine/choreo.js';
import { parseSequence, ALLOWED_DEFENCE } from '../js/core/notation.js';
import { localJoints } from '../js/engine/rig.js';
import { guardPose } from '../js/engine/poses.js';
import * as L from '../js/content/library.js';
import technique from '../data/drills/technique.js';
import { BOTS, BOT_ORDER } from '../data/bots.js';

const JOINTS = new Set(Object.keys(localJoints(guardPose('high'))));

test('plain words become realistic notation', () => {
  const cases = [
    ['1-2 shoulder roll 2', '1-2 → C: 2 → shoulder roll → 2', 'philly'],
    ['one two shoulder roll two', '1-2 → C: 2 → shoulder roll → 2', 'philly'],
    ['jab cross slip left hook', '1-2 → C: 2 → slip left → 3', 'high'],
    ['one two, pivot, three two', '1-2 → pivot left → 3-2', 'high'],
    ['1 2 he throws 1 2 catch shoulder roll 2', '1-2 → C: 1-2 → catch, shoulder roll → 2', 'philly'],
    ['jab to the body cross', '1b-2', 'high'],
    ['double jab right hand', '1-1-2', 'high'],
    ['feint jab 2b-3', 'feint 1 → 2b-3', 'high'],
  ];
  for (const [text, seq, guard] of cases) {
    const r = comboToNotation(text);
    assert.equal(r.seq, seq, text);
    assert.equal(r.guard, guard, text);
    assert.deepEqual(r.errors, [], text);
  }
});

test('a named defence brings the punch it is really used against', () => {
  for (const [d, p] of Object.entries(DEF_ATTACK)) {
    assert.ok((ALLOWED_DEFENCE[p] || []).includes(d), `${d} vs ${p}`);
    const r = comboToNotation(d);
    assert.deepEqual(r.errors, [], d);
    assert.ok(r.seq.startsWith('C: '), d);
  }
});

test('southpaw words are mirrored back to orthodox notation', () => {
  const r = comboToNotation('1-2 pivot right', { southpaw: true });
  assert.equal(r.seq, '1-2 → pivot left');
});

test('nonsense gives a clear error, not a demo', () => {
  const r = comboToNotation('banana');
  assert.ok(r.errors.length > 0);
});

test('every lesson builds form steps with real joints and a camera', () => {
  for (const l of L.lessons()) {
    for (const beats of l.alts) {
      const sc = createScene({ guard: l.guard });
      scheduleRep(sc, beats, 1, { pace: 'medium', arrows: true, labelsOff: true, speakCombos: false });
      const steps = formSteps(sc.marks, l.guard);
      assert.ok(steps.length >= 2, l.id);
      assert.equal(steps[0].kind, 'stance');
      let last = -1;
      for (const s of steps) {
        assert.ok(s.title && s.points.length, `${l.id}: ${s.kind}`);
        assert.ok(s.t >= last, `${l.id}: steps in time order`);
        last = s.t;
        assert.ok(['side', 'front34', 'front', 'behind', 'top'].includes(s.cam), `${l.id}: cam ${s.cam}`);
        for (const [j] of s.markers) assert.ok(JOINTS.has(j), `${l.id}: joint ${j}`);
      }
    }
  }
});

test('every guard has stance form points', () => {
  for (const g of ['high', 'philly', 'peekaboo', 'long', 'crossarm', 'cuban', 'soviet']) assert.ok(GUARD_FORM[g].points.length >= 3, g);
});

test('technique drills parse, have scripts and are placed in Perfect Form', () => {
  assert.ok(technique.length >= 40);
  const ids = new Set();
  for (const d of technique) {
    assert.ok(!ids.has(d.id), 'unique ' + d.id); ids.add(d.id);
    assert.deepEqual(parseSequence(d.seq).errors, [], d.id);
    assert.equal(d.key.length, 3, d.id);
    for (const k of ['mistake', 'cue', 'why', 'fight']) assert.ok(d[k], `${d.id}.${k}`);
    const l = L.lesson(d.id);
    assert.ok(L.placesOf(l).some((p) => p.module === 'technique'), d.id);
  }
});

test('seven original sparring bots with looks and profiles', () => {
  assert.equal(BOT_ORDER.length, 7);
  for (const id of BOT_ORDER) {
    const b = BOTS[id];
    for (const k of ['name', 'nickname', 'height', 'reach', 'stance', 'guard', 'style', 'backstory', 'look']) assert.ok(b[k], `${id}.${k}`);
    assert.ok(b.look.headgear && b.look.gloves, id);
  }
});
