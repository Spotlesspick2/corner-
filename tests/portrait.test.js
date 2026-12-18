import test from 'node:test';
import assert from 'node:assert/strict';
import { Person3D, Stage3D } from '../js/engine/render3d.js';
import { createScene, scheduleRep, jointsAt } from '../js/engine/choreo.js';
import { myStyle, ATHLETE_STYLE } from '../data/coaches.js';
import { Vector3 } from '../vendor/three.min.js';

test('Performance clothing keeps custom colours and continuous shoulder and knee profiles', () => {
  const options = { kit: { skin: '#bc7543', top: '#365483', trim: '#fad423' } };
  for (const variant of [{}, { tee: true }, { sleeves: true }, { longPants: true }]) {
    const actor = new Person3D({ ...myStyle(options), ...variant }, { lowPower: true });
    const { lUp, rUp, lThigh, lShortLeg, rShortLeg, chest } = actor.p;
    assert.equal(lUp.geometry, rUp.geometry);
    assert.equal(lShortLeg.geometry, rShortLeg.geometry);
    for (const part of [chest, lUp, lShortLeg]) {
      const { position, color } = part.geometry.attributes;
      assert.equal(position.count, color.count);
      assert.ok(color.array.every(Number.isFinite));
      assert.ok(part.material.vertexColors);
    }
    for (const part of [lUp, lThigh]) {
      part.geometry.computeBoundingBox();
      assert.ok(part.geometry.boundingBox.max.y > 1.1);
    }
    assert.ok(lUp.geometry.boundingBox.min.y < -0.2);
    const colors = chest.geometry.attributes.color;
    const trim = actor.mats.trim.color;
    assert.ok(Array.from({ length: colors.count }, (_, i) => i).some(i =>
      Math.hypot(colors.getX(i) - trim.r, colors.getY(i) - trim.g, colors.getZ(i) - trim.b) < 1e-6));
  }
  const plain = new Person3D(ATHLETE_STYLE, { lowPower: true });
  assert.equal(plain.portraitMap, null);
  assert.equal(plain.eyes, undefined);
});

test('Performance follows the opposing head continuously and mirrors the shirt and head through a turn', () => {
  const actor = new Person3D(myStyle(), { lowPower: true });
  const sc = createScene({ guard: 'high' });
  scheduleRep(sc, [{ step: 0, type: 'hit', punch: '2' }], 1);
  const t = sc.marks.find(m => m.kind === 'hit').t;
  const j = jointsAt(sc.me, t), sample = sc.me.poseAt(t);
  const drive = (look, mirror) => {
    Stage3D.prototype._drive(actor, j, sample.root, {}, sample.pose, mirror, look, t, sample);
    actor.group.updateMatrixWorld(true);
    return [actor.head, actor.p.chest].map(m => new Vector3(0, 0, 1).transformDirection(m.matrixWorld));
  };
  let previous;
  for (let i = -150; i <= 150; i++) {
    const a = i * Math.PI / 180;
    const look = [j.head[0] + 120 * Math.sin(a), 145, j.head[2] - 120 * Math.cos(a)];
    const face = drive(look, false), mirror = drive(look, true);
    if (previous) assert.ok(previous.angleTo(face[0]) < 0.04);
    previous = face[0];
    for (const [k, v] of face.entries()) {
      assert.ok(mirror[k].distanceTo(new Vector3(-v.x, v.y, v.z)) < 1e-5);
    }
  }
});
