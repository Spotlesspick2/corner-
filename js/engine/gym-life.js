// Distant training partners. Reuse the padwork rig for the kinetic chain
// and batch both boxers into one low-detail draw without dynamic shadows.
import * as THREE from '../../vendor/three.min.js';
import { Track } from './track.js';
import { localJoints } from './rig.js';
import { guardPose, punchPose } from './poses.js';

const combos = [[0.52, '1'], [1.01, '2'], [2.55, '1']];
const cycle = 4;
function trainingTrack() {
  const guard = guardPose('high');
  const track = new Track(guard, { x: 0, z: 0, rot: 0 }, { bounce: 1.5, sway: 0.7, bounceHz: 1.5 });
  for (const [land, punch] of combos) {
    const { pose } = punchPose(guard, punch);
    track.add({ t0: land - 0.18, rise: 0.18, hold: 0.025, fall: 0.26, pose,
      tag: 'punch', strike: punch === '1' ? 'lh' : 'rh', meta: { punch } });
  }
  return track;
}

// A short impulse at contact, followed by a damped pendulum around the hook.
export function bagAngle(t) {
  let swing = 0;
  for (const [land, punch] of combos) {
    const dt = (t + cycle - land) % cycle;
    swing += (punch === '1' ? 0.022 : 0.034) * Math.sin(dt * 2.2) * Math.exp(-1.6 * dt);
  }
  return swing;
}

export function gymLife(group, bags, floor) {
  if (!bags.length) return null;
  const track = trainingTrack();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 7),
    new THREE.MeshLambertMaterial(), 24 * bags.length);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  group.add(mesh);
  const temp = new THREE.Object3D(), axis = new THREE.Vector3(0, 1, 0);
  const delta = new THREE.Vector3(), color = new THREE.Color();
  let index, painted = false, last = -1;
  function part(a, b, radius, shade, length = 1, depth = radius) {
    delta.subVectors(a, b);
    temp.position.lerpVectors(a, b, 0.5);
    temp.scale.set(radius, delta.length() * 0.5 * length, depth);
    temp.quaternion.setFromUnitVectors(axis, delta.normalize());
    temp.updateMatrix();
    mesh.setMatrixAt(index, temp.matrix);
    if (!painted) mesh.setColorAt(index, color.set(shade));
    index++;
  }
  function boxer(bag, t) {
    const dir = bag.dir;
    const skin = dir > 0 ? '#b87a51' : '#74432f';
    const shirt = dir > 0 ? '#344861' : '#7f3437';
    const gloves = dir > 0 ? '#a42529' : '#d9bd8d';
    const kit = '#171c28';
    const j = localJoints(track.poseAt(t).pose);
    const pos = (k, lift = 0) => {
      const [x, y, z] = j[k];
      return new THREE.Vector3(bag.x + dir * (z - 103), floor + y + lift, bag.z - dir * x);
    };
    part(pos('hip'), pos('neck'), 17, shirt, 1.14, 20);
    part(pos('hip', -12), pos('hip', 7), 14, kit, 1.23, 18);
    part(pos('hip', 4), pos('hip', 10), 15, '#d0b881', 1.35, 18);
    part(pos('neck'), pos('head'), 7, skin, 1.35);
    part(pos('head', -9), pos('head', 16), 10, skin);
    part(pos('head', 5), pos('head', 17), 10.5, '#181516');
    for (const side of ['l', 'r']) {
      const h = pos(side + 'Hip'), knee = pos(side + 'Kn');
      part(h, knee, 8, skin, 1.12);
      part(h, h.clone().lerp(knee, 0.72), 10, kit, 1.4);
      part(knee, pos(side + 'Ank'), 6, skin, 1.13);
      part(pos(side + 'Heel', 3), pos(side + 'Toe', 3), 5.7, '#ded8c7', 1.08);
      part(pos(side + 'Sh'), pos(side + 'El'), 6.8, skin, 1.27);
      part(pos(side + 'El'), pos(side + 'Hand'), 5, skin, 1.18);
      part(pos(side + 'Hand', -10), pos(side + 'Hand', 10), 9, gloves);
    }
    bag.pivot.rotation.z = dir * bagAngle(t);
  }
  return (seconds, active) => {
    if (!active) {
      if (mesh.visible) for (const bag of bags) bag.pivot.rotation.z = 0;
      mesh.visible = false;
      last = -1;
      return;
    }
    mesh.visible = true;
    const tick = Math.floor(seconds * 15);
    if (last === tick) return;
    last = tick;
    index = 0;
    for (const bag of bags) boxer(bag, (tick / 15 + bag.offset) % cycle);
    mesh.count = index;
    mesh.instanceMatrix.needsUpdate = true;
    painted = true;
  };
}
