import test from 'node:test';
import assert from 'node:assert/strict';
import { createScene, jointsAt, scheduleRep } from '../js/engine/choreo.js';
import { boneFrames, GLOVE_MODELS } from '../js/engine/human.js';
import { Person3D, Stage3D } from '../js/engine/render3d.js';
import { myStyle } from '../data/coaches.js';
import { Vector3 } from '../vendor/three.min.js';

test('Performance shares one shaped pair with the selected kit dimensions', () => {
  for (const [gloveModel, kit] of Object.entries(GLOVE_MODELS)) {
    const actor = new Person3D(myStyle({ gloveModel }), { lowPower: true });
    const left = actor.hands.l.group, right = actor.hands.r.group;
    assert.equal(left.children.length, 1);
    assert.equal(right.children.length, 1);
    const g = left.children[0].geometry;
    assert.equal(g, right.children[0].geometry);
    assert.ok(g.index.count / 3 < 510);
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.min.y - kit.cuffEnd) < 1e-5);
    assert.ok(Math.abs(g.boundingBox.max.y - kit.fy - kit.fist[1]) < 1e-5);
    assert.ok(g.boundingBox.max.x > kit.fist[0] + 1);
    assert.equal(g.attributes.color.count, g.attributes.position.count);
  }
});

test('Performance glove back, knuckles and thumb track the detailed rig through contact and recovery', () => {
  const actor = new Person3D(myStyle(), { lowPower: true });
  for (const guard of ['high', 'philly', 'long']) for (const punch of ['1', '2', '3', '4', '5', '6']) {
    const { me } = setup(guard, punch);
    const a = me.actions.find(a => a.tag === 'punch');
    for (let i = 0; i <= 16; i++) {
      const t = a.t0 + (a.t1 - a.t0) * i / 16;
      const sample = me.poseAt(t), j = jointsAt(me, t), frames = boneFrames(j, sample.pose);
      for (const mirror of [false, true]) {
        Stage3D.prototype._drive(actor, j, sample.root, {}, sample.pose, mirror, null, t, sample);
        actor.group.updateMatrixWorld(true);
        for (const side of ['l', 'r']) {
          const hand = actor.hands[side].group.children[0], frame = frames[side + 'Hand'];
          for (const [axis, target] of [['x', frame.X], ['y', frame.Y], ['z', frame.Z]]) {
            const direction = new Vector3();
            direction[axis] = 1;
            direction.transformDirection(hand.matrixWorld);
            const expected = new Vector3(...target);
            if (mirror) expected.x *= -1;
            if (side === 'r' && axis === 'x') expected.negate();
            assert.ok(direction.distanceTo(expected) < 1e-6, guard + ' ' + punch + ' ' + axis);
          }
        }
      }
    }
  }
});

function setup(guard, punch) {
  const sc = createScene({ guard, myRoot: { x: 31, z: -50, rot: 0.84 } });
  scheduleRep(sc, [{ type: 'hit', punch, step: 0 }], 1);
  return sc;
}
