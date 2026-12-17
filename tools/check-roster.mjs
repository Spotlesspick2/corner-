// Optional offline audit for the more expensive character builds. Run from
// any directory with Node. No browser, camera or network is needed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COACHES, PARTNER, myStyle } from '../data/coaches.js';
import { bootClearance } from './boot-clearance.mjs';
import { DEFAULT_POSE, localJoints } from '../js/engine/rig.js';
import { BOTS } from '../data/bots.js';
import { BONE_LIST, buildHumanData, dropBuilt } from '../js/engine/human.js';
import { parseBase } from '../js/engine/mhbase.js';

const source = new URL('../assets/mh/human.b64.txt', import.meta.url);
parseBase(Buffer.from(readFileSync(source, 'utf8'), 'base64'));
const roster = [
  ['player', myStyle()],
  [PARTNER.id, PARTNER.style],
  ...Object.values(COACHES).map(c => [c.id, c.style]),
  ...Object.values(BOTS).map(b => [b.id, b.look]),
];

for (const [id, style] of roster) {
  const data = buildHumanData(style);
  assert.ok(data.mh, id);
  assert.ok(!style.headgear || data.headgearSk, id + ' missing headgear');
  assert.ok(!style.top || data.top, id + ' missing shirt');
  const { head } = data;
  assert.equal(head.expression.length, 2 * head.pos.length / 3);
  // Both lids and brow must have travel on both sides, including under headgear.
  const active = [0, 0];
  for (let i = 0; i < head.expression.length / 2; i++) {
    const side = head.pos[i * 3] < 0 ? 0 : 1;
    const lid = head.expression[2 * i];
    if (lid < 0) active[side] |= 1;
    if (lid > 0) active[side] |= 2;
    if (head.expression[2 * i + 1] > 0) active[side] |= 4;
  }
  assert.deepEqual(active, [7, 7], id);
  let triangles = 0;
  for (const [part, mesh] of Object.entries(data)) {
    if (!mesh?.idx) continue;
    const key = id + '/' + part;
    const count = mesh.pos.length / 3;
    assert.ok(mesh.idx.length && mesh.idx.length % 3 === 0 && mesh.idx.every(i => i >= 0 && i < count), key);
    triangles += mesh.idx.length / 3;
    for (const field of ['pos', 'nrm', 'col', 'sw', 'band', 'jaw']) {
      if (mesh[field]) assert.ok(mesh[field].every(Number.isFinite), key + ' ' + field);
    }
    if (!mesh.sw) continue;
    assert.equal(mesh.sw.length, count * 4, key);
    assert.equal(mesh.si.length, mesh.sw.length, key);
    assert.ok(mesh.si.every(i => i >= 0 && i < BONE_LIST.length), key);
    const w = mesh.sw;
    for (let i = 0; i < w.length; i += 4) {
      const sum = w[i] + w[i + 1] + w[i + 2] + w[i + 3];
      if (Math.abs(sum - 1) > 0.0001) assert.fail(key + ' invalid skin weights at vertex ' + i / 4);
    }
  }
  const ground = bootClearance(data, localJoints(DEFAULT_POSE));
  for (const side of ['l', 'r']) {
    assert.ok(Math.abs(ground[side]) < 0.1, id + ' sole height ' + ground[side]);
  }
  console.log(id, triangles, 'triangles before gloves and shadows');
  dropBuilt();
}
console.log(roster.length, 'character builds passed');
