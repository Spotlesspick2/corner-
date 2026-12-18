// Pose library. All poses are for an ORTHODOX body in local space (x+ = own left, z+ = facing).
// Southpaw is produced by mirroring the world at render time.
import { DEFAULT_POSE, localJoints } from './rig.js';

const P = (o) => ({ ...DEFAULT_POSE, ...o });
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export const GUARD_POSES = {
  // Knees: ~20-25 degrees of bend, weight toward the balls of the feet (professionals load the forefoot more than
  // amateurs, and forefoot pressure goes with punch speed: Sha 2026, doi:10.3390/s26092707). Hands keep their height
  // relative to the face, so they drop with the hips.
  // Gloves at the cheekbones, a few cm in front of the face with a gap between them to see through (eyes
  // over the top), elbows down in front of the short ribs, chin down. The lead glove sits a touch further out.
  high: P({ yaw: 0.55, hipYaw: 0.7, lean: 0.1, hip: [-4, 90.5, 0], head: [0, -3, 3], lh: [8, 142.5, 31], rh: [-15, 141.5, 22], lElb: 0.04, rElb: 0.04, lRoll: 0.3, rRoll: 0.4 }),
  // Lead shoulder high, lead arm across the stomach, rear glove on the cheek, chin behind the shoulder.
  philly: P({ yaw: 0.88, hipYaw: 0.85, lean: 0.05, tilt: -0.03, hip: [-6, 91, -3], head: [2, -4, 0], lh: [2, 114, 26], rh: [-13, 141, 14], lSh: 7, lElb: 0, rElb: 0, lRoll: 1.2, rRoll: 0.4 }),
  // Peek-a-boo: gloves on the cheekbones (tops at the eyebrows), a hand's width apart, so the eyes look between
  // and over them; chin down but eyes up through the brows; elbows tight to the ribs, knees well bent.
  peekaboo: P({ yaw: 0.35, hipYaw: 0.45, lean: 0.24, hip: [-3, 86, 0], head: [0, -7, 4], lh: [9, 134, 34], rh: [-15, 134, 32], lElb: 0, rElb: 0, lRoll: 0.2, rRoll: 0.2 }),
  // Long guard: lead arm out toward his face, rising from the shoulder to about nose height (measuring, taking his
  // view away and ready to paw or parry), elbow soft; rear glove on the chin.
  long: P({ yaw: 0.72, lean: 0.07, hip: [-4, 90.5, 0], head: [0, -3, 2], lh: [5, 148, 60], rh: [-14, 143, 19], lElb: 0, rElb: 0.02, lRoll: 1.1, rRoll: 0.4 }),
  // Cuban: relaxed, hands a little lower, more upright, ready to move.
  cuban: P({ yaw: 0.62, lean: 0.03, hip: [-4, 91, 0], head: [0, -2, 2], lh: [12, 131, 38], rh: [-14, 140, 20], lElb: 0.05, rElb: 0.05, lRoll: 0.4, rRoll: 0.4 }),
  // Mitt holder's ready position ("pads up": the sign he's ready for the combo): mitts up and forward at chest
  // height, a little inside his shoulders, facing the boxer, elbows tucked to the ribs. The boxer sees his face,
  // shoulders and chest over and outside them, so the shoulder that starts his punch is never hidden; each mitt
  // only goes up to its spot as its punch is called.
  holder: P({ yaw: 0.28, hipYaw: 0.38, lean: 0.06, hip: [-3, 93, 0], lh: [11, 129, 34], rh: [-15, 129, 33], lElb: 0.15, rElb: 0.15 }),
  // ...and between combos the pads are down and relaxed at his belt, the way a pad man rests his arms
  holderRest: P({ yaw: 0.28, hipYaw: 0.38, lean: 0.04, hip: [-3, 93, 0], lh: [16, 112, 21], rh: [-20, 112, 20], lElb: 0.05, rElb: 0.05 }),
  neutral: P({ yaw: 0.15, hipYaw: 0.15, lean: 0.02, hip: [0, 93, 0], head: [0, 0, 0], lh: [20, 96, 10], rh: [-20, 96, 10], lf: [10, 0, 6], rf: [-10, 0, -6], lfa: 0.1, rfa: 0.1, lElb: 0.1, rElb: 0.1 }),
};

export function guardPose(name) { return GUARD_POSES[name] || GUARD_POSES.high; }

// Each fighter's rhythm between punches (Track.rhythm). amp: bounce height (cm) while bouncing; hz: bounces a
// second; share: part of the round spent in bouncing spells (the rest is flatter stepping, at flat x amp).
// Elite amateurs show ~47-63 vertical hip movements a minute, bounce ~1/3 of the round and step ~1/3, and
// bounce less in later rounds (notational studies, doi 10.1371/journal.pone.0188675, 10.1123/ijspp.2013-0474).
// weave: bob-and-weave swing (cm); rock: weight rocking over the rear leg; level: Cuban dips and hand feints.
export const RHYTHMS = {
  standard: { amp: 1.8, hz: 1.5, share: 0.45, flat: 0.3 },
  holder: { amp: 1.4, hz: 1.2, share: 0.55, flat: 0.35 },
  cubanHolder: { amp: 2.2, hz: 1.55, share: 0.7, flat: 0.4 },
  cuban: { amp: 2.6, hz: 1.65, share: 0.6, flat: 0.35, level: 1 },
  soviet: { amp: 1.5, hz: 1.4, share: 0.45, flat: 0.3 },
  outboxer: { amp: 2.4, hz: 1.7, share: 0.6, flat: 0.3 },
  pressure: { amp: 1.0, hz: 1.2, share: 0.25, flat: 0.45, weave: 9, weaveDip: 5, weaveHz: 0.6 },
  volume: { amp: 1.6, hz: 1.45, share: 0.45, flat: 0.3, weave: 3, weaveDip: 1.5, weaveHz: 0.6 },
  counter: { amp: 1.6, hz: 1.3, share: 0.45, flat: 0.3, rock: 0.5 },
  philly: { amp: 1.1, hz: 1.05, share: 0.3, flat: 0.55, rock: 1, rockHz: 0.42 },
};

// --- coach mitt presentation (coach local) ---
// How a real pad man holds for an orthodox boxer (coach facing him):
//  - every punch to the HEAD crosses over: the left hand's punches (1 jab, 3 lead hook, 5 lead uppercut)
//    land on the coach's LEFT mitt, on the boxer's right; the right hand's (2 cross, 4 rear hook,
//    6 rear uppercut) on his RIGHT mitt, on the boxer's left. For the hooks he turns that mitt in across
//    his face to meet the punch coming from the other side.
//  - straight shots to the BODY cross over exactly like the head straights (the body jab on his left mitt,
//    the body cross on his right), held low at his stomach. Only the body HOOKS and UPPERCUTS stay on their
//    own side: the left hand's on his right mitt (boxer's left) at his ribs, the right hand's on his left.
// Positions are where the holder's HAND goes. orient: 0 straight, 1 head hook (turned in), 2 uppercut
// (face down), 3 body hook (turned out at his ribs), 4 body straight. Hooks and uppercuts are shorter
// punches, so the holder brings those mitts in closer.
const PRESENT = {
  // straights at chin height, a hand's width either side of his head (the jab on his left mitt, the cross
  // on his right), so both punches come across toward the line as on a real opponent and he looks over
  // and between the mitts: they never cover his face
  '1': ['lh', [11, 146, 36], 0], '2': ['rh', [-15, 145, 40], 0],
  // hooks: turned in, jaw height, close to the line, a little in front of his chin
  '3': ['lh', [4, 143, 40], 1], '4': ['rh', [-8, 143, 40], 1],
  '5': ['lh', [5, 131, 50], 2], '6': ['rh', [-5, 131, 53], 2],
  '1b': ['lh', [6, 113, 38], 4], '2b': ['rh', [-8, 113, 41], 4],
  '3b': ['rh', [-15, 111, 47], 3], '4b': ['lh', [15, 111, 42], 3],
  '5b': ['rh', [-6, 114, 48], 2], '6b': ['lh', [6, 114, 52], 2],
};
export function presentInfo(punch, switched = false) {
  const info = PRESENT[punch] || PRESENT['1'];
  if (!switched) return { hand: info[0], pos: info[1], orient: info[2] };
  // Boxer switched to southpaw: his lead is now the right hand -> mirror target side.
  const hand = info[0] === 'rh' ? 'lh' : 'rh';
  return { hand, pos: [-info[1][0], info[1][1], info[1][2]], orient: info[2] };
}
export function presentPose(punch, switched) {
  const { hand, pos, orient } = presentInfo(punch, switched);
  const o = { [hand]: pos, [hand === 'rh' ? 'rElb' : 'lElb']: orient === 1 ? 0.45 : orient === 3 ? 0.55 : 0.25 };
  const turn = hand === 'rh' ? -0.08 : 0.08;
  o.yaw = GUARD_POSES.holder.yaw + turn;
  // he leans in a touch to bring hook and uppercut mitts to the boxer
  if (orient === 1 || orient === 3) { o.lean = GUARD_POSES.holder.lean + 0.06; o.hip = add3(GUARD_POSES.holder.hip, [0, -1, 4]); }
  if (orient === 2) { o.lean = GUARD_POSES.holder.lean + 0.12; o.hip = add3(GUARD_POSES.holder.hip, [0, -3, 8]); }
  return o;
}

// --- MY punches (local), towards a local target ---
export function isLead(p) { return ['1', '3', '5'].includes(p[0]); }
export function isHook(p) { return p[0] === '3' || p[0] === '4'; }
export function isUpper(p) { return p[0] === '5' || p[0] === '6'; }
export function isBody(p) { return p.endsWith('b'); }

// Every punch is driven from the floor: the feet and hips turn first, the shoulders follow and the fist
// arrives last, turning over at the end (see Track: the 'punch' tag staggers these channels in time).
// target: where the WRIST must be at impact (the glove's knuckles are GLOVE_REACH further on).
const BODY_HOOK_ARC = [13, -12, -3];
export function punchPose(g, punch, target) {
  const body = isBody(punch);
  const k = punch[0];
  const def = {
    '1': [3, 147, 79], '2': [-1, 146, 77], '3': [-4, 149, 52], '4': [4, 149, 52], '5': [2, 140, 50], '6': [-2, 140, 52],
  }[k];
  const tgt = target || (body ? [def[0], 112, def[2] - 6] : def);
  let o, arc = null;
  if (k === '1') {
    // jab: lead shoulder turns in and rises to cover the chin, a small push off the rear foot
    o = { yaw: g.yaw + 0.38, hipYaw: g.hipYaw + 0.1, lean: g.lean + 0.05, lh: tgt, lElb: 0, lRoll: 1.5, rRoll: g.rRoll + 0.1,
      head: [g.head[0] - 2, g.head[1] - 1.5, g.head[2] + 3], hip: [g.hip[0] + 1, g.hip[1] - 1, g.hip[2] + 5], lSh: 3, rf: [g.rf[0], 1.5, g.rf[2]] };
    // From a low lead guard, bring the glove up early enough for the
    // last part of a jab to travel into the pad rather than up its face.
    const lift = Math.min(6, (tgt[1] - g.lh[1] - 20) * 0.45);
    if (lift > 0 && !body) arc = { lh: [0, lift, 0] };
  } else if (k === '2') {
    // cross: rear heel up and turned out, hips then shoulders square past the front, weight onto the lead leg,
    // head moves over the lead knee and off the line, rear shoulder up to the chin
    // (measured: trunk turns ~70 degrees through a cross, the centre of mass moves ~12 cm forward, 61/39 on the lead leg)
    o = { yaw: -0.45, hipYaw: -0.08, lean: g.lean + 0.1, rh: tgt, rElb: 0, rRoll: 1.5, lRoll: 0.4,
      head: [g.head[0] + 6, g.head[1] - 3, g.head[2] + 8], hip: [g.hip[0] + 3, g.hip[1] - 1.5, g.hip[2] + 10],
      rf: [g.rf[0], 4.5, g.rf[2]], rfa: 0.3, lSh: 0, rSh: 3 };
  } else if (k === '3') {
    // lead hook: lead heel turns out and the hips then shoulders whip round to the right (the lead shoulder
    // drives through and ends in front, covering the chin), elbow up level with the fist, fist vertical
    o = { yaw: g.yaw + 0.45, hipYaw: g.hipYaw + 0.4, lean: g.lean + 0.03, lh: tgt, lElb: 1, lRoll: 0.2,
      head: [g.head[0] - 3, g.head[1] - 3, g.head[2] + 3], lfa: -0.45, lf: [g.lf[0], 1.2, g.lf[2]], lSh: 4,
      hip: [g.hip[0] - 3, g.hip[1] - 1, g.hip[2] + 1] };
    arc = { lh: [11, 1, -3] };
  } else if (k === '4') {
    // rear hook: rear heel up and turned, hips then shoulders turn to the left so the rear shoulder drives through
    o = { yaw: -0.35, hipYaw: 0.0, lean: g.lean + 0.05, rh: tgt, rElb: 1, rRoll: 0.25, lRoll: 0.4,
      head: [g.head[0] + 5, g.head[1] - 3, g.head[2] + 5], hip: [g.hip[0] + 3, g.hip[1] - 1.5, g.hip[2] + 5],
      rf: [g.rf[0], 4, g.rf[2]], rfa: 0.3, rSh: 4 };
    arc = { rh: [-11, 1, -3] };
  } else if (k === '5') {
    // lead uppercut: sit down over the lead leg, then drive up through the legs; palm toward yourself
    o = { yaw: g.yaw + 0.18, hipYaw: g.hipYaw + 0.12, lean: g.lean + 0.02, lh: tgt, lElb: 0, lRoll: -1.1,
      head: [g.head[0] - 2, g.head[1] - 3, g.head[2] + 4], hip: [g.hip[0], g.hip[1] - 1, g.hip[2] + 2] };
    arc = { lh: [2, -24, -6], hip: [2, -7, 0], head: [2, -5, 0] };
  } else {
    o = { yaw: -0.2, hipYaw: 0.05, lean: g.lean + 0.04, rh: tgt, rElb: 0, rRoll: -1.1, lRoll: 0.4,
      head: [g.head[0] + 5, g.head[1] - 4, g.head[2] + 5], rf: [g.rf[0], 3, g.rf[2]], rfa: 0.4 };
    arc = { rh: [-2, -24, -6], hip: [-2, -7, 0], head: [-2, -5, 0] };
  }
  if (body) {
    // level change with the legs, not by bending over
    o.hip = add3(o.hip || g.hip, [0, -11, 0]);
    o.lean = (o.lean ?? g.lean) + 0.13;
    o.head = add3(o.head || g.head, [0, -7, 0]);
    // a body hook doesn't drop onto the ribs from the guard: the legs take the shoulder down, the fist comes
    // round from the side and digs in level to slightly upward
    if (k === '3') arc = { lh: BODY_HOOK_ARC };
    if (k === '4') arc = { rh: [-BODY_HOOK_ARC[0], BODY_HOOK_ARC[1], BODY_HOOK_ARC[2]] };
  }
  // Locate the cheek *after* the turn, lean and level change. A fixed
  // guard target can end up behind the skull on a cross or over the
  // temple on a body shot. Only the free hand follows this anchor.
  const rearFree = k === '1' || k === '3' || k === '5';
  const head = localJoints({ ...g, ...o }).head;
  o[rearFree ? 'rh' : 'lh'] = add3(head, [rearFree ? -13 : 13, -9, 10]);
  return { pose: o, arc };
}

// --- MY defences ---
// catchLead: catch (and parry) his jab with the lead hand; off: the rear hand. catchMode comes from Settings:
// 'lead', 'rear' or 'auto'. Auto follows the guard, the way it is taught: the long guard paws and parries
// with the lead, the Philly shell and peek-a-boo catch with the rear, and the high guard uses either.
export const DEF_OPTS = { catchLead: true, catchMode: 'auto' };
export function catchLeadFor(mode, guard, i = 0) {
  if (mode === 'lead') return true;
  if (mode === 'rear') return false;
  if (guard === 'long' || guard === 'cuban') return true;
  if (guard === 'philly' || guard === 'peekaboo' || guard === 'soviet') return false;
  // high guard: either hand, mixed the way a boxer mixes it (not a strict alternation)
  return ((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1 < 0.5;
}
// The guard rides with the face: after a slip or a roll the gloves are still either side of the chin and
// cheekbones, wherever the head went (real boxers move the whole unit, so they still see the punches and
// are still covered). Moves both gloves by most of the head's travel.
function guardRides(g, res, k = 0.88) {
  if (!res || !res.pose) return res;
  const J0 = localJoints(g), J1 = localJoints({ ...g, ...res.pose });
  const d = [J1.head[0] - J0.head[0], J1.head[1] - J0.head[1], J1.head[2] - J0.head[2]];
  const pose = { ...res.pose, lh: [g.lh[0] + d[0] * k, g.lh[1] + d[1] * k, g.lh[2] + d[2] * 0.7 * k], rh: [g.rh[0] + d[0] * k, g.rh[1] + d[1] * k, g.rh[2] + d[2] * 0.7 * k] };
  // The ends of a roll describe the exit. The additional dip between
  // those ends must carry both wrists down with the head as well.
  if (res.arc?.hip) {
    const drop = res.arc.hip[1] + (res.arc.head?.[1] || 0);
    return { ...res, pose, arc: { ...res.arc, lh: [0, drop, 0], rh: [0, drop, 0] } };
  }
  return { ...res, pose };
}
const RIDES = new Set(['slip right', 'slip left', 'lean right', 'lean left', 'roll', 'roll left', 'roll right', 'roll out left', 'roll out right', 'pull']);
export function defencePose(g, d, punch) {
  const res = defencePose0(g, d, punch);
  return RIDES.has(d) ? guardRides(g, res) : res;
}
function defencePose0(g, d, punch) {
  const shiftHands = (dx, dy, dz = 0) => ({ lh: add3(g.lh, [dx, dy, dz]), rh: add3(g.rh, [dx, dy, dz]) });
  const p = String(punch || '1');
  switch (d) {
    // Head movement comes from the legs and the waist, not the neck: knees bend, the weight goes onto
    // one leg, the hips shift under it, the torso tilts and turns, and the head rides along with it.
    // Slip right (outside the jab): shoulders turn clockwise, weight settles over the rear knee.
    case 'slip right':
      return { pose: { head: [g.head[0] - 1.5, g.head[1] - 2, g.head[2] + 2], tilt: -0.16, yaw: g.yaw + 0.26, hipYaw: g.hipYaw + 0.1, lean: g.lean + 0.04,
        hip: add3(g.hip, [-6, -8, -2]), lSh: 2, ...shiftHands(-7, -7) } };
    case 'lean right':
      return { pose: { head: [g.head[0] - 2, g.head[1] - 2, g.head[2] + 1], tilt: -0.15, yaw: g.yaw + 0.12, hip: add3(g.hip, [-5, -4, -1]), ...shiftHands(-6, -4) } };
    // Slip left (inside): shoulders turn the other way, head goes out over the lead knee.
    case 'slip left':
    case 'lean left':
      return { pose: { head: [g.head[0] + 1.5, g.head[1] - 2, g.head[2] + 2], tilt: 0.16, yaw: g.yaw - 0.3, hipYaw: g.hipYaw - 0.14, lean: g.lean + 0.06,
        hip: add3(g.hip, [6, -8, 3]), rSh: 2, ...shiftHands(7, -7, 2) } };
    case 'roll out left': return defencePose(g, 'roll left', '3');
    case 'roll out right': return defencePose(g, 'roll right', '4');
    // Roll: a U under the punch, made with the knees (the hips drop and travel across), the waist hinging
    // a little forward and the shoulders turning with it.
    case 'roll':
    case 'roll left':
      if (p[0] === '4') return defencePose(g, 'roll right', punch);
      return { pose: { head: [g.head[0] + 2.5, g.head[1] - 3, g.head[2] + 3], hip: add3(g.hip, [7, -9, 1]), tilt: 0.13, lean: g.lean + 0.14, yaw: g.yaw - 0.18, hipYaw: g.hipYaw - 0.08, ...shiftHands(7, -9) },
        arc: { head: [0, -4, 0], hip: [0, -10, 0] } };
    case 'roll right':
      return { pose: { head: [g.head[0] - 2.5, g.head[1] - 3, g.head[2] + 3], hip: add3(g.hip, [-7, -9, -1]), tilt: -0.13, lean: g.lean + 0.14, yaw: g.yaw + 0.18, hipYaw: g.hipYaw + 0.08, ...shiftHands(-7, -9) },
        arc: { head: [0, -4, 0], hip: [0, -10, 0] } };
    // Pull: the weight rocks back onto the rear leg, the hips go back and the torso leans back over them.
    case 'pull':
      return { pose: { hip: add3(g.hip, [-3, -2, -10]), lean: -0.09, head: [g.head[0] - 1, g.head[1] - 1, g.head[2] - 2], yaw: g.yaw + 0.08, rh: add3(g.rh, [0, -1, -5]), lh: add3(g.lh, [0, -1, -3]) } };
    case 'shoulder roll':
      return { pose: { yaw: g.yaw + 0.5, lSh: 10, head: [g.head[0] - 4, g.head[1] - 5, g.head[2] - 6], lean: -0.04, tilt: -0.09, hip: add3(g.hip, [-3, -2, -6]),
        lh: [1, 116, 27], rh: [-9, 146, 22], lElb: 0, rElb: 0, lRoll: 1.2 } };
    case 'catch':
      if (p[0] === '3') return defencePose(g, 'block', punch);
      if (p[0] === '5' || p[0] === '6') return { pose: { rh: [-2, 136, 33], rRoll: 1.3, head: add3(g.head, [0, -3, -2]) } };
      // lead catch: the lead palm comes across in front of the face and stops it early
      if (DEF_OPTS.catchLead && !p.endsWith('b')) return { pose: { lh: [-3, 149, 47], lElb: 0, lRoll: 0.9 } };
      // rear catch: the rear palm meets it a hand's length in front of the face
      return { pose: { rh: [-3, 148, 40], rElb: 0, rRoll: 0.9 } };
    case 'parry':
      // lead-hand parry of the jab: the lead palm taps it across, a short slap from the guard
      if (p[0] === '1' && DEF_OPTS.catchLead && !p.endsWith('b')) return { pose: { lh: [1, 147, 46], lElb: 0, lRoll: 0.9 }, arc: { lh: [0, 0, 5] } };
      if (p[0] === '2') return { pose: { lh: [-4, 147, 42], lElb: 0, lRoll: 0.9 }, arc: { lh: [0, 0, 6] } };
      return { pose: { rh: [5, 147, 40], rElb: 0, rRoll: 0.9 }, arc: { rh: [0, 0, 6] } };
    case 'block':
    case 'elbow':
    case 'forearm': {
      const body = p.endsWith('b');
      if (d === 'forearm' || p[0] === '5' || p[0] === '6') {
        if (body) return { pose: { lh: [6, 137, 24], rh: [-7, 137, 23], hip: add3(g.hip, [0, -4, 0]), lean: g.lean + 0.08, lElb: 0, rElb: 0, lRoll: 0.9, rRoll: 0.9 } };
        return { pose: { lh: [5, 139, 29], rh: [-6, 139, 27], head: add3(g.head, [0, -4, -1]), lElb: 0, rElb: 0, lRoll: 1.0, rRoll: 1.0 } };
      }
      if (p[0] === '3') {
        // his lead hook comes to my right side: rear glove to the temple, elbow tight
        if (body) return { pose: { rh: [-11, 143, 19], rElb: 0, tilt: -0.08, hip: add3(g.hip, [-2, -5, 0]), yaw: g.yaw + 0.05 } };
        return { pose: { rh: [-14, 154, 15], rElb: 0, rRoll: -0.1, head: add3(g.head, [2, -2, 0]) } };
      }
      if (p[0] === '4') {
        if (body) return { pose: { lh: [10, 140, 23], lElb: 0, tilt: 0.08, hip: add3(g.hip, [2, -5, 0]), yaw: g.yaw - 0.05 } };
        return { pose: { lh: [9, 155, 19], lElb: 0, lRoll: -0.1, head: add3(g.head, [-2, -2, 0]) } };
      }
      if (p[0] === '2') {
        if (body) return { pose: { lh: [2, 127, 28], rh: [-4, 129, 26], hip: add3(g.hip, [0, -6, 0]), lean: g.lean + 0.08 } };
        return { pose: { lh: [0, 149, 37], lElb: 0, lRoll: 0.9, head: add3(g.head, [0, -2, -1]) } };
      }
      if (body) return { pose: { lh: [3, 127, 28], rh: [-4, 129, 26], hip: add3(g.hip, [0, -6, 0]), lean: g.lean + 0.08 } };
      return { pose: { rh: [-3, 148, 40], rElb: 0, rRoll: 0.9 } };
    }
    case 'shell':
      return { pose: { lh: [5, 153, 27], rh: [-7, 153, 25], hip: add3(g.hip, [0, -7, 0]), lean: g.lean + 0.2, head: add3(g.head, [0, -6, 2]), lElb: 0, rElb: 0, lRoll: 0.1, rRoll: 0.1 } };
    case 'dip':
      return { pose: { hip: add3(g.hip, [0, -16, 0]), lean: g.lean + 0.2, head: add3(g.head, [0, -12, 6]) } };
    default:
      return { pose: {} };
  }
}

// --- FEINTS (me) ---
export function feintPose(g, f) {
  switch (f) {
    case '1': case 'hand': return { pose: { lh: add3(g.lh, [-2, -1, 14]), yaw: g.yaw + 0.12, lSh: 3, lRoll: 0.9 } };
    case '2': return { pose: { yaw: g.yaw - 0.25, rSh: 4, head: add3(g.head, [3, -2, 3]), rh: add3(g.rh, [2, 0, 8]) } };
    case 'shoulder': return { pose: { yaw: g.yaw + 0.2, lSh: 6, head: add3(g.head, [-2, -2, 3]) } };
    case '1b': case '2b': case 'level': return { pose: { hip: add3(g.hip, [0, -13, 0]), lean: g.lean + 0.15, head: add3(g.head, [0, -9, 5]) } };
    case 'foot': return { pose: { lf: add3(g.lf, [0, 6, 6]), lLift: 3, hip: add3(g.hip, [0, -2, 3]) } };
    case 'head': return { pose: { head: add3(g.head, [-6, -5, 6]), tilt: -0.1 } };
    case 'draw': return { pose: { lh: [14, 114, 32], head: add3(g.head, [0, 0, 2]) } };
    case 'switch': return { pose: { lf: add3(g.lf, [-6, 4, -8]), lLift: 2 } };
    case '3': return { pose: { yaw: g.yaw - 0.12, lh: add3(g.lh, [6, 0, 4]), lElb: 0.6 } };
    default: return { pose: {} };
  }
}

// --- COACH attacks with the mitts (coach local), aimed at a local point ---
export function attackPose(punch, aim) {
  const g = GUARD_POSES.holder;
  const k = punch[0];
  const body = isBody(punch);
  const base = { hip: add3(g.hip, [0, body ? -9 : -1, 12]), lean: g.lean + 0.1 + (body ? 0.12 : 0) };
  let o, arc = null;
  if (k === '1') o = { ...base, yaw: 0.95, lh: aim, lElb: 0, rh: [-9, 146, 36], rElb: 0.05 };
  else if (k === '2') o = { ...base, yaw: -0.35, hipYaw: -0.05, rh: aim, rElb: 0, lh: [10, 146, 38], lElb: 0.05, rf: add3(g.rf, [0, 4, 0]), rfa: 0.35 };
  else if (k === '3') { o = { ...base, yaw: 0.85, hipYaw: 0.8, lh: add3(aim, [6, 0, -4]), lElb: 1, rh: [-8, 148, 30], lfa: -0.4 }; arc = { lh: [16, 0, -8] }; }
  else if (k === '4') { o = { ...base, yaw: -0.4, hipYaw: 0.0, rh: add3(aim, [-6, 0, -4]), rElb: 1, lh: [8, 148, 30], rf: add3(g.rf, [0, 4, 0]), rfa: 0.35 }; arc = { rh: [-16, 0, -8] }; }
  else if (k === '5') { o = { ...base, yaw: 0.45, lh: aim, lElb: 0, rh: [-8, 148, 30] }; arc = { lh: [0, -22, -6] }; }
  else { o = { ...base, yaw: -0.1, rh: aim, rElb: 0, lh: [8, 148, 30] }; arc = { rh: [0, -22, -6] }; }
  return { pose: o, arc, hand: (k === '1' || k === '3' || k === '5') ? 'lh' : 'rh' };
}

export function coachWindPose(punch) {
  const k = punch[0];
  const g = GUARD_POSES.holder;
  if (k === '3') return { lh: [22, 146, 28], lElb: 0.8, yaw: g.yaw - 0.15 };
  if (k === '4') return { rh: [-22, 146, 28], rElb: 0.8, yaw: g.yaw + 0.2 };
  if (k === '5') return { lh: [12, 120, 30], hip: add3(g.hip, [0, -5, 0]) };
  if (k === '6') return { rh: [-12, 120, 30], hip: add3(g.hip, [0, -5, 0]) };
  return { lean: g.lean + 0.04, hip: add3(g.hip, [0, -2, 3]) };
}

// --- COACH reactions to feints ---
export function coachReaction(kind) {
  if (kind === 'flinch') return { lh: [7, 155, 25], rh: [-7, 155, 25], lean: -0.1, hip: [-3, 93, -6] };
  if (kind === 'guard') return { lh: [6, 153, 27], rh: [-6, 153, 27], lean: 0, yaw: 0.2 };
  if (kind === 'drop') return { lh: [10, 114, 28], rh: [-10, 114, 28], lean: 0.12, hip: [-3, 90, 0] };
  return {};
}

export const COACH_SHELL = { lh: [6, 154, 25], rh: [-6, 154, 25], lean: 0.18, hip: [-3, 87, 0], head: [0, -5, 2], lElb: 0, rElb: 0 };
