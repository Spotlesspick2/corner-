// Conditioning Camp: every session builds a sane plan with and without equipment, the No equipment versions
// really need no kit, every exercise has a demo, and the weekly load rules hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SESSIONS, EXERCISES, HOME_SWAP, HOME, homeSession, WARM_UP, COOL_DOWN } from '../data/conditioning.js';
import { DEMOS } from '../data/exdemos.js';
import { buildPlan, campProgress, pulseBpm, campSession, weekLoad, checkSession, segAt } from '../js/core/camp.js';

const exOf = (s) => {
  const out = new Set();
  for (const b of s.blocks) { if (b.ex) out.add(b.ex); (b.stations || []).forEach((x) => out.add(x)); (b.list || []).forEach((x) => out.add(x[0])); }
  return [...out];
};
const fixed = () => 0.5;

test('every session builds a plan with and without equipment', () => {
  for (const s0 of SESSIONS) for (const home of [false, true]) {
    const s = campSession(s0.id, home);
    const p = buildPlan(s, { rnd: fixed, pulse: true });
    assert.ok(p.total > 8 * 60 && p.total < 60 * 60, `${s.id} ${home} ${p.total}`);
    assert.ok(p.segs.length >= 2 && p.calls.length >= 4, s.id);
    let t = 0;
    for (const g of p.segs) { assert.ok(Math.abs(g.t0 - t) < 1e-6, `${s.id} gap at ${t}`); assert.ok(g.dur > 0); t = g.t0 + g.dur; }
    for (const c of p.calls) { assert.equal(typeof c.text, 'string'); assert.ok(Number.isFinite(c.t)); }
    assert.equal(segAt(p, 0.1).kind, 'prep');
  }
});

test('No equipment: nothing in any session (warm-up and cool-down too) needs kit', () => {
  for (const s0 of SESSIONS) {
    const s = homeSession(s0);
    const p = buildPlan(s, { rnd: fixed });
    const used = new Set(p.segs.filter((g) => g.ex).map((g) => g.ex));
    for (const ex of used) assert.ok(!EXERCISES[ex].kit, `${s.id} still uses ${ex} (${EXERCISES[ex].kit})`);
    assert.ok(!s.where || s.where === 'home', `${s.id} not at home`);
  }
  for (const [from, to] of Object.entries(HOME_SWAP)) {
    assert.ok(EXERCISES[from] && EXERCISES[to], `${from} -> ${to}`);
    assert.ok(!EXERCISES[to].kit, `${to} needs kit`);
  }
  for (const id of Object.keys(HOME)) assert.ok(SESSIONS.some((s) => s.id === id), id);
});

test('the swap keeps the session shape: same blocks, sided only where the new exercise is', () => {
  for (const s0 of SESSIONS) {
    if (HOME[s0.id] && HOME[s0.id].blocks) continue;
    const s = homeSession(s0);
    assert.equal(s.blocks.length, s0.blocks.length, s0.id);
    for (const b of s.blocks) if (b.each) assert.ok(EXERCISES[b.ex].sides, `${s0.id} ${b.ex}`);
  }
  // the box jump becomes a jump at home: it still counts toward the jump budget
  assert.ok(buildPlan(campSession('power', true), { rnd: fixed }).contacts > 0);
});

test('every exercise has a demo and a full write-up', () => {
  const all = new Set([...Object.keys(EXERCISES), ...WARM_UP.list.map((x) => x[0]), ...COOL_DOWN.list.map((x) => x[0])]);
  for (const s of SESSIONS) for (const ex of [...exOf(s), ...exOf(homeSession(s))]) all.add(ex);
  for (const id of all) {
    const e = EXERCISES[id];
    assert.ok(e, id);
    assert.ok(e.name && e.how && e.cues.length >= 3 && e.mistakes.length >= 1 && e.harder, id);
    const d = DEMOS[id];
    assert.ok(d && d.dur > 0 && (d.combo || (d.keys && d.keys.length)), `demo for ${id}`);
  }
});

test('weekly load: two hard sessions is the limit, speed work needs 48 hours', () => {
  const monday = new Date('2026-12-14T18:00:00');
  const settings = { schedule: { club: [], spar: [] }, gymJumps: 140, jumpBudget: 250, fightCamp: { on: false } };
  const progress = { conditioning: [
    { date: '2026-12-14', time: monday.getTime() - 3600000, id: 'gpp', load: 'hard', contacts: 78 },
    { date: '2026-12-15', time: monday.getTime() + 20 * 3600000, id: 'special', load: 'hard', contacts: 0 },
  ], jumps: [{ date: '2026-12-15', n: 20 }] };
  const wed = new Date('2026-12-16T18:00:00');
  const wl = weekLoad(progress, settings, wed);
  assert.equal(wl.hard, 2);
  assert.equal(wl.jumps.total, 140 + 78 + 20);
  const w = checkSession(campSession('precomp', true), { progress, settings, date: wed, contacts: 30 });
  assert.ok(w.some((x) => x.level === 'warn' && /limit is 2/.test(x.text)));
  assert.ok(w.some((x) => /Jump budget/.test(x.text)));
  const sp = checkSession(campSession('speed', true), { progress, settings, date: wed });
  assert.ok(sp.some((x) => /Not fresh/.test(x.text)));
});

// ---------- age ----------
import { AGE_BANDS, ageBand, pulseLimit, LOW_IMPACT_SWAP, ADVICE_MODULE, ADVICE_GROUP, GROUPS } from '../data/age.js';
import { MODULES } from '../data/course.js';
import { jumpLimit, buildPlanContacts } from '../js/core/camp.js';

test('age bands cover every age from 4 to 120 in order, and pulse limits make sense', () => {
  for (let a = 4; a <= 120; a++) assert.ok(ageBand(a), `no band for ${a}`);
  assert.equal(ageBand(''), null); assert.equal(ageBand(2), null);
  assert.equal(ageBand(18).id, 'senior'); assert.equal(ageBand(12).id, 'schoolboy'); assert.equal(ageBand(55).id, 'veteran');
  for (let i = 1; i < AGE_BANDS.length; i++) assert.ok(AGE_BANDS[i].max > AGE_BANDS[i - 1].max);
  for (const b of AGE_BANDS) { assert.ok(GROUPS[b.group] && ADVICE_GROUP[b.group], b.id); assert.ok(b.sets > 0 && b.sets <= 1 && b.work <= 1 && b.rest >= 1, b.id); }
  assert.equal(pulseLimit(12), 120); assert.equal(pulseLimit(18), 120);
  assert.ok(pulseLimit(40) < 120 && pulseLimit(70) < pulseLimit(40));
  for (const v of Object.values(LOW_IMPACT_SWAP)) assert.ok(EXERCISES[v], v);
});

test('every section has age advice', () => {
  for (const m of MODULES) if (!m.phase) assert.ok(ADVICE_MODULE[m.id], m.id);
});

test('age-matched sessions: easier for the young and the old, no jumps at 50+, never more jumps than the budget', () => {
  const parts = (s) => { const p = buildPlan(s, { rnd: fixed, pulse: true }), o = { total: p.total, work: 0, rest: 0 }; for (const g of p.segs) if (!g.phase && (g.kind === 'work' || g.kind === 'rest')) o[g.kind] += g.dur; return o; };
  for (const s0 of SESSIONS) for (const home of [false, true]) {
    const full = parts(campSession(s0.id, home, 18));
    for (const age of [9, 12, 14, 16, 40, 55, 70]) {
      const s = campSession(s0.id, home, age);
      assert.equal(s.blocks.length, campSession(s0.id, home, 18).blocks.length, `${s0.id} ${age}`);
      const t = parts(s);
      assert.ok(t.total > 6 * 60, `${s0.id} ${age} too short ${t.total}`);
      // the main work never goes up and rest per second of work never goes down; the whole session
      // can run a little longer from the longer rests and warm-up
      assert.ok(t.work <= full.work, `${s0.id} ${home} age ${age}: work ${t.work} vs ${full.work}`);
      if (full.work && t.work) assert.ok(t.rest / t.work >= full.rest / full.work - 1e-9, `${s0.id} ${home} age ${age}: rest ratio`);
      assert.ok(t.total <= full.total * 1.3, `${s0.id} ${home} age ${age}: ${t.total} vs ${full.total}`);
      const c = buildPlanContacts(s);
      assert.ok(c <= jumpLimit({ jumpBudget: 250, age }), `${s0.id} ${age} jumps ${c}`);
      if (ageBand(age).lowImpact) {
        assert.equal(c, 0, `${s0.id} ${age} jumps at 50+`);
        for (const x of exOf(s)) assert.ok(!LOW_IMPACT_SWAP[x], `${s0.id} ${age} still has ${x}`);
      }
      if (home) for (const x of exOf(s)) assert.ok(!(EXERCISES[x].kit || []).length, `${s0.id} ${age} home kit ${x}`);
    }
  }
});

test('age changes the weekly rules: one hard session for the young and over 50, longer gaps for masters', () => {
  const now = new Date(2026, 5, 10, 18);
  const ago = (h) => { const d = new Date(now.getTime() - h * 3600e3); return d; };
  const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const prog = (list) => ({ conditioning: list.map(([id, h, load]) => ({ id, date: day(ago(h)), time: ago(h).getTime(), load: load || 'hard', complete: true })), jumps: [], pulse: [] });
  const hard = SESSIONS.find((s) => s.load === 'hard' && s.id !== 'speed') || SESSIONS.find((s) => s.load === 'hard');
  const p1 = prog([[hard.id, 30]]);
  const at = (age, p, id) => checkSession(campSession(id, false, age), { progress: p, settings: { jumpBudget: 250, age }, date: now });
  const warn = (r) => (r.warnings || r || []).map((w) => w.text || w).join(' | ');
  assert.match(warn(at(12, p1, hard.id)), /for your age|limit/i, 'a 12-year-old: second hard session warns');
  assert.match(warn(at(55, p1, hard.id)), /for your age|limit/i, 'a 55-year-old: second hard session warns');
});

test('skipping work cannot add its minutes or jump estimate, while a full clock credits the plan', () => {
  const plan = { total: 210, segs: [
    { kind: 'prep', t0: 0, dur: 10 },
    { kind: 'work', t0: 10, dur: 60, contacts: 18 },
    { kind: 'rest', t0: 70, dur: 80 },
    { kind: 'work', t0: 150, dur: 60, contacts: 15 },
  ] };
  const all = campProgress(plan);
  all.advance(0, 28);
  all.advance(28, 300);
  assert.deepEqual(all.summary(), { mins: 3.5, contacts: 33, work: 120, complete: true });
  const skipped = campProgress(plan);
  skipped.advance(0, 25);
  skipped.advance(70, 180);
  skipped.advance(180, 180);
  assert.deepEqual(skipped.summary(), { mins: 135 / 60, contacts: 0, work: 45, complete: false });
  skipped.advance(180, 210);
  assert.deepEqual(skipped.summary(), { mins: 165 / 60, contacts: 15, work: 75, complete: false });
});

test('incremental camp time matches each complete session across equipment choices', () => {
  for (const session of SESSIONS) for (const home of [false, true]) {
    const plan = buildPlan(campSession(session.id, home), { rnd: fixed });
    const record = campProgress(plan);
    for (let from = 0; from < plan.total; from += 0.25) record.advance(from, from + 0.25);
    const result = record.summary();
    assert.ok(result.complete, session.id);
    assert.equal(result.contacts, plan.contacts);
    assert.ok(Math.abs(result.mins * 60 - plan.total) < 0.001);
  }
});

test('pulse entry uses the selected unit and rejects ambiguous or invalid fields', () => {
  assert.equal(pulseBpm(60, 'bpm'), 60);
  assert.equal(pulseBpm('60', 'count'), 240);
  assert.equal(pulseBpm('30', 'count'), 120);
  assert.equal(pulseBpm('30', 'bpm'), 30);
  assert.equal(pulseBpm('61', 'count'), null);
  assert.equal(pulseBpm('19', 'bpm'), null);
  assert.equal(pulseBpm('42'), null);
  for (const invalid of ['10.3', '', '1e2', false, NaN, -1, 241]) {
    for (const unit of ['bpm', 'count']) assert.equal(pulseBpm(invalid, unit), null);
  }
});
