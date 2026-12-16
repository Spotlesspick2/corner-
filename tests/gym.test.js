// The Gym: every workout resolves for any gym's kit, the phases and ages, the progression rules, the log and the week.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GYM_EX, WORKOUTS, KIT, KIT_PRESETS, PHASES, GYM_TALK } from '../data/gym.js';
import * as G from '../js/core/gym.js';
import { weekLoad } from '../js/core/camp.js';

const base = { schedule: { club: [1, 3, 5], gym: { 2: 'lower', 4: 'upper', 6: 'speed' }, run: [3], rest: [0], spar: [5] }, fightCamp: { on: false }, jumpBudget: 250 };

test('every exercise reference exists and every swap chain ends', () => {
  for (const [id, e] of Object.entries(GYM_EX)) {
    for (const k of ['swap', 'found']) if (e[k]) assert.ok(GYM_EX[e[k]], `${id}.${k} -> ${e[k]}`);
    for (const req of e.kit) for (const k of req.split('|')) assert.ok(KIT[k], `${id} needs unknown kit ${k}`);
    assert.ok(e.name && e.how && e.cues.length && e.mistakes.length && e.why, `${id} has full coaching text`);
  }
  for (const w of WORKOUTS) for (const b of w.blocks) assert.ok(GYM_EX[b.ex], `${w.id}: ${b.ex}`);
});

test('each workout keeps every block in a big gym and swaps (never drops) in a smaller gym', () => {
  for (const kit of [KIT_PRESETS.big.kit, KIT_PRESETS.small.kit]) for (const w of WORKOUTS) for (const phase of Object.keys(PHASES)) {
    const r = G.buildWorkout(w.id, { settings: { ...base, gymKit: kit, gymPhase: phase } });
    assert.equal(r.blocks.length, w.blocks.length, `${w.id} ${phase} with ${kit.length} kit`);
    for (const b of r.blocks) assert.ok(G.hasKit(GYM_EX[b.ex], kit), `${b.ex} fits the kit`);
  }
  const small = G.buildWorkout('speed', { settings: { ...base, gymKit: KIT_PRESETS.small.kit, gymPhase: 'build' } });
  const ids = small.blocks.map((b) => b.ex);
  assert.ok(ids.includes('rdl') && ids.includes('cableLift') && ids.includes('bikeSprint'), ids.join());
  assert.ok(!ids.includes('trapDeadlift') && !ids.includes('mbScoop') && !ids.includes('sledPush'));
});

test('phases set the main lifts; foundation swaps in the learning versions; younger lifters are held back', () => {
  const f = G.buildWorkout('lower', { settings: { ...base, gymPhase: 'found' } });
  assert.equal(f.blocks[0].ex, 'gobletSquat');
  assert.deepEqual([f.blocks[0].sets, f.blocks[0].lo, f.blocks[0].hi], [3, 10, 12]);
  const m = G.buildWorkout('lower', { settings: { ...base, gymPhase: 'max' } });
  assert.equal(m.blocks[0].ex, 'backSquat');
  assert.deepEqual([m.blocks[0].sets, m.blocks[0].lo, m.blocks[0].hi, m.blocks[0].rir], [4, 3, 5, 2]);
  assert.equal(G.gymPhase({ gymPhase: 'max', age: 15 }).id, 'build');
  assert.equal(G.gymPhase({ gymPhase: 'max', age: 11 }).id, 'found');
  assert.equal(G.gymPhase({ gymPhase: 'max', age: 18 }).id, 'max');
});

test('pairs alternate their sets; the rest go one block at a time', () => {
  const r = G.buildWorkout('lower', { settings: { ...base, gymPhase: 'build' } });
  const order = G.setOrder(r.blocks);
  assert.deepEqual(order.slice(0, 4), [[0, 0], [1, 0], [0, 1], [1, 1]]);
  assert.equal(order.length, r.blocks.reduce((a, b) => a + b.sets, 0));
});

test('double progression: add weight at the top of the range, else one more rep, lighter after a miss', () => {
  const block = { ex: 'backSquat', sets: 3, lo: 5, hi: 8, rir: 2 };
  const prog = (sets) => ({ lifts: { backSquat: [{ date: '2026-12-01', sets }] } });
  assert.equal(G.suggest({ lifts: {} }, block).kg, null);
  const up = G.suggest(prog([{ kg: 80, reps: 8, rir: 2 }, { kg: 80, reps: 8, rir: 2 }, { kg: 80, reps: 8, rir: 1 }]), block);
  assert.equal(up.kg, 82.5); assert.ok(up.up);
  const easy = G.suggest(prog([{ kg: 80, reps: 8, rir: 4 }, { kg: 80, reps: 8, rir: 4 }, { kg: 80, reps: 8, rir: 4 }]), block);
  assert.equal(easy.kg, 85);
  const same = G.suggest(prog([{ kg: 80, reps: 7 }, { kg: 80, reps: 6 }, { kg: 80, reps: 6 }]), block);
  assert.equal(same.kg, 80); assert.equal(same.reps, 7);
  const down = G.suggest(prog([{ kg: 80, reps: 4, rir: 0 }, { kg: 80, reps: 3, rir: 0 }]), block);
  assert.ok(down.kg < 80);
  // explosive work never chases weight
  const plyo = G.suggest({ lifts: { boxJump: [{ date: 'x', sets: [{ kg: 0, reps: 3 }] }] } }, { ex: 'boxJump', sets: 4, lo: 3, hi: 3 });
  assert.equal(plyo.kg, 0); assert.ok(!plyo.up);
});

test('saving a workout logs the history, finds new bests and counts the jumps into the week', () => {
  const p = { lifts: {}, gym: [], conditioning: [], jumps: [] };
  const today = new Date().toISOString().slice(0, 10);
  G.saveWorkout(p, { wid: 'lower', date: today, time: Date.now() - 3 * 86400000, mins: 60, contacts: 22, ex: { backSquat: [{ kg: 80, reps: 5 }, { kg: 80, reps: 5 }] } });
  const r = G.saveWorkout(p, { wid: 'lower', date: today, time: Date.now(), mins: 60, contacts: 22, ex: { backSquat: [{ kg: 85, reps: 5, rir: 1 }], boxJump: [{ kg: 0, reps: 3 }] } });
  assert.equal(p.lifts.backSquat.length, 2);
  assert.equal(r.prs.length, 1);
  assert.equal(r.prs[0].ex, 'backSquat');
  assert.equal(G.bestOf(p, 'backSquat').heavy.kg, 85);
  // the Gym counts its own jumps instead of the assumed weekly number
  const wl = weekLoad(p, base);
  assert.equal(wl.jumps.gym, 44);
  assert.equal(weekLoad({ conditioning: [], jumps: [] }, base).jumps.gym, 140);
  assert.ok(G.editEntry(p, 'backSquat', 0, []));
  assert.equal(p.lifts.backSquat.length, 1);
});

test('your own exercises can be added and logged', () => {
  const p = { lifts: {}, gym: [] };
  const id = G.addMyLift(p, 'Leg press', 'cable');
  assert.equal(G.addMyLift(p, 'leg press'), id);
  assert.equal(G.exDef(id, p).name, 'Leg press');
  G.saveWorkout(p, { wid: 'lower', date: '2026-12-10', time: 1, ex: { [id]: [{ kg: 120, reps: 10 }] } });
  assert.equal(G.suggest(p, { ex: id, sets: 3, lo: 8, hi: 10, rir: 2 }).kg, 122.5);
});

test('warnings: heavy legs the day before sparring, the jump budget', () => {
  const fri = new Date('2026-12-17T10:00:00'); // a Thursday: sparring (day 5) is tomorrow
  const w = G.buildWorkout('lower', { settings: base, date: fri });
  const warn = G.checkGym(w, { progress: { gym: [], conditioning: [], jumps: [] }, settings: base, date: fri });
  assert.ok(warn.some((x) => /Sparring tomorrow/.test(x.text)));
  const light = G.buildWorkout('elastic', { settings: base, date: fri });
  assert.ok(!G.checkGym(light, { progress: { gym: [], conditioning: [], jumps: [] }, settings: base, date: fri }).some((x) => /Sparring tomorrow/.test(x.text)));
  assert.ok(Object.values(GYM_TALK.restMins).every((t) => /^Rest\./.test(t)));
  for (const w0 of WORKOUTS) for (const b of w0.blocks) assert.ok(GYM_TALK.restMins[b.rest] || b.rest <= 45, `${w0.id} ${b.ex} rest ${b.rest} has a call`);
});
