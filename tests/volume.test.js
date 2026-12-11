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
test('6+ programmes', { todo: 'Programmes: phase 3' }, () => assert.fail());
test('11 conditioning sessions', { todo: 'Conditioning Camp: phase 3' }, () => assert.fail());
test('weekly load and jump-count warnings work', { todo: 'Conditioning Camp: phase 3' }, () => assert.fail());
