// Content volume targets. Targets for modules built in later phases are marked TODO until that phase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { counts, lessons } from '../js/content/library.js';
import { FOOTWORK } from '../data/footwork.js';

const c = counts();
test(`250+ pad drills in the library (now ${c.pads})`, () => assert.ok(c.pads >= 250));
test(`60+ counter-punching drills (now ${c.counter})`, () => assert.ok(c.counter >= 60));
const def = lessons().filter((l) => l.units.includes('vs-every')).length;
test(`40+ defence drills (now ${def})`, () => assert.ok(def >= 40));
test(`40+ footwork drills (now ${FOOTWORK.length})`, () => assert.ok(FOOTWORK.length >= 40));
test('6+ programmes', async () => {
  const { PROGRAMMES } = await import('../data/programmes.js');
  assert.ok(PROGRAMMES.length >= 6, String(PROGRAMMES.length));
});
test('11 conditioning sessions', async () => {
  const { SESSIONS } = await import('../data/conditioning.js');
  assert.ok(SESSIONS.length >= 11, String(SESSIONS.length));
});
test('weekly load and jump-count warnings work', async () => {
  const { SESSIONS } = await import('../data/conditioning.js');
  const { checkSession, campSession, buildPlanContacts } = await import('../js/core/camp.js');
  const s = campSession('gpp', false, 18), date = new Date(2026, 5, 10, 18);
  const settings = { schedule: { club: [], spar: [] }, gymJumps: 200, gymJumpsSet: true, jumpBudget: 250, fightCamp: { on: false } };
  const r = checkSession(s, { progress: { conditioning: [], jumps: [], pulse: [] }, settings, date, contacts: buildPlanContacts(s) });
  assert.ok(SESSIONS.find((x) => x.id === 'gpp'));
  assert.ok(r.some((w) => /jump/i.test(w.text)), JSON.stringify(r));
});
