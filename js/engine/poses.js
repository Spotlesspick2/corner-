// Pose library. All poses are for an ORTHODOX body in local space (x+ = own left, z+ = facing).
// Southpaw is produced by mirroring the world at render time.
import { DEFAULT_POSE } from './rig.js';

const P = (o) => ({ ...DEFAULT_POSE, ...o });
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export const GUARD_POSES = {
  // Gloves on the cheekbones, elbows tight, chin down.
  high: P({ yaw: 0.55, hipYaw: 0.7, lean: 0.1, head: [0, -3, 3], lh: [9, 151, 19], rh: [-6, 152, 13], lElb: 0.02, rElb: 0.02 }),
  // Lead shoulder high, lead arm across the stomach, rear hand on the cheek, chin behind the shoulder.
  philly: P({ yaw: 0.88, hipYaw: 0.85, lean: 0.05, tilt: -0.03, hip: [-6, 91, -3], head: [2, -4, 0], lh: [-3, 114, 16], rh: [-8, 154, 10], lSh: 7, lElb: 0, rElb: 0 }),
  peekaboo: P({ yaw: 0.35, hipYaw: 0.45, lean: 0.24, hip: [-3, 86, 0], head: [0, -7, 4], lh: [6, 151, 13], rh: [-6, 151, 12], lElb: 0, rElb: 0 }),
  long: P({ yaw: 0.72, lean: 0.07, head: [0, -3, 2], lh: [6, 146, 50], rh: [-7, 151, 12], lElb: 0, rElb: 0.02 }),
  crossarm: P({ yaw: 0.78, lean: 0.12, head: [0, -5, 2], lh: [-6, 127, 17], rh: [-2, 156, 11], lElb: 0.35, rElb: 0.1 }),
  // Cuban: relaxed, hands a little lower, more upright, ready to move.
  cuban: P({ yaw: 0.62, lean: 0.03, head: [0, -2, 2], lh: [10, 132, 24], rh: [-6, 147, 15], lElb: 0.05, rElb: 0.05 }),
  // Mitt holder: square-ish, mitts up in front of the chest, ready to present.
  holder: P({ yaw: 0.28, hipYaw: 0.38, lean: 0.06, hip: [-3, 93, 0], lh: [15, 138, 25], rh: [-15, 138, 25], lElb: 0.2, rElb: 0.2 }),
  neutral: P({ yaw: 0.15, hipYaw: 0.15, lean: 0.02, hip: [0, 93, 0], head: [0, 0, 0], lh: [20, 98, 6], rh: [-20, 98, 6], lf: [10, 0, 6], rf: [-10, 0, -6], lfa: 0.1, rfa: 0.1 }),
};

export function guardPose(name) { return GUARD_POSES[name] || GUARD_POSES.high; }

// --- coach mitt presentation (coach local) ---
// Lead-hand punches (1,3,5) land on the coach's RIGHT mitt (rh); rear-hand (2,4,6) on his LEFT (lh).
// orient: 0 facing the boxer, 1 turned sideways (hooks), 2 facing down (uppercuts)
const PRESENT = {
  '1': ['rh', [-7, 150, 32], 0], '2': ['lh', [7, 150, 32], 0],
  '3': ['rh', [-25, 150, 19], 1], '4': ['lh', [25, 150, 19], 1],
  '5': ['rh', [-6, 131, 30], 2], '6': ['lh', [6, 131, 30], 2],
  '1b': ['rh', [-8, 111, 30], 0], '2b': ['lh', [8, 111, 30], 0],
  '3b': ['rh', [-23, 109, 18], 1], '4b': ['lh', [23, 109, 18], 1],
  '5b': ['rh', [-6, 112, 28], 2], '6b': ['lh', [6, 112, 28], 2],
};
export function presentInfo(punch, switched = false) {
  const info = PRESENT[punch] || PRESENT['1'];
  if (!switched) return { hand: info[0], pos: info[1], orient: info[2] };
  // Boxer switched to southpaw: his lead is now the right hand -> mirror target side.
  const hand = info[0] === 'rh' ? 'lh' : 'rh';
  return { hand, pos: [-info[1][0], info[1][1], info[1][2]], orient: info[2] };
}
export function presentPose(punch, switched) {
  const { hand, pos } = presentInfo(punch, switched);
  const o = { [hand]: pos, [hand === 'rh' ? 'rElb' : 'lElb']: 0.25 };
  const turn = hand === 'rh' ? -0.08 : 0.08;
  o.yaw = GUARD_POSES.holder.yaw + turn;
  return o;
}

// --- MY punches (local), towards a local target ---
export function isLead(p) { return ['1', '3', '5'].includes(p[0]); }
export function isHook(p) { return p[0] === '3' || p[0] === '4'; }
export function isUpper(p) { return p[0] === '5' || p[0] === '6'; }
export function isBody(p) { return p.endsWith('b'); }

export function punchPose(g, punch, target, opts = {}) {
  const body = isBody(punch);
  const lowHip = body ? -11 : 0;
  const lowLean = body ? 0.13 : 0;
  const lowHead = body ? -7 : 0;
  const k = punch[0];
  const sw = !!opts.switched; // southpaw after a switch step: lead = right hand
  let o, arc = null;
  const lead = sw ? 'rh' : 'lh';
  const rear = sw ? 'lh' : 'rh';
  const leadGuard = sw ? [-9, 151, 19] : [9, 151, 19];
  const rearGuard = sw ? [6, 152, 13] : [-6, 152, 13];
  const def = {
    '1': [4, 150, 80], '2': [2, 150, 82], '3': [-6, 150, 48], '4': [6, 150, 50], '5': [3, 142, 42], '6': [-2, 142, 44],
  }[k];
  const tgt = target || (body ? [def[0], 112, def[2] - 4] : def);
  if (k === '1') {
    o = { yaw: g.yaw + 0.38, hipYaw: g.hipYaw + 0.1, lean: g.lean + 0.06, [lead]: tgt, [lead === 'lh' ? 'lElb' : 'rElb']: 0, [rear]: rearGuard,
      head: [g.head[0] - 3, g.head[1] - 1, g.head[2] + 4], hip: [g.hip[0], g.hip[1], g.hip[2] + 5], lSh: 2 };
  } else if (k === '2') {
    o = { yaw: -0.32, hipYaw: -0.02, lean: g.lean + 0.1, [rear]: tgt, [rear === 'rh' ? 'rElb' : 'lElb']: 0, [lead]: leadGuard,
      head: [6, -3, 7], hip: [g.hip[0] + 3, g.hip[1] - 1, g.hip[2] + 7], rf: [g.rf[0], 4, g.rf[2]], rfa: 0.35, lSh: 0, rSh: 3 };
  } else if (k === '3') {
    o = { yaw: -0.28, hipYaw: 0.05, lean: g.lean + 0.03, [lead]: add3(tgt, [5, 0, -2]), [lead === 'lh' ? 'lElb' : 'rElb']: 1, [rear]: rearGuard,
      head: [-3, -3, 4], lfa: -0.45, lSh: 4, hip: [g.hip[0] - 2, g.hip[1], g.hip[2] + 2] };
    arc = { [lead]: [18, 0, -8] };
  } else if (k === '4') {
    o = { yaw: 1.1, hipYaw: 1.0, lean: g.lean + 0.04, [rear]: add3(tgt, [-5, 0, -2]), [rear === 'rh' ? 'rElb' : 'lElb']: 1, [lead]: leadGuard,
      head: [5, -3, 5], rf: [g.rf[0], 4, g.rf[2]], rfa: 0.3, rSh: 4 };
    arc = { [rear]: [-18, 0, -8] };
  } else if (k === '5') {
    o = { yaw: g.yaw + 0.05, hipYaw: g.hipYaw, lean: g.lean + 0.02, [lead]: tgt, [lead === 'lh' ? 'lElb' : 'rElb']: 0, [rear]: rearGuard,
      head: [-2, -4, 4], hip: [g.hip[0], g.hip[1] - 2, g.hip[2] + 2] };
    arc = { [lead]: [0, -20, -5], hip: [0, -6, 0] };
  } else {
    o = { yaw: -0.2, hipYaw: 0.05, lean: g.lean + 0.04, [rear]: tgt, [rear === 'rh' ? 'rElb' : 'lElb']: 0, [lead]: leadGuard,
      head: [5, -4, 5], rf: [g.rf[0], 3, g.rf[2]], rfa: 0.4 };
    arc = { [rear]: [0, -20, -5], hip: [0, -6, 0] };
  }
  if (body) {
    o.hip = add3(o.hip || g.hip, [0, lowHip, 0]);
    o.lean = (o.lean ?? g.lean) + lowLean;
    o.head = add3(o.head || g.head, [0, lowHead, 0]);
  }
  return { pose: o, arc };
}

// --- MY defences ---
export function defencePose(g, d, punch) {
  const shiftHands = (dx, dy, dz = 0) => ({ lh: add3(g.lh, [dx, dy, dz]), rh: add3(g.rh, [dx, dy, dz]) });
  const p = String(punch || '1');
  switch (d) {
    case 'slip right':
      return { pose: { head: [g.head[0] - 14, g.head[1] - 6, g.head[2] + 4], tilt: -0.21, yaw: g.yaw + 0.16, hip: add3(g.hip, [-4, -6, 0]), ...shiftHands(-9, -5) } };
    case 'lean right':
      return { pose: { head: [g.head[0] - 8, g.head[1] - 3, g.head[2] + 2], tilt: -0.12, yaw: g.yaw + 0.1, ...shiftHands(-5, -3) } };
    case 'slip left':
    case 'lean left':
      return { pose: { head: [g.head[0] + 13, g.head[1] - 6, g.head[2] + 7], tilt: 0.2, yaw: g.yaw - 0.28, hip: add3(g.hip, [4, -6, 3]), ...shiftHands(9, -5, 2) } };
    case 'roll':
    case 'roll left':
      if (p[0] === '4') return defencePose(g, 'roll right', punch);
      return { pose: { head: [g.head[0] + 12, g.head[1] - 9, g.head[2] + 6], hip: add3(g.hip, [3, -9, 0]), tilt: 0.12, lean: g.lean + 0.12, ...shiftHands(6, -8) },
        arc: { head: [0, -20, 0], hip: [0, -12, 0] } };
    case 'roll right':
      return { pose: { head: [g.head[0] - 12, g.head[1] - 9, g.head[2] + 6], hip: add3(g.hip, [-3, -9, 0]), tilt: -0.12, lean: g.lean + 0.12, ...shiftHands(-6, -8) },
        arc: { head: [0, -20, 0], hip: [0, -12, 0] } };
    case 'pull':
      return { pose: { hip: add3(g.hip, [-2, 1, -10]), lean: -0.16, head: [g.head[0] - 1, g.head[1], g.head[2] - 9], rh: add3(g.rh, [0, 0, -4]) } };
    case 'shoulder roll':
      return { pose: { yaw: g.yaw + 0.5, lSh: 10, head: [g.head[0] - 4, g.head[1] - 5, g.head[2] - 6], lean: -0.04, tilt: -0.09, hip: add3(g.hip, [-3, -2, -6]), lh: [-3, 116, 14], rh: [-9, 155, 9], lElb: 0, rElb: 0 } };
    case 'catch':
      if (p[0] === '3') return defencePose(g, 'block', punch);
      if (p[0] === '5' || p[0] === '6') return { pose: { rh: [-1, 140, 22], head: add3(g.head, [0, -3, -2]) } };
      return { pose: { rh: [-1, 153, 27], rElb: 0 } };
    case 'parry':
      if (p[0] === '2') return { pose: { lh: [-6, 150, 26], lElb: 0 }, arc: { lh: [0, 0, 6] } };
      return { pose: { rh: [7, 150, 25], rElb: 0 }, arc: { rh: [0, 0, 6] } };
    case 'block':
    case 'elbow':
    case 'forearm': {
      const body = p.endsWith('b');
      if (d === 'forearm' || p[0] === '5' || p[0] === '6') {
        if (body) return { pose: { lh: [6, 140, 12], rh: [-6, 140, 12], hip: add3(g.hip, [0, -4, 0]), lean: g.lean + 0.08, lElb: 0, rElb: 0 } };
        return { pose: { lh: [5, 139, 17], rh: [-5, 139, 15], head: add3(g.head, [0, -4, -1]), lElb: 0, rElb: 0 } };
      }
      if (p[0] === '3') {
        if (body) return { pose: { rh: [-8, 146, 10], rElb: 0, tilt: -0.08, hip: add3(g.hip, [-2, -5, 0]), yaw: g.yaw + 0.05 } };
        return { pose: { rh: [-13, 160, 4], rElb: 0, head: add3(g.head, [2, -2, 0]) } };
      }
      if (p[0] === '4') {
        if (body) return { pose: { lh: [9, 142, 11], lElb: 0, tilt: 0.08, hip: add3(g.hip, [2, -5, 0]), yaw: g.yaw - 0.05 } };
        return { pose: { lh: [13, 160, 6], lElb: 0, head: add3(g.head, [-2, -2, 0]) } };
      }
      if (p[0] === '2') {
        if (body) return { pose: { lh: [2, 128, 16], rh: [-4, 130, 14], hip: add3(g.hip, [0, -6, 0]), lean: g.lean + 0.08 } };
        return { pose: { lh: [1, 152, 25], lElb: 0, head: add3(g.head, [0, -2, -1]) } };
      }
      if (body) return { pose: { lh: [3, 128, 16], rh: [-4, 130, 14], hip: add3(g.hip, [0, -6, 0]), lean: g.lean + 0.08 } };
      return { pose: { rh: [-1, 153, 27], rElb: 0 } };
    }
    case 'shell':
      return { pose: { lh: [6, 160, 10], rh: [-6, 160, 10], hip: add3(g.hip, [0, -7, 0]), lean: g.lean + 0.2, head: add3(g.head, [0, -6, 2]), lElb: 0, rElb: 0 } };
    case 'dip':
      return { pose: { hip: add3(g.hip, [0, -16, 0]), lean: g.lean + 0.2, head: add3(g.head, [0, -12, 6]) } };
    default:
      return { pose: {} };
  }
}

// --- FEINTS (me) ---
export function feintPose(g, f) {
  switch (f) {
    case '1': case 'hand': return { pose: { lh: add3(g.lh, [-2, -1, 14]), yaw: g.yaw + 0.12, lSh: 3 } };
    case '2': return { pose: { yaw: g.yaw - 0.25, rSh: 4, head: add3(g.head, [3, -2, 3]), rh: add3(g.rh, [2, 0, 8]) } };
    case 'shoulder': return { pose: { yaw: g.yaw + 0.2, lSh: 6, head: add3(g.head, [-2, -2, 3]) } };
    case '1b': case '2b': case 'level': return { pose: { hip: add3(g.hip, [0, -13, 0]), lean: g.lean + 0.15, head: add3(g.head, [0, -9, 5]) } };
    case 'foot': return { pose: { lf: add3(g.lf, [0, 6, 6]), hip: add3(g.hip, [0, -2, 3]) } };
    case 'head': return { pose: { head: add3(g.head, [-6, -5, 6]), tilt: -0.1 } };
    case 'draw': return { pose: { lh: [14, 112, 22], head: add3(g.head, [0, 0, 2]) } };
    case 'switch': return { pose: { lf: add3(g.lf, [-6, 4, -8]) } };
    case '3': return { pose: { yaw: g.yaw - 0.12, lh: add3(g.lh, [6, 0, 4]), lElb: 0.6 } };
    default: return { pose: {} };
  }
}

// --- COACH attacks with the mitts (coach local), aimed at a local point ---
export function attackPose(punch, aim) {
  const g = GUARD_POSES.holder;
  const k = punch[0];
  const body = isBody(punch);
  const step = [0, 0, 14];
  const base = { hip: add3(g.hip, [0, body ? -9 : -1, 12]), lf: add3(g.lf, step), lean: g.lean + 0.1 + (body ? 0.12 : 0) };
  let o, arc = null;
  if (k === '1') o = { ...base, yaw: 0.95, lh: aim, lElb: 0, rh: [-9, 148, 26], rElb: 0.05 };
  else if (k === '2') o = { ...base, yaw: -0.35, hipYaw: -0.05, rh: aim, rElb: 0, lh: [10, 146, 28], lElb: 0.05, rf: add3(g.rf, [0, 4, 4]) };
  else if (k === '3') { o = { ...base, yaw: -0.25, lh: add3(aim, [6, 0, -4]), lElb: 1, rh: [-8, 150, 14], lfa: -0.4 }; arc = { lh: [20, 0, -10] }; }
  else if (k === '4') { o = { ...base, yaw: 1.05, rh: add3(aim, [-6, 0, -4]), rElb: 1, lh: [8, 150, 16] }; arc = { rh: [-20, 0, -10] }; }
  else if (k === '5') { o = { ...base, yaw: 0.45, lh: aim, lElb: 0, rh: [-8, 150, 14] }; arc = { lh: [0, -22, -6] }; }
  else { o = { ...base, yaw: -0.1, rh: aim, rElb: 0, lh: [8, 150, 16] }; arc = { rh: [0, -22, -6] }; }
  return { pose: o, arc, hand: (k === '1' || k === '3' || k === '5') ? 'lh' : 'rh' };
}

export function coachWindPose(punch) {
  const k = punch[0];
  const g = GUARD_POSES.holder;
  if (k === '3') return { lh: [22, 148, 18], lElb: 0.8, yaw: g.yaw + 0.2 };
  if (k === '4') return { rh: [-22, 148, 18], rElb: 0.8, yaw: g.yaw - 0.2 };
  if (k === '5') return { lh: [12, 118, 20], hip: add3(g.hip, [0, -5, 0]) };
  if (k === '6') return { rh: [-12, 118, 20], hip: add3(g.hip, [0, -5, 0]) };
  return { lean: g.lean + 0.04, hip: add3(g.hip, [0, -2, 3]) };
}

// --- COACH reactions to feints ---
export function coachReaction(kind) {
  if (kind === 'flinch') return { lh: [8, 160, 12], rh: [-8, 160, 12], lean: -0.1, hip: [-3, 93, -6] };
  if (kind === 'guard') return { lh: [6, 158, 14], rh: [-6, 158, 14], lean: 0, yaw: 0.2 };
  if (kind === 'drop') return { lh: [10, 112, 18], rh: [-10, 112, 18], lean: 0.12, hip: [-3, 90, 0] };
  return {};
}

export const COACH_SHELL = { lh: [6, 160, 10], rh: [-6, 160, 10], lean: 0.18, hip: [-3, 87, 0], head: [0, -5, 2], lElb: 0, rElb: 0 };
