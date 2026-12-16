// My boxer: your name and colours change only your own boxer, and never your face.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ME_STYLE, KIT_PARTS, myStyle, myName, cleanName, NAME_MAX, COACHES, PARTNER } from '../data/coaches.js';

test('my boxer: defaults, any colour, bad values ignored, same face whatever the colours', () => {
  const d = myStyle({ gloveColor: '#1f4fbf', gloveModel: 'pro' });
  for (const [k] of KIT_PARTS) assert.equal(d[k], ME_STYLE[k], k);
  assert.equal(d.gloves, '#1f4fbf');
  const kit = { top: '#FF00AA', trim: '#00ff00', shorts: '#123456', shoes: '#abcdef', skin: '#8d5524', hair: '#ffffff' };
  const c = myStyle({ gloveColor: '#00ffff', gloveModel: 'bag', kit });
  for (const [k] of KIT_PARTS) assert.equal(c[k], kit[k].toLowerCase(), k);
  assert.equal(c.gloves, '#00ffff');
  assert.equal(c.gloveModel, 'bag');
  assert.equal(c.seed, d.seed, 'the face seed does not follow the colours');
  const bad = myStyle({ gloveColor: 'red', kit: { top: 'url(x)', shorts: '#12', skin: null, headgear: '#000000' } });
  assert.equal(bad.top, ME_STYLE.top);
  assert.equal(bad.shorts, ME_STYLE.shorts);
  assert.equal(bad.skin, ME_STYLE.skin);
  assert.equal(bad.gloves, ME_STYLE.gloves);
  assert.equal(bad.headgear, undefined, 'only the listed parts can change');
  // nobody else changes
  for (const co of Object.values(COACHES)) assert.equal(co.style.seed, undefined);
  assert.equal(PARTNER.style.seed, undefined);
});

test('my boxer: name on the scorecards', () => {
  assert.equal(myName({}), 'You');
  assert.equal(myName({ profile: { name: '   ' } }), 'You');
  assert.equal(myName({ profile: { name: '  Kai  ' } }), 'Kai');
  assert.equal(cleanName('<b>Jo</b>\u0007 Smith'), 'bJo/b Smith');
  assert.equal(cleanName('A'.repeat(40)).length, NAME_MAX);
  assert.equal(cleanName('Two   spaces'), 'Two spaces');
});
