import test from 'node:test';
import assert from 'node:assert/strict';
import { createScene, jointsAt, mirrorPose, scheduleRep } from '../js/engine/choreo.js';
import { BONES, localJoints } from '../js/engine/rig.js';
import { Person3D } from '../js/engine/render3d.js';
import { myStyle } from '../data/coaches.js';
import { Vector3 } from '../vendor/three.min.js';

function footwork(move, guard = 'high', switched = false) {
  const sc = createScene({ guard, myRoot: { x: 28, z: -45, rot: 1.04 } });
  if (switched) {
    sc.me.base = mirrorPose(sc.me.base);
    sc.switched = true;
  }
  scheduleRep(sc, [{ type: 'move', actor: 'me', move, step: 0 }], 1, { reaction: 0.6, keepSwitched: true });
  const { t0, dur } = sc.me.roots[1];
  return { track: sc.me, time: u => t0 + u * dur };
}

test('lead ball stays planted while the rear boot swings around it in either stance', () => {
  for (const guard of ['high', 'philly', 'peekaboo', 'long', 'cuban']) {
    for (const switched of [false, true]) {
      const [lead, rear] = switched ? ['r', 'l'] : ['l', 'r'];
      for (const move of ['pivot left', 'pivot right', 'check pivot', 'pivot 90', 'pivot 90 right']) {
        const { track, time } = footwork(move, guard, switched);
        let pivot, radius;
        for (let i = 0; i <= 100; i++) {
          const j = jointsAt(track, time(i / 100));
          const ankle = j[lead + 'Ank'], toe = j[lead + 'Toe'], other = j[rear + 'Ank'];
          const ball = [0, 2].map(k => ankle[k] + (toe[k] - ankle[k]) * BONES.ballFraction);
          pivot ??= ball;
          assert.ok(Math.hypot(ball[0] - pivot[0], ball[1] - pivot[1]) < 0.01, guard + ' ' + move);
          const r = Math.hypot(other[0] - pivot[0], other[2] - pivot[1]);
          radius ??= r;
          assert.ok(Math.abs(r - radius) < 0.25, guard + ' ' + move + ' radius ' + r);
          assert.equal(toe[1], 0.5);
          if (i === 50) {
            assert.ok(j[lead + 'Heel'][1] > 1.5);
            assert.ok(j[rear + 'Toe'][1] > 3);
          }
        }
      }
    }
  }
});

test('travelling steps lift the correct shoe first and settle without a vertical snap', () => {
  for (const [move, first] of [['step in', 'l'], ['step back', 'r'], ['step left', 'l'], ['step right', 'r']]) {
    const { track, time } = footwork(move);
    const next = first === 'l' ? 'r' : 'l';
    for (const [u, moving, planted] of [[0.31, first, next], [0.68, next, first]]) {
      const j = jointsAt(track, time(u));
      assert.equal(j[planted + 'Toe'][1], 0.5);
      assert.ok(j[moving + 'Toe'][1] > 3);
      assert.equal(j[moving + 'Heel'][1], j[moving + 'Toe'][1]);
    }
    for (const [side, start, end] of [[first, 0, 0.62], [next, 0.36, 1]]) {
      for (const u of [start + 0.001, end - 0.001]) {
        assert.ok(jointsAt(track, time(u))[side + 'Toe'][1] < 0.501);
      }
    }
    const sample = track.poseAt(time(0.31)).pose;
    const mirrored = localJoints(mirrorPose(sample), 0.8);
    assert.ok(mirrored[next + 'Toe'][1] > 2.4);
    assert.equal(mirrored[first + 'Toe'][1], 0.4);
  }
});

test('Performance sole clears the floor on a step and rolls onto its front during a pivot', () => {
  const actor = new Person3D(myStyle(), { lowPower: true });
  const point = new Vector3();
  for (const move of ['step in', 'pivot 90']) {
    const { track, time } = footwork(move);
    const t = time(move === 'step in' ? 0.31 : 0.5);
    const j = jointsAt(track, t), sample = track.poseAt(t);
    actor.update(j, sample.root, {}, sample.pose, t, sample);
    const boot = actor.p.lShoe;
    assert.equal(boot.geometry, actor.p.rShoe.geometry);
    assert.ok(boot.geometry.index.count / 3 < 500);
    boot.updateMatrixWorld(true);
    const pos = boot.geometry.getAttribute('position');
    let min = Infinity;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(boot.matrixWorld);
      min = Math.min(min, point.y);
    }
    assert.ok(Math.abs(min - (j.lToe[1] - 0.5)) < 0.01);
    if (move === 'pivot 90') assert.ok(boot.localToWorld(point.set(0, 0, -12.8)).y > 1);
  }
});
