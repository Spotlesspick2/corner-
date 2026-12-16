// Today and fight camp: the session for each kind of day, the blocks, deloads, fight week, and conditioning.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/core/today.js';
import { campWeek } from '../js/core/camp.js';
import { SESSIONS } from '../data/conditioning.js';
import { BLOCKS, BLOCK_ORDER } from '../data/today.js';

const SCH = { club: [1, 3, 5], gym: { 2: 'lower', 4: 'upper', 6: 'speed' }, run: [3], rest: [0], spar: [5] };
const at = (y, m, d) => new Date(y, m - 1, d, 12);

test('every session starts with a warm-up and ends with a cool-down or mobility', () => {
  for (const kind of ['club', 'spar', 'gym', 'rest', 'free']) for (const camp of [null, { week: 2, block: 'learn' }, { week: 4, block: 'learn', deload: true }, { week: 10, block: 'sharpen' }, { week: 12, block: 'fight', daysToFight: 3 }]) {
    const s = T.dayShape({ kind, gym: 'speed', camp, day: 6 });
    assert.equal(s.parts[0].kind, 'warm', `${kind} ${camp && camp.block}`);
    const last = s.parts[s.parts.length - 1];
    assert.ok(last.kind === 'cool' || (last.kind === 'camp' && last.session === 'recovery'), `${kind} ends with ${last.kind}`);
  }
});

test('the week from the spec: club nights technical, gym days 15 minutes of pads or defence, Sunday light', () => {
  const club = T.dayShape({ kind: 'club' });
  assert.ok(club.parts.some((p) => p.kind === 'tech') && !club.parts.some((p) => ['pads', 'def', 'rounds'].includes(p.kind)));
  const gym = T.dayShape({ kind: 'gym', day: 2 }), gym2 = T.dayShape({ kind: 'gym', day: 3 });
  assert.ok(gym.parts.some((p) => p.kind === 'pads') && gym2.parts.some((p) => p.kind === 'def'), 'pads and defence take turns');
  const sun = T.dayShape({ kind: 'rest' });
  assert.deepEqual(sun.parts.map((p) => p.kind), ['warm', 'rounds', 'feet', 'camp']);
  assert.ok(sun.parts[1].light);
  const spar = T.dayShape({ kind: 'spar' });
  assert.ok(spar.parts.some((p) => p.kind === 'calm'), 'pre-spar breathing on sparring nights');
  assert.equal(T.today({ settings: { schedule: SCH }, date: at(2026, 12, 14) }).kind, 'club');
  assert.equal(T.today({ settings: { schedule: SCH }, date: at(2026, 12, 18) }).kind, 'spar');
  assert.equal(T.today({ settings: { schedule: SCH }, date: at(2026, 12, 20) }).kind, 'rest');
});

test('fight camp: 12 weeks in blocks, deloads cut a third, bag HIIT on Saturdays in sharpen, nothing hard at the end', () => {
  assert.equal(BLOCK_ORDER.length, 12);
  const fight = '2027-03-13', start = T.campStartFor(fight);
  assert.equal(T.fightDateOf(start), fight);
  const st = { fightCamp: { on: true, start } };
  const wk = (n) => campWeek(st, new Date(new Date(start + 'T12:00:00').getTime() + (n - 1) * 7 * 864e5));
  assert.deepEqual([1, 4, 5, 8, 9, 11, 12].map((n) => wk(n).block), ['learn', 'learn', 'build', 'build', 'sharpen', 'sharpen', 'fight']);
  assert.ok(wk(4).deload && wk(8).deload && !wk(5).deload);
  assert.equal(campWeek(st, new Date(fight + 'T12:00:00')).daysToFight, 0);
  const norm = T.dayShape({ kind: 'free' }), del = T.dayShape({ kind: 'free', camp: { week: 4, block: 'learn', deload: true } });
  const rounds = (s, k) => s.parts.find((p) => p.kind === k).rounds;
  assert.equal(rounds(norm, 'pads'), 3); assert.equal(rounds(del, 'pads'), 2); assert.equal(rounds(del, 'def'), 1);
  const sat = T.dayShape({ kind: 'gym', gym: 'speed', day: 6, camp: { week: 10, block: 'sharpen' } });
  assert.ok(sat.parts.some((p) => p.kind === 'camp' && p.session === 'special'), 'bag HIIT replaces bike sprints');
  const end = T.dayShape({ kind: 'free', camp: { week: 12, block: 'fight', daysToFight: 4 } });
  assert.ok(end.last5 && !end.parts.some((p) => ['pads', 'def', 'rounds', 'camp'].includes(p.kind)));
  for (const b of Object.values(BLOCKS)) for (const id of b.cond) assert.ok(SESSIONS.find((s) => s.id === id), id);
});

test('conditioning for today: none on gym or club nights, the block’s choice on a free day, recovery in the last days', () => {
  const sug = SESSIONS.map((s) => ({ s, score: 0 }));
  assert.equal(T.conditioningFor({ kind: 'gym', suggestions: sug }).id, null);
  assert.equal(T.conditioningFor({ kind: 'club', suggestions: sug }).id, null);
  assert.equal(T.conditioningFor({ kind: 'club', run: true, suggestions: sug }).id, 'fartlek');
  assert.equal(T.conditioningFor({ kind: 'free', camp: { block: 'build' }, suggestions: sug }).id, 'power');
  assert.equal(T.conditioningFor({ kind: 'free', camp: { block: 'build' }, suggestions: sug.map((x) => (x.s.id === 'power' ? { ...x, score: 3 } : x)) }).id, 'special');
  assert.equal(T.conditioningFor({ kind: 'free', camp: { block: 'fight', daysToFight: 2 }, suggestions: sug }).id, 'recovery');
});
