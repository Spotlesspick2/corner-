// Content volume targets. Targets for modules built in later phases are marked TODO until that phase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { counts } from '../js/content/library.js';

const c = counts();
test(`250+ pad drills in the library (now ${c.pads})`, () => assert.ok(c.pads >= 250));
test(`60+ counter-punching drills (now ${c.counter})`, () => assert.ok(c.counter >= 60));
test('40+ defence drills', { todo: 'Defence Lab: phase 2' }, () => assert.fail());
test('40+ footwork drills', { todo: 'Footwork: phase 2' }, () => assert.fail());
test('6+ programmes', { todo: 'Programmes: phase 3' }, () => assert.fail());
test('11 conditioning sessions', { todo: 'Conditioning Camp: phase 3' }, () => assert.fail());
test('6 sparring bots', { todo: 'Sparring Bots: phase 4' }, () => assert.fail());
test('no two sparring rounds are identical', { todo: 'Sparring Bots: phase 4' }, () => assert.fail());
test('ring positions stay inside the ring (sparring sim)', { todo: 'Sparring Bots: phase 4' }, () => assert.fail());
test('weekly load and jump-count warnings work', { todo: 'Conditioning Camp: phase 3' }, () => assert.fail());
