// Offline measurement only. Project the finished boot vertices onto the
// vertical axis with the same four skinning weights the GPU receives.
import { Matrix4, Vector3 } from '../vendor/three.min.js';
import { boneFrames, BONE_LIST } from '../js/engine/human.js';

function matrix(frame) {
  const axis = k => new Vector3(...frame[k]);
  return new Matrix4().makeBasis(axis('X'), axis('Y'), axis('Z')).setPosition(...frame.o);
}

export function bootClearance(data, joints) {
  const { J, roll, tw } = data.bind;
  const { pos, si, sw, contact } = data.boots;
  const rest = boneFrames(J, { lRoll: roll, rRoll: roll });
  const pose = boneFrames(joints, { bootContact: contact }, tw);
  const skin = BONE_LIST.map(k => matrix(pose[k]).multiply(matrix(rest[k]).invert()).elements);
  const min = { l: Infinity, r: Infinity };
  for (let v = 0; v < pos.length / 3; v++) {
    const x = pos[3 * v], y = pos[3 * v + 1], z = pos[3 * v + 2];
    let height = 0;
    for (let k = 4 * v; k < 4 * v + 4; k++) {
      if (sw[k] === 0) continue;
      const m = skin[si[k]];
      height += sw[k] * (m[1] * x + m[5] * y + m[9] * z + m[13]);
    }
    const side = x > 0 ? 'l' : 'r';
    min[side] = Math.min(min[side], height);
  }
  return min;
}
