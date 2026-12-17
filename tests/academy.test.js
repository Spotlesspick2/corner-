import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCENARIOS } from '../data/iq.js';
import { foundations } from '../data/foundations.js';
import { lesson } from '../js/content/library.js';
import { STATIONS, stationaryPlan, needsSpace } from '../js/core/stationary.js';
import { answer, passport, studySet, READS, readSet, judgeRead } from '../js/core/academy.js';
import { keyOf, fnv } from '../js/core/voice.js';
import { mirrorText } from '../js/core/notation.js';
import { COACHES } from '../data/coaches.js';
import { roundCounts, roundCursor, handsVisible } from '../js/core/rounds.js';
import { buildTimeline } from '../js/core/timer.js';

test('stationary sets in either stance use recorded calls, never travel or surge, and leave recovery time', () => {
  const indexes = Object.keys(COACHES).map(id => JSON.parse(readFileSync(new URL('../assets/voice/' + id + '/index.json', import.meta.url))));
  for (const station of STATIONS) for (const work of [30, 60, 90]) for (const pace of ['steady', 'easy']) {
    const plan = stationaryPlan(station.id, { work, rounds: 3, pace }, 26);
    assert.equal(plan.tl.total, 10 + 3 * work + 120);
    assert.ok(plan.ev.every(e => e.name !== 'call'));
    for (const seg of plan.tl.segs.filter(s => s.type === 'work')) {
      const cues = plan.calls.filter(c => c.t >= seg.t0 && c.t < seg.t1);
      assert.ok(cues.length >= 4);
      assert.ok(cues.at(-1).t <= seg.t1 - 4);
      assert.ok(cues.every((c,i) => !i || c.t - cues[i-1].t >= 5));
    }
    for (const c of plan.calls) for (const line of [c.text, mirrorText(c.text)]) {
      assert.doesNotMatch(line, /step|angle|pivot|bounce|jump|travel|exit|speed/i);
      for (const index of indexes) for (const word of c.kind === 'combo' ? line.split(', ') : [line]) assert.ok(index[fnv(keyOf(word))], word);
    }
  }
});

test('limited space guards direct training links and preserves passive study and diary', () => {
  for (const route of ['today','auto/high','play/jab','form','spar/ferrer','drill/test','free','defence/go','m/footwork','m/gym/lower','m/programmes','m/conditioning','m/timer/builder','m/rounds']) {
    assert.ok(needsSpace(route.split('/')), route);
  }
  for (const route of ['search','timer','progress','m/timer/diary','stationary','iq','passport','settings']) assert.ok(!needsSpace(route.split('/')));
  const plan = stationaryPlan('bad', { rounds: Infinity, work: -1 });
  assert.equal(plan.tl.total, 40);
});

test('decision review gives missed topics priority without repeating a card or rewarding speed', () => {
  assert.equal(new Set(SCENARIOS.map(c => c.id)).size, SCENARIOS.length);
  for (const q of SCENARIOS) {
    assert.equal(q.answers.length, 3);
    assert.ok(q.answers.every(([choice, why]) => choice && why));
  }
  const first = studySet({}, 77);
  const h = answer({}, first[0], 2, 1);
  const next = studySet(h, 88);
  assert.equal(next[0].id, first[0].id);
  assert.equal(new Set(next.map(x => x.id)).size, 3);
  for (const card of next) assert.deepEqual([...card.order].sort(), [0,1,2]);
  const fixed = answer(h, next[0], 0, 2);
  assert.deepEqual(fixed[first[0].id], { correct: true, at: 2, attempts: 2 });
  assert.equal(h[first[0].id].correct, false);
  assert.throws(() => answer(h, first[0], 9));
});

test('passport covers seven local calendar days including today and avoids programme duplicates', () => {
  const entries = ['2025-12-25','2025-12-26','2026-01-01','2026-01-01','2026-01-02'];
  const log = entries.map(date => ({ date, mins: 2, rounds: 1 }));
  log.push({ date: '2026-01-01', kind: 'programme', mins: 20 });
  const stats = passport({ log }, new Date(2026, 0, 1));
  assert.equal(stats.activeDays, 2);
  assert.equal(stats.minutes, 6);
  assert.equal(stats.rounds, 3);
  assert.equal(stats.days[0].date, '2025-12-26');
});

test('delayed frames skip stale cues and shrinking lookahead cannot replay a call', () => {
  const cursor = roundCursor([1, 2, 4, 6, 9].map(t => ({ t })));
  const result = [], put = e => result.push(e.t);
  cursor.advance(0.5, 2.1, put);
  cursor.advance(1, 1.1, put);
  cursor.advance(2, 2.1, put);
  cursor.advance(6, 6.1, put);
  cursor.advance(8, 9.1, put);
  assert.deepEqual(result, [1, 2, 6, 9]);
  cursor.seek(8);
  cursor.advance(9, 9.1, put);
  assert.equal(result.length, 5);
});

test('camera summaries require reliable, current two-hand coverage in every round', () => {
  const tl = buildTimeline({ rounds: 2, work: 30, prep: 5, rest: 15 });
  const record = roundCounts(tl);
  const an = { visible: t => t < 1, ready: true, frames: [{ arms: { l: {ok:true}, r: {ok:false} } }] };
  assert.ok(!handsVisible(an, 0));
  an.frames[0].arms.r.ok = true;
  assert.ok(handsVisible(an, 0));
  assert.ok(!handsVisible(an, 2));
  for (let t = 0; t < tl.total; t += 0.25) record.observe(t, t + 0.25, t < 50 || t >= 56);
  record.counts[0] = 12;
  assert.ok(record.canCompare(0));
  assert.ok(!record.canCompare(1));
  assert.equal(record.summary(), null);
  const short = roundCounts(buildTimeline({ rounds: 1, work: 30, prep: 0 }));
  short.counts[0] = 10;
  for (let t = 0; t < 30; t += 0.25) short.observe(t, t + 0.25, true);
  assert.deepEqual(short.summary(), { rounds: [10], total: 10, ppm: 20 });
});

test('reaction sets vary the order, balance catch and hold, and never reward guesses before the cue', () => {
  const cards = readSet(19);
  assert.deepEqual(cards, readSet(19));
  assert.notDeepEqual(cards, readSet(20));
  assert.equal(new Set(cards.map(c => c.id)).size, 6);
  assert.equal(cards.filter(c => c.catch).length, 3);
  assert.equal(READS[0].id, 'jab');
  for (const card of cards) {
    for (const choice of ['catch','hold']) {
      const guessed = judgeRead(card, choice, false);
      assert.ok(guessed.early && !guessed.correct);
      const decision = judgeRead(card, choice, true);
      assert.equal(decision.correct, card.catch === (choice === 'catch'));
      assert.equal(decision.reason, card.why);
    }
  }
});

test('basics link to Level 1 high guard lessons and mirror directions for southpaws', () => {
  for (const southpaw of [false, true]) {
    const steps = foundations(southpaw);
    assert.deepEqual(steps.map(s => s.id), ['guard', 'step', 'jab', 'pair', 'catch']);
    for (const step of steps) {
      const l = lesson(step.lesson);
      assert.equal(l.guard, 'high');
      assert.equal(l.level, 1);
      assert.ok(step.options[step.answer] && step.why);
      if (step.focus) assert.ok(STATIONS.some(s => s.id === step.focus));
    }
    const lead = southpaw ? 'right' : 'left', rear = southpaw ? 'left' : 'right';
    assert.ok(steps[0].cue.includes(lead + ' foot forward'));
    assert.ok(steps[1].options[steps[1].answer].includes('(' + rear + ')'));
    assert.ok(steps[2].cue.startsWith('Send your ' + lead));
    assert.ok(steps[3].cue.includes('Send the ' + rear));
    assert.ok(steps[4].cue.includes('your ' + rear + ' glove'));
  }
});
