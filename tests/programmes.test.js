// Programmes: every session of every programme has its seven parts filled (two real drills, a pad pool, defence
// settings, a round theme, a finisher), the weeks build on each other, and sessions avoid club and sparring days.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PROGRAMMES, FINISHERS, PARTS } from '../data/programmes.js';
import { EXERCISES } from '../data/conditioning.js';
import { DEF_LEVELS, DEF_PACES } from '../data/defence.js';
import { allRoundThemes } from '../data/rounds.js';
import { lesson } from '../js/content/library.js';
import * as P from '../js/core/programmes.js';
import { buildPlan } from '../js/core/camp.js';

const WEEKS = { philly: 8, highguard: 8, cuban: 6, counter: 6, eyes: 4, complete: 12 };

test('the six programmes and their lengths', () => {
  for (const [id, n] of Object.entries(WEEKS)) assert.equal(P.programme(id)?.plan.length, n, id);
  assert.equal(PARTS.length, 7);
  for (const prog of PROGRAMMES) assert.equal(P.partsOf(prog).length, prog.calm ? 8 : 7);
});

test('every session has two drills, a pad pool, defence, rounds and a finisher', () => {
  const themes = new Set(allRoundThemes().map((t) => t.id));
  for (const prog of PROGRAMMES) for (let w = 1; w <= prog.plan.length; w++) for (let k = 0; k < 3; k++) for (const guard of ['high', 'philly']) for (const level of [1, 2, 3, 4]) {
    const s = P.sessionPlan(prog, w, k, { guard, level });
    const at = `${prog.id} w${w} ${s.letter} ${guard} L${level}`;
    assert.ok(s.level <= level, at);
    for (const l of [...s.tech, ...s.pads.map(lesson)]) assert.ok(l.level <= s.level, at + ' ' + l.id);
    if (level === 1) {
      assert.equal(s.def.pace, 'slow', at);
      assert.equal(s.def.level, 'simple', at);
    }
    if (level <= 2) {
      assert.notEqual(s.def.pace, 'fast', at);
      assert.notEqual(s.def.level, 'hard', at);
    }
    assert.equal(s.tech.length, 2, at);
    assert.notEqual(s.tech[0].id, s.tech[1].id, at);
    for (const l of s.tech) assert.ok(l.kind === 'pads' && !l.continuous, at);
    assert.ok(s.pads.length >= 6, `${at}: ${s.pads.length} pad drills`);
    assert.ok(DEF_LEVELS[s.def.level] && DEF_PACES[s.def.pace] && ['high', 'philly'].includes(s.def.guard), at);
    assert.ok(themes.has(s.rounds), `${at}: ${s.rounds}`);
    assert.ok(FINISHERS.includes(s.fin), at);
  }
});

test('each week builds on the last: levels and defence never step down, earlier drills stay in the pads', () => {
  const rank = { simple: 0, mixed: 1, hard: 2 }, pace = { slow: 0, medium: 1, fast: 2 };
  for (const prog of PROGRAMMES) {
    let lv = 0, dl = 0, dp = 0;
    for (let w = 1; w <= prog.plan.length; w++) {
      const s = P.sessionPlan(prog, w, 0, { guard: 'high', level: 3 });
      assert.ok(s.level >= lv && rank[s.def.level] >= dl && pace[s.def.pace] >= dp, `${prog.id} week ${w}`);
      lv = s.level; dl = rank[s.def.level]; dp = pace[s.def.pace];
      if (w > 1) {
        const prev = P.sessionPlan(prog, w - 1, 0, { guard: 'high', level: 3 });
        const kept = prev.tech.filter((l) => s.pads.includes(l.id)).length;
        assert.ok(kept >= 1, `${prog.id} week ${w} keeps last week's drills`);
      }
    }
  }
});

test('finishers, warm-up and cool-down build as camp plans with real exercises', () => {
  for (const f of FINISHERS) for (const short of [false, true]) {
    const s = P.finSession(f, short);
    for (const b of s.blocks) for (const id of [b.ex, ...(b.stations || []), ...(b.list || []).map((x) => x[0])].filter(Boolean)) assert.ok(EXERCISES[id], id);
    const p = buildPlan(s, { rnd: () => 0.5 });
    assert.ok(p.total > 60 && p.total < 12 * 60, `${f.id} ${short} ${p.total}`);
  }
  for (const short of [false, true]) for (const s of [P.warmSession(short), P.coolSession(short)]) {
    const p = buildPlan(s, { rnd: () => 0.5 });
    assert.ok(p.total > 2 * 60 && p.total < 10 * 60, `${s.id} ${short} ${p.total}`);
  }
});

test('sessions fit around the week: never on club or sparring days; gym days get the short version', () => {
  const sch = { club: [1, 3, 5], gym: { 2: 'lower', 4: 'upper', 6: 'speed' }, run: [3], rest: [0], spar: [5] };
  const d = P.weekDays(sch);
  assert.deepEqual(d.map((x) => x.day), [2, 4, 6]);
  assert.ok(d.every((x) => x.short));
  const free = P.weekDays({ club: [2], gym: {}, rest: [0], spar: [] });
  assert.equal(free.length, 3);
  assert.ok(free.every((x) => x.day !== 2 && x.day !== 0 && !x.short));
});

test('progress: parts, complete sessions, the next session, percent', () => {
  const prog = P.programme('philly');
  const progress = { programme: null };
  const r = P.progOf(progress, 'philly');
  assert.equal(P.nextKey(r, prog), 'w1s1');
  r.done.w1s1 = { parts: [1, 2, 1, 1, 1, 1, 1] };
  assert.ok(P.sessionComplete(r, 'w1s1', prog));
  r.done.w1s2 = { parts: [1, 1, 1, 1, 1, 1, 1] };
  assert.ok(!P.sessionComplete(r, 'w1s2', prog), 'technique needs both drills');
  assert.equal(P.nextKey(r, prog), 'w1s2');
  assert.equal(P.progressPct(r, prog), Math.round(100 / 24));
  const eyes = P.programme('eyes');
  assert.equal(P.partsOf(eyes)[1].id, 'calm');
});

test('a slow preference survives the last week, including the hardest planned defence', () => {
  for (const prog of PROGRAMMES) {
    const s = P.sessionPlan(prog, prog.plan.length, 2, { level: 4, pace: 'slow', mastery: () => 2 });
    assert.equal(s.def.pace, 'slow');
    assert.equal(s.level, 4);
    assert.ok(s.tech.every(l => s.pads.includes(l.id)));
  }
});
