// Mind & Calm: the guided routines keep their promised length, every line is spoken in order, and the
// journal stores what was entered (clamped to its scale).
import test from 'node:test';
import assert from 'node:assert/strict';
import { prePlan, resetPlan } from '../js/ui/mind.js';
import { PRE_SPAR, RESET, RESET_TIPS, CUE_WORDS, wordLine } from '../data/mind.js';
import * as S from '../js/core/store.js';

test('pre-sparring routine is about three minutes, ordered, with the cue word in it', () => {
  const p = prePlan('Eyes');
  assert.ok(p.total >= 165 && p.total <= 195, `total ${p.total}`);
  for (let i = 1; i < p.ev.length; i++) assert.ok(p.ev[i].t >= p.ev[i - 1].t, 'lines in time order');
  assert.ok(p.ev.every((e) => e.t >= 0 && e.t < p.total), 'every line inside the routine');
  assert.ok(p.ev.some((e) => e.text === wordLine('Eyes')));
  const box = PRE_SPAR.steps.find((s) => s.kind === 'box');
  assert.equal(p.ev.filter((e) => e.quiet).length, box.cycles * 4, 'one call per box side');
  // visuals tile the routine with no gaps
  const v = [...p.vis].sort((a, b) => a.t0 - b.t0);
  assert.equal(v[0].t0, 0);
  for (let i = 1; i < v.length; i++) assert.ok(Math.abs(v[i].t0 - v[i - 1].t1) < 1e-9, 'no gap in the picture');
  assert.ok(Math.abs(v[v.length - 1].t1 - p.total) < 1e-9);
});

test('between-round reset is one minute: a breath, the two chosen instructions, then the bell', () => {
  const p = resetPlan([RESET_TIPS[2], RESET_TIPS[5]]);
  assert.equal(p.bell, RESET.secs);
  const texts = p.ev.map((e) => e.text);
  assert.ok(texts.indexOf(RESET_TIPS[2]) < texts.indexOf(RESET_TIPS[5]));
  assert.ok(p.ev.find((e) => e.text === RESET_TIPS[5]).t < RESET.secs - 15, 'instructions early, not in the last seconds');
  assert.deepEqual(p.beeps, [RESET.secs - 3, RESET.secs - 2, RESET.secs - 1]);
  assert.ok(CUE_WORDS.length >= 5);
});

test('journal and eyes-open entries are stored and clamped', () => {
  S._reset();
  S.addJournal({ calm: 14, eyes: 'often', worked: 'slipped the jab', fix: 'backed up straight' });
  S.addJournal({ calm: 0, eyes: 'blink' });
  const J = S.progress().journal;
  assert.equal(J.length, 2);
  assert.equal(J[0].calm, 10);
  assert.equal(J[1].calm, 1);
  assert.equal(J[1].eyes, 'sometimes');
  S.addEyesOpen({ made: 17, of: 20, pace: 'fast' });
  assert.equal(S.progress().eyesOpen[0].pct, 85);
});
