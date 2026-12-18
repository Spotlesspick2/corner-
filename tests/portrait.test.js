import test from 'node:test';
import assert from 'node:assert/strict';
import { Person3D, Stage3D } from '../js/engine/render3d.js';
import { createScene, scheduleRep, jointsAt } from '../js/engine/choreo.js';
import { myStyle, COACHES, ATHLETE_STYLE } from '../data/coaches.js';
import { Vector3 } from '../vendor/three.min.js';

test('Performance clothing keeps custom colours and continuous shoulder and knee profiles', () => {
  const options = { kit: { skin: '#bc7543', top: '#365483', trim: '#fad423' } };
  for (const variant of [{}, { tee: true }, { sleeves: true }, { longPants: true }]) {
    const actor = new Person3D({ ...myStyle(options), ...variant }, { lowPower: true });
    const { lUp, rUp, lThigh, lShortLeg, rShortLeg, chest } = actor.p;
    assert.equal(lUp.geometry, rUp.geometry);
    if (variant.longPants) {
      assert.equal(lShortLeg, null);
      assert.equal(rShortLeg, null);
      assert.equal(lThigh.material, actor.mats.shorts);
    } else assert.equal(lShortLeg.geometry, rShortLeg.geometry);
    for (const part of [chest, lUp, actor.p.waistband, lShortLeg].filter(Boolean)) {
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

test('lightweight shirt trim, hems and tracksuits stay inside the shared kit geometry', () => {
  const options = { lowPower: true };
  const coach = new Person3D({ ...COACHES.eli.style, mitts: false }, options);
  const player = new Person3D(myStyle(), options);
  const bare = new Person3D({ ...myStyle(), bare: true }, options);
  assert.equal(coach.p.lFore.material, coach.mats.skin);
  assert.equal(coach.p.lThigh.geometry, coach.p.rThigh.geometry);
  assert.notEqual(coach.p.lShin.geometry, player.p.lShin.geometry);
  assert.equal(player.p.chest.geometry.index.count - bare.p.chest.geometry.index.count, 24);
  assert.equal(coach.p.chest.material, coach.p.waistband.material);
  assert.equal(coach.p.chest.material.map, null);
  assert.equal(coach.p.stripeL, undefined);
  for (const actor of [coach, player, bare]) {
    for (const part of Object.values(actor.p)) {
      if (!part) continue;
      const g = part.geometry, rows = g.attributes.position.count;
      for (const a of Object.values(g.attributes)) {
        assert.equal(a.count, rows);
        assert.ok(a.array.every(Number.isFinite));
      }
      if (g.index) assert.ok(g.index.array.every(x => x < rows));
    }
  }
});

test('the rear view only skips features hidden behind an opaque Performance head', () => {
  const actor = new Person3D(myStyle(), { lowPower: true });
  const sc = createScene({ guard: 'high' });
  scheduleRep(sc, [{ type: 'hit', punch: '2', step: 0 }], 1);
  const t = sc.marks[0].t, frame = sc.me.poseAt(t);
  for (const mirror of [false, true]) {
    Stage3D.prototype._drive(actor, jointsAt(sc.me, t), frame.root, {}, frame.pose, mirror, null, t, frame);
    const camera = (x, z) => new Vector3(x, 0, z).applyQuaternion(actor.head.quaternion).add(actor.head.position);
    const rear = camera(0, -210);
    actor.setOpacity(1);
    actor.faceCamera(rear);
    assert.ok(actor.eyes.every(e => !e.group.visible));
    assert.equal(actor.mouth.visible, false);
    assert.ok(actor.p.chest.renderOrder < 0);
    for (const pos of [camera(-210, 0), camera(210, 0), camera(0, 210)]) {
      actor.faceCamera(pos);
      assert.ok(actor.eyes.every(e => e.group.visible) && actor.mouth.visible);
    }
    actor.faceCamera(camera(100, -100));
    assert.equal(actor.eyes.find(e => e.side === 1).group.visible, true);
    assert.equal(actor.eyes.find(e => e.side === -1).group.visible, false);
    actor.setOpacity(0.4);
    actor.faceCamera(rear);
    assert.ok(actor.eyes.every(e => e.group.visible) && actor.mouth.visible);
    assert.equal(actor.p.chest.renderOrder, 0);
  }
  const plain = new Person3D(ATHLETE_STYLE, { lowPower: true });
  plain.faceCamera(new Vector3(0, 0, -210));
  assert.equal(plain.eyes, undefined);
});

test('Performance speech rounds and spreads the lips, closes over breaths and resets independently', () => {
  const a = new Person3D(myStyle(), { lowPower: true });
  const b = new Person3D(myStyle(), { lowPower: true });
  const sc = createScene({ guard: 'high' });
  const t = 1.9, frame = sc.me.poseAt(t), j = jointsAt(sc.me, t);
  const show = (actor, shape, dt = 1) => {
    actor.setMouthShape(shape, dt);
    actor.update(j, frame.root, frame.fx, frame.pose, t, frame);
    return actor.mouth.scale.clone();
  };
  const idle = show(b, {});
  const onset = show(a, { jaw: 0.85 }, 1 / 60);
  const speaking = show(a, { jaw: 0.85 });
  assert.ok(onset.y > idle.y && onset.y < speaking.y);
  const round = show(a, { jaw: 0.6, round: 1 });
  const spread = show(a, { jaw: 0.6, spread: 1 });
  assert.ok(round.x < idle.x && spread.x > idle.x);
  assert.ok(show(a, { jaw: 0.6, tuck: 1 }).y < spread.y);
  assert.ok(show(a, { jaw: 0.85, seal: 1 }).y < idle.y);
  assert.ok(idle.equals(b.mouth.scale));
  assert.ok(idle.distanceTo(show(a, {})) < 1e-6);
  new Person3D(ATHLETE_STYLE, { lowPower: true }).setMouthShape({ jaw: 1 });
});

test('Performance eyes and lips share coloured surfaces and retain opacity through a cue', () => {
  const coach = new Person3D({ ...COACHES.eli.style, mitts: false }, { lowPower: true });
  const player = new Person3D(myStyle(), { lowPower: true });
  const sc = createScene({ guard: 'high' });
  const frame = sc.me.poseAt(1), j = jointsAt(sc.me, 1);
  const speak = (jaw, seal = 0) => {
    coach.setMouthShape({ jaw, seal }, 1);
    coach.update(j, frame.root, {}, frame.pose, 1, frame);
    assert.equal(coach.mouth.material.opacity, 0.4);
    return coach.mouth.geometry;
  };
  coach.setOpacity(0.4);
  const closed = speak(0), part = speak(0.45), wide = speak(0.9);
  assert.equal(closed, player.mouth.geometry);
  assert.equal(speak(1, 1), closed);
  assert.equal(speak(0.9), wide);
  const brightest = g => Math.max(...g.attributes.color.array);
  assert.ok(brightest(closed) < brightest(part) && brightest(part) < brightest(wide));
  const { sclera, iris } = coach.eyes[0];
  assert.equal(iris.geometry, player.eyes[1].iris.geometry);
  assert.equal(sclera.geometry, player.eyes[1].sclera.geometry);
  assert.equal(iris.rotation.y, sclera.rotation.y);
  assert.equal(player.mouth.material.opacity, 1);
  for (const g of [closed, part, wide, iris.geometry, sclera.geometry]) {
    const { position, color, normal } = g.attributes;
    assert.equal(position.count, color.count);
    assert.ok(position.array.every(Number.isFinite) && color.array.every(Number.isFinite));
    assert.ok(g.index.array.every(i => i < position.count));
    for (let i = 0; i < normal.count; i++) {
      const n = new Vector3().fromBufferAttribute(normal, i);
      assert.ok(n.z > 0 && Math.abs(n.length() - 1) < 1e-5);
    }
  }
  coach.setOpacity(1);
  assert.equal(coach.mouth.material.opacity, 1);
});
