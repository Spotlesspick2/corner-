// Lip sync: mouth shapes from the recorded clips' timings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseVisemes, shapeAt } from '../js/core/visemes.js';

test('lips close for p/b/m, open for "ah", round for "oo"', () => {
  const segs = parseVisemes('_5P8A9U9_5'); // pause, p, ah, oo, pause (10 ms units)
  const mid = (i) => (segs[i].a + segs[i].b) / 2;
  const p = shapeAt(segs, mid(1), 0.8), a = shapeAt(segs, mid(2), 0.8), u = shapeAt(segs, mid(3), 0.8);
  assert.ok(p.seal > 0.6 && p.jaw < 0.25, JSON.stringify(p));
  assert.ok(a.jaw > 0.5, JSON.stringify(a));
  assert.ok(u.round > 0.5 && u.round > a.round, JSON.stringify(u));
});

test('every coach clip carries mouth shapes that cover its length', () => {
  for (const who of ['eli', 'askar', 'ramon', 'mack', 'ilyas']) {
    const idx = JSON.parse(readFileSync(new URL(`../assets/voice/${who}/index.json`, import.meta.url)));
    const ents = Object.values(idx).filter((e) => Array.isArray(e));
    const withVis = ents.filter((e) => typeof e[2] === 'string' && e[2].length);
    assert.ok(withVis.length / ents.length > 0.98, `${who}: ${withVis.length}/${ents.length}`);
    for (const e of withVis.slice(0, 50)) {
      const segs = parseVisemes(e[2]);
      const end = segs[segs.length - 1].b * 1000;
      assert.ok(Math.abs(end - e[0]) < 80, `${who}: clip ${e[0]} ms, shapes end ${end.toFixed(0)} ms`);
    }
  }
});
