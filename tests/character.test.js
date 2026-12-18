import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bootClearance } from '../tools/boot-clearance.mjs';
import { createScene, scheduleRep, jointsAt } from '../js/engine/choreo.js';
import { Track } from '../js/engine/track.js';
import { COACHES, myStyle } from '../data/coaches.js';
import { parseBase } from '../js/engine/mhbase.js';
import { boneFrames, buildHumanData, expressionSeed, faceMotion, gloveData, mittData, toGeometry } from '../js/engine/human.js';

test('expressions replay by scene time, eyes stay open at contact and effort recovers', () => {
  const t = 2.92;
  const idle = faceMotion(t, 0);
  assert.equal(idle.blink, 1);
  assert.equal(faceMotion(t + 0.14, 0).blink, 0);
  const attack = [{ tag: 'punch', t0: t - 0.13, rise: 0.13 }];
  const contact = faceMotion(t, 0, attack);
  assert.equal(contact.blink, 0);
  assert.equal(contact.gaze, 0);
  assert.ok(contact.focus > idle.focus && contact.exhale > idle.exhale);
  assert.deepEqual(faceMotion(t + 0.2, 0, attack), faceMotion(t + 0.2, 0));
  assert.deepEqual(faceMotion(t, 0), idle);
  assert.deepEqual(faceMotion(t, 0, [{ ...attack[0], tag: 'attack' }]), contact);
  assert.notEqual(expressionSeed({ seed: 'one' }), expressionSeed({ seed: 'two' }));
  for (const seed of [0, 0.5, 0.99]) {
    for (let i = -100; i < 1300; i++) {
      const f = faceMotion(i / 100, seed, attack);
      assert.ok(f.blink >= 0 && f.blink <= 1 && f.exhale >= 0 && f.exhale < 0.21);
    }
  }
});

test('the exhale follows the falling shoulders and stays outside the skeleton pose', () => {
  const base = { hip: [0, 95, 0], head: [0, 161, 0], yaw: 0 };
  const root = { x: 0, z: 0, rot: 0 };
  const track = new Track(base, root, { bounce: 0 });
  const t = (Math.PI - 0.9) / (2 * Math.PI * 0.26);
  const out = track.poseAt(t);
  assert.ok(track.poseAt(t - 0.1).pose.lSh > track.poseAt(t + 0.1).pose.lSh);
  assert.equal(out.exhalation, 1);
  assert.equal('exhalation' in out.pose, false);
  const still = new Track(base, root, { sway: 0 }).poseAt(t);
  assert.equal(still.exhalation, 0);
  const face = f => faceMotion(t, 0, f.active, f.exhalation);
  assert.ok(face(out).exhale > face(still).exhale);
});

function checkMesh(mesh) {
  const count = mesh.pos.length / 3;
  assert.ok(count > 0 && mesh.idx.length > 0);
  for (const key of ['pos', 'nrm', 'col']) {
    assert.equal(mesh[key].length, count * 3);
    assert.ok(mesh[key].every(Number.isFinite), key);
  }
  assert.equal(mesh.idx.length % 3, 0);
  assert.ok(mesh.idx.every(i => i >= 0 && i < count));
  if (mesh.sw) {
    assert.equal(mesh.sw.length, count * 4);
    assert.ok(mesh.sw.every(Number.isFinite));
  }
  return mesh.idx.length / 3;
}

const asset = new URL('../assets/mh/human.b64.txt', import.meta.url);
parseBase(Buffer.from(readFileSync(asset, 'utf8'), 'base64'));

test('offline boxer has valid bind geometry and signed, localised eyelid weights', () => {
  const data = buildHumanData(myStyle());
  assert.ok(data.mh);
  for (const part of ['head', 'body', 'top', 'shorts', 'boots']) checkMesh(data[part]);
  assert.ok(data.shorts.waist > 90 && data.shorts.waist < 120);
  const g = toGeometry(data.head, true);
  const mask = g.getAttribute('expression');
  assert.equal(mask.count, g.getAttribute('position').count);
  assert.equal(mask.itemSize, 2);
  assert.ok(mask.normalized && mask.array instanceof Int8Array);
  const { J, roll } = data.bind;
  const head = boneFrames(J, { lRoll: roll, rRoll: roll }).head;
  const eye = head.o.map((v, i) => v + head.Y[i] * data.eye.y + head.Z[i] * data.eye.z);
  const signs = new Set();
  for (let i = 0; i < mask.count; i++) {
    const travel = mask.getX(i);
    if (!travel) continue;
    signs.add(Math.sign(travel));
    const y = data.head.pos[3 * i + 1];
    assert.ok(Math.abs(y - eye[1]) < 1.8 && Math.abs(travel) < 0.65);
    assert.ok(data.head.pos[3 * i + 2] >= eye[2] - 0.01);
  }
  assert.equal(signs.size, 2);
  g.dispose();
});

test('the default glove and both parts of the focus mitt fit the detailed geometry budget', () => {
  const color = '#28447f';
  const glove = gloveData(color, 'l');
  const mitt = mittData(color);
  const g = checkMesh(glove), m = checkMesh(mitt.body) + checkMesh(mitt.face);
  assert.ok(g < 80000, `glove uses ${g} triangles`);
  assert.ok(m < 48000, `mitt uses ${m} triangles`);
});

test('the lace-up glove keeps cuff relief within its pre-shading triangle budget', () => {
  const glove = gloveData('#1f4fbf', 'l', 'pro');
  assert.ok(checkMesh(glove) <= 48622);
});

test('all finished gloves keep smooth unit normals and mirrored striking surfaces', () => {
  for (const model of ['pro', 'comp', 'pillow', 'slim']) {
    const left = gloveData('#1f4fbf', 'l', model);
    const right = gloveData('#1f4fbf', 'r', model);
    // Painted lettering changes refinement away from the striking face.
    // Compare the actual envelope, independent of triangle order.
    const bounds = (g, sign) => {
      assert.ok(checkMesh(g) < 52000);
      const out = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < g.pos.length; i += 3) {
        const len = Math.hypot(g.nrm[i], g.nrm[i + 1], g.nrm[i + 2]);
        assert.ok(Math.abs(len - 1) < 1e-5);
        out[0] = Math.max(out[0], g.pos[i + 1]);
        out[1] = Math.max(out[1], sign * g.pos[i]);
        out[2] = Math.max(out[2], -sign * g.pos[i]);
      }
      return out;
    };
    const a = bounds(left, 1), b = bounds(right, -1);
    assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 0.01), model);
  }
});

test('the mitt protector stands clear of the torso within the original shirt budget', () => {
  // Removing the mitts also changes the body shape. Measure clearance
  // against this coach's own torso at the centre of the pad.
  const coach = buildHumanData(COACHES.eli.style);
  assert.ok(checkMesh(coach.top) <= 14510);
  const centre = ({ pos }) => {
    const depths = [];
    for (let i = 0; i < pos.length; i += 3) {
      const h = pos[i + 1] - coach.bind.J.hip[1];
      if (Math.abs(pos[i]) < 6 && h > 18 && h < 28 && pos[i + 2] > 0) depths.push(pos[i + 2]);
    }
    assert.ok(depths.length > 50);
    return Math.max(...depths);
  };
  const clearance = centre(coach.top) - centre(coach.body);
  assert.ok(clearance > 3 && clearance < 5);
});

test('detailed boot soles meet the mat or follow the stepping foot within a millimetre', () => {
  const data = buildHumanData(myStyle());
  const beats = [
    ...['step in', 'step back', 'pivot 90', 'pivot right'].map(move => ({ type: 'move', actor: 'me', move })),
    ...[undefined, 'step in', 'step back'].map(move => ({ type: 'hit', punch: '2', move })),
    { type: 'hit', punch: '3', move: 'check pivot' },
  ];
  for (const beat of beats) {
    const move = beat.move || 'cross';
    const sc = createScene({ guard: beat.punch && beat.move ? 'cuban' : 'high' });
    scheduleRep(sc, [{ ...beat, step: 0 }], 1, { reaction: 0.6 });
    const hit = sc.marks.find(m => m.kind === 'hit'), step = sc.me.roots[1];
    for (let i = 0; i <= 10; i++) {
      const t = hit ? hit.t + (i - 5) * 0.05 : step.t0 + step.dur * i / 10;
      const j = jointsAt(sc.me, t);
      const soles = bootClearance(data, j);
      for (const side of ['l', 'r']) {
        const expected = j[side + 'Toe'][1] - 0.5;
        assert.ok(Math.abs(soles[side] - expected) < 0.1, `${side} ${move} at ${t} expected ${expected} got ${soles[side]}`);
      }
    }
  }
});

test('laces contrast with the tongue on both boots within the existing geometry budget', () => {
  const { boots, bind } = buildHumanData(myStyle());
  assert.ok(checkMesh(boots) <= 21500);
  for (const side of ['l', 'r']) {
    const ankle = bind.J[side + 'Ank'], toe = bind.J[side + 'Toe'];
    const angle = Math.atan2(toe[0] - ankle[0], toe[2] - ankle[2]);
    const c = Math.cos(angle), s = Math.sin(angle);
    let dark = 0, light = 0;
    for (let i = 0; i < boots.pos.length; i += 3) {
      const x = boots.pos[i] - ankle[0], y = boots.pos[i + 1], z = boots.pos[i + 2] - ankle[2];
      if (y < 9 || y > 21 || x * s + z * c < 2 || Math.abs(x * c - z * s) > 1.8) continue;
      const g = boots.col[i + 1];
      if (g < 0.12) dark++;
      if (g > 0.65) light++;
    }
    assert.ok(light > 8 && dark > 8, side + ' lace and tongue contrast');
  }
});

test('gaze raises the upper lid through a roll and a full blink always seals', async () => {
  const { lidFollow, mouthUniforms, mouthDepthMat, withJaw } = await import('../js/engine/human.js');
  const { MeshBasicMaterial } = await import('../vendor/three.min.js');
  assert.ok(lidFollow(-0.36, 0) > 0);
  assert.ok(lidFollow(0.2, 0) < 0);
  assert.ok(Math.abs(lidFollow(-0.36, 0.5) - 0.12) < 1e-7);
  for (const pitch of [-0.36, -0.1, 0, 0.2]) assert.equal(Math.abs(lidFollow(pitch, 1)), 0);
  const a = mouthUniforms(), b = mouthUniforms();
  a.uSweat.value = 0.92;
  assert.equal(b.uSweat.value, 0.54);
  const base = new MeshBasicMaterial();
  for (const m of [withJaw(base, a, 'lips'), mouthDepthMat(a, 'lips')]) {
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>' };
    m.onBeforeCompile(shader);
    assert.equal(shader.uniforms.uLid, a.uLid);
    assert.equal(shader.uniforms.uSweat, a.uSweat);
    assert.ok(shader.vertexShader.includes('lid * uLid'));
    m.dispose();
  }
  base.dispose();
});

test('the detailed coach has an exposed upper lip below the moustache on the speech rig', () => {
  const { head, tt } = buildHumanData(COACHES.eli.style);
  const lip = [], moustache = [];
  for (const i of new Set(head.idx)) {
    const x = Math.abs(head.pos[i * 3]), dy = head.pos[i * 3 + 1] - tt.ho[1] - tt.slit;
    const z = head.pos[i * 3 + 2] - tt.ho[2];
    if (x >= 1.25 || z <= 9.8) continue;
    if (dy >= 0.05 && dy <= 0.4) lip.push(head.hair[i]);
    if (dy >= 0.75 && dy <= 1.1) moustache.push(head.hair[i]);
  }
  assert.ok(lip.length > 30 && Math.max(...lip) < 0.02);
  assert.ok(moustache.length > 20 && moustache.reduce((a, b) => a + b, 0) / moustache.length > 0.5);
});

test('vest shadows stay local to the cut without moving the boxer or darkening the face', () => {
  const style = myStyle();
  const dressed = buildHumanData(style);
  const bare = buildHumanData({ ...style, bare: true });
  assert.ok(dressed.top && !bare.top);
  assert.deepEqual(dressed.body.pos, bare.body.pos);
  const skin = dressed.body.col, ref = bare.body.col;
  const face = new Set(dressed.head.idx);
  let shaded = 0;
  for (const v of new Set(dressed.body.idx)) {
    const i = v * 3;
    if (skin[i] === ref[i]) continue;
    assert.ok(!face.has(v));
    for (let k = 0; k < 3; k++) {
      const ratio = skin[i + k] / ref[i + k];
      assert.ok(ratio >= 0.61 && ratio <= 1);
    }
    shaded++;
  }
  assert.ok(shaded > 25 && shaded < 0.1 * skin.length / 3, 'shaded vertices ' + shaded);
});
