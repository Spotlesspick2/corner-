// Counters match the guard, and the coach fires back like a real opponent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COUNTERS, GUARD_DEFENCES, REPLIES, POSITION_REPLIES, replyFor } from '../data/counters.js';
import { ALLOWED_DEFENCE, parseSequence, MOVES } from '../js/core/notation.js';
import { lessons } from '../js/content/library.js';

test('every counters-table defence suits the guard and the punch, and every return parses', () => {
  for (const [g, tbl] of Object.entries(COUNTERS)) {
    for (const [p, rows] of Object.entries(tbl)) {
      for (const [d, counters] of rows) {
        assert.ok(GUARD_DEFENCES[g].includes(d), `${g}: ${d} is not a ${g} defence`);
        assert.ok(ALLOWED_DEFENCE[p].includes(d), `${d} cannot stop a ${p}`);
        for (const c of counters) assert.deepEqual(parseSequence(`C: ${p} → ${d} → ${c}`).errors, [], `${g} ${p} ${d} ${c}`);
      }
    }
  }
});

test('every incoming punch in every drill is defended in a way that suits that drill\'s guard', () => {
  for (const l of lessons()) {
    const allowed = new Set([...(GUARD_DEFENCES[l.guard] || GUARD_DEFENCES.high), ...MOVES]);
    for (const b of l.alts.flat()) {
      if ((b.type === 'incoming' || b.type === 'sim') && b.defence) assert.ok(allowed.has(b.defence), `${l.id}: "${b.defence}" does not suit the ${l.guard} guard`);
    }
  }
});

test('replies follow the course rules (orthodox vs orthodox)', () => {
  // after my 1-2 he returns 1-2: high guard blocks both then 2-3-2; Philly rolls the 2 and fires the 2
  assert.equal(replyFor(['1', '2'], 'high').seq, 'C: 1-2 → block both → 2-3-2');
  const ph = replyFor(['1', '2'], 'philly');
  assert.equal(ph.punch, '1-2'); assert.match(ph.defence, /shoulder roll/); assert.equal(ph.counter, '2');
  // after my 2 he throws the lead hook
  assert.equal(replyFor(['2'], 'high').punch, '3');
  assert.equal(replyFor(['2'], 'high').counter, '3-2');
  assert.equal(replyFor(['2'], 'philly').counter, '2-3');
  // after my 3 he throws a right hand over the top
  assert.equal(replyFor(['1', '2', '3'], 'high').punch, '2');
  assert.equal(replyFor(['3'], 'philly').defence, 'shoulder roll');
  // after a body shot: lead hook upstairs
  assert.equal(replyFor(['2b'], 'high').punch, '3');
  // after an uppercut: a straight 2, then my 3
  assert.equal(replyFor(['6'], 'high').punch, '2');
  assert.equal(replyFor(['6'], 'high').counter, '3');
  // after my 1: jab back (catch/pull) or right hand
  assert.deepEqual(REPLIES.jab.coach, ['1', '2']);
  assert.equal(replyFor(['1'], 'high', 0).seq, 'C: 1 → catch → 1-2');
  assert.equal(replyFor(['1'], 'philly', 0).seq, 'C: 1 → pull → 2');
});

test('every reply for every guard parses', () => {
  for (const g of Object.keys(COUNTERS)) {
    for (const combo of [['1'], ['1', '2'], ['2'], ['3'], ['4'], ['5'], ['6'], ['1b'], ['3b'], ['1', '2', '3', '2']]) {
      for (const pick of [0, 1]) assert.deepEqual(parseSequence(replyFor(combo, g, pick).seq).errors, [], `${g} ${combo}`);
    }
  }
  for (const r of Object.values(POSITION_REPLIES)) for (const k of ['high', 'philly', 'other']) assert.deepEqual(parseSequence(r[k]).errors, [], r[k]);
});
