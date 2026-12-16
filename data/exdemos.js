// Demonstrations for every Conditioning Camp exercise, performed by Coach Ilyas in the sports hall.
// Two kinds:
//   keys:  a looping keyframed body (js/engine/exercise.js explains the pose fields; t = 0..1 of the loop)
//   combo: a boxing sequence played through the boxing engine (the same punches as the pads)
// dur: seconds per loop. cam: { a: angle (rad, 0 = straight in front, + = his left), d: distance, fit: width
// in cm, y: camera height, look: [x, y, z] }. props: equipment that moves (ball, rope) or stands (box, wall,
// bar, bag, ladder, post). gloves: wear gloves. side: the demo shows his left side (mirrored for the right).
const D = Math.PI / 180;
// prone body: the pelvis position that puts the shoulders over (0, shY, z0) at pitch p
const PR = (p, shY, z0 = 0) => [0, +(shY - 45 * Math.cos(p * D)).toFixed(1), +(z0 - 45 * Math.sin(p * D)).toFixed(1)];
const HANDS = (x, y, z) => ({ lHandAt: [x, y, z], rHandAt: [-x, y, z], lHand: 'plant', rHand: 'plant' });
const FEET = (x, y, z, pt = 0) => ({ lFootAt: [x, y, z], rFootAt: [-x, y, z], lFootPoint: pt, rFootPoint: pt });
const RUN = (k) => ({ ground: true, rot: [8, 0, 0], ...k });

export const DEMOS = {
  // ---------- warm-up and mobility ----------
  jog: { dur: 0.7, cam: { a: 1.35, d: 400 }, keys: [
    RUN({ t: 0, at: [0, 97, 0], lL: [42, 3, 90, 25], rL: [-28, 3, 35, 30], lA: [-35, 90, 95], rA: [40, 90, 95] }),
    RUN({ t: 0.25, at: [0, 101, 0], lL: [10, 3, 40, 10], rL: [0, 3, 75, 30], lA: [0, 90, 90], rA: [5, 90, 90] }),
    RUN({ t: 0.5, at: [0, 97, 0], lL: [-28, 3, 35, 30], rL: [42, 3, 90, 25], lA: [40, 90, 95], rA: [-35, 90, 95] }),
    RUN({ t: 0.75, at: [0, 101, 0], lL: [0, 3, 75, 30], rL: [10, 3, 40, 10], lA: [5, 90, 90], rA: [0, 90, 90] }),
  ] },
  jogSpot: { dur: 0.62, cam: { a: 0.9 }, keys: [
    RUN({ t: 0, rot: [4, 0, 0], lL: [50, 4, 90, 25], rL: [-4, 4, 8, 15], lA: [-25, 90, 95], rA: [30, 90, 95] }),
    RUN({ t: 0.25, rot: [4, 0, 0], lL: [12, 4, 30, 15], rL: [12, 4, 30, 15], lA: [0, 90, 90], rA: [0, 90, 90] }),
    RUN({ t: 0.5, rot: [4, 0, 0], lL: [-4, 4, 8, 15], rL: [50, 4, 90, 25], lA: [30, 90, 95], rA: [-25, 90, 95] }),
    RUN({ t: 0.75, rot: [4, 0, 0], lL: [12, 4, 30, 15], rL: [12, 4, 30, 15], lA: [0, 90, 90], rA: [0, 90, 90] }),
  ] },
  skipping: { dur: 0.46, cam: { a: 0.7 }, props: { rope: true }, keys: [
    { t: 0, at: [0, 96, 0], rot: [3, 0, 0], lL: [6, 4, 12, 35], rL: [6, 4, 12, 35], lA: [14, 35, 62, 0], rA: [14, 35, 62, 0], lRoll: 0.9, rRoll: 0.9, ease: 'out' },
    { t: 0.5, at: [0, 91.5, 0], rot: [5, 0, 0], lL: [14, 4, 30, 10], rL: [14, 4, 30, 10], lA: [16, 35, 66, 0], rA: [16, 35, 66, 0] },
  ] },
  ankleRock: { dur: 3, side: true, cam: { a: 1.2, d: 380, look: [0, 55, 25] }, props: { wall: 74 }, keys: [
    { t: 0, at: [6, 49, 0], rot: [4, 0, 0], lFootAt: [14, 7, 46], lFootOut: 4, rL: [-4, 4, 96, 52], lA: [72, 85, 25], rA: [72, 85, 25] },
    { t: 0.5, at: [6, 47, 16], rot: [10, 0, 0], rL: [-24, 4, 96, 52], lA: [78, 85, 12], rA: [78, 85, 12] },
  ] },
  couchStretch: { dur: 4, side: true, cam: { a: 1.25, d: 400, look: [0, 65, 10] }, props: { wall: -34 }, keys: [
    { t: 0, at: [4, 50, 0], rot: [2, 0, 0], spine: [2, 0, 0], lFootAt: [14, 7, 52], lFootOut: 4, rL: [-24, 4, 150, 40], lA: [45, 75, 70], rA: [45, 75, 70] },
    { t: 0.5, at: [4, 48, 6], rot: [-8, 0, 0], spine: [-4, 0, 0], rL: [-32, 4, 152, 40], lA: [50, 75, 65], rA: [50, 75, 65] },
  ] },
  threadNeedle: { dur: 4, side: true, cam: { a: 0.6, d: 380, look: [0, 40, 0] }, keys: [
    { t: 0, at: [0, 58, -22], rot: [88, 0, 0], lL: [88, 7, 92, 55], rL: [88, 7, 92, 55], ...HANDS(22, 3.5, 32) },
    { t: 0.4, at: [0, 56, -22], rot: [88, 0, -18], spine: [0, -8, 42], lL: [88, 7, 92, 55], rL: [88, 7, 92, 55], rHandAt: null, rHand: null, rA: [92, 172, 5], lHandAt: [22, 3.5, 32] },
    { t: 0.55, at: [0, 56, -22], rot: [88, 0, -18], spine: [0, -8, 42], rA: [92, 172, 5] },
    { t: 0.8, at: [0, 58, -22], rot: [88, 0, 14], spine: [0, 6, -55], rA: [95, -2, 5] },
  ] },
  hamstring: { dur: 4, side: true, cam: { a: 1.5, d: 360, look: [0, 70, 20] }, keys: [
    { t: 0, at: [0, 88, -6], rot: [18, 0, 0], spine: [6, 0, 0], lFootAt: [12, 7, 42], lFootPoint: -28, lFootOut: 4, rFootAt: [-12, 7, -22], lA: [40, 90, 15], rA: [40, 90, 15] },
    { t: 0.5, at: [0, 82, -16], rot: [46, 0, 0], spine: [8, 0, 0], neck: [-10, 0, 0], lA: [62, 90, 10], rA: [62, 90, 10] },
  ] },
  pecStretch: { dur: 4, side: true, cam: { a: -0.7, d: 360, look: [0, 120, 0] }, props: { post: [46, -8] }, keys: [
    { t: 0, ground: true, lA: [90, 5, 90, 0], rA: [10, 20, 15], lL: [4, 5, 4, 0], rL: [-4, 5, 4, 0], rot: [0, 0, 0] },
    { t: 0.5, ground: true, at: [0, 94, 10], lA: [90, -18, 90, 0], rA: [10, 20, 15], lL: [22, 5, 12, 0], rL: [-16, 5, 10, 0], rot: [4, -14, 0] },
  ] },
  deepSquat: { dur: 4, cam: { a: 0.75, d: 360, look: [0, 55, 0] }, keys: [
    { t: 0, at: [0, 36, -14], rot: [26, 0, 0], spine: [20, 0, 0], neck: [-30, 0, 0], ...FEET(19, 7, 0), lFootOut: 24, rFootOut: 24, lA: [52, 78, 100, 30], rA: [52, 78, 100, 30], lKneePole: [0.55, 0.1, 1], rKneePole: [-0.55, 0.1, 1] },
    { t: 0.35, at: [7, 37, -14], rot: [26, 0, -5], spine: [20, 3, 0], neck: [-30, 0, 0] },
    { t: 0.7, at: [-7, 37, -14], rot: [26, 0, 5], spine: [20, -3, 0] },
  ] },
  cossack: { dur: 6, cam: { a: 0.15, d: 420, look: [0, 60, 0] }, keys: [
    { t: 0, at: [0, 92, 0], rot: [8, 0, 0], ...FEET(42, 7, 0), lFootOut: 35, rFootOut: 35, lA: [60, 90, 100], rA: [60, 90, 100] },
    { t: 0.25, at: [26, 50, -14], rot: [32, 0, -6], spine: [10, 0, 0], neck: [-22, 0, 0], lKneePole: [0.6, 0.2, 1], rKneePole: [0, 1, 0.2], rFootPoint: -55 },
    { t: 0.5, at: [0, 92, 0], rot: [8, 0, 0], rFootPoint: 0 },
    { t: 0.75, at: [-26, 50, -14], rot: [32, 0, 6], spine: [10, 0, 0], neck: [-22, 0, 0], rKneePole: [-0.6, 0.2, 1], lKneePole: [0, 1, 0.2], lFootPoint: -55 },
  ] },
  diagReach: { dur: 4, side: true, cam: { a: 0.5, d: 400 }, keys: [
    { t: 0, ground: true, rot: [0, 0, 0], spine: [-6, 8, 10], lA: [8, 20, 10], rA: [165, 125, 8], lL: [4, 8, 6, 0], rL: [4, 8, 6, 0] },
    { t: 0.5, ground: true, rot: [55, 0, 0], spine: [25, 0, 35], neck: [-5, 0, 10], lA: [20, -40, 20], rA: [80, 120, 0], lL: [28, 8, 30, 0], rL: [22, 8, 26, 0] },
  ] },
  // ---------- speed and reaction (the boxing engine) ----------
  reactStart: { dur: 3.2, combo: 'step in → step in → step in → 1-2', pace: 'fast', cam: { a: 1.4, d: 520, look: [0, 100, 60] } },
  directionCalls: { dur: 4.2, combo: 'side step left → side step right → step back → pivot', pace: 'fast', cam: { a: 0.6, d: 480 } },
  maxStraights: { dur: 2.6, combo: '1-2-1-2-1-2', pace: 'fast', cam: { a: 1.2, d: 420 } },
  shadowSpeed: { dur: 4.2, combo: '1-2-3 → C: 2 → roll → 2-3-2 → step back', pace: 'fast', cam: { a: 1.0, d: 460 } },
  inOut: { dur: 3, combo: 'step in → step back → step in → step back', pace: 'fast', cam: { a: 1.45, d: 480 } },
  ropeSlips: { dur: 3.6, combo: 'C: 3 → roll → C: 4 → roll → C: 3 → roll', pace: 'medium', cam: { a: 0.9, d: 420 }, props: { rope: 'line' } },
  allOut: { dur: 3.4, combo: '1-2-3-2 → 3b-3-2', pace: 'fast', cam: { a: 1.0, d: 440 } },
  bagStraights: { dur: 2.6, combo: '1-2-1-2', pace: 'fast', gloves: true, props: { bag: true }, cam: { a: 1.25, d: 460 } },
  bagHooks: { dur: 3, combo: '3-4 → 3b-4', pace: 'fast', gloves: true, props: { bag: true }, cam: { a: 1.0, d: 460 } },
  bagRound: { dur: 4.4, combo: '1-2 → step back → 1-2-3 → pivot', pace: 'medium', gloves: true, props: { bag: true }, cam: { a: 1.1, d: 480 } },
  maxOutput: { dur: 3, combo: '1-2-1-2-1-2-1-2', pace: 'fast', gloves: true, props: { bag: true }, cam: { a: 1.25, d: 460 } },
  // ---------- speed-strength ----------
  chestPass: { dur: 2.4, cam: { a: 1.45, d: 470, look: [0, 100, 90] }, props: { ball: true, wall: 210 }, keys: [
    { t: 0, ground: true, rot: [6, 0, 0], lL: [6, 7, 18, 0], rL: [-6, 7, 18, 0], lA: [24, 60, 104, 38], rA: [24, 60, 104, 38], ball: 'h' },
    { t: 0.18, ground: true, rot: [10, 0, 0], at: [0, 90, -4], lL: [16, 7, 32, 0], rL: [-4, 7, 30, 0], lA: [20, 60, 110, 40], rA: [20, 60, 110, 40], ball: 'h', ease: 'in' },
    { t: 0.3, ground: true, rot: [14, 0, 0], at: [0, 94, 18], lL: [26, 7, 12, 0], rL: [-18, 7, 6, 20], lA: [84, 88, 4, 0], rA: [84, 88, 4, 0], ball: 'h', ease: 'out' },
    { t: 0.5, ball: [0, 135, 196] },
    { t: 0.72, ground: true, rot: [8, 0, 0], at: [0, 92, 10], lL: [18, 7, 20, 0], rL: [-12, 7, 16, 0], lA: [70, 70, 40, -10], rA: [70, 70, 40, -10], ball: 'h' },
  ] },
  rotThrow: { dur: 2.8, side: true, cam: { a: 0.25, d: 520, look: [-60, 95, 0] }, props: { ball: true, wallX: -230 }, keys: [
    { t: 0, ground: true, rot: [8, 35, 0], spine: [4, 0, 15], lL: [8, 18, 22, 0, 10], rL: [-8, 18, 24, 0, 30], lA: [40, 110, 110], rA: [38, 60, 110], ball: 'h' },
    { t: 0.22, ground: true, rot: [10, 50, 0], spine: [6, 0, 25], lL: [8, 18, 30, 0, 10], rL: [-8, 18, 34, 0, 30], lA: [35, 125, 115], rA: [30, 70, 115], ball: 'h', ease: 'in' },
    { t: 0.36, ground: true, rot: [6, -30, 0], spine: [2, 0, -35], lL: [6, 18, 12, 0, 10], rL: [-12, 18, 20, 25, 30], lA: [75, 20, 20], rA: [75, 150, 20], ball: 'h', ease: 'out' },
    { t: 0.5, ball: [-216, 110, 10] },
    { t: 0.75, ground: true, rot: [8, 10, 0], spine: [4, 0, 0], lL: [8, 18, 22, 0, 10], rL: [-8, 18, 24, 0, 30], lA: [55, 70, 60], rA: [55, 110, 60], ball: 'h' },
  ] },
  overheadSlam: { dur: 2.4, cam: { a: 1.4, d: 480, fit: 270, look: [0, 105, 10] }, props: { ball: true }, keys: [
    { t: 0, at: [0, 96, 0], rot: [-4, 0, 0], ...FEET(15, 7, 0, 25), lA: [172, 70, 25], rA: [172, 70, 25], ball: 'h', ease: 'in' },
    { t: 0.2, at: [0, 74, -24], rot: [55, 0, 0], spine: [25, 0, 0], neck: [-20, 0, 0], ...FEET(15, 7, 0), lA: [70, 75, 15], rA: [70, 75, 15], ball: 'h', ease: 'out' },
    { t: 0.28, ball: [0, 13, 52] },
    { t: 0.38, ball: [0, 40, 50] },
    { t: 0.55, at: [0, 56, -26], rot: [50, 0, 0], spine: [20, 0, 0], neck: [-25, 0, 0], lA: [80, 70, 30], rA: [80, 70, 30], lKneePole: [0.3, 0, 1], rKneePole: [-0.3, 0, 1], ball: 'h' },
    { t: 0.8, at: [0, 93, -2], rot: [2, 0, 0], lA: [120, 75, 35], rA: [120, 75, 35], ball: 'h' },
  ] },
  boxJump: { dur: 3.6, cam: { a: 1.5, d: 520, look: [0, 90, 40] }, props: { box: [0, 70, 50] }, keys: [
    { t: 0, at: [0, 94, 0], rot: [4, 0, 0], ...FEET(12, 7, 0), lA: [10, 90, 15], rA: [10, 90, 15] },
    { t: 0.14, at: [0, 74, -10], rot: [38, 0, 0], ...FEET(12, 7, 0), lA: [-45, 90, 10], rA: [-45, 90, 10], ease: 'in' },
    { t: 0.24, at: [0, 118, 34], rot: [10, 0, 0], ...FEET(12, 46, 40, 30), lA: [100, 90, 15], rA: [100, 90, 15], ease: 'out' },
    { t: 0.34, at: [0, 112, 78], rot: [30, 0, 0], ...FEET(12, 57, 92), lA: [60, 90, 40], rA: [60, 90, 40] },
    { t: 0.5, at: [0, 143, 88], rot: [4, 0, 0], ...FEET(12, 57, 92), lA: [10, 90, 15], rA: [10, 90, 15] },
    { t: 0.66, at: [0, 125, 62], rot: [6, 0, 0], lFootAt: [12, 57, 92], rFootAt: [-12, 7, 24], rFootPoint: 0 },
    { t: 0.8, at: [0, 94, 14], rot: [4, 0, 0], lFootAt: [12, 7, 10], rFootAt: [-12, 7, 10] },
    { t: 0.92, at: [0, 94, 0], ...FEET(12, 7, 0) },
  ] },
  // ---------- general physical preparation ----------
  pressUp: { dur: 2.2, cam: { a: 1.3, d: 420, look: [0, 30, -45] }, keys: [
    { t: 0, at: PR(68, 63), rot: [68, 0, 0], ...HANDS(24, 3.5, 0), lL: [0, 4, 0, 58], rL: [0, 4, 0, 58], lElbPole: [0.75, 0, -0.6], rElbPole: [-0.75, 0, -0.6] },
    { t: 0.48, at: PR(85, 19), rot: [85, 0, 0], lL: [0, 4, 0, 72], rL: [0, 4, 0, 72], ease: 'smooth' },
    { t: 0.56, at: PR(85, 19), rot: [85, 0, 0] },
  ] },
  squatJump: { dur: 1.3, cam: { a: 1.2, d: 480, fit: 270, look: [0, 100, 0] }, keys: [
    { t: 0, at: [0, 62, -14], rot: [38, 0, 0], ...FEET(16, 7, 0), lFootOut: 15, rFootOut: 15, lA: [-30, 90, 20], rA: [-30, 90, 20] },
    { t: 0.22, at: [0, 112, 0], rot: [2, 0, 0], ...FEET(16, 26, 2, 40), lA: [110, 90, 20], rA: [110, 90, 20], ease: 'out' },
    { t: 0.42, at: [0, 96, 0], rot: [4, 0, 0], ...FEET(16, 7, 0), lA: [40, 90, 40], rA: [40, 90, 40], ease: 'in' },
  ] },
  pullUp: { dur: 3, cam: { a: 1.0, d: 480, fit: 270, look: [0, 180, 0] }, props: { bar: 236 }, keys: [
    { t: 0, at: [0, 134, 0], rot: [-4, 0, 0], lL: [8, 4, 30, 30], rL: [8, 4, 30, 30], lA: [172, 30, 8], rA: [172, 30, 8], lHand: 'grip', rHand: 'grip', lHandAt: [30, 236, 2], rHandAt: [-30, 236, 2], lElbPole: [1, 0, 0.1], rElbPole: [-1, 0, 0.1] },
    { t: 0.4, at: [0, 184, 6], rot: [-12, 0, 0], neck: [-10, 0, 0], lL: [14, 4, 40, 30], rL: [14, 4, 40, 30] },
    { t: 0.52, at: [0, 184, 6], rot: [-12, 0, 0] },
  ] },
  burpee: { dur: 3, cam: { a: 1.45, d: 520, fit: 280, look: [0, 75, -30] }, keys: [
    { t: 0, at: [0, 94, 0], rot: [4, 0, 0], ...FEET(14, 7, 0), ...HANDS(20, 70, 25), lHand: null, rHand: null },
    { t: 0.14, at: [0, 60, -22], rot: [50, 0, 0], ...FEET(14, 7, 0), ...HANDS(20, 3.5, 36) },
    { t: 0.28, at: PR(68, 63, 36), rot: [68, 0, 0], ...FEET(14, 10, -88, 82), ...HANDS(22, 3.5, 36) },
    { t: 0.42, at: PR(86, 19, 36), rot: [86, 0, 0], ...FEET(14, 9, -88, 84) },
    { t: 0.56, at: PR(68, 63, 36), rot: [68, 0, 0], ...FEET(14, 10, -88, 82) },
    { t: 0.7, at: [0, 60, -22], rot: [50, 0, 0], ...FEET(14, 7, 0), ...HANDS(20, 3.5, 36) },
    { t: 0.84, at: [0, 112, 0], rot: [0, 0, 0], ...FEET(14, 24, 2, 40), ...HANDS(24, 232, 10), lHand: null, rHand: null, ease: 'out' },
  ] },
  sitUp: { dur: 2.6, cam: { a: 1.45, d: 380, look: [0, 30, 0] }, keys: [
    { t: 0, at: [0, 11, -10], rot: [-90, 0, 0], spine: [4, 0, 0], neck: [12, 0, 0], ...FEET(15, 7, 62), lFootOut: 4, rFootOut: 4, lA: [100, 40, 135, 0], rA: [100, 40, 135, 0], lKneePole: [0.1, 0, 1], rKneePole: [-0.1, 0, 1] },
    { t: 0.45, at: [0, 13, -10], rot: [-25, 0, 0], spine: [22, 0, 0], neck: [10, 0, 0], ease: 'smooth' },
    { t: 0.55, at: [0, 13, -10], rot: [-20, 0, 0], spine: [24, 0, 0] },
  ] },
  lunge: { dur: 2.4, side: true, cam: { a: 1.5, d: 440, look: [0, 70, 30] }, keys: [
    { t: 0, at: [0, 94, 0], rot: [2, 0, 0], lFootAt: [12, 7, 0], rFootAt: [-12, 7, 0], lA: [10, 90, 70], rA: [10, 90, 70] },
    { t: 0.4, at: [0, 54, 32], rot: [2, 0, 0], lFootAt: [12, 7, 72], rFootAt: [-12, 9, -16], rFootPoint: 62, lA: [-20, 90, 80], rA: [30, 90, 80] },
    { t: 0.55, at: [0, 54, 32], rot: [2, 0, 0] },
    { t: 0.85, at: [0, 94, 66], rot: [4, 0, 0], lFootAt: [12, 7, 72], rFootAt: [-12, 7, 62], rFootPoint: 0, lA: [10, 90, 70], rA: [10, 90, 70] },
  ] },
  stepUp: { dur: 2.6, side: true, cam: { a: 1.35, d: 520, fit: 310, look: [0, 112, 30] }, props: { box: [0, 50, 45] }, keys: [
    { t: 0, at: [0, 92, 14], rot: [10, 0, 0], lFootAt: [12, 57, 62], rFootAt: [-12, 7, 6], lA: [20, 90, 70], rA: [-10, 90, 70] },
    { t: 0.42, at: [0, 142, 58], rot: [4, 0, 0], lFootAt: [12, 57, 62], rFootAt: [-10, 57, 64], lA: [10, 90, 70], rA: [10, 90, 70] },
    { t: 0.52, at: [0, 142, 58], rot: [4, 0, 0] },
    { t: 0.9, at: [0, 92, 14], rot: [10, 0, 0], rFootAt: [-12, 7, 6], lA: [20, 90, 70], rA: [-10, 90, 70] },
  ] },
  plank: { dur: 4, cam: { a: 1.3, d: 400, look: [0, 25, -40] }, keys: [
    { t: 0, at: PR(80, 33, 0), rot: [80, 0, 0], ...HANDS(8, 3.5, 26), lElbPole: [0.2, -0.2, 1], rElbPole: [-0.2, -0.2, 1], lHand: ['plant', -40], rHand: ['plant', -40], lL: [0, 4, 0, 70], rL: [0, 4, 0, 70] },
    { t: 0.5, at: PR(80, 34, 0), rot: [80, 0, 0] },
  ] },
  // ---------- coordination ----------
  wallBall: { dur: 1.6, cam: { a: 2.45, d: 470, fit: 290, y: 30, look: [0, 115, 70] }, props: { ball: 'tennis', wall: 150 }, keys: [
    { t: 0, ground: true, rot: [6, 0, 0], lL: [8, 8, 22, 0], rL: [-6, 8, 22, 0], lA: [70, 80, 40], rA: [25, 50, 90], ball: 'l' },
    { t: 0.25, ball: [0, 150, 146], lA: [80, 85, 20], rA: [30, 50, 90] },
    { t: 0.5, ball: 'r', lA: [25, 50, 90], rA: [70, 80, 40] },
    { t: 0.75, ball: [0, 150, 146], lA: [30, 50, 90], rA: [80, 85, 20] },
  ] },
  juggle: { dur: 1.4, cam: { a: 0.3, d: 380, look: [0, 130, 0] }, props: { ball: 'tennis', ball2: true }, keys: [
    { t: 0, ground: true, lA: [35, 70, 100], rA: [35, 70, 100], ball: 'l', ball2: [-14, 172, 30] },
    { t: 0.25, ball: [6, 172, 30], ball2: 'r', lA: [40, 70, 90], rA: [32, 70, 105] },
    { t: 0.5, ball: 'r', ball2: [14, 172, 30], lA: [35, 70, 100], rA: [40, 70, 90] },
    { t: 0.75, ball: [-6, 172, 30], ball2: 'l', lA: [32, 70, 105], rA: [35, 70, 100] },
  ] },
  dropCatch: { dur: 2, side: true, cam: { a: 0.9, d: 380, look: [0, 100, 30] }, props: { ball: 'tennis', ball2: true }, keys: [
    { t: 0, ground: true, rot: [8, 0, 0], lL: [10, 10, 24, 0], rL: [10, 10, 24, 0], lA: [88, 55, 0], rA: [88, 55, 0], lRoll: 1.5, rRoll: 1.5, ball: 'l', ball2: 'r' },
    { t: 0.25, ball: 'l' },
    { t: 0.4, ball: [36, 80, 45], lA: [55, 55, 5], rot: [20, 0, 0], lL: [24, 10, 40, 0], rL: [20, 10, 36, 0], ease: 'in' },
    { t: 0.48, ball: 'l', lA: [48, 55, 10] },
    { t: 0.75, ball: 'l', lA: [88, 55, 0], rot: [8, 0, 0], lL: [10, 10, 24, 0], rL: [10, 10, 24, 0] },
  ] },
  ladder: { dur: 2.4, cam: { a: 0.9, d: 600, fit: 300, y: 150, look: [0, 80, 90] }, props: { ladder: true }, keys: [
    RUN({ t: 0, at: [0, 94, 0], lL: [30, 6, 60, 25], rL: [-6, 6, 10, 20], lA: [-20, 90, 90], rA: [25, 90, 90] }),
    RUN({ t: 0.125, at: [0, 94, 20], lL: [-6, 6, 10, 20], rL: [30, 6, 60, 25], lA: [25, 90, 90], rA: [-20, 90, 90] }),
    RUN({ t: 0.25, at: [0, 94, 40], lL: [30, 6, 60, 25], rL: [-6, 6, 10, 20], lA: [-20, 90, 90], rA: [25, 90, 90] }),
    RUN({ t: 0.375, at: [0, 94, 60], lL: [-6, 6, 10, 20], rL: [30, 6, 60, 25], lA: [25, 90, 90], rA: [-20, 90, 90] }),
    RUN({ t: 0.5, at: [0, 94, 80], lL: [30, 6, 60, 25], rL: [-6, 6, 10, 20], lA: [-20, 90, 90], rA: [25, 90, 90] }),
    RUN({ t: 0.625, at: [0, 94, 100], lL: [-6, 6, 10, 20], rL: [30, 6, 60, 25], lA: [25, 90, 90], rA: [-20, 90, 90] }),
    RUN({ t: 0.75, at: [0, 94, 120], lL: [30, 6, 60, 25], rL: [-6, 6, 10, 20], lA: [-20, 90, 90], rA: [25, 90, 90] }),
    RUN({ t: 0.875, at: [0, 94, 140], lL: [8, 6, 10, 10], rL: [8, 6, 10, 10], lA: [40, 90, 110], rA: [40, 90, 110] }),
    RUN({ t: 0.99, at: [0, 94, 140] }),
  ] },
  forwardRoll: { dur: 2.6, cam: { a: 1.55, d: 460, look: [0, 50, 50] }, props: { mat: true }, keys: [
    { t: 0, at: [0, 55, -10], rot: [40, 0, 0], spine: [30, 0, 0], neck: [10, 0, 0], ...FEET(14, 7, 0), ...HANDS(22, 3.5, 40) },
    { t: 0.2, at: [0, 45, 10], rot: [95, 0, 0], spine: [40, 0, 0], neck: [55, 0, 0], ...FEET(14, 10, -6, 50), ...HANDS(22, 3.5, 40), groundW: 0 },
    { t: 0.38, groundW: 1, at: [0, 30, 50], rot: [190, 0, 0], spine: [50, 0, 0], neck: [50, 0, 0], lFootAt: null, rFootAt: null, lHandAt: null, rHandAt: null, lHand: null, rHand: null, lL: [120, 8, 140, 20], rL: [120, 8, 140, 20], lA: [60, 80, 60], rA: [60, 80, 60] },
    { t: 0.55, at: [0, 28, 85], rot: [270, 0, 0], spine: [55, 0, 0], neck: [35, 0, 0], lL: [130, 8, 150, 10], rL: [130, 8, 150, 10] },
    { t: 0.72, groundW: 1, at: [0, 50, 110], rot: [375, 0, 0], spine: [35, 0, 0], neck: [10, 0, 0], lL: [125, 8, 145, 0], rL: [125, 8, 145, 0], lA: [80, 80, 30], rA: [80, 80, 30] },
    { t: 0.9, groundW: 1, at: [0, 94, 120], rot: [365, 0, 0], spine: [0, 0, 0], neck: [0, 0, 0], lL: [2, 6, 4, 0], rL: [2, 6, 4, 0], lA: [20, 90, 20], rA: [20, 90, 20] },
  ] },
  backwardRoll: { dur: 2.8, cam: { a: 1.55, d: 460, look: [0, 50, -50] }, props: { mat: true }, keys: [
    { t: 0, groundW: 1, at: [0, 94, 0], rot: [0, 0, 0], lL: [2, 6, 4, 0], rL: [2, 6, 4, 0], lA: [20, 90, 20], rA: [20, 90, 20] },
    { t: 0.15, at: [0, 45, -10], rot: [30, 0, 0], spine: [35, 0, 0], neck: [30, 0, 0], lL: [120, 8, 140, 0], rL: [120, 8, 140, 0], lA: [120, 70, 150], rA: [120, 70, 150] },
    { t: 0.3, at: [0, 22, -40], rot: [-40, 0, 0], spine: [50, 0, 0], neck: [45, 0, 0], lL: [130, 8, 150, 10], rL: [130, 8, 150, 10] },
    { t: 0.5, at: [0, 32, -75], rot: [-150, 0, 0], spine: [55, 0, 0], neck: [50, 0, 0], lL: [125, 8, 145, 10], rL: [125, 8, 145, 10], lA: [175, 70, 140], rA: [175, 70, 140] },
    { t: 0.68, at: [0, 50, -100], rot: [-280, 0, 0], spine: [40, 0, 0], neck: [20, 0, 0], lL: [110, 8, 130, 0], rL: [110, 8, 130, 0], lA: [100, 80, 40], rA: [100, 80, 40] },
    { t: 0.85, at: [0, 94, -110], rot: [-360, 0, 0], spine: [0, 0, 0], neck: [0, 0, 0], lL: [2, 6, 4, 0], rL: [2, 6, 4, 0], lA: [20, 90, 20], rA: [20, 90, 20] },
  ] },
  cartwheel: { dur: 2.6, side: true, cam: { a: 0.05, d: 600, look: [-60, 90, 0] }, props: { mat: true }, keys: [
    { t: 0, at: [40, 94, 0], rot: [0, 0, 0], lA: [175, 10, 0], rA: [175, 10, 0], lL: [4, 20, 0, 0], rL: [4, 20, 0, 0] },
    { t: 0.2, at: [10, 100, 0], rot: [0, 0, 45], lA: [178, 0, 0], rA: [178, 0, 0], lL: [4, 45, 0, 0], rL: [4, 45, 0, 0] },
    { t: 0.4, at: [-40, 140, 0], rot: [0, 0, 180], lA: [178, 0, 0], rA: [178, 0, 0], lL: [0, 50, 0, 20], rL: [0, 50, 0, 20], lHand: 'plant', rHand: 'plant' },
    { t: 0.6, at: [-90, 100, 0], rot: [0, 0, 315], lA: [178, 0, 0], rA: [178, 0, 0], lL: [4, 45, 0, 0], rL: [4, 45, 0, 0], lHand: null, rHand: null },
    { t: 0.8, at: [-120, 94, 0], rot: [0, 0, 360], lA: [175, 10, 0], rA: [175, 10, 0], lL: [4, 20, 0, 0], rL: [4, 20, 0, 0] },
  ] },
  handstand: { dur: 4, cam: { a: 0.75, d: 600, fit: 350, y: 10, look: [0, 124, -10] }, props: { wall: -48 }, keys: [
    { t: 0, at: [0, 140, -16], rot: [-180, 0, 0], ...HANDS(22, 3.5, 0), lElbPole: [0.3, 0, 1], rElbPole: [-0.3, 0, 1], lL: [0, 3, 0, 40], rL: [0, 3, 0, 40], neck: [-30, 0, 0] },
    { t: 0.5, at: [0, 141, -16], rot: [-182, 0, 0] },
  ] },
  // ---------- running ----------
  hillSprint: { dur: 0.6, cam: { a: 1.4, d: 420 }, keys: [
    RUN({ t: 0, rot: [22, 0, 0], at: [0, 95, 0], lL: [70, 3, 100, 10], rL: [-20, 3, 30, 35], lA: [-45, 90, 90], rA: [60, 90, 95] }),
    RUN({ t: 0.5, rot: [22, 0, 0], at: [0, 95, 0], lL: [-20, 3, 30, 35], rL: [70, 3, 100, 10], lA: [60, 90, 95], rA: [-45, 90, 90] }),
  ] },
  run: { dur: 0.75, cam: { a: 1.35, d: 400 }, keys: [
    RUN({ t: 0, at: [0, 97, 0], lL: [38, 3, 85, 25], rL: [-25, 3, 35, 30], lA: [-30, 90, 95], rA: [35, 90, 95] }),
    RUN({ t: 0.5, at: [0, 97, 0], lL: [-25, 3, 35, 30], rL: [38, 3, 85, 25], lA: [35, 90, 95], rA: [-30, 90, 95] }),
  ] },
  // ---------- core and neck ----------
  kneeRaise: { dur: 2.6, cam: { a: 1.2, d: 440, look: [0, 170, 0] }, props: { bar: 236 }, keys: [
    { t: 0, at: [0, 134, 0], rot: [-2, 0, 0], lL: [4, 4, 6, 30], rL: [4, 4, 6, 30], lHand: 'grip', rHand: 'grip', lHandAt: [30, 236, 2], rHandAt: [-30, 236, 2], lElbPole: [1, 0, 0.2], rElbPole: [-1, 0, 0.2] },
    { t: 0.42, at: [0, 138, 4], rot: [-22, 0, 0], lL: [118, 4, 110, 30], rL: [118, 4, 110, 30] },
    { t: 0.52, at: [0, 138, 4], rot: [-22, 0, 0] },
  ] },
  vUp: { dur: 2.2, cam: { a: 1.45, d: 420, look: [0, 30, 0] }, keys: [
    { t: 0, at: [0, 11, 0], rot: [-90, 0, 0], lL: [0, 4, 0, 30], rL: [0, 4, 0, 30], lA: [175, 90, 0], rA: [175, 90, 0] },
    { t: 0.42, at: [0, 14, 0], rot: [-38, 0, 0], spine: [28, 0, 0], neck: [8, 0, 0], lL: [100, 4, 5, 30], rL: [100, 4, 5, 30], lA: [100, 90, 0], rA: [100, 90, 0], ease: 'out' },
    { t: 0.5, at: [0, 14, 0], rot: [-38, 0, 0] },
  ] },
  russianTwist: { dur: 2, cam: { a: 0.9, d: 380, look: [0, 40, 0] }, props: { db: true }, keys: [
    { t: 0, at: [0, 14, 0], rot: [-40, 25, 0], spine: [18, 0, 30], lL: [80, 8, 90, 10], rL: [80, 8, 90, 10], lA: [55, 100, 70], rA: [55, 80, 70], lRoll: 0.2, rRoll: 0.2 },
    { t: 0.5, at: [0, 14, 0], rot: [-40, -25, 0], spine: [18, 0, -30], lA: [55, 80, 70], rA: [55, 100, 70] },
  ] },
  backExt: { dur: 3, cam: { a: 1.45, d: 420, look: [0, 20, 0] }, keys: [
    { t: 0, at: [0, 11, 0], rot: [90, 0, 0], neck: [0, 0, 0], lL: [0, 6, 0, 60], rL: [0, 6, 0, 60], lA: [150, 30, 140, 0], rA: [150, 30, 140, 0] },
    { t: 0.42, at: [0, 13, 0], rot: [84, 0, 0], spine: [-24, 0, 0], neck: [-6, 0, 0], lL: [-12, 6, 0, 60], rL: [-12, 6, 0, 60] },
    { t: 0.6, at: [0, 13, 0], rot: [84, 0, 0], spine: [-24, 0, 0] },
  ] },
  sidePlank: { dur: 4, side: true, cam: { a: 0.08, d: 420, look: [0, 30, 0] }, keys: [
    { t: 0, at: [0, 34, 0], rot: [0, 0, -72], lL: [0, 2, 0, 20], rL: [0, 2, 0, 20], lA: [80, 8, 95, 0], rA: [10, 0, 10], lHand: 'plant' },
    { t: 0.5, at: [0, 36, 0], rot: [0, 0, -73] },
  ] },
  neckFront: { dur: 3, cam: { a: 0.9, d: 300, look: [0, 145, 0] }, keys: [
    { t: 0, ground: true, lA: [70, 70, 140, 0], rA: [10, 20, 12], neck: [4, 0, 0] },
    { t: 0.5, ground: true, lA: [72, 72, 138, 0], neck: [6, 0, 0] },
  ] },
  neckBack: { dur: 3, cam: { a: 1.2, d: 300, look: [0, 145, 0] }, keys: [
    { t: 0, ground: true, lA: [150, 40, 150, 0], rA: [150, 40, 150, 0], neck: [-2, 0, 0] },
    { t: 0.5, ground: true, neck: [-4, 0, 0] },
  ] },
  neckSide: { dur: 3, side: true, cam: { a: 0.2, d: 300, look: [0, 145, 0] }, keys: [
    { t: 0, ground: true, lA: [125, 10, 150, 0], rA: [10, 20, 12], neck: [0, 3, 0] },
    { t: 0.5, ground: true, neck: [0, 5, 0] },
  ] },
};

// ---------- no-equipment (home) versions ----------
const alias = (id, o = {}) => ({ ...DEMOS[id], ...o });
const PRESS = { lElbPole: [0.75, 0, -0.6], rElbPole: [-0.75, 0, -0.6] };
// opposite hand and foot step together; the body follows half a step behind
const crawlKeys = (base, hipY, rot, H, F, step, lift = 9) => {
  const ks = [{ t: 0, at: [0, hipY, 0], rot: [rot, 0, 0], ...base, lHandAt: [H[0], 3.5, H[1]], rHandAt: [-H[0], 3.5, H[1]], lFootAt: [F[0], 7, F[1]], rFootAt: [-F[0], 7, F[1]] }];
  const seq = [['r', 'l', 1], ['l', 'r', 1], ['r', 'l', -1], ['l', 'r', -1]]; // hand side, foot side, direction
  const pos = { lH: H[1], rH: H[1], lF: F[1], rF: F[1] }, at = [0];
  seq.forEach(([h, f, dir], i) => {
    const t0 = i * 0.25, z0 = at[at.length - 1];
    pos[h + 'H'] += dir * step; pos[f + 'F'] += dir * step;
    const zm = z0 + dir * step / 4;
    ks.push({ t: t0 + 0.125, at: [0, hipY, zm], [h + 'HandAt']: [h === 'l' ? H[0] : -H[0], 3.5 + lift, pos[h + 'H'] - dir * step / 2], [f + 'FootAt']: [f === 'l' ? F[0] : -F[0], 7 + lift, pos[f + 'F'] - dir * step / 2] });
    if (i < 3) ks.push({ t: t0 + 0.25, at: [0, hipY, z0 + dir * step / 2], [h + 'HandAt']: [h === 'l' ? H[0] : -H[0], 3.5, pos[h + 'H']], [f + 'FootAt']: [f === 'l' ? F[0] : -F[0], 7, pos[f + 'F']] });
    at.push(z0 + dir * step / 2);
  });
  return ks;
};
Object.assign(DEMOS, {
  plyoPush: { dur: 1.7, cam: { a: 1.3, d: 420, look: [0, 30, -45] }, keys: [
    { t: 0, at: PR(68, 63), rot: [68, 0, 0], ...HANDS(24, 3.5, 0), ...PRESS, lL: [0, 4, 0, 58], rL: [0, 4, 0, 58] },
    { t: 0.38, at: PR(85, 19), rot: [85, 0, 0], lL: [0, 4, 0, 72], rL: [0, 4, 0, 72] },
    { t: 0.5, at: PR(62, 74), rot: [62, 0, 0], ...HANDS(24, 16, 2), lL: [0, 4, 0, 55], rL: [0, 4, 0, 55], ease: 'out' },
    { t: 0.62, at: PR(70, 58), rot: [70, 0, 0], ...HANDS(24, 3.5, 0), lL: [0, 4, 0, 60], rL: [0, 4, 0, 60], ease: 'in' },
    { t: 0.8, at: PR(68, 63), rot: [68, 0, 0], lL: [0, 4, 0, 58], rL: [0, 4, 0, 58] },
  ] },
  rotPower: alias('rotThrow', { props: {} }),
  broadJump: { dur: 2.6, cam: { a: 1.5, d: 560, fit: 330, look: [0, 90, 58] }, keys: [
    { t: 0, at: [0, 94, 0], rot: [2, 0, 0], ...FEET(15, 7, 0), lA: [30, 90, 20], rA: [30, 90, 20] },
    { t: 0.14, at: [0, 66, -12], rot: [40, 0, 0], spine: [10, 0, 0], neck: [-15, 0, 0], lA: [-45, 90, 15], rA: [-45, 90, 15] },
    { t: 0.24, at: [0, 104, 22], rot: [24, 0, 0], spine: [0, 0, 0], neck: [0, 0, 0], ...FEET(15, 16, 6, 55), lA: [150, 90, 15], rA: [150, 90, 15], ease: 'out' },
    { t: 0.34, at: [0, 108, 64], rot: [16, 0, 0], ...FEET(15, 42, 58, 10), lA: [110, 90, 20], rA: [110, 90, 20] },
    { t: 0.44, at: [0, 64, 108], rot: [38, 0, 0], spine: [10, 0, 0], neck: [-15, 0, 0], ...FEET(15, 7, 118), lA: [70, 90, 25], rA: [70, 90, 25], ease: 'in' },
    { t: 0.6, at: [0, 94, 116], rot: [3, 0, 0], spine: [0, 0, 0], neck: [0, 0, 0], lA: [10, 90, 15], rA: [10, 90, 15] },
    { t: 0.93, at: [0, 94, 116], rot: [3, 0, 0] },
  ] },
  pauseJump: { dur: 3, cam: { a: 1.2, d: 480, fit: 270, look: [0, 100, 0] }, keys: [
    { t: 0, at: [0, 66, -12], rot: [34, 0, 0], ...FEET(16, 7, 0), lFootOut: 15, rFootOut: 15, lA: [-25, 90, 20], rA: [-25, 90, 20] },
    { t: 0.28, at: [0, 66, -12], rot: [34, 0, 0], lA: [-30, 90, 20], rA: [-30, 90, 20] },
    { t: 0.4, at: [0, 114, 0], rot: [2, 0, 0], ...FEET(16, 28, 2, 40), lA: [120, 90, 20], rA: [120, 90, 20], ease: 'out' },
    { t: 0.54, at: [0, 72, -8], rot: [28, 0, 0], ...FEET(16, 7, 0), lA: [50, 90, 40], rA: [50, 90, 40], ease: 'in' },
    { t: 0.7, at: [0, 94, 0], rot: [2, 0, 0], lA: [10, 90, 20], rA: [10, 90, 20] },
    { t: 0.8, at: [0, 94, 0], rot: [2, 0, 0] },
  ] },
  proneY: { dur: 3.2, cam: { a: 1.2, d: 420, look: [0, 20, 10] }, keys: [
    { t: 0, at: [0, 11, 0], rot: [90, 0, 0], lL: [0, 6, 0, 60], rL: [0, 6, 0, 60], lA: [150, -10, 5], rA: [150, -10, 5] },
    { t: 0.22, at: [0, 12, 0], rot: [87, 0, 0], spine: [-18, 0, 0], neck: [-4, 0, 0], lA: [152, -18, 5], rA: [152, -18, 5] },
    { t: 0.45, lA: [45, -10, 110], rA: [45, -10, 110] },
    { t: 0.6, lA: [45, -10, 110], rA: [45, -10, 110] },
    { t: 0.78, lA: [152, -18, 5], rA: [152, -18, 5] },
    { t: 0.92, at: [0, 11, 0], rot: [90, 0, 0], spine: [0, 0, 0], neck: [0, 0, 0], lA: [150, -10, 5], rA: [150, -10, 5] },
  ] },
  reverseLunge: alias('lunge'),
  ghostSkip: alias('skipping', { props: {} }),
  shadowStraights: alias('bagStraights', { gloves: false, props: {} }),
  shadowHooks: alias('bagHooks', { gloves: false, props: {} }),
  lineSlips: alias('ropeSlips', { props: {} }),
  shadowRound: alias('bagRound', { gloves: false, props: {} }),
  shadowOutput: alias('maxOutput', { gloves: false, props: {} }),
  shadowEasy: { dur: 5, combo: '1 → step back → 1-2 → pivot → 1', pace: 'slow', cam: { a: 1.0, d: 460 } },
  floorLadder: alias('ladder', { props: {} }),
  twistBW: alias('russianTwist', { props: {} }),
  sprintSpot: { dur: 0.4, cam: { a: 1.1 }, keys: [
    RUN({ t: 0, rot: [2, 0, 0], lL: [85, 4, 105, 25], rL: [-4, 4, 6, 20], lA: [-40, 90, 90], rA: [55, 90, 95] }),
    RUN({ t: 0.25, rot: [2, 0, 0], lL: [30, 4, 50, 15], rL: [30, 4, 50, 15], lA: [5, 90, 90], rA: [5, 90, 90] }),
    RUN({ t: 0.5, rot: [2, 0, 0], lL: [-4, 4, 6, 20], rL: [85, 4, 105, 25], lA: [55, 90, 95], rA: [-40, 90, 90] }),
    RUN({ t: 0.75, rot: [2, 0, 0], lL: [30, 4, 50, 15], rL: [30, 4, 50, 15], lA: [5, 90, 90], rA: [5, 90, 90] }),
  ] },
  mountainClimber: { dur: 0.9, cam: { a: 1.3, d: 420, look: [0, 30, -45] }, keys: [
    { t: 0, at: PR(68, 63), rot: [68, 0, 0], ...HANDS(24, 3.5, 0), ...PRESS, lL: [112, 4, 122, 30], rL: [0, 4, 0, 58] },
    { t: 0.5, lL: [0, 4, 0, 58], rL: [112, 4, 122, 30] },
  ] },
  crossTaps: { dur: 1.5, cam: { a: 0.55, d: 420 }, keys: [
    { t: 0, at: [0, 94, 0], rot: [4, 0, 0], spine: [22, 0, 15], lL: [90, 4, 95, 10], rL: [2, 6, 4, 0], rHandAt: [8, 97, 40], lHandAt: [26, 100, 6], lElbPole: [0.6, -1, 0.2], rElbPole: [-0.6, -1, 0.2] },
    { t: 0.25, rot: [2, 0, 0], spine: [4, 0, 0], lL: [2, 6, 4, 0], rHandAt: [-22, 100, 12], lHandAt: [22, 100, 12] },
    { t: 0.5, rot: [4, 0, 0], spine: [22, 0, -15], rL: [90, 4, 95, 10], lHandAt: [-8, 97, 40], rHandAt: [-26, 100, 6] },
    { t: 0.75, rot: [2, 0, 0], spine: [4, 0, 0], rL: [2, 6, 4, 0], rHandAt: [-22, 100, 12], lHandAt: [22, 100, 12] },
  ] },
  heelTaps: { dur: 1.5, cam: { a: 2.2, d: 420 }, keys: [
    { t: 0, at: [0, 89, 0], rot: [0, 0, 0], spine: [4, 14, -22], lL: [0, 10, 130, 40], rL: [10, 6, 20, 5], rHandAt: [10, 84, -34], rElbPole: [-1, 0, -0.4], lA: [30, 30, 40], lHandAt: [16, 100, -10] },
    { t: 0.25, at: [0, 93, 0], spine: [0, 0, 0], lL: [4, 6, 8, 0], rL: [4, 6, 8, 0], rHandAt: [-16, 100, -10], lHandAt: [16, 100, -10] },
    { t: 0.5, at: [0, 89, 0], spine: [4, -14, 22], rL: [0, 10, 130, 40], lL: [10, 6, 20, 5], lHandAt: [-10, 84, -34], lElbPole: [1, 0, -0.4], rHandAt: [-16, 100, -10] },
    { t: 0.75, at: [0, 93, 0], spine: [0, 0, 0], lL: [4, 6, 8, 0], rL: [4, 6, 8, 0], lHandAt: [16, 100, -10] },
  ] },
  callTouch: { dur: 2.2, side: true, cam: { a: 0.9, d: 420, look: [0, 85, 10] }, keys: [
    { t: 0, at: [0, 90, 0], rot: [6, 0, 0], lFootAt: [13, 7, 14], rFootAt: [-13, 7, -22], rFootPoint: 25, lHandAt: [10, 142, 26], lElbPole: [0.3, -1, 0], rA: [30, 70, 140, 0] },
    { t: 0.3, at: [0, 90, 0], rot: [6, 0, 0] },
    { t: 0.44, at: [4, 56, -4], rot: [40, 0, 8], spine: [15, 8, 0], neck: [-25, 0, 0], lHandAt: [34, 3.5, 34], lHand: 'plant', ease: 'out' },
    { t: 0.52, at: [4, 56, -4], rot: [40, 0, 8] },
    { t: 0.68, at: [0, 90, 0], rot: [6, 0, 0], spine: [0, 0, 0], neck: [0, 0, 0], lHandAt: [10, 142, 26], lHand: null, ease: 'in' },
  ] },
  bearCrawl: { dur: 3.2, cam: { a: 1.3, d: 460, look: [0, 35, 15] }, keys: crawlKeys({ lElbPole: [0.5, 0, -0.5], rElbPole: [-0.5, 0, -0.5], lHand: 'plant', rHand: 'plant', lFootPoint: 62, rFootPoint: 62, neck: [-20, 0, 0] }, 52, 78, [20, 48], [14, -38], 20) },
  crabWalk: { dur: 3.2, cam: { a: 1.2, d: 460, look: [0, 35, 0] }, keys: crawlKeys({ lElbPole: [0, 0, -1], rElbPole: [0, 0, -1], lHand: ['plant', 165], rHand: ['plant', 165], neck: [20, 0, 0], lKneePole: [0, 1, 0.3], rKneePole: [0, 1, 0.3] }, 40, -62, [22, -50], [15, 42], -18) },
  inchworm: { dur: 6, cam: { a: 1.45, d: 520, fit: 300, look: [0, 60, 55] }, keys: [
    { t: 0, at: [0, 94, 0], rot: [2, 0, 0], ...FEET(13, 7, 0), lA: [8, 20, 12], rA: [8, 20, 12] },
    { t: 0.14, at: [0, 86, -10], rot: [100, 0, 0], spine: [25, 0, 0], neck: [-10, 0, 0], ...HANDS(18, 3.5, 28) },
    { t: 0.22, lHandAt: [18, 3.5, 62], at: [0, 76, 8], rot: [92, 0, 0], spine: [15, 0, 0] },
    { t: 0.28, rHandAt: [-18, 3.5, 62] },
    { t: 0.34, lHandAt: [18, 3.5, 96], at: [0, 62, 46], rot: [78, 0, 0], spine: [6, 0, 0], neck: [-25, 0, 0], ...{ lFootPoint: 30, rFootPoint: 30 } },
    { t: 0.4, rHandAt: [-18, 3.5, 96] },
    { t: 0.46, lHandAt: [22, 3.5, 122], at: PR(66, 62, 122), rot: [66, 0, 0], spine: [0, 0, 0], neck: [-30, 0, 0], lFootPoint: 60, rFootPoint: 60 },
    { t: 0.52, rHandAt: [-22, 3.5, 122] },
    { t: 0.62, at: PR(66, 62, 122), rot: [66, 0, 0] },
    { t: 0.68, rHandAt: [-18, 3.5, 96], at: [0, 62, 46], rot: [78, 0, 0], spine: [6, 0, 0], lFootPoint: 30, rFootPoint: 30 },
    { t: 0.74, lHandAt: [18, 3.5, 96] },
    { t: 0.8, rHandAt: [-18, 3.5, 62], at: [0, 76, 8], rot: [92, 0, 0], spine: [15, 0, 0], lFootPoint: 0, rFootPoint: 0 },
    { t: 0.85, lHandAt: [18, 3.5, 62] },
    { t: 0.9, at: [0, 86, -10], rot: [100, 0, 0], spine: [25, 0, 0], neck: [-10, 0, 0], lHandAt: [18, 3.5, 28], rHandAt: [-18, 3.5, 28] },
  ] },
  pikeHold: { dur: 4, cam: { a: 1.45, d: 460, fit: 260, look: [0, 50, 45] }, keys: [
    { t: 0, at: [0, 85, 35], rot: [135, 0, 0], spine: [-8, 0, 0], neck: [-10, 0, 0], ...FEET(13, 7, 0, 18), ...HANDS(22, 3.5, 95), lElbPole: [0.6, 0, 0.6], rElbPole: [-0.6, 0, 0.6] },
    { t: 0.5, at: [0, 87, 34], rot: [134, 0, 0] },
  ] },
  lyingKnee: { dur: 2.6, cam: { a: 1.45, d: 400, look: [0, 25, 10] }, keys: [
    { t: 0, at: [0, 11, 0], rot: [-90, 0, 0], lL: [40, 4, 80, 20], rL: [40, 4, 80, 20], lA: [12, 25, 5], rA: [12, 25, 5], lRoll: 0.5, rRoll: 0.5 },
    { t: 0.4, at: [0, 14, -2], rot: [-104, 0, 0], spine: [14, 0, 0], neck: [10, 0, 0], lL: [98, 4, 105, 20], rL: [98, 4, 105, 20], lA: [30, 25, 5], rA: [30, 25, 5], ease: 'out' },
    { t: 0.5, at: [0, 14, -2], rot: [-104, 0, 0] },
    { t: 0.92, at: [0, 11, 0], rot: [-90, 0, 0], spine: [0, 0, 0], neck: [0, 0, 0], lL: [40, 4, 80, 20], rL: [40, 4, 80, 20], lA: [12, 25, 5], rA: [12, 25, 5], ease: 'in' },
  ] },
});
DEMOS.airSquat = { dur: 2.6, cam: { a: 1.2, d: 440, fit: 250, look: [0, 85, 0] }, keys: [
  { t: 0, at: [0, 94, 0], rot: [2, 0, 0], ...FEET(16, 7, 0), lFootOut: 15, rFootOut: 15, lA: [10, 90, 20], rA: [10, 90, 20] },
  { t: 0.4, at: [0, 60, -16], rot: [38, 0, 0], spine: [8, 0, 0], neck: [-25, 0, 0], lA: [85, 90, 10], rA: [85, 90, 10], lKneePole: [0.3, 0, 1], rKneePole: [-0.3, 0, 1] },
  { t: 0.5, at: [0, 60, -16], rot: [38, 0, 0] },
  { t: 0.9, at: [0, 94, 0], rot: [2, 0, 0], spine: [0, 0, 0], neck: [0, 0, 0], lA: [10, 90, 20], rA: [10, 90, 20] },
] };
