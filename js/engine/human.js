// Realistic people for CORNER, sculpted entirely in code.
// A body is built from blended anatomical shapes (rib cage, pecs, lats, deltoids, biceps, quads,
// calves...), meshed with surface nets and skinned to a 19-bone skeleton that is driven every frame
// by the same joints the rest of the engine already produces. Heads are sculpted separately at a
// much finer resolution: skull, brow, cheekbones, nose, lips, ears, eyelids, real eyeballs, hair,
// beards. Kit (vests, satin shorts, boots, gloves, mitts, headguards, caps) is built the same way.
import * as THREE from '../../vendor/three.min.js';
import { ik2, BONES, mittFacing } from './rig.js';
import { buildMH, vertexNormals } from './mhchar.js';
import { baseReady } from './mhbase.js';
import { GLOVE_MODELS } from '../../data/gloves.js';
import { emblemD, wordD } from './emblem.js';
import {
  V, cone, ell, sphere, rbox, mirrorPrim, field, mesh, sampler, primDist, fbm3, noise3, rotX, rotY, rotZ, rmul, smin, smax, refine, bump,
} from './sdf.js';

export const BONE_LIST = ['pelvis', 'spine', 'chest', 'neck', 'head', 'lClav', 'lUpper', 'lFore', 'lHand', 'rClav', 'rUpper', 'rFore', 'rHand', 'lThigh', 'lShin', 'lFoot', 'rThigh', 'rShin', 'rFoot'];
const BI = Object.fromEntries(BONE_LIST.map((b, i) => [b, i]));
const MIRROR_BONE = { lClav: 'rClav', lUpper: 'rUpper', lFore: 'rFore', lHand: 'rHand', lThigh: 'rThigh', lShin: 'rShin', lFoot: 'rFoot' };

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const orthN = (v, n) => V.norm(V.sub(v, V.mul(n, V.dot(v, n))));

// ---------- skeleton frames from joints ----------
function frYX(o, Y, Xh) { const X = orthN(Xh, Y); return { o, X, Y, Z: V.cross(X, Y) }; }
function frYZ(o, Y, Zh) {
  let X = V.cross(Y, Zh);
  if (V.len(X) < 1e-6) X = V.cross(Y, [0, 0, 1]);
  X = V.norm(X);
  return { o, X, Y, Z: V.cross(X, Y) };
}
function rotAbout(f, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const X = V.add(V.mul(f.X, c), V.mul(f.Z, -s));
  const Z = V.add(V.mul(f.X, s), V.mul(f.Z, c));
  return { o: f.o, X, Y: f.Y, Z };
}
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// Carry the glove from a forward punch onto the current forearm by
// the shortest rotation. Projecting "down" onto an upright wrist can
// flip its sign as the hand crosses the elbow. This basis keeps the
// thumb and back at right angles, even in a vertical guard.
export function gloveBack(fY, side, forward, sgn, roll = 0.35, up = V.cross(forward, side)) {
  const back = V.add(V.mul(side, sgn * Math.cos(roll)), V.mul(up, Math.sin(roll)));
  const d = 1 + V.dot(forward, fY);
  // An exercise can point straight backwards, with no unique turn.
  if (d < 1e-5) return orthN(back, fY);
  return V.sub(back, V.mul(V.add(forward, fY), V.dot(back, fY) / d));
}

// opt: {lRoll, rRoll (fist turn, radians: 0 = thumb up, PI/2 = palm down), look: world point}
export function boneFrames(J, opt = {}, bindTw) {
  const up = [0, 1, 0];
  const spineY = V.norm(V.sub(J.neck, J.hip));
  const hipX = V.norm(V.sub(J.lHip, J.rHip));
  const shX = V.norm(V.sub(J.lSh, J.rSh));
  const F = {};
  // posed bodies that lie down, hang or turn over (exercise.js) say where their pelvis, head and feet point
  F.pelvis = frYX(J.hip, J.pelvisUp || V.norm(V.lerp(spineY, up, 0.5)), hipX);
  F.spine = frYX(V.lerp(J.hip, J.neck, 0.32), spineY, V.add(hipX, shX));
  F.chest = frYX(V.lerp(J.hip, J.neck, 0.6), spineY, shX);
  const hUp = V.norm(V.sub(J.head, J.neck));
  F.neck = frYX(J.neck, hUp, shX);
  const headY = J.headUp || V.norm(V.lerp(hUp, up, 0.4));
  const bodyF = F.chest.Z;
  const look = opt.look ? orthN(V.sub(opt.look, J.head), [0, 1, 0]) : bodyF;
  const hz = J.headFwd || V.norm(V.add(V.mul(look, 0.65), V.mul(bodyF, 0.35)));
  F.head = frYZ(J.head, headY, hz);
  const tw = {};
  for (const s of ['l', 'r']) {
    const sgn = s === 'l' ? 1 : -1;
    const base = V.add(J.neck, V.mul(F.chest.Y, -4));
    F[s + 'Clav'] = frYZ(base, V.norm(V.sub(J[s + 'Sh'], base)), F.chest.Z);
    const sh = J[s + 'Sh'], el = J[s + 'El'], hd = J[s + 'Hand'];
    const uY = V.norm(V.sub(el, sh));
    const fY = V.norm(V.sub(hd, el));
    const fb = V.sub(fY, V.mul(uY, V.dot(fY, uY)));
    const fall = V.add(F.chest.Z, V.mul(F.chest.Y, 0.6));
    const fallP = orthN(fall, uY);
    F[s + 'Upper'] = frYZ(sh, uY, V.add(fb, V.mul(fallP, 0.12)));
    const hinge = frYX(el, fY, F[s + 'Upper'].X);
    // Explicit hand axes take precedence for exercise poses.
    F[s + 'Hand'] = J[s + 'HandY'] ? frYZ(hd, J[s + 'HandY'], J[s + 'HandZ'])
      : frYZ(hd, fY, gloveBack(fY, F.chest.X, F.chest.Z, sgn, opt[s + 'Roll'], spineY));
    // forearm carries half the twist between the elbow hinge and the hand
    const hz2 = F[s + 'Hand'].Z;
    const phi = Math.atan2(V.dot(V.cross(hinge.Z, hz2), fY), V.dot(hinge.Z, hz2));
    tw[s] = phi;
    const ref = bindTw ? bindTw[s] : phi;
    F[s + 'Fore'] = rotAbout(hinge, -wrapA(phi - ref) * 0.5);
    // legs
    const hp = J[s + 'Hip'], kn = J[s + 'Kn'], an = J[s + 'Ank'], toe = J[s + 'Toe'];
    const tY = V.norm(V.sub(kn, hp));
    const sY = V.norm(V.sub(an, kn));
    const fUp = J[s + 'FootUp'];
    const footF = fUp ? orthN(V.sub(toe, an), fUp) : V.norm([toe[0] - an[0], 0.0001, toe[2] - an[2]]);
    const kb = V.sub(sY, V.mul(tY, V.dot(sY, tY)));
    F[s + 'Thigh'] = frYZ(hp, tY, V.add(V.mul(kb, -1), V.mul(orthN(footF, tY), 0.25)));
    F[s + 'Shin'] = frYX(kn, sY, F[s + 'Thigh'].X);
    const sole = opt.bootContact?.[s], heel = J[s + 'Heel'];
    if (sole?.front > 0 && heel && !fUp) {
      // Use the boot's own bind slope at rest. Roll about the front
      // edge on a heel raise, translating toe and heel together on a step.
      // The correction affects only the shoe bone, leaving joint targets,
      // punch reach, the skeleton's root and explicit exercise poses intact.
      const rise = Math.max(0, heel[1] - toe[1]);
      const roll = Math.atan2(Math.min(rise, BONES.maxHeelRise), sole.front);
      const pitch = sole.slope + roll, horizontal = Math.cos(pitch);
      const height = sole.height * Math.cos(roll) + sole.front * Math.sin(roll);
      const floor = toe[1] - 0.5 + Math.max(0, rise - BONES.maxHeelRise);
      const origin = [an[0], floor + height, an[2]];
      const dir = [footF[0] * horizontal, -Math.sin(pitch), footF[2] * horizontal];
      F[s + 'Foot'] = frYZ(origin, dir, up);
    } else {
      F[s + 'Foot'] = frYZ(an, V.norm(V.sub(toe, an)), fUp || up);
    }
  }
  F._tw = tw;
  return F;
}

// ---------- bind pose ----------
export function bindJoints() {
  const hip = [0, 93, 0], neck = [0, 145, 0], head = [0, 159.5, 1.5];
  const lSh = [19, 141, 0];
  const lEl = V.add(lSh, V.mul(V.norm([0.3, -0.84, 0.45]), BONES.upperArm));
  const lHand = V.add(lEl, V.mul(V.norm([-0.14, 0.36, 0.92]), BONES.foreArm));
  const lHip = [10, 93, 0];
  const lAnk = [11.5, 7, 1.5];
  const [lKn] = ik2(lHip, lAnk, 45, 45, [0, 0, 1]);
  const lToe = [11.5 + Math.sin(0.12) * 14, 0.5, 1.5 + Math.cos(0.12) * 14];
  const lHeel = [11.5, 0.5, 1.5];
  const J = { hip, neck, head, lSh, lEl, lHand, lHip, lKn, lAnk, lToe, lHeel };
  for (const k of ['Sh', 'El', 'Hand', 'Hip', 'Kn', 'Ank', 'Toe', 'Heel']) J['r' + k] = V.mirror(J['l' + k]);
  return J;
}
const BJ = bindJoints();
const BF = boneFrames(BJ, { lRoll: 0.35, rRoll: 0.35 });
const BIND_TW = BF._tw;

// point in a bone's bind frame: t along the bone (0..1 of len), x, z offsets (cm)
function at(bone, t, len, x = 0, z = 0) {
  const f = BF[bone];
  return V.add(V.add(V.add(f.o, V.mul(f.Y, t * len)), V.mul(f.X, x)), V.mul(f.Z, z));
}
const R_OF = (bone) => [BF[bone].X, BF[bone].Y, BF[bone].Z];
const IDENT_R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

// ---------- body sculpt ----------
// Every primitive carries the bone that moves it. Primitives with op 'w' only steer skin weights.
function bodyPrims(style) {
  const b = style.build || 1;
  const gb = Math.sqrt(b);
  const P = [];
  const add = (p, bone, extra = {}) => { p.bone = bone; Object.assign(p, extra); P.push(p); return p; };
  const both = (p, bone, extra = {}) => {
    add(p, bone, extra);
    const m = mirrorPrim({ ...p, bone, ...extra });
    m.bone = MIRROR_BONE[bone] || bone;
    if (extra.alt) m.alt = MIRROR_BONE[extra.alt] || extra.alt;
    P.push(m);
  };
  // ---- torso masses (all unions first; grooves are cut afterwards) ----
  add(ell([0, 127, -0.8], [14.6 * b, 15.4, 10.4 * b]), 'chest', { k: 0 });
  add(ell([0, 137.6, -2.4], [15.2 * b, 6.4, 8.2 * b]), 'chest', { k: 4 });
  // pectorals: a plate with a crisp lower border, a softer clavicular head, a tendon into the arm
  both(ell([7.6, 130.4, 6.7], [7.6 * b, 5.4, 3.3 * gb], rotZ(-0.2)), 'chest', { k: 1.3 });
  both(ell([7.0, 135.6, 5.0], [6.6 * b, 3.8, 2.7 * gb], rotZ(-0.1)), 'chest', { k: 3 });
  both(cone([12.2, 132.6, 5.0], [16.4 * b, 136.2, 2.4], 2.3, 1.7), 'chest', { k: 1.8 });
  // lats, shoulder blades, rotator cuff, spinal erectors
  both(ell([12.2, 124, -3.6], [5.2 * b, 12.5, 7.0]), 'chest', { k: 4 });
  both(ell([7.8, 132.4, -8.5], [5.4 * b, 7.0, 2.4], rotZ(0.15)), 'chest', { k: 2.5 });
  both(ell([11.0, 130.2, -8.0], [3.4, 3.0, 2.2]), 'chest', { k: 2 });
  both(cone([2.7, 121, -9.0], [2.5, 98, -8.4], 2.1, 2.5), 'spine', { k: 2.4 });
  // abdomen: waist, rectus slab, obliques
  add(ell([0, 109, 0.3], [13.2 * b, 13.5, 9.4 * b]), 'spine', { k: 6 });
  add(ell([0, 111.5, 7.9], [7.0 * gb, 14.5, 2.2]), 'spine', { k: 3 });
  both(ell([11.4, 104.5, 0.4], [4.6 * b, 8.4, 7.1 * b]), 'spine', { k: 5 });
  // pelvis and glutes
  add(ell([0, 92, -0.6], [15.4 * b, 10.5, 10 * b]), 'pelvis', { k: 6 });
  both(ell([7.4, 88.5, -6.3], [7.8 * b, 9.2, 6.6 * b]), 'pelvis', { k: 4 });
  both(ell([14.2, 90, -1], [4.6 * b, 7.5, 7.0]), 'pelvis', { k: 4 });
  // ---- grooves ----
  const SUB = { op: 'sub' };
  add(cone([0, 136.5, 10.2], [0, 125.5, 10.5], 0.5, 0.45, SUB), 'chest', { k: 1.4 });           // sternum
  for (const y of [126.6, 122.9, 119.2]) both(cone([13.7 * b, y + 1.7, 1.6], [11.7 * b, y - 1.6, 6.1], 0.22, 0.2, SUB), 'chest', { k: 0.9 });  // serratus slips
  add(cone([0, 141, -10.9], [0, 98, -9.5], 0.75, 0.7, SUB), 'chest', { k: 1.8, alt: 'spine' });  // spine
  add(cone([0, 124.6, 10.5], [0, 103, 10.15], 0.34, 0.34, SUB), 'spine', { k: 1.2 });            // linea alba
  for (const [y, dy] of [[120.6, 0.7], [114.6, 0.5], [108.7, 0.3]]) both(cone([0.3, y, 10.75], [6.6, y + dy, 9.4], 0.3, 0.26, SUB), 'spine', { k: 1.8 });  // tendinous lines
  both(cone([7.3 * gb, 123, 8.45], [5.6 * gb, 98, 9.25], 0.4, 0.4, SUB), 'spine', { k: 1.9 });     // edge of the rectus
  add(ell([0, 104.2, 9.9], [0.62, 0.8, 1.0], IDENT_R, SUB), 'spine', { k: 0.45 });               // navel
  both(cone([10.2, 101.5, 6.4], [4.4, 91.5, 9.2], 0.45, 0.45, SUB), 'spine', { k: 1.6, alt: 'pelvis' });  // V-lines
  // trapezius (neck to shoulder) and collarbones
  both(cone([0, 147.5, -4.2], [14.0 * b, 143.2, -2.6], 3.4 * b, 2.4), 'lClav', { k: 3.2, alt: 'chest' });
  both(ell([6.8, 143.2, 1.2], [7.2 * b, 3.0, 4.2]), 'lClav', { k: 3, alt: 'chest' });              // fill above the collarbone
  both(cone([2.4, 143.4, 4.2], [16.0 * b, 144.8, 0.8], 0.85, 1.0), 'lClav', { k: 2.6, alt: 'chest' });
  // neck (the head mesh carries the upper neck)
  add(cone([0, 137, -1.8], [0, 152, -0.4], 6.0 * gb, 4.7 * gb), 'neck', { k: 2.6 });
  both(cone([3.6, 152, -0.2], [1.6, 142.5, 4.2], 1.5, 1.3), 'neck', { k: 1.8 });
  // arms (left, mirrored). Upper-arm frame: -X lateral, +Z front.
  const UA = BONES.upperArm, FA = BONES.foreArm - 4, TH = BONES.thigh, SH = BONES.shin;
  both(ell(at('lUpper', 0.07, UA, -0.9, 0.2), [5.5 * b, 6.9, 5.9 * b], R_OF('lUpper')), 'lUpper', { k: 3, alt: 'lClav', soft: 2.2 });  // deltoid cap
  both(cone(at('lUpper', 0.14, UA, -1.7, 0.2), at('lUpper', 0.47, UA, -1.0, 0.3), 3.4 * b, 1.3), 'lUpper', { k: 1.6 });                  // deltoid taper
  both(cone(at('lUpper', 0.05, UA), at('lUpper', 0.97, UA), 4.5 * b, 3.5), 'lUpper', { k: 2 });
  both(ell(at('lUpper', 0.56, UA, 0.2, 2.0), [3.3 * b, 7.0, 3.0 * b], R_OF('lUpper')), 'lUpper', { k: 1.6 });         // biceps
  both(ell(at('lUpper', 0.42, UA, -1.6, -1.6), [2.6 * b, 6.6, 2.6 * b], R_OF('lUpper')), 'lUpper', { k: 1.6 });       // triceps, lateral head
  both(ell(at('lUpper', 0.47, UA, 0.9, -2.2), [2.7 * b, 8.0, 2.8 * b], R_OF('lUpper')), 'lUpper', { k: 1.8 });        // triceps, long head
  both(ell(at('lUpper', 0.8, UA, -2.4, 0.6), [1.8, 5.0, 2.2], R_OF('lUpper')), 'lUpper', { k: 1.6 });                   // brachialis
  both(sphere(BJ.lEl, 3.4), 'lFore', { k: 2, alt: 'lUpper', soft: 2.4 });
  both(cone(at('lFore', 0.04, FA), at('lFore', 0.97, FA), 3.8, 2.6), 'lFore', { k: 2 });
  both(ell(at('lFore', 0.25, FA, -1.4, 0.4), [2.6, 7.4, 2.6], R_OF('lFore')), 'lFore', { k: 1.8 });                   // brachioradialis
  both(ell(at('lFore', 0.27, FA, 1.2, 1.0), [2.5, 7.6, 2.3], R_OF('lFore')), 'lFore', { k: 1.8 });                    // flexors
  both(ell(at('lFore', 0.3, FA, 0.4, -1.6), [2.2, 7.0, 2.0], R_OF('lFore')), 'lFore', { k: 1.8 });                    // extensors
  // armpit guides (weights only)
  both(cone([13, 132, -1], [12, 122, 0], 3, 3, { op: 'w' }), 'chest', { soft: 1.6 });
  // bare hands (gloves and mitts cover them otherwise)
  if (!style.gloves && !style.mitts) {
    const hf = BF.lHand;
    both(rbox(V.add(hf.o, V.mul(hf.Y, 3.6)), [3.4, 3.4, 1.5], 1.3, R_OF('lHand')), 'lHand', { k: 1.5 });
    both(cone(V.add(V.add(hf.o, V.mul(hf.X, 3.2)), V.mul(hf.Z, -0.8)), V.add(V.add(V.add(hf.o, V.mul(hf.X, 3.0)), V.mul(hf.Z, -2.2)), V.mul(hf.Y, 5.2)), 1.2, 1.0), 'lHand', { k: 1.0 });
  }
  // legs
  both(cone(at('lThigh', 0.0, TH), at('lThigh', 1, TH), 8.4 * b, 5.3), 'lThigh', { k: 3 });
  both(ell(at('lThigh', 0.5, TH, -1.0, 2.2), [6.0 * b, 15, 5.0 * b], R_OF('lThigh')), 'lThigh', { k: 3 });
  both(ell(at('lThigh', 0.8, TH, 2.6, 1.5), [3.4 * b, 5, 3.3 * b], R_OF('lThigh')), 'lThigh', { k: 2 });
  both(ell(at('lThigh', 0.45, TH, 0, -2.6), [5.4 * b, 15, 4.5 * b], R_OF('lThigh')), 'lThigh', { k: 3 });
  both(ell(at('lThigh', 0.22, TH, 3.2, 0), [4.0, 10, 5.0], R_OF('lThigh')), 'lThigh', { k: 3 });
  both(sphere(BJ.lKn, 4.7), 'lShin', { k: 2.5, alt: 'lThigh', soft: 2.6 });
  both(ell(V.add(BJ.lKn, V.mul(BF.lThigh.Z, 4.2)), [2.4, 2.7, 1.3], R_OF('lShin')), 'lShin', { k: 1.4, alt: 'lThigh' });
  both(cone(at('lShin', 0.02, SH), at('lShin', 1, SH), 4.7, 3.2), 'lShin', { k: 2 });
  both(ell(at('lShin', 0.28, SH, 1.4, -3.1), [3.2 * b, 8.2, 3.4 * b], R_OF('lShin')), 'lShin', { k: 2.5 });
  both(ell(at('lShin', 0.3, SH, -1.6, -2.8), [2.9 * b, 7.6, 3.1 * b], R_OF('lShin')), 'lShin', { k: 2.5 });
  both(sphere(BJ.lAnk, 3.4), 'lFoot', { k: 1.6, alt: 'lShin' });
  both(rbox(V.add(BJ.lAnk, V.mul(BF.lFoot.Y, 7)), [3.6, 6.5, 1.8], 1.4, R_OF('lFoot')), 'lFoot', { k: 2 });
  return P;
}

// the upper neck belongs to the head mesh; these weights make both meshes bend the same way
function neckWeights(p) {
  const thr = 150.5 - 0.42 * p[2];
  const wh = sstep(thr - 2.5, thr + 0.6, p[1]);
  const rest = 1 - wh;
  const wn = rest * sstep(140.5, 145.5, p[1]);
  return [[BI.head, wh], [BI.neck, wn], [BI.chest, rest - wn]];
}

// ---------- skin weights ----------
function computeWeights(pos, idx, prims, opts = {}) {
  const n = pos.length / 3;
  const nb = BONE_LIST.length;
  const W = new Float32Array(n * nb);
  const wp = prims.filter((p) => p.bone && p.op !== 'sub');
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    if (opts.override) {
      const o = opts.override([x, y, z]);
      if (o) { for (const [b, w] of o) W[v * nb + b] += w; continue; }
    }
    let dmin = 1e9;
    const ds = new Float32Array(wp.length);
    for (let i = 0; i < wp.length; i++) {
      const d = primDist(wp[i], x, y, z) - (wp[i].op === 'w' ? 0.8 : 0);
      ds[i] = d;
      if (d < dmin) dmin = d;
    }
    for (let i = 0; i < wp.length; i++) {
      const p = wp[i];
      const s = p.soft || 1.3;
      const dd = ds[i] - dmin;
      if (dd > s * 5) continue;
      const w = Math.exp(-dd / s);
      if (p.alt) { W[v * nb + BI[p.bone]] += w * 0.5; W[v * nb + BI[p.alt]] += w * 0.5; }
      else W[v * nb + BI[p.bone]] += w;
    }
  }
  // smooth across the surface so joints bend softly
  const nbrs = Array.from({ length: n }, () => []);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    nbrs[a].push(b, c); nbrs[b].push(a, c); nbrs[c].push(a, b);
  }
  const passes = opts.smooth ?? 3;
  let A = W, B = new Float32Array(W.length);
  for (let it = 0; it < passes; it++) {
    for (let v = 0; v < n; v++) {
      const nn = nbrs[v];
      for (let k = 0; k < nb; k++) {
        let s = 0;
        for (let j = 0; j < nn.length; j++) s += A[nn[j] * nb + k];
        const own = A[v * nb + k];
        B[v * nb + k] = nn.length ? own * 0.5 + (s / nn.length) * 0.5 : own;
      }
    }
    const t = A; A = B; B = t;
  }
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    const row = [];
    for (let k = 0; k < nb; k++) { const w = A[v * nb + k]; if (w > 1e-4) row.push([k, w]); }
    row.sort((a, b) => b[1] - a[1]);
    const top = row.slice(0, 4);
    const tot = top.reduce((s, r) => s + r[1], 0) || 1;
    top.forEach((r, i) => { si[v * 4 + i] = r[0]; sw[v * 4 + i] = r[1] / tot; });
    if (!top.length) { si[v * 4] = BI.chest; sw[v * 4] = 1; }
  }
  return { si, sw };
}

// ---------- colour helpers ----------
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scl3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

function paint(pos, nrm, fn) {
  const n = pos.length / 3;
  const col = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const c = fn([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], [nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]]);
    col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2];
  }
  return col;
}

// subdivide only where the paint changes sharply (seams, piping, panel edges), so the edges stay crisp
// without a dense mesh everywhere; returns the refined mesh with its colours painted
// focus(x, y, z): after the first pass, only refine there (small lettering needs it, panel edges don't)
function paintCrisp(m, f, fn, passes = 1, thr = 0.1, focus = null) {
  for (let pass = 0; pass < passes; pass++) {
    const col = paint(m.pos, m.nrm, fn);
    const want = new Uint8Array(m.pos.length / 3);
    const I = m.idx;
    let any = 0;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      let d = 0;
      for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(col[a + k] - col[b + k]), Math.abs(col[b + k] - col[c + k]), Math.abs(col[a + k] - col[c + k]));
      if (d > thr && pass > 0 && focus && !focus(m.pos[a], m.pos[a + 1], m.pos[a + 2])) continue;
      if (d > thr) { want[I[t]] = want[I[t + 1]] = want[I[t + 2]] = 1; any = 1; }
    }
    if (!any) break;
    m = { ...m, ...refine(m, f, null, { want }) };
  }
  m.col = paint(m.pos, m.nrm, fn);
  return m;
}

// ambient occlusion from the sculpt itself: march along the normal and see how close other surfaces are
function bakeAO(pos, nrm, fOf, steps, k, minAO = 0.3) {
  const n = pos.length / 3, ao = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    const f = fOf(v);
    const px = pos[v * 3], py = pos[v * 3 + 1], pz = pos[v * 3 + 2];
    const nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2];
    // fields shaped with swells are not exact distances: rescale by the local gradient
    const e = 0.15, f0 = f(px, py, pz);
    const gl = Math.hypot(f(px + e, py, pz) - f0, f(px, py + e, pz) - f0, f(px, py, pz + e) - f0) / e;
    const gs = gl > 0.3 && gl < 3 ? 1 / gl : 1;
    let occ = 0, w = 1, ws = 0;
    for (const h of steps) {
      const d = (f(px + nx * h, py + ny * h, pz + nz * h) - f0) * gs;
      occ += w * Math.max(0, h - d) / h;
      ws += w; w *= 0.8;
    }
    ao[v] = Math.max(minAO, 1 - k * occ / ws);
  }
  return ao;
}
// skin darkens warmly in occlusion (light that does get in has bounced through skin)
function applyAO(col, ao, warm = true) {
  for (let v = 0; v < ao.length; v++) {
    const a = ao[v];
    col[v * 3] *= warm ? Math.pow(a, 0.8) : a;
    col[v * 3 + 1] *= a;
    col[v * 3 + 2] *= warm ? Math.pow(a, 1.12) : a;
  }
}

// drop triangles that are completely hidden under clothes
// separable box blur of a kept SDF grid (r cells each way, two passes)
function blurGrid(g, r) {
  const { nx, ny, nz } = g;
  let a = Float32Array.from(g.val), b = new Float32Array(a.length);
  const strides = [1, nx, nx * ny], dims = [nx, ny, nz];
  for (let pass = 0; pass < 2; pass++) {
    for (let ax = 0; ax < 3; ax++) {
      const st = strides[ax], n = dims[ax];
      for (let i = 0; i < a.length; i++) {
        const c = Math.floor(i / st) % n;
        let sum = 0, cnt = 0;
        for (let k = -r; k <= r; k++) { const q = c + k; if (q < 0 || q >= n) continue; sum += a[i + k * st]; cnt++; }
        b[i] = sum / cnt;
      }
      const t = a; a = b; b = t;
    }
  }
  return { ...g, val: a };
}

function cullCovered(m, covered) {
  const n = m.pos.length / 3;
  const hid = new Uint8Array(n);
  for (let v = 0; v < n; v++) hid[v] = covered([m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]]) ? 1 : 0;
  const out = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const a = m.idx[i], b = m.idx[i + 1], c = m.idx[i + 2];
    if (hid[a] && hid[b] && hid[c]) continue;
    out.push(a, b, c);
  }
  m.idx = new Uint32Array(out);
  return m;
}

// ---------- face sculpt (head-local: origin = head joint, x left, y up, z forward) ----------
function seeded(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function strHash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export function faceParams(style) {
  const r = seeded(strHash(style.seed || JSON.stringify([style.skin, style.hair, style.hairStyle, style.top, style.build, style.face || ''])));
  const j = (a) => (r() * 2 - 1) * a;
  const f = style.face || {};
  return {
    jaw: (f.jaw ?? 1) + j(0.08), chin: (f.chin ?? 1) + j(0.12), nose: (f.nose ?? 1) + j(0.12), noseW: (f.noseW ?? 1) + j(0.15),
    brow: (f.brow ?? 1) + j(0.15), cheek: (f.cheek ?? 1) + j(0.12), lips: (f.lips ?? 1) + j(0.15), eyeY: j(0.18), eyeSp: j(0.15),
    skull: (f.skull ?? 1) + j(0.04), ear: 1 + j(0.1), broken: f.broken ?? r() < 0.4,
  };
}

export const EYE_Z = 7.05;
export function headPrims(style, fp) {
  // Real adult proportions, head-local: y = 0 at the ear canal, eye line at y = 1.2, z = 0 at the ear canal.
  const P = [];
  const add = (p, tag, extra = {}) => { p.tag = tag; Object.assign(p, extra); P.push(p); return p; };
  const both = (p, tag, extra = {}) => { add(p, tag, extra); const m = mirrorPrim(p); m.tag = tag; Object.assign(m, extra); P.push(m); };
  const s = fp.skull, jw = fp.jaw, ch = fp.chin, N = fp.nose, NW = fp.noseW, L = fp.lips;
  const T = globalThis.FACE_TUNE || {};
  const kf = T.kf ?? 0.6;
  // Landmarks follow average adult male head measurements (cm): glabella z 9.6, nose tip z 12.2,
  // chin front z 10, jaw angles 10.6 apart, cheekbones 14 apart, skull 15.2 wide.
  // cranium + forehead + temples
  add(ell([0, 3.4, -0.9], [7.6 * s, 9.6 * s, 9.4 * s]), 'skull');
  add(ell([0, 7.2, -1.6], [7.0 * s, 5.8 * s, 8.0 * s]), 'skull', { k: 3.0 });
  add(ell([0, 5.5, 4.2], [5.9 * s, 6.2, 5.2]), 'skull', { k: 3.0 });
  if (T.oldTemple) both(ell([6.6, 4.2, 4.6], [1.2, 2.6, 2.6]), 'temple', { op: 'sub', k: 2.6 });
  // brow ridge: a soft bar above the eyes, strongest at the glabella
  both(cone([0, 3.1, 7.9], [4.4, 3.25, 7.25], 1.0 * fp.brow, 0.85 * fp.brow), 'brow', { k: 1.8 });
  add(ell([0, 2.0, 9.7], [0.95, 0.65, 0.5]), 'nasion', { op: 'sub', k: 0.9 });
  // mid-face (maxilla), cheekbones, jaw and chin as smooth masses...
  const kj = T.kj ?? 1;
  add(ell([0, -2.3, 5.4], [4.9 * jw, 4.8, 4.7]), 'face', { k: 3.0 * kj });
  both(cone([5.0, -0.55, 5.8], [6.35, 0.35, 1.6], 1.0, 0.7), 'cheekbone', { k: 2.2 });
  both(cone([4.3 * jw, -1.8, -0.7], [3.85 * jw, -6.3, 0.1], 1.2, 1.25), 'jaw', { k: 2.0 * kj });
  both(cone([3.8 * jw, -6.55, 0.4], [1.9 * jw, -9.25, 7.6], 1.3, 1.2), 'jaw', { k: 1.8 * kj });
  add(ell([0, -9.1 - 0.3 * (ch - 1), 8.75], [2.2 * ch, 1.3, 1.45]), 'chin', { k: 1.8 * kj });
  add(ell([0, -5.6, 7.2], [3.0, 2.6, 2.7]), 'muzzle', { k: 2.2 * kj });
  // lower face: the dental arch and the cheeks over it, so the face stays full out to the jaw
  add(ell([0, -6.0, 4.2], [5.0 * jw, 4.4, 5.2]), 'face', { k: 2.0 });
  both(ell([4.5, -3.0, 3.0], [1.6, 2.4, 2.6]), 'face', { k: 1.8 });
  // ...then shaped with soft swells and dents, so every form flows into the next
  const B = T.b ?? 1;
  both(bump([4.35, -0.95, 6.5], [1.7 * fp.cheek, 1.15, 1.5], 0.6 * B, rotY(0.45)), 'f');     // cheekbone (malar)
  both(bump([5.75, -0.1, 3.2], [0.8, 0.75, 2.0], 0.3 * B), 'f');                          // zygomatic arch
  both(bump([4.95 * jw, -3.9, 1.5], [1.1, 2.3, 1.8], 0.38 * B), 'f');                      // masseter
  both(bump([4.25, -3.7, 5.4], [1.6, 1.6, 1.4], (T.ucb ?? 0) * B), 'f');                  // under the cheekbone
  both(bump([2.95, -2.7, 7.7], [1.15, 1.3, 1.0], 0.28 * B), 'f');                           // cheek pad beside the nose
  both(bump([4.1 * jw, -6.9, 0.9], [0.9, 0.7, 1.0], 0.3 * B), 'f');                         // jaw angle
  add(bump([0, -8.85, 9.5], [1.3, 0.95, 0.9], 0.22 * B), 'f');                              // chin pad
  both(bump([5.3, 3.6, 4.8], [1.2, 1.6, 1.4], -0.3 * B), 'f');                              // temple
  const lu = (pt) => [pt[0], pt[1], pt[2]];
  both(cone(lu([0, -5.36, 10.15]), lu([1.25, -5.5, 9.72]), 0.56 * L, 0.5 * L), 'lipU', { k: 0.5 });
  both(cone(lu([1.25, -5.5, 9.72]), lu([2.4, -5.95, 8.45]), 0.5 * L, 0.18), 'lipU', { k: 0.5 });
  both(cone([0, -6.55, 9.8], [1.2, -6.45, 9.45], 0.68 * L, 0.6 * L), 'lipL', { k: 0.55 });
  both(cone([1.2, -6.45, 9.45], [2.35, -6.05, 8.45], 0.6 * L, 0.18), 'lipL', { k: 0.55 });
  both(cone([0, -5.98, 10.9], [1.3, -5.98, 10.35], 0.05, 0.05), 'slit', { op: 'sub', k: 0.22 });
  both(cone([1.3, -5.98, 10.35], [2.45, -6.0, 8.6], 0.05, 0.04), 'slit', { op: 'sub', k: 0.22 });
  add(ell([0, -4.6, 10.55], [0.34, 0.45, 0.2]), 'philtrum', { op: 'sub', k: 0.4 });
  add(ell([0, -7.8, 9.75], [1.6, 0.5, 0.45]), 'sulcus', { op: 'sub', k: 1.2 });
  // nose: bridge, tip, wings, columella
  const kink = fp.broken ? 0.24 : 0;
  add(cone([0, 1.6, 8.55], [kink, -2.4, 11.15 + 0.45 * (N - 1)], 0.6, 0.84 * NW), 'nose', { k: 0.9 });
  add(sphere([kink * 0.6, -2.75, 11.25 + 0.45 * (N - 1)], 0.95 * NW), 'nose', { k: 0.75 });
  both(ell([1.28 * NW, -3.65, 9.85], [0.76 * NW, 0.68, 0.92]), 'nose', { k: 0.65 });
  add(cone([0, -3.45, 10.95], [0, -4.0, 10.2], 0.4, 0.34), 'nose', { k: 0.45 });
  both(ell([0.6 * NW, -4.02, 9.95], [0.28 * NW, 0.14, 0.45], rotX(-0.55)), 'nostril', { op: 'sub', k: 0.15 });
  // eyes: orbit, lids, crease, a soft lower lid. Relaxed lids: the upper lid rests just over the top of the iris.
  const ey = 1.25 + fp.eyeY * 0.2, ex = 3.2 + fp.eyeSp * 0.12;
  const EZ = EYE_Z;
  both(ell([ex, ey + 0.15, EZ + 1.6], [1.95, 1.4, 1.6]), 'socket', { op: 'sub', k: 1.1 });
  both(sphere([ex, ey, EZ], 1.3), 'lid', { k: 0.3 });
  both(ell([ex + 0.05, ey - 0.68, EZ + 0.4], [1.15, 0.32, 0.8]), 'lid', { k: 0.5 });
  both(ell([ex + 0.06, ey - 0.06, EZ + 1.25], [1.47, 0.45, 1.4], rotZ(0.1)), 'opening', { op: 'sub', k: 0.12 });
  both(ell([ex, ey + 1.0, EZ + 0.9], [1.3, 0.09, 0.7]), 'crease', { op: 'sub', k: 0.3 });
  // ears: a flat body, a rim (helix) round the back, the bowl, the lobe and the tragus
  const E = fp.ear;
  const ER = rmul(rotX(0.22), rotZ(-0.12));
  both(ell([7.3, -0.2, -1.0], [0.6, 2.95 * E, 1.65 * E], ER), 'ear', { k: 0.5 });
  const rim = [[7.5, 2.9, -0.4], [7.7, 2.75, -1.5], [7.8, 1.9, -2.55], [7.82, 0.5, -2.85], [7.72, -1.1, -2.5], [7.55, -2.3, -1.75], [7.4, -3.0, -1.0]];
  for (let i = 0; i < rim.length - 1; i++) both(cone(rim[i], rim[i + 1], 0.38, 0.38), 'ear', { k: 0.9 });
  both(ell([7.3, -3.05, -0.75], [0.5, 0.85, 0.75]), 'ear', { k: 0.35 });
  both(ell([7.95, -0.35, -0.65], [0.45, 1.0, 0.85]), 'ear', { op: 'sub', k: 0.35 });
  both(ell([7.9, 1.2, -1.1], [0.3, 0.9, 0.5]), 'ear', { op: 'sub', k: 0.3 });
  both(ell([7.25, -0.5, 0.65], [0.38, 0.5, 0.35]), 'ear', { k: 0.3 });
  // neck: narrower than the jaw so the jaw line reads; the bottom tucks into the body
  add(cone([0, -5.5, -1.6], [0, -12.5, -1.5], 5.1, 5.35), 'neck', { k: 1.2 });
  add(cone([0, -12.5, -1.4], [0, -17.5, -1.4], 5.5, 4.4), 'neck', { k: 1.2 });
  add(ell([0, -10.9, 3.5], [0.85, 1.3, 0.75]), 'adam', { k: 0.9 });
  return P;
}

// hairline height by angle around the head (0 = front)
function hairlineY(x, z) {
  const th = Math.abs(Math.atan2(x, z));
  const K = [[0, 8.2], [0.5, 7.6], [0.9, 5.6], [1.2, 3.6], [1.45, 3.2], [1.75, 3.6], [2.1, -1.0], [2.6, -4.0], [Math.PI, -5.0]];
  for (let i = 1; i < K.length; i++) {
    if (th <= K[i][0]) { const u = (th - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); const e = u * u * (3 - 2 * u); return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * e; }
  }
  return -5.6;
}

// ---------- build everything for one style ----------
const CACHE = new Map();

export function buildHumanData(style) {
  const key = JSON.stringify(style);
  if (CACHE.has(key)) return CACHE.get(key);
  // the realistic body: the CC0 human base mesh, shaped and dressed in code (falls back to the sculpt)
  if (!style.sdf && baseReady()) {
    const tt = {};
    const t0 = (globalThis.performance || Date).now();
    const out = buildMH(style, { boneFrames, BONES, BONE_LIST, faceParams, hairlineY, tt });
    out.ms = (globalThis.performance || Date).now() - t0;
    out.tt = tt;
    CACHE.set(key, out);
    return out;
  }
  const t0 = (globalThis.performance || Date).now();
  const out = {};
  const b = style.build || 1;
  // real skin is less saturated than the colour pickers suggest: pull a little toward grey
  const skinC = (() => { const c = lin(style.skin || '#c99a74'); const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; return mix3(c, [l, l, l], 0.14); })();
  const hairC = lin(style.hair || '#1b1b1b');
  // ----- body -----
  const prims = bodyPrims(style);
  const fPrims = prims.filter((p) => p.op !== 'w');
  const bodyExact = field(fPrims);
  const cellB = style.cell || (style.bare ? 0.72 : 0.9);
  const TT = {}; const tick = (k, t) => { TT[k] = Math.round((globalThis.performance || Date).now() - t); };
  let tq = (globalThis.performance || Date).now();
  let body = mesh(bodyExact, [-36 * b - 2, -2, -18], [36 * b + 2, 156, 46], cellB, { margin: 4.5, keepGrid: true });
  const bodyF = sampler(body.grid);
  // cloth lies over the muscles rather than printing every groove: a blurred copy of the body field
  const blurF = sampler(blurGrid(body.grid, 2));
  const clothF = (x, y, z) => Math.min(bodyF(x, y, z), blurF(x, y, z));
  delete body.grid;
  tick('body', tq);
  // clothing regions (bind space). Negative = inside the garment.
  const shortsTop = 106, shortsHem = style.longPants ? 6 : 64;
  const torsoP = fPrims.filter((q) => ['chest', 'spine', 'pelvis', 'lClav', 'rClav'].includes(q.bone) && q.op !== 'sub');
  const armP = fPrims.filter((q) => ['lUpper', 'rUpper', 'lFore', 'rFore'].includes(q.bone));
  const minD = (list, p) => { let d = 1e9; for (const q of list) d = Math.min(d, primDist(q, p[0], p[1], p[2])); return d; };
  // >0 when the point belongs to an arm rather than the torso
  const armSide = (p) => minD(torsoP, p) - minD(armP, p);
  const segD = (p, a, c) => { const ab = V.sub(c, a), ap = V.sub(p, a); const t = clamp01(V.dot(ap, ab) / V.dot(ab, ab)); return V.len(V.sub(ap, V.mul(ab, t))); };
  const armTop = (s) => V.add(BJ[s + 'Sh'], V.mul(BF[s + 'Upper'].Y, 4.5));
  const AT = { l: armTop('l'), r: armTop('r') };
  const armAxis = (p) => Math.min(segD(p, AT.l, BJ.lEl), segD(p, AT.r, BJ.rEl));
  // the bind pose holds the forearms in front of the stomach: keep them out of the vest
  const foreAxis = (p) => Math.min(segD(p, BJ.lEl, BJ.lHand), segD(p, BJ.rEl, BJ.rHand));
  const bare = !!style.bare;
  const tee = !!style.tee, sleeves = !!style.sleeves;
  const vest = !bare;
  const topRegion = (p) => {
    const [x, y, z] = p;
    if (!vest) return 1;
    let r = Math.max(103 - y, y - 147.5);
    if (!sleeves) r = Math.max(r, 6.0 * b - foreAxis(p));
    // neckline: scoop at the front, high at the back
    const neckY = 145.2 - clamp01(z / 6) * ((tee || sleeves ? 4 : 6.5) - 0.05 * x * x);
    r = Math.max(r, y - neckY - Math.max(0, Math.abs(x) - 7.5) * 3);
    // arms
    if (sleeves) {
      // long sleeves: whole arm down to the wrist
      const wrist = Math.min(V.len(V.sub(p, BJ.lHand)), V.len(V.sub(p, BJ.rHand)));
      r = Math.max(r, 6.5 - wrist);
    } else if (tee) {
      if (armSide(p) > 0) {
        const tl = Math.max(V.dot(V.sub(p, BF.lUpper.o), BF.lUpper.Y), V.dot(V.sub(p, BF.rUpper.o), BF.rUpper.Y));
        r = Math.max(r, tl - 12);
      }
    } else {
      // deep, smooth armholes
      for (const S of [BJ.lSh, BJ.rSh]) {
        const sx = Math.sign(S[0]);
        const e = Math.hypot((x - (S[0] + 1.5 * sx)) / 8.2, (y - (S[1] - 6.5)) / 13.5, (z - S[2]) / 9.5) - 1;
        r = Math.max(r, -e * 6);
      }
      // straps sit inside the shoulders; the armhole drops to the armpit and never touches the deltoid
      r = Math.max(r, Math.abs(x) - 12.6 * b - 12 * sstep(133, 118, y));
      // never on the arm itself: a smooth capsule around each upper arm and forearm
      r = Math.max(r, 6.3 * b - armAxis(p));
    }
    return r;
  };
  const shortsRegion = (p) => Math.max(p[1] - shortsTop, shortsHem - p[1]);
  const bootTop = 26;
  const bootRegion = (p) => p[1] - bootTop - Math.max(0, p[2]) * 0.1;
  body = cullCovered(body, (p) => {
    if (bootRegion(p) < -1.5) return true;
    if (shortsRegion(p) < -1.5) return true;
    if (vest && topRegion(p) < -1.5) return true;
    return false;
  });
  tq = (globalThis.performance || Date).now();
  const bodyW = computeWeights(body.pos, body.idx, prims, {
    override: (p) => (Math.abs(p[0]) < 7.5 && Math.abs(p[2] + 1) < 7.5 && p[1] > 141 ? neckWeights(p) : null),
  });
  const tone = (p, base, amt = 1) => {
    const n1 = fbm3(p[0] * 0.08, p[1] * 0.08, p[2] * 0.08, 3);
    const n2 = noise3(p[0] * 0.9, p[1] * 0.9, p[2] * 0.9);
    return scl3(base, 1 + (n1 * 0.07 + n2 * 0.025) * amt);
  };
  const red = mix3(skinC, lin('#b5524a'), 0.35);
  body.col = paint(body.pos, body.nrm, (p) => {
    let c = tone(p, skinC);
    const knee = Math.min(V.len(V.sub(p, BJ.lKn)), V.len(V.sub(p, BJ.rKn)));
    const elbow = Math.min(V.len(V.sub(p, BJ.lEl)), V.len(V.sub(p, BJ.rEl)));
    c = mix3(c, red, 0.25 * (1 - sstep(3, 7, knee)) + 0.2 * (1 - sstep(2.5, 5.5, elbow)));
    if (p[2] > 4) {
      // areolas and nipples
      const dn = Math.hypot(Math.abs(p[0]) - 9.7 * b, p[1] - 128.4);
      c = mix3(c, mix3(scl3(skinC, 0.62), lin('#7a3f36'), 0.25), (1 - sstep(1.0, 1.45, dn)) * 0.85);
      c = scl3(c, 1 - 0.25 * (1 - sstep(0.25, 0.5, dn)));
      // navel
      const dv = Math.hypot(p[0] / 0.7, (p[1] - 102.5) / 0.95);
      c = scl3(c, 1 - 0.45 * (1 - sstep(0.6, 1.2, dv)));
    }
    return c;
  });
  {
    const ARMB = ['lUpper', 'lFore', 'lHand', 'rUpper', 'rFore', 'rHand'];
    const fT = field(fPrims.filter((q) => !ARMB.includes(q.bone)));
    const fA = field(fPrims.filter((q) => ARMB.includes(q.bone) || q.bone === 'lClav' || q.bone === 'rClav'));
    const armSet = new Set(ARMB.map((nm) => BI[nm]));
    const ao = bakeAO(body.pos, body.nrm, (v) => {
      let aw = 0;
      for (let j = 0; j < 4; j++) if (armSet.has(bodyW.si[v * 4 + j])) aw += bodyW.sw[v * 4 + j];
      return aw > 0.5 ? fA : fT;
    }, [0.7, 1.4, 2.4, 3.8, 6.0], 0.85, 0.35);
    applyAO(body.col, ao);
  }
  out.body = { ...body, ...bodyW };
  tick('bodyW', tq); tq = (globalThis.performance || Date).now();

  // ----- garments -----
  const garment = (region, off, bbox, cell, color, extra = {}) => {
    const f = (x, y, z) => {
      const d = clothF(x, y, z) - off(x, y, z);
      return Math.max(d, region([x, y, z]));
    };
    let m = mesh(f, bbox[0], bbox[1], cell);
    // finer triangles along the edges so the binding prints crisp
    if (extra.edge && !style.coarse) {
      const near = (x, y, z) => region([x, y, z]) > -extra.edge;
      m = refine(m, f, near);
      m = refine(m, f, (x, y, z) => region([x, y, z]) > -extra.edge * 0.6);
    }
    const w = computeWeights(m.pos, m.idx, prims, { override: extra.override });
    m.col = paint(m.pos, m.nrm, color);
    return { ...m, ...w };
  };
  // shorts: loose satin with folds
  const sh = lin(style.shorts || '#222');
  const trim = lin(style.trim || '#ccc');
  out.shorts = garment(shortsRegion, (x, y, z) => {
    const loose = style.longPants ? 1.4 : 1.1 + sstep(100, 70, y) * 2.0;
    const folds = fbm3(x * 0.25, y * 0.05, z * 0.25, 2) * 0.9;
    const band = y > shortsTop - 6 ? 0.5 : 0;
    return loose + folds + band;
  }, [[-30 * b, Math.max(0, shortsHem - 4), -20], [30 * b, shortsTop + 2, 20]], 1.0, (p) => {
    let c = tone(p, sh, 0.6);
    if (p[1] > shortsTop - 6) c = mix3(c, trim, 0.85);
    // side stripe
    if (!style.longPants && Math.abs(Math.abs(p[0]) - 15.5 * b) < 1.4 && p[2] > -4 && p[2] < 4) c = mix3(c, trim, 0.8);
    if (style.longPants && Math.abs(p[2]) < 1.4 && Math.abs(p[0]) > 12) c = mix3(c, trim, 0.9);
    return c;
  });
  if (vest) {
    const tc = lin(style.top || '#333');
    out.top = garment(topRegion, (x, y, z) => (sleeves ? 1.0 : 0.55) + fbm3(x * 0.2, y * 0.08, z * 0.2, 2) * (tee || sleeves ? 0.6 : 0.25), [[-40 * b, 98, -18], [40 * b, 150, 46]], 1.0, (p) => {
      let c = tone(p, tc, 0.5);
      // trim at the neck and armholes
      if (!sleeves && !tee && p[1] > 112) {
        // binding along the neckline and armholes, following the real edge
        const edge = sstep(-1.55, -1.4, topRegion(p));
        c = mix3(c, trim, 0.92 * edge);
      }
      if (sleeves && Math.abs(p[0]) > 18 && Math.abs(Math.abs(p[2]) - 0) < 1) c = mix3(c, trim, 0.6);
      return c;
    }, { edge: !sleeves && !tee ? 2.6 : 0 });
  }
  // boots
  const shoeC = lin(style.shoes || '#eee');
  // a real boot last: round heel, broad ball of the foot, tapered toe box, instep rising to the ankle
  const footField = (x, y, z) => {
    let d = 1e9;
    for (const s of ['l', 'r']) {
      const an = BJ[s + 'Ank'];
      const fy = BF[s + 'Foot'].Y;
      const ff = V.norm([fy[0], 0, fy[2]]);
      const lx = x - an[0], lz = z - an[2];
      const u = lx * ff[0] + lz * ff[2];                 // along the foot
      const w = (lx * ff[2] - lz * ff[0]) * (s === 'l' ? 1 : -1); // across, + = outside of the foot
      const e = (cu, cy, cw, ru, ry, rw) => {
        const k0 = Math.hypot((u - cu) / ru, (y - cy) / ry, (w - cw) / rw);
        const k1 = Math.hypot((u - cu) / (ru * ru), (y - cy) / (ry * ry), (w - cw) / (rw * rw));
        return k0 * (k0 - 1) / (k1 || 1e-9);
      };
      let f = e(-1.6, 4.2, 0.2, 4.3, 4.3, 3.4);            // heel
      f = smin(f, e(9.0, 3.7, -0.4, 6.8, 3.7, 4.7), 2.6);  // ball of the foot
      f = smin(f, e(15.3, 2.9, -0.7, 4.0, 2.9, 4.1), 2.0); // toe box
      // instep up to the ankle
      const iu = clamp01((u - 0.5) / 9.5);
      const iy = 10.0 - 5.6 * iu, ir = 3.9 - 0.8 * iu;
      f = smin(f, Math.hypot(u - (0.5 + 9.5 * iu), y - iy, w + 0.2) - ir, 2.0);
      d = smin(d, f, 1.5);
    }
    return d;
  };
  {
    const f = (x, y, z) => {
      const legs = bodyF(x, y, z) - 0.9;
      const d = smin(legs, footField(x, y, z), 2.5);
      return Math.max(d, y - bootTop - Math.max(0, z) * 0.1, -y + 0.01);
    };
    const m = mesh(f, [-24, -1, -12], [24, bootTop + 3, 24], 0.8);
    const w = computeWeights(m.pos, m.idx, prims);
    const sole = lin('#ecebe6');
    const dark = shoeC[0] + shoeC[1] + shoeC[2] > 2.2;
    const lace = dark ? lin('#d9d9d9') : lin('#f4f4f4');
    const tongue = scl3(shoeC, dark ? 0.86 : 0.8);
    m.col = paint(m.pos, m.nrm, (p, n) => {
      let c = tone(p, shoeC, 0.3);
      const s = p[0] > 0 ? 'l' : 'r';
      const an = BJ[s + 'Ank'];
      const f2 = BF[s + 'Foot'].Y;
      const lx = p[0] - an[0], lz = p[2] - an[2];
      const along = lx * f2[0] + lz * f2[2];
      const across = lx * f2[2] - lz * f2[0];
      const outside = s === 'l' ? across : -across;
      // toe cap and heel counter a shade darker
      if (along > 12.5 || along < -3.5) c = scl3(c, 0.93);
      // side stripe in the trim colour, on the outside
      if (outside > 2.2 && p[1] > 5 && p[1] < 21 && Math.abs((p[1] - 4) - (6 - along) * 0.85) < 1.0) c = mix3(c, trim, 0.85);
      // lace panel down the front of the shaft and instep, with laces across it
      const front = n[0] * f2[0] + n[2] * f2[2];
      if (p[1] > 4.5 && p[1] < bootTop - 2 && along > -2 && Math.abs(across) < 1.9 && (front > 0.2 || n[1] > 0.35)) {
        c = tongue;
        const row = (p[1] + Math.max(0, along) * 0.55) / 1.8;
        if (row - Math.floor(row) < 0.38) c = lace;
      }
      // sole: a clean cupsole edge
      if (p[1] < 1.6) c = sole;
      else if (p[1] < 2.0) c = scl3(sole, 0.72);
      if (Math.abs(p[1] - bootTop + 1.2) < 1.1) c = mix3(c, trim, 0.7);
      return c;
    });
    out.boots = { ...m, ...w };
  }

  tick('garments', tq);
  // ----- head -----
  const fp = faceParams(style);
  const hp = headPrims(style, fp);
  tq = (globalThis.performance || Date).now();
  const headExact = field(hp);
  const cellH = style.cellHead || 0.3;
  // Short and curly hair grow out of the scalp itself (a displacement of the head surface), so the
  // hairline is seamless: no shell edge. The shader then shades those vertices as hair.
  const grownHair = !style.headgear && ['short', 'curly', 'bun'].includes(style.hairStyle);
  const curlyH = style.hairStyle === 'curly';
  const scalpT = (x, y, z) => {
    const hl = hairlineY(x, z) + 0.6;
    const ramp = sstep(hl - 0.2, hl + 1.8, y);
    if (ramp <= 0) return 0;
    let t = (curlyH ? 1.1 : 0.32) * (0.45 + 0.55 * sstep(2, 8.5, y));
    if (curlyH) t += noise3(x * 1.1, y * 1.1, z * 1.1) * 0.5 + noise3(x * 2.6, y * 2.6, z * 2.6) * 0.2;
    else t += noise3(x * 1.4, y * 0.6, z * 1.4) * 0.08;
    return Math.max(0, t) * ramp;
  };
  // beard and brows are grown too: a little real volume, shaded as hair
  const noseP = hp.filter((q) => q.tag === 'nose' && q.op !== 'sub');
  const eyB = 1.25 + fp.eyeY * 0.2;
  const beardF = (x, y, z) => {
    const ax = Math.abs(x);
    const onFace = sstep(-1.5, 2.5, z);
    const top = -2.6 - 0.28 * ax + (1 - onFace) * 3.6;   // cheek line, rising to the sideburns
    let r = y - top;
    r = Math.max(r, -11.6 + 0.12 * z - y);                // neck line under the jaw
    r = Math.max(r, -1.4 - z);                            // not behind the ears
    const mouth = Math.hypot(x / 2.55, (y + 6.12) / 1.0) - 1;
    r = Math.max(r, -mouth * 1.2 * sstep(7.5, 9.0, z));   // keep the lips clear
    if (r < 0.5) { let dn = 1e9; for (const q of noseP) dn = Math.min(dn, primDist(q, x, y, z)); r = Math.max(r, 0.45 - dn); }
    return r;
  };
  const browCov = (x, y, z) => {
    const ax = Math.abs(x);
    if (z < 5.5 || ax < 0.8 || ax > 5.6) return 0;
    const u = (ax - 0.8) / 4.8;
    const cy = eyB + 1.95 + 0.35 * Math.sin(Math.PI * Math.min(1, u * 1.1)) - 0.25 * u;
    const th = 0.34 * (1 - u) + 0.15;
    const dy = Math.abs(y - cy) / th;
    return (1 - sstep(0.45, 1.1, dy)) * (1 - sstep(0.85, 1, u) * 0.7);
  };
  const beardOn = !!style.beard;
  const beardCov = (x, y, z) => {
    if (!beardOn || z < -2.5 || y > 1.5 || y < -13) return 0;
    const bf = beardF(x, y, z);
    if (bf > 0.9) return 0;
    const br = 1 - sstep(-1.1, 0.9, bf);
    return br * br * (3 - 2 * br);
  };
  const hairT = (x, y, z) => {
    let t = grownHair ? scalpT(x, y, z) : 0;
    const bc = beardCov(x, y, z);
    if (bc > 0) t = Math.max(t, (0.2 + 0.035 * noise3(x * 3.5, y * 3.5, z * 3.5) + 0.02 * noise3(x * 9, y * 9, z * 9)) * bc);
    if (z > 5.5 && y > eyB + 0.6 && y < eyB + 3.4 && !(globalThis.FACE_TUNE || {}).nbd) t = Math.max(t, 0.085 * browCov(x, y, z));
    return t;
  };
  let headField = headExact;
  {
    // hair is at most ~1.6 thick: far from the skin the displacement cannot matter
    const disp = (d, x, y, z) => (d > 2.2 || d < -2.2 ? d : d - hairT(x, y, z));
    headField = (x, y, z) => disp(headExact(x, y, z), x, y, z);
    headField.local = (cx, cy, cz, R, dc) => {
      const fl = headExact.local(cx, cy, cz, R + 1.6, dc + hairT(cx, cy, cz));
      return (x, y, z) => disp(fl(x, y, z), x, y, z);
    };
  }
  let head = mesh(headField, [-12.5, -18.5, -14.5], [12.5, 17.5, 17.5], cellH, { margin: 2.8, keepGrid: true });
  const headF = sampler(head.grid);
  delete head.grid;
  // finer detail where it shows: the face, the ears
  if (!style.coarse) {
    const ex0 = 3.2 + fp.eyeSp * 0.12;
    const fine = (x, y, z) => (z > 4.5 && y > -11 && y < 4.8) || (Math.abs(x) > 6.3 && y > -4 && y < 3.8 && z > -3.6 && z < 1.4);
    const finer = (x, y, z) => (z > 6.6 && y > -7.6 && y < 2.8 && (Math.abs(x) < 3.2 || Math.abs(Math.abs(x) - ex0) < 2.0));
    head = refine(head, headField, fine);
    head = refine(head, headField, finer);
  }
  tick('head', tq);
  const HO = BJ.head; // head joint in bind space
  const TAGS = {};
  const tag = (name) => (TAGS[name] ||= hp.filter((p) => p.tag === name && p.op !== 'sub' && p.op !== 'bump'));
  const dTag = (name, p) => { let d = 1e9; for (const q of tag(name)) d = Math.min(d, primDist(q, p[0], p[1], p[2])); return d; };
  const ey = 1.25 + fp.eyeY * 0.2, ex = 3.2 + fp.eyeSp * 0.12;
  const skinLum = skinC[0] * 0.3 + skinC[1] * 0.59 + skinC[2] * 0.11;
  const darkSkin = 1 - sstep(0.12, 0.4, skinLum);
  const lipC = mix3(mix3(skinC, lin('#a04c4c'), 0.38), mix3(scl3(skinC, 0.62), lin('#5a2a30'), 0.35), darkSkin);
  const lipInner = mix3(skinC, lin('#b0585a'), 0.55);
  const browC = scl3(mix3(skinC, hairC, 0.92), 0.85);
  const stubbleC = mix3(skinC, lin('#30303a'), 0.2);
  const beardC = mix3(hairC, skinC, 0.12);
  const stubble = style.stubble ?? 0.25;
  const hairTex = (p, base, streak = 1) => {
    const s1 = noise3(p[0] * 3.0, p[1] * 0.6, p[2] * 3.0) * 0.45 + noise3(p[0] * 9, p[1] * 2, p[2] * 9) * 0.3;
    return scl3(base, 0.88 + s1 * 0.35 * streak);
  };
  const hairMask = new Float32Array(head.pos.length / 3);
  let vi = -1;
  head.col = paint(head.pos, head.nrm, (p, n) => {
    vi++;
    // tone noise in body space so the neck matches the body mesh it meets
    let c = tone([p[0] + HO[0], p[1] + HO[1], p[2] + HO[2]], skinC, 0.9);
    // warmth: lips, nose, ears, cheeks
    const dl = Math.min(dTag('lipU', p), dTag('lipL', p));
    const lipM = (1 - sstep(0.02, 0.26, dl)) * 0.92;
    const inner = 1 - sstep(0.12, 0.45, Math.abs(p[1] + 5.98));
    c = mix3(c, mix3(lipC, lipInner, inner * 0.55 * darkSkin), lipM);
    // around the mouth and under the eyes skin runs a little darker (more so in darker skin)
    const peri = Math.hypot(p[0] / 3.4, (p[1] + 6.0) / 2.4);
    c = scl3(c, 1 - (0.06 + 0.06 * darkSkin) * (1 - sstep(0.75, 1.25, peri)) * (1 - lipM));
    c = mix3(c, red, ((1 - sstep(0, 1.4, dTag('nose', p))) * 0.16 + (1 - sstep(0, 0.6, dTag('ear', p))) * 0.22 + (1 - sstep(0, 1.6, dTag('cheek', p))) * 0.1) * (1 - 0.6 * darkSkin));
    // nostrils (dark, no holes)
    for (const sx of [0.72 * fp.noseW, -0.72 * fp.noseW]) {
      const dn = Math.hypot((p[0] - sx) / 0.42, (p[1] + 4.35) / 0.26, (p[2] - 10.3) / 0.6);
      if (n[1] < -0.2) c = scl3(c, 1 - 0.7 * (1 - sstep(0.6, 1.1, dn)));
    }
    // eye surrounds a little darker
    for (const sx of [ex, -ex]) {
      const de = Math.hypot((p[0] - sx) / 2.1, (p[1] - ey + 0.25) / 1.5, (p[2] - EYE_Z - 0.85) / 1.9);
      const dk = (0.12 + 0.1 * darkSkin) * (1 - sstep(0.7, 1.3, de));
      c = mix3(c, mix3(scl3(c, 0.7), lin('#3a2430'), 0.12), dk / 0.3);
    }
    // eyebrows
    const ax = Math.abs(p[0]);
    if (p[2] > 5.5 && ax > 0.8 && ax < 5.6) {
      const u = (ax - 0.8) / 4.8;
      const cy = ey + 1.95 + 0.35 * Math.sin(Math.PI * Math.min(1, u * 1.1)) - 0.25 * u;
      const th = 0.34 * (1 - u) + 0.15;
      const dy = Math.abs(p[1] - cy) / th;
      // strands lean up and out near the nose, then lie along the brow
      const lean = 1.6 * (1 - sstep(0.0, 0.35, u));
      const strand = noise3((ax * 9.0 - p[1] * 9.0 * (0.25 + lean)) , p[1] * 1.5, p[2] * 2) ;
      const hairy = sstep(0.38, 0.62, strand) * (0.6 + 0.4 * noise3(p[0] * 3, p[1] * 3, 1));
      const edge = 1 - sstep(0.35 + 0.25 * noise3(p[0] * 4, p[1] * 4, 2), 1.2, dy);
      c = mix3(c, browC, edge * (0.78 + 0.22 * hairy) * (1 - sstep(0.85, 1, u) * 0.6));
    }
    // stubble / beard base colour
    const bf = beardF(...p);
    if (bf < 1.2) {
      if (style.beard) {
        // a short, dense beard: painted, with a fine hair grain and a soft edge
        const br = 1 - sstep(-1.1, 0.9, bf);
        const grain = 0.72 + 0.28 * (noise3(p[0] * 7.5, p[1] * 2.4, p[2] * 7.5) * 0.5 + 0.5);
        const dens = br * br * (3 - 2 * br);
        c = mix3(c, scl3(beardC, grain), dens * 0.92);
      } else {
        const br = 1 - sstep(-0.9, 0.9, bf);
        c = mix3(c, stubbleC, br * stubble);
      }
    }
    // scalp / hair: a soft, slightly ragged hairline
    if (['buzz', 'short', 'curly', 'bun', 'cap'].includes(style.hairStyle)) {
      const hl = hairlineY(p[0], p[2]) + (grownHair ? 0.6 : 0);
      const rag = noise3(p[0] * 2.2, p[1] * 2.2, p[2] * 2.2) * 0.7;
      const m = sstep(hl - 0.6 + rag, hl + 0.9 + rag, p[1]);
      const grain = 0.78 + 0.22 * noise3(p[0] * 6, p[1] * 6, p[2] * 6);
      const hc = grownHair ? hairTex(p, hairC) : mix3(skinC, hairC, style.hairStyle === 'buzz' ? 0.72 : 0.88);
      c = mix3(c, scl3(hc, grownHair ? 1 : grain), m * (grownHair ? 1 : grain));
      if (grownHair) hairMask[vi] = m;
    }
    hairMask[vi] = Math.max(hairMask[vi], beardCov(p[0], p[1], p[2]) * 0.9, (globalThis.FACE_TUNE || {}).nbh ? 0 : browCov(p[0], p[1], p[2]) * 0.85);
    // lash lines: dark along the upper lid edge, lighter along the lower
    if (p[2] > EYE_Z - 0.15) {
      for (const sx of [ex, -ex]) {
        const e = Math.hypot((p[0] - sx) / 1.5, (p[1] - (ey - 0.12)) / 0.4);
        if (e < 1.6) {
          const up = p[1] > ey - 0.12;
          const band = 1 - sstep(1.0, up ? 1.42 : 1.22, e);
          c = scl3(c, 1 - band * (up ? 0.7 : 0.3));
        }
      }
    }
    // mouth line
    if (p[2] > 9) c = scl3(c, 1 - 0.4 * (1 - sstep(0.03, 0.12, Math.abs(p[1] + 6.12))) * (1 - sstep(1.7, 2.1, Math.abs(p[0]))));
    return c;
  });
  applyAO(head.col, bakeAO(head.pos, head.nrm, () => headF, [0.2, 0.45, 0.8, 1.3, 2.1], 0.95, 0.3));
  tick('headPaint', tq); tq = (globalThis.performance || Date).now();
  const headW = computeWeights(head.pos.map((v, i) => v + HO[i % 3]), head.idx, [], { override: (p) => neckWeights(p), smooth: 0 });
  out.head = { ...head, ...headW, local: true, hair: hairMask };
  out.eye = { x: ex, y: ey, z: EYE_Z, r: 1.2, iris: style.eyes || (skinC[0] > 0.55 && skinC[2] > 0.25 && (style.hair === '#d8b878' || style.hair === '#7a5a3a') ? '#4a6f8a' : '#3b2618') };

  // ----- hair, beard, cap, headguard (head-local, rigid on the head) -----
  const headShell = (region, thick, cell, color, bbox) => {
    const f = (x, y, z) => Math.max(headF(x, y, z) - thick(x, y, z), region(x, y, z));
    const m = mesh(f, bbox[0], bbox[1], cell);
    m.col = paint(m.pos, m.nrm, color);
    return m;
  };
  const HB = [[-10.5, -12, -12.5], [10.5, 15.5, 13]];
  if (!style.headgear && style.hairStyle === 'bun') {
    const bun = mesh((x, y, z) => primDist(sphere([0, 7.2, -9.4], 3.2), x, y, z) + noise3(x, y, z) * 0.15, [-4, 3.5, -13.5], [4, 11, -5.5], 0.3);
    bun.col = paint(bun.pos, bun.nrm, (p) => hairTex(p, hairC));
    out.bun = bun;
  }
  if (style.hairStyle === 'cap' && !style.headgear) {
    const capC = lin(style.cap || '#222');
    const capLine = (x, z) => (z > 0 ? 6.4 - 0.12 * Math.abs(x) - 0.05 * z : 6.4 - 0.12 * Math.abs(x) + 0.5 * z);
    const capF = (x, y, z) => {
      const dome = Math.max(headF(x, y, z) - 0.7, capLine(x, z) - y);
      // pre-curved brim
      const by = 6.2 - 0.035 * x * x;
      const brim = Math.max(Math.abs(y - by) - 0.5, Math.hypot(x / 8.0, (z - 8.6) / 6.6) - 1, 7.6 - z);
      return Math.min(dome, brim);
    };
    const cap = mesh(capF, [-10, 1, -12], [10, 15, 16.5], 0.25);
    cap.col = paint(cap.pos, cap.nrm, (p) => {
      let c = tone(p, capC, 0.4);
      if (p[1] > 12.2 && Math.hypot(p[0], p[2] + 0.6) < 0.7) c = scl3(c, 0.75); // button
      // panel seams
      const th = Math.atan2(p[0], p[2]);
      if (p[1] > capLine(p[0], p[2]) + 0.6 && Math.abs(Math.sin(th * 3)) < 0.05) c = scl3(c, 0.78);
      if (Math.abs(p[1] - 6.2 + 0.035 * p[0] * p[0]) < 0.4 && p[2] > 8) c = scl3(c, 0.85);
      return c;
    });
    out.cap = cap;
  }
  if (style.headgear) {
    const hgC = lin(style.headgear);
    const white = lin('#f2f2f2');
    const opening = (x, y, z) => Math.max(Math.hypot(x / 4.6, (y + 2.2) / 6.6) - 1, 2.5 - z);
    const hgF = (x, y, z) => {
      let d = headF(x, y, z) - 2.0;
      d = smin(d, primDist(ell([0, 6.8, 7.4], [6.0, 2.5, 2.6]), x, y, z), 1.5);        // forehead roll
      d = smin(d, primDist(ell([5.5, -3.0, 5.0], [2.3, 4.4, 3.3]), x, y, z), 1.6);      // cheek guards
      d = smin(d, primDist(ell([-5.5, -3.0, 5.0], [2.3, 4.4, 3.3]), x, y, z), 1.6);
      d = Math.max(d, -opening(x, y, z) * 2.2);
      d = Math.max(d, -(y + 7.2 - Math.max(0, -z) * 0.3));
      return d;
    };
    const hg = mesh(hgF, [-12, -9, -14], [12, 16, 14.5], 0.4);
    hg.col = paint(hg.pos, hg.nrm, (p) => {
      let c = tone(p, hgC, 0.35);
      c = mix3(c, white, 0.9 * (1 - sstep(0.12, 0.3, opening(...p))));
      if (p[2] > 6.5 && Math.abs(p[0]) < 2.8 && p[1] > 8.2 && p[1] < 10.2) c = mix3(c, white, 0.85);
      if (Math.abs(p[0]) < 0.5 && p[1] > 10) c = scl3(c, 0.75);
      return c;
    });
    out.headgear = hg;
  }
  out.ms = (globalThis.performance || Date).now() - t0;
  out.tt = TT;
  CACHE.set(key, out);
  return out;
}

// ---------- gloves and mitts (rigid, built once per colour) ----------
const KIT = new Map();
export { GLOVE_MODELS };
export const gloveModelOf = (style) => (style.gloveModel && GLOVE_MODELS[style.gloveModel] ? style.gloveModel : style.headgear || style.amateur ? 'comp' : 'pro');
export function gloveData(color, side, model = 'comp') {
  if (model === true) model = 'comp'; else if (model === false || !GLOVE_MODELS[model]) model = 'pro';
  const key = 'g' + color + side + model;
  if (KIT.has(key)) return KIT.get(key);
  const G = GLOVE_MODELS[model];
  // glove-local, cm: y toward the knuckles, z = back of the hand, x = thumb side (left glove)
  const [hw, hl, hd] = G.fist;              // half width, half length, half depth of the padded fist
  const fy = G.fy, fz = -0.5;               // centre of the fist
  const top = fy + hl;                      // knuckle end (the striking face)
  const pz = fz - hd;                       // palm face
  const NB = G.boxy;                        // how square the pillow is (2 = egg, 3 = box)
  // The fist is a pillowy box (a superellipsoid): broad, rounded knuckle end, near-flat sides that taper
  // a little toward the wrist, where it overhangs the cuff. The top curls over toward the palm, the
  // way a closed fist does. Distance is a first-order estimate, good enough to blend and mesh.
  const fist = (x, y, z) => {
    const v = y - fy;
    const b = v > 0 ? hl : hl * 0.93;
    // Stop the knuckle taper at the wrist. Occlusion samples beyond
    // the long cuff would otherwise take a negative width to a
    // fractional power and put invalid colours on the lace-up glove.
    const u = Math.max(-1, Math.min(0, v / b));
    const a = hw * (1 - 0.09 * u * u);
    const zc = z - fz + 0.09 * Math.max(0, v) + 0.04 * Math.min(0, v);
    const c = zc > 0 ? hd * 0.94 : hd;
    const ax = Math.abs(x) / a, ay = Math.abs(v) / b, az = Math.abs(zc) / c;
    const px = ax ** NB, py = ay ** NB, pq = az ** NB;
    const q = (px + py + pq) ** (1 / NB);
    if (q < 1e-4) return -Math.min(a, b, c);
    const k = q ** (1 - NB);
    const gx = k * ax ** (NB - 1) / a, gy = k * ay ** (NB - 1) / b, gz = k * az ** (NB - 1) / c;
    return (q - 1) / Math.max(Math.hypot(gx, gy, gz), 0.03);
  };
  // the fingers curl over the top and finish on the palm side: a soft roll across the upper palm
  const roll = ell([-0.2, fy + hl * 0.4, pz + 1.7], [hw - 0.6, 3.5, 2.5]);
  // the crease under the fingertips, where the thumb tucks in
  const crease = cone([-hw + 1.0, fy - 0.2, pz - 0.95], [hw - 2.4, fy - 0.2, pz - 1.1], 0.75, 0.75);
  // thumb: a short, stuffed stub on the side of the fist, low down just above the strap, joined to the
  // fist all the way along (as on a real glove: it sits on the side, not out in front of the palm).
  const T = G.thumb;
  // It is not a straight peg: it rises nearly upright from the cuff, swells a touch away from the
  // fist through the middle, then curls gently round toward the palm so the end lies along the fist
  // instead of pointing into it. Built as a smooth chain of short tapered segments along that arc.
  const thumbAt = (u) => [hw - 0.92 + 0.16 * Math.sin(Math.PI * u) - 0.42 * u * u, fy - 4.6 + 3.9 * u, pz + 3.1 - 0.25 * u - 0.75 * u * u];
  const thumbR = (u) => T + 0.02 - 0.28 * u;
  const TU = [0, 0.3, 0.58, 0.82, 1];
  const thumbSeg = TU.slice(1).map((u, i) => cone(thumbAt(TU[i]), thumbAt(u), thumbR(TU[i]), thumbR(u)));
  const thumb = { d: (x, y, z) => { let d = Infinity; for (const sg of thumbSeg) d = smin(d, primDist(sg, x, y, z), 0.5); return d; } };
  const tE = thumbAt(1.06);
  const tip = ell([tE[0] - 0.1, tE[1], tE[2]], [T - 0.35, T - 0.45, T - 0.4]);
  // cuff: an oval tube (pre-curved toward the palm on some sparring gloves), strap or lacing on it
  const [cx, czr] = G.cuffR, cE = G.cuffEnd, cyTop = fy - hl * 0.55;
  const cz0 = 0.25;
  const czAt = (y) => cz0 - G.curve * clamp01((cyTop - y) / (cyTop - cE));
  const ovalD = (x, y, z, rx, rz) => { const dz = z - czAt(y); const k0 = Math.hypot(x / rx, dz / rz); return (k0 - 1) * Math.min(rx, rz); };
  const capD = (dr, lo, hi, y) => { const qy = Math.max(lo - y, y - hi); return Math.hypot(Math.max(dr, 0), Math.max(qy, 0)) + Math.min(Math.max(dr, qy), 0); };
  const cuff = (x, y, z) => capD(ovalD(x, y, z, cx, czr), cE, cyTop, y) - 0.5;
  const strap = G.strap ? (x, y, z) => {
    const back = sstep(1.0, 2.6, z - czAt(y)) * sstep(3.8, 3.0, Math.abs(x));   // the overlapping tab sits proud on the back
    return capD(ovalD(x, y, z, cx + 0.32 + 0.16 * back, czr + 0.32 + 0.16 * back), G.strap[1] + 0.35, G.strap[0] - 0.35, y) - 0.33;
  } : null;
  const fT = (x, y, z) => Math.min(thumb.d(x, y, z), primDist(tip, x, y, z));
  const solid = (x, y, z) => {
    let d = smin(fist(x, y, z), primDist(roll, x, y, z), 1.2);
    d = smax(d, -primDist(crease, x, y, z), 0.7);
    d = smin(d, thumb.d(x, y, z), 0.9);
    d = smin(d, primDist(tip, x, y, z), 0.6);
    d = smin(d, cuff(x, y, z), 2.2);
    if (strap) d = smin(d, strap(x, y, z), 0.25);
    // hand opening
    const inner = capD(ovalD(x, y, z, cx - 1.05, czr - 1.05), cE - 3, cE + 3.2, y);
    return smax(d, -inner, 0.5);
  };
  // the cuff ends on a plane (tilted on some sparring gloves: longer on the palm side)
  const f = (x, y, z) => smax(solid(x, y, z), (cE + G.tilt * (z - cz0)) - y, 0.5);
  const m0 = mesh(f, [-hw - 3, cE - 0.8, pz - 4], [hw + 3, top + 1.0, fz + hd + 2], 0.4);

  // ---------- paint ----------
  const base = lin(color);
  const white = lin('#f3f1ec'), black = lin('#17181b');
  const lum = 0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2];
  const light = lum > 0.5;
  const accent = light ? lin('#2a2c33') : lin('#e9e7e2');
  const palmC = G.palm ? lin(G.palm) : scl3(base, light ? 0.93 : 0.86);
  const cuffC = G.cuffColor ? lin(G.cuffColor) : base;
  const markC = light ? lin('#23252b') : white;
  const binding = G.binding ? lin(G.binding) : black;
  const stitch = light ? 0.88 : 0.84;
  const tY = top - 5.0;                     // scoring area starts here (competition gloves)
  // every panel edge is a signed distance (positive inside) blended over ~one triangle, so edges
  // come out clean instead of zig-zagging along the mesh
  const W = 0.15;
  const ins = (d, w = W) => sstep(-w, w, d);
  const line = (d, half, w = W * 0.7) => ins(half - Math.abs(d), w);
  const lace = lin('#f4f1ea'), eyelet = lin('#8a8b8f');
  const mx = side === 'r' ? -1 : 1;         // lettering must read the right way round on both gloves
  const eY = fy + (G.mark ? G.mark[0] : 2.2), eS = G.mark ? G.mark[1] : 0.82;            // emblem centre and scale on the back of the hand
  const wY = eY - 4.0 * eS - 0.95, wS = 1.2; // wordmark under it
  const yNeck = fy - 0.93 * hl + 0.7;        // where the fist panel meets the cuff
  const gm = paintCrisp(m0, f, (p) => {
    const [x, y, z] = p;
    const n1 = noise3(x * 0.9, y * 0.9, z * 0.9), n2 = noise3(x * 3.1 + 7, y * 3.1, z * 3.1);
    const grain = 1 + (n1 - 0.5) * 0.06 + (n2 - 0.5) * 0.03;
    // which panel: back (wraps over the knuckles and the finger roll) or palm (palm face and thumb)
    const zs = fz - 1.0 + 0.05 * (y - fy);
    const thumbIn = 0.35 - fT(x, y, z);
    const seamD = smax(z - zs, y - (fy - 0.45), 2.6);         // the stitched seam between the panels, rounding up the side
    const backD = Math.min(seamD, -thumbIn);
    const onCuff = y < yNeck;
    let c;
    if (onCuff) c = scl3(cuffC, grain);
    else c = scl3(mix3(palmC, base, ins(backD, G.palm ? 0.12 : 0.35)), grain);
    if (!onCuff) {
      // piping where the panels meet, lock stitching beside it
      const pw = G.trim === 'accent' ? 0.2 : 0.13;
      const pipe = G.trim === 'accent' ? accent : G.palm ? scl3(lin(G.palm), 1.08) : scl3(base, light ? 0.8 : 0.7);
      const away = ins(y - yNeck - 0.3, 0.3) * ins(-thumbIn - 0.25, 0.25);   // not round the thumb
      c = mix3(c, pipe, line(seamD, pw) * away * (G.trim === 'accent' ? 0.92 : 0.75));
      const dash = ins(0.2 - Math.abs((((((y + z) * 2.6) % 1) + 1) % 1) - 0.3), 0.08);
      c = scl3(c, 1 - (1 - stitch) * line(Math.abs(seamD) - pw - 0.17, 0.06, 0.05) * dash * away);
      // knuckle wear: slightly lighter, scuffed leather on the striking surface
      c = mix3(c, scl3(c, light ? 0.94 : 1.12), sstep(0.45, 0.8, noise3(x * 1.7, y * 1.7, z * 1.7)) * 0.55 * ins(y - (top - 3.5), 0.6));
      // white scoring area over the knuckles (competition gloves), with a stitched edge
      if (G.target) {
        const dT = Math.min(y - tY + 0.3 * Math.max(0, z - 1.0) + 0.12 * Math.abs(x), backD + 0.6);
        c = scl3(c, 1 - 0.3 * line(dT + 0.3, 0.12));
        c = mix3(c, scl3(white, 0.97 + (n2 - 0.5) * 0.04), 0.94 * ins(dT));
      }
      // the mark on the back of the hand, and the name under it
      if (z > fz + 1.2 && G.mark !== false) {
        const facing = sstep(fz + 1.2, fz + 3.0, z);
        const dE = emblemD(x / eS, (y - eY) / eS) * eS;
        c = mix3(c, markC, ins(-dE, 0.1) * facing);
        if (G.word !== false) {
          const dW = wordD((mx * x) / wS, (y - wY) / wS) * wS;
          c = mix3(c, markC, ins(-dW, 0.07) * facing);
        }
      }
    } else {
      // the neck: a shadowed seam where the fist overhangs the cuff
      c = scl3(c, 1 - 0.25 * line(y - yNeck, 0.25));
    }
    // closure
    const zl = z - czAt(y);
    if (G.strap) {
      const [s0, s1] = G.strap;
      const inS = Math.min(s0 - y, y - s1);
      // edge binding top and bottom, like a real hook-and-loop strap
      c = mix3(c, binding, ins(0.55 - Math.abs(inS - 0.2), 0.07) * ins(inS + 0.4, 0.07));
      // the overlapping tab on the back of the wrist: bound edge, and the mark pressed into it
      const tabD = Math.min(3.1 - Math.abs(x), inS - 0.75);
      const backT = ins(zl - 1.2, 0.3);
      c = mix3(c, binding, backT * line(tabD, 0.22, 0.07) * ins(inS + 0.4));
      if (tabD > 0.2 && backT > 0 && G.mark !== false) {
        const cyT = (s0 + s1) / 2;
        const u = mx * x;
        // name runs along the tab, reading up the wrist, in white
        const dN = wordD(((y - cyT) / 0.9), ((-u + 0.9) / 0.9)) * 0.9;
        c = mix3(c, markC, backT * ins(-dN, 0.04));
        // the mark, pressed in (darker, no colour)
        const dM = emblemD((u + 1.4) / 0.32, (y - cyT) / 0.32) * 0.32;
        c = scl3(c, 1 - 0.22 * backT * ins(-dM, 0.05));
      }
    }
    if (G.closure === 'lace') {
      // lace-up front on the palm side of the cuff: an open slit, eyelets and crossed laces
      const zone = ins(-1.6 - zl, 0.4) * ins(Math.min(cyTop - 0.4 - y, y - cE - 1.4), 0.2);
      if (zone > 0) {
        const sp = 2.3, u = (y - cE) / sp, fr = u - Math.floor(u);
        const x1 = -1.7 + 3.4 * fr, x2 = 1.7 - 3.4 * fr;
        let q = mix3(c, scl3(c, 0.45), ins(1.05 - Math.abs(x), 0.12));
        const eDist = Math.hypot(Math.abs(x) - 1.95, (fr - (fr > 0.5 ? 1 : 0)) * sp);
        q = mix3(q, eyelet, ins(0.38 - eDist, 0.08));
        const dl = Math.min(Math.abs(x - x1), Math.abs(x - x2));
        const lm = line(dl, 0.34, 0.1) * ins(1.8 - Math.abs(x), 0.1);
        q = mix3(q, scl3(lace, 0.88 + 0.12 * Math.cos(dl * 4.3)), lm);
        c = mix3(c, q, zone);
      }
      if (G.laceWrap) {
        // the spare lace wound round the wrist and tied, crossing on the back
        const th = Math.atan2(x, zl), cy = G.laceWrap;
        const d1 = y - (cy + 1.1 * Math.sin(th)), d2 = y - (cy - 1.1 * Math.sin(th));
        const lw = Math.max(line(d1, 0.2, 0.06), line(d2, 0.2, 0.06));
        c = mix3(c, scl3(lace, 0.9 + 0.1 * Math.cos(Math.min(Math.abs(d1), Math.abs(d2)) * 7)), lw);
      }
      if (G.badge && G.mark !== false) {
        // a dark woven badge on the back of the cuff with the mark on it
        const by = G.badge, bD = Math.min(2.7 - Math.abs(x), 1.75 - Math.abs(y - by));
        const backB = ins(zl - 1.6, 0.3);
        if (backB > 0 && bD > -0.3) {
          let q = mix3(c, lin('#1d1f25'), ins(bD, 0.06));
          q = mix3(q, scl3(white, 0.92), line(bD - 0.22, 0.06, 0.05));
          const dM = emblemD(x / 0.33, (y - by - 0.15) / 0.33) * 0.33;
          q = mix3(q, white, ins(-dM, 0.04) * ins(bD - 0.35, 0.05));
          c = mix3(c, q, backB);
        }
      }
    }
    if (G.trim === 'band') c = mix3(c, white, 0.95 * ins(Math.min(cyTop - 1.2 - y, y - (cyTop - 2.6))));   // one plain contrast band
    // cuff edge binding
    const dE = y - (cE + G.tilt * (z - cz0));
    const trimC = G.closure === 'lace' ? scl3(cuffC, 0.9) : binding;
    c = mix3(c, trimC, ins(1.0 - dE, 0.1));
    return c;
  }, 2, 0.1, (x, y, z) => {
    // the lettering and marks: on the back of the hand, and the strap tab or cuff badge
    const zl = z - czAt(y);
    if (z > fz + 1.0 && Math.abs(x) < 5.2 && y > wY - 1.4 && y < eY + 4.2 * eS) return true;
    if (G.strap && zl > 1.0 && Math.abs(x) < 3.4 && y < G.strap[0] && y > G.strap[1]) return true;
    return !!(G.badge && zl > 1.4 && Math.abs(x) < 3 && Math.abs(y - G.badge) < 2.1);
  });
  // Paint the relief after refining the lettering and panel edges.
  // Local shading alone should never trigger another subdivision.
  for (let i = 0; i < gm.pos.length; i += 3) {
    const y = gm.pos[i + 1];
    if (y >= yNeck) {
      // Leather gathers where it is pulled into the wrist and thumb
      // seams. Taper both fans to zero before the striking surface.
      const x = gm.pos[i], z = gm.pos[i + 2];
      const a = Math.atan2(z - fz, x), h = y - yNeck;
      const wrinkle = Math.sin(19 * a + 0.61 * h + 1.9 * Math.sin(5 * a - h * 0.3));
      const wrist = sstep(0, 0.65, h) * sstep(6 + 1.4 * Math.cos(7 * a), 0.8, h);
      const d = fT(x, y, z) - 0.35;
      const b = Math.atan2(y - fy + 1.4, z - pz - 2.7);
      const fan = Math.sin(13 * b - 0.55 * d + 1.35 * Math.sin(3 * b + d * 0.5));
      const pull = sstep(-0.35, 0.42, d) * sstep(4.8, 0.5, d) * sstep(1, 3, x);
      const welting = line(d, 0.105, 0.13) * sstep(0, 0.6, h);
      const fold = (wrist * wrinkle + pull * fan) * sstep(top - 0.85, top - 2.2, y);
      const lift = Math.max(-0.17, Math.min(0.12, 0.095 * fold - 0.055 * fold * fold));
      const relief = (1 + 0.31 * Math.min(0, fold) + 0.11 * Math.max(0, fold)) * (1 - 0.77 * welting);
      for (let k = i; k < i + 3; k++) {
        gm.pos[k] += gm.nrm[k] * lift;
        gm.col[k] *= relief;
      }
      continue;
    }
    const dE = y - (cE + G.tilt * (gm.pos[i + 2] - cz0));
    const lip = line(dE - 0.78, 0.18), channel = line(dE - 1.2, 0.22);
    let relief = 1 + 0.16 * lip - 0.45 * channel;
    if (G.closure === 'lace') {
      const neck = yNeck - y;
      relief *= 1 - 0.31 * sstep(2.2, 0.15, neck) - 0.24 * line(neck - 1.3, 0.18);
    }
    gm.col[i] *= relief;
    gm.col[i + 1] *= relief;
    gm.col[i + 2] *= relief;
  }
  // Blend the folds into the smooth field normals, avoiding faceted
  // reflections where the lettering has finer triangles than the palm.
  const folded = vertexNormals(gm.pos, gm.idx, gm.pos.length / 3);
  for (let i = 0; i < folded.length; i += 3) {
    const y = gm.pos[i + 1];
    if (y <= yNeck || y >= top - 0.8) continue;
    const w = 0.76 * sstep(yNeck, yNeck + 0.8, y) * sstep(top - 0.8, top - 2, y);
    for (let k = i; k < i + 3; k++) gm.nrm[k] += w * (folded[k] - gm.nrm[k]);
    const length = Math.hypot(gm.nrm[i], gm.nrm[i + 1], gm.nrm[i + 2]);
    for (let k = i; k < i + 3; k++) gm.nrm[k] /= length;
  }
  const m = { pos: gm.pos, nrm: gm.nrm, idx: gm.idx, col: gm.col };
  applyAO(m.col, bakeAO(m.pos, m.nrm, () => f, [0.25, 0.6, 1.1, 1.8], 0.9, 0.4), false);
  if (side === 'r') mirrorMesh(m);
  KIT.set(key, m);
  return m;
}
// Focus mitt: a curved oval cushion (concave striking face toward the boxer), a padded hand pocket
// on the back and a wrist cuff. mitt-local: z = face normal (toward the boxer), y = up, origin = hand.
// Returns {body, face}: the white striking panel is a separate mesh so it can light up as a target.
export function mittData(color) {
  const key = 'm' + color;
  if (KIT.has(key)) return KIT.get(key);
  const CURVE = 0.024, A = 7.1, Bv = 9.7, T = 1.6, RND = 2.3;
  const warpZ = (x, y, z) => z - CURVE * (x * x + y * y) + 0.6;
  const ellD = (x, y, a, b) => { const k = Math.hypot(x / a, y / b); return (k - 1) * Math.min(a, b) * (k > 1 ? 1 : 1); };
  const pocket = [
    { ...ell([0, -1.6, -5.0], [5.8, 7.6, 2.7]), k: 1.8 },
    { ...cone([0, -6.5, -5.4], [0, -13.0, -8.6], 4.4, 4.0), k: 1.6 },
    { ...cone([0, -11.0, -7.4], [0, -14.2, -9.0], 3.3, 3.3), op: 'sub', k: 0.4 },
  ];
  const fp = field(pocket);
  const f = (x, y, z) => {
    const zw = warpZ(x, y, z);
    const d2 = ellD(x, y, A, Bv);
    const qx = Math.max(d2, 0), qz = Math.max(Math.abs(zw) - T, 0);
    let pad = Math.hypot(qx, qz) + Math.min(Math.max(d2, Math.abs(zw) - T), 0) - RND;
    // face: a soft raised panel inside the rim
    const inner = ellD(x, y, A - 0.9, Bv - 0.9);
    pad -= 0.55 * (1 - sstep(-1.6, 0.2, inner)) * sstep(0, 2, zw);
    return smin(pad, fp(x, y, z), 1.4);
  };
  let m = mesh(f, [-11.5, -15.5, -12], [11.5, 14, 8], 0.36);
  // finer along the piping so the gold line stays clean
  const nearPipe = (x, y, z) => warpZ(x, y, z) > T - 0.6 && Math.abs(ellD(x, y, A + 0.2, Bv + 0.2)) < 1.1;
  m = refine(m, f, nearPipe);

  const oxblood = lin('#82262a'), black = lin(color), gold = lin('#c9a45c'), white = lin('#e9e3d7');
  const faceOf = (p) => {
    const zw = warpZ(p[0], p[1], p[2]);
    return zw > T + 1.0 && ellD(p[0], p[1], A + 0.2, Bv + 0.2) < 0;
  };
  m.col = paint(m.pos, m.nrm, (p) => {
    const [x, y, z] = p;
    const zw = warpZ(x, y, z);
    const e = ellD(x, y, A, Bv);
    const n1 = noise3(x * 0.8, y * 0.8, z * 0.8);
    if (faceOf(p)) {
      let c = scl3(white, 0.97 + (n1 - 0.5) * 0.06);
      // the face dishes in: the outer slope toward the rim sits a little darker, the centre target pad lighter
      const ring = ellD(x, y, A, Bv);
      c = scl3(c, 0.86 + 0.14 * (1 - sstep(-2.2, 0.2, ring)));
      // grey wear where the punches land, and a stitch line just inside the rim
      const r = Math.hypot(x / 4.2, (y - 0.6) / 5.0);
      c = mix3(c, scl3(white, 0.8), (1 - sstep(0.4, 1.2, r)) * sstep(0.35, 0.75, noise3(x * 1.4, y * 1.4, 3)) * 0.55);
      if (Math.abs(ellD(x, y, A - 0.25, Bv - 0.25)) < 0.12) c = scl3(c, 0.72);
      return c;
    }
    // thin gold piping round the edge of the face
    if (zw > T + 0.2) {
      const rim = sstep(0.72, 0.29, Math.abs(ellD(x, y, A + 0.2, Bv + 0.2)));
      if (rim > 0) return mix3(black, scl3(gold, 0.95 + (n1 - 0.5) * 0.1), rim);
    }
    let c = scl3(black, 1 + (n1 - 0.5) * 0.12);
    // A double welt around the mitt and a padded oxblood side wall.
    const welt = sstep(1.66, 1.27, Math.abs(zw));
    const seam = sstep(0.38, 0.08, Math.abs(Math.abs(zw) - 1.65));
    const side = sstep(0.5, 1.4, e);
    c = mix3(c, oxblood, side * welt * 0.83);
    c = mix3(c, gold, side * seam * 0.85);
    if (zw < -T && Math.abs(x) < 1.0 && y > -6 && y < 5) c = scl3(c, 0.6); // centre seam on the back
    return c;
  });
  // split off the striking panel
  const faceTri = [], bodyTri = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const v = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    const cx = (m.pos[v[0] * 3] + m.pos[v[1] * 3] + m.pos[v[2] * 3]) / 3;
    const cy = (m.pos[v[0] * 3 + 1] + m.pos[v[1] * 3 + 1] + m.pos[v[2] * 3 + 1]) / 3;
    const cz = (m.pos[v[0] * 3 + 2] + m.pos[v[1] * 3 + 2] + m.pos[v[2] * 3 + 2]) / 3;
    (faceOf([cx, cy, cz]) ? faceTri : bodyTri).push(...v);
  }
  const out = {
    body: { pos: m.pos, nrm: m.nrm, col: m.col, idx: new Uint32Array(bodyTri) },
    face: { pos: m.pos, nrm: m.nrm, col: m.col, idx: new Uint32Array(faceTri) },
  };
  KIT.set(key, out);
  return out;
}
// ---------- background building hooks (see loader.js / buildWorker.js) ----------
// A build job is (kind, args): 'human' [style] | 'glove' [colour, side, model] | 'mitt' [colour].
export const buildKey = (kind, args) => (kind === 'human' ? 'h' + JSON.stringify(args[0]) : kind === 'glove' ? 'g' + args[0] + args[1] + (args[2] ?? 'comp') : 'm' + args[0]);
const keyIn = (kind, args) => (kind === 'human' ? JSON.stringify(args[0]) : buildKey(kind, args));
export function isBuilt(kind, args) { return (kind === 'human' ? CACHE : KIT).has(keyIn(kind, args)); }
export function seedBuilt(kind, args, data) { (kind === 'human' ? CACHE : KIT).set(keyIn(kind, args), data); }
export function runBuild(kind, args) { return kind === 'human' ? buildHumanData(args[0]) : kind === 'glove' ? gloveData(args[0], args[1], args[2]) : mittData(args[0]); }
export function dropBuilt() { CACHE.clear(); KIT.clear(); }
// everything one character needs: its body and its gloves or mitts
export function jobsFor(style) {
  if (!style) return [];
  const jobs = [['human', [style]]];
  if (style.mitts) jobs.push(['mitt', [style.mittColor || '#1d1d1f']]);
  else if (style.gloves) for (const s of ['l', 'r']) jobs.push(['glove', [style.gloves, s, gloveModelOf(style)]]);
  return jobs;
}

function mirrorMesh(m) {
  for (let i = 0; i < m.pos.length; i += 3) { m.pos[i] = -m.pos[i]; m.nrm[i] = -m.nrm[i]; }
  for (let i = 0; i < m.idx.length; i += 3) { const t = m.idx[i + 1]; m.idx[i + 1] = m.idx[i + 2]; m.idx[i + 2] = t; }
}

// ---------- three.js glue ----------
// Shadow stand-in for the dense rigid props (gloves, mitts: 60-80k triangles each): the same
// shape clustered to a ~1.2 cm grid (a few thousand triangles). It casts the shadow and draws
// nothing, so the shadow maps stop re-drawing every glove triangle twice a frame.
const PROXY = new WeakMap();
let proxyMat = null;
export function shadowProxy(m, cell = 1.2) {
  let g = PROXY.get(m);
  if (g) return g;
  const P = m.pos, I = m.idx, n = P.length / 3;
  const ids = new Map(), remap = new Int32Array(n), acc = [];
  for (let v = 0; v < n; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    const key = ((Math.round(x / cell) + 512) * 1024 + (Math.round(y / cell) + 512)) * 1024 + (Math.round(z / cell) + 512);
    let id = ids.get(key);
    if (id === undefined) { id = acc.length / 4; ids.set(key, id); acc.push(0, 0, 0, 0); }
    remap[v] = id;
    acc[id * 4] += x; acc[id * 4 + 1] += y; acc[id * 4 + 2] += z; acc[id * 4 + 3]++;
  }
  const cnt = acc.length / 4, pos = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = acc[i * 4 + k] / acc[i * 4 + 3];
  const idx = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = remap[I[t]], b = remap[I[t + 1]], c = remap[I[t + 2]];
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(cnt > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
  g.computeBoundingSphere();
  PROXY.set(m, g);
  return g;
}
function addShadowProxy(mesh, m) {
  if (!proxyMat) proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const p = new THREE.Mesh(shadowProxy(m), proxyMat);
  p.castShadow = true; p.receiveShadow = false; p.frustumCulled = false;
  p.userData.proxy = true;
  mesh.castShadow = false; mesh.userData.hasProxy = true;
  mesh.add(p);
  return p;
}

export function toGeometry(m, skinned) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3));
  if (m.col) g.setAttribute('color', new THREE.BufferAttribute(m.col, 3));
  if (m.hair) g.setAttribute('hair', new THREE.BufferAttribute(m.hair, 1));
  if (m.band) g.setAttribute('band', new THREE.BufferAttribute(m.band, 1));
  if (m.expression) g.setAttribute('expression', new THREE.BufferAttribute(m.expression, 2, true));
  if (m.jaw) g.setAttribute('jaw', new THREE.BufferAttribute(m.jaw, 3));
  if (m.lips) {
    g.setAttribute('lipR', new THREE.BufferAttribute(m.lips.rs, 4));
    g.setAttribute('lipS', new THREE.BufferAttribute(m.lips.sp, 3));
    g.setAttribute('lipT', new THREE.BufferAttribute(m.lips.tk, 3));
  }
  if (m.tip) g.setAttribute('tip', new THREE.BufferAttribute(m.tip, 3));
  if (skinned) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(m.si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(m.sw, 4));
  }
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  g.computeBoundingSphere();
  return g;
}

// Physical materials with: wrapped light for skin (light bleeding through like real skin),
// procedural micro bump (pores, leather grain, fabric weave) without textures.
const NOISE_GLSL = `
varying vec3 vRest;
float hsh(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hsh(i+vec3(0,0,0)),hsh(i+vec3(1,0,0)),f.x), mix(hsh(i+vec3(0,1,0)),hsh(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hsh(i+vec3(0,0,1)),hsh(i+vec3(1,0,1)),f.x), mix(hsh(i+vec3(0,1,1)),hsh(i+vec3(1,1,1)),f.x),f.y), f.z); }
vec3 bumpN(vec3 surf_pos, vec3 surf_norm, float h, float faceDir){
  vec3 vSigmaX = normalize(dFdx(surf_pos)); vec3 vSigmaY = normalize(dFdy(surf_pos)); vec3 vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN); vec3 R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec2 dHdxy = vec2(dFdx(h), dFdy(h));
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
`;
// A garment's binding drawn per pixel from 'band' (distance to the edge), so its line is clean on any mesh:
// the binding colour below w, a dashed stitch line at 'stitch'. Works on any lit material.
function bandPatch(sh, band, color) {
  const w = (band.w ?? 0.75).toFixed(3), st = (band.stitch ?? -9).toFixed(3);
  sh.uniforms.bandColor = { value: color };
  const waist = band.waist ? band.waist.toFixed(3) : null;
  const stripes = waist ? `
    {
      float drop = ${waist} - vBandP.y;
      float aa = max(fwidth(drop) * 0.58, 0.02);
      float elastic = 1.0 - smoothstep(5.6 - aa, 5.6 + aa, drop);
      float ridge = 1.0 - smoothstep(0.11, 0.11 + aa, abs(fract(drop * 0.91) - 0.5));
      vec3 belt = mix(bandColor * 0.78, diffuseColor.rgb, 0.13) * (1.0 - ridge * 0.31);
      float piping = 1.0 - smoothstep(0.16, 0.16 + aa, abs(abs(drop - 2.8) - 2.08));
      belt = mix(belt, diffuseColor.rgb, piping * 0.83);
      float x = abs(vBandP.x);
      float tab = max(x - 4.3, abs(drop - 2.8) - 2.12);
      float patchAA = max(fwidth(tab) * 0.6, 0.03);
      float badge = 1.0 - smoothstep(-patchAA, patchAA, tab);
      float chevron = abs(abs(drop - 3.35 + x * 0.47) - 0.59);
      vec3 thread = vec3(0.88, 0.59, 0.2);
      float mark = (1.0 - smoothstep(0.14, 0.14 + aa, chevron)) * (1.0 - smoothstep(2.51, 2.6, x));
      vec3 patchColor = mix(vec3(0.009,0.011,0.018), thread, max(mark, smoothstep(-0.26,-0.12,tab)));
      belt = mix(belt, patchColor, badge * step(0.0,vBandP.z));
      float lane = abs(vBandP.z + 1.15 - 0.052 * drop);
      float fw = max(0.04, 0.6 * fwidth(lane));
      float stripe = 1.0 - smoothstep(1.54 - fw, 1.54 + fw, lane);
      stripe += 1.0 - smoothstep(0.16, 0.16 + fw, abs(lane - 2.39));
      diffuseColor.rgb = mix(diffuseColor.rgb, bandColor, min(1.0,stripe) * smoothstep(12.8, 15.4, x));
      diffuseColor.rgb = mix(diffuseColor.rgb, belt, elastic);
    }` : band.shield ? `
    {
      // Follow the shirt in bind space so the straps stay attached on
      // a turn. The panel and its stitching use the same draw as the tee.
      float x = abs(vBandP.x), h = vBandP.y - ${band.shield.toFixed(3)};
      float scoop = 37.0 + 0.048*x*x - h;
      float side = 18.3 - x - 5.3*smoothstep(30.0,44.0,h);
      float strap = min(3.1-abs(x-12.7),h-38.0);
      float bib = min(min(side, scoop), min(h - 6.8, vBandP.z - 1.6));
      float join = max(0.0, 1.0-abs(bib-strap)/3.6);
      float edge = max(strap,bib) + 0.9*join*join;
      float aa = max(0.055,0.78*fwidth(edge));
      panel = smoothstep(-aa,aa,edge);
      float channel = x - 10.0 - 0.009*(h-21.0)*(h-21.0);
      float piping = 1.0-smoothstep(0.21,0.21+aa,abs(edge-1.05));
      float stitch = (1.0-smoothstep(0.06,0.06+aa,abs(edge-1.65)))
                   * mix(0.5,step(0.45,fract((x+h+vBandP.z)*0.79)),1.0-smoothstep(0.09,0.32,aa));
      vec3 pad = mix(vec3(0.21,0.018,0.027),vec3(0.037,0.041,0.055),smoothstep(-0.5,0.5,channel));
      pad = mix(pad,vec3(0.145,0.016,0.02),smoothstep(38.0,42.0,h));
      pad *= 0.78 + 0.22*smoothstep(0.1,1.2,abs(h-20.0+0.021*x*x));
      pad *= 0.38+0.62*smoothstep(0.0,1.3,min(abs(channel),edge));
      float mark = abs(abs(h-29.0-x*0.51)-1.17);
      float badge = (1.0-smoothstep(0.32,0.32+aa,mark))*(1.0-smoothstep(5.6,5.6+aa,x));
      pad = mix(pad,vec3(0.92,0.63,0.27),max(badge,0.66*piping+0.35*stitch));
      diffuseColor.rgb = mix(diffuseColor.rgb,pad,panel);
    }` : band.club ? `
    {
      // Embroidered double chevron, aligned with the trunk patch.
      vec2 p = vBandP.xy - vec2(-9.0, 130.0);
      float chevron = abs(abs(p.y - abs(p.x) * 0.47) - 0.63);
      float aa = max(fwidth(chevron) * 0.6, 0.04);
      float stitch = (1.0 - smoothstep(0.16, 0.16 + aa, chevron))
                   * (1.0 - smoothstep(2.52, 2.52 + aa, abs(p.x)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92,0.65,0.26), stitch * smoothstep(4.0, 6.0, vBandP.z));
    }` : '';
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float band;\nvarying float vBand;\nvarying vec3 vBandP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBand = band;\nvBandP = position;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 bandColor;\nvarying float vBand;\nvarying vec3 vBandP;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float bw = max(fwidth(vBand), 0.02);
      float tb = 1.0 - smoothstep(${w} - bw, ${w} + bw, vBand);
      float ts = 1.0 - smoothstep(0.04, 0.04 + bw * 1.5, abs(vBand - ${st}));
      ts *= step(0.5, fract(dot(vBandP, vec3(1.7, 2.3, 1.9))));
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.45 * ts), bandColor, tb);
      ${band.shield ? 'float panel;' : ''}
      ${stripes}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      ${band.shield ? 'roughnessFactor = mix(roughnessFactor, 0.46, panel);' : ''}
      roughnessFactor = mix(roughnessFactor, 0.8, 1.0 - smoothstep(${w} - bw, ${w} + bw, vBand));`);
}
// Material.clone() drops onBeforeCompile: copy the shader hooks across so a tinted copy keeps its relief
function cloneMat(base) {
  const m = base.clone();
  m.onBeforeCompile = base.onBeforeCompile;
  m.customProgramCacheKey = base.customProgramCacheKey;
  return m;
}
const BANDED = new Map();
// a copy of base that draws a binding along the mesh's edges (needs the 'band' attribute)
function withBand(base, hex, band) {
  const key = base.uuid + '|' + hex + '|' + JSON.stringify(band);
  let m = BANDED.get(key);
  if (m) return m;
  m = cloneMat(base);
  const color = new THREE.Color(hex);
  const pre = base.onBeforeCompile, preKey = base.customProgramCacheKey.call(base);
  m.onBeforeCompile = function (sh, r) { pre.call(this, sh, r); bandPatch(sh, band, color); };
  m.customProgramCacheKey = () => preKey + '|band' + JSON.stringify(band);
  BANDED.set(key, m);
  if (BANDED.size > 64) BANDED.delete(BANDED.keys().next().value);
  return m;
}
// First person: the eyes sit just in front of my own shoulders and neck, so bits of my own body can come within
// a hand's width of the camera and fill a corner of the view with a flat slab of skin or vest. Real eyes never
// see that (it is too close to focus and the brain drops it), so my own body fades out, dithered, inside
// NEAR_FADE.value cm of the camera. 0 (everything but first person) turns it off.
export const NEAR_FADE = { value: 0 };
const NEARED = new Map();
function withNearFade(base) {
  let m = NEARED.get(base.uuid);
  if (m) return m;
  m = cloneMat(base);
  m.userData = base.userData;
  const pre = base.onBeforeCompile, preKey = base.customProgramCacheKey ? base.customProgramCacheKey.call(base) : '';
  m.onBeforeCompile = function (sh, r) {
    if (pre) pre.call(this, sh, r);
    sh.uniforms.uNearFade = NEAR_FADE;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNearFade;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uNearFade > 0.0) {
        // a hard cut close in, then a narrow ordered (4x4 Bayer) fade: reads as soft at phone pixel density,
        // without the sparkle of random dither
        float nd = (length(vViewPosition) - uNearFade * 0.78) / (uNearFade * 0.22);
        vec2 bp = mod(floor(gl_FragCoord.xy), 4.0);
        float bayer = mod(bp.x * 8.0 + bp.y * 4.0 + mod(bp.x + bp.y, 2.0) * 2.0 + mod(bp.y, 2.0) * 1.0, 16.0) / 16.0 + 1.0 / 32.0;
        if (nd < bayer) discard;
      }`);
  };
  m.customProgramCacheKey = () => preKey + '|nearfade';
  NEARED.set(base.uuid, m);
  return m;
}
// A head material of its own with a speaking mouth. The head's vertices carry each mouth shape at full
// strength ('jaw', and with 'lips' the round/spread/tuck offsets plus the seal mask); the uniforms in U
// (0..1) mix them, so each character's mouth moves on its own. The teeth and tongue ('parts') share U.
export function mouthUniforms() {
  return { uLid: { value: 0 }, uSweat: { value: 0.54 }, uBlink: { value: 0 }, uFocus: { value: 0 }, uExhale: { value: 0 }, uJaw: { value: 0 }, uRound: { value: 0 }, uSpread: { value: 0 }, uTuck: { value: 0 }, uSeal: { value: 0 }, uTip: { value: 0 } };
}
// a speech shape: { jaw, round, spread, tuck, seal, tip } each 0..1 (missing = 0). Lips and jaw are fast
// but not instant (about 25-40 ms to get most of the way), opening a touch quicker than closing.
export function easeSpeech(U, o, dt = 1 / 60) {
  if (!U) return;
  const go = (u, v, tauUp, tauDown) => {
    v = Math.max(0, Math.min(1, v || 0));
    const tau = v > u.value ? tauUp : tauDown;
    u.value += (v - u.value) * (1 - Math.exp(-dt / tau));
  };
  go(U.uJaw, o.jaw, 0.03, 0.045);
  go(U.uRound, o.round, 0.04, 0.05);
  go(U.uSpread, o.spread, 0.04, 0.05);
  go(U.uTuck, o.tuck, 0.025, 0.04);
  go(U.uSeal, o.seal, 0.02, 0.035);
  go(U.uTip, o.tip, 0.025, 0.035);
}
// the same mouth movement for the shadow pass, so a moving jaw casts its own shadow
export function mouthDepthMat(U, kind) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => mouthShader(sh, U, kind);
  m.customProgramCacheKey = () => 'mouth-depth-' + kind;
  return m;
}
function mouthShader(sh, U, kind) {
  Object.assign(sh.uniforms, U);
  const decl = kind === 'lips'
    ? 'attribute vec2 expression;\nuniform float uBlink, uFocus, uLid;\nattribute vec3 jaw;\nattribute vec4 lipR;\nattribute vec3 lipS;\nattribute vec3 lipT;\nuniform float uJaw, uRound, uSpread, uTuck, uSeal;'
    : kind === 'parts' ? 'attribute vec3 jaw;\nattribute vec3 tip;\nuniform float uJaw, uTip;' : 'attribute vec3 jaw;\nuniform float uJaw;';
  const move = kind === 'lips'
    ? `// The upper lid follows the iris. The lower lid travels less.
       float lid = max(-expression.x, 0.0) + 0.28 * max(expression.x, 0.0);
       transformed.y += expression.x * uBlink - expression.y * uFocus + lid * uLid;
       transformed.z += abs(expression.x) * uBlink * 0.09;
       transformed += jaw * uJaw * (1.0 - uSeal * lipR.w) + lipR.xyz * uRound + lipS * uSpread + lipT * uTuck;`
    : kind === 'parts' ? 'transformed += jaw * uJaw + tip * uTip;' : 'transformed += jaw * uJaw;';
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + decl + '\nuniform float uExhale;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + move + '\ntransformed += jaw * uExhale;');
}
export function withJaw(base, U = mouthUniforms(), kind = 'head') {
  const m = cloneMat(base);
  const pre = base.onBeforeCompile, preKey = base.customProgramCacheKey ? base.customProgramCacheKey.call(base) : '';
  m.userData = { ...base.userData, jaw: U.uJaw, mouth: U };
  m.onBeforeCompile = (sh, r) => {
    if (pre) pre.call(m, sh, r);
    mouthShader(sh, U, kind);
  };
  m.customProgramCacheKey = () => preKey + '|mouth-' + kind;
  return m;
}
export function physMat(kind, opts = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: opts.rough ?? 0.6, metalness: 0,
    sheen: opts.sheen ?? 0, sheenRoughness: opts.sheenRough ?? 0.5, sheenColor: new THREE.Color(opts.sheenColor || '#ffffff'),
    clearcoat: opts.coat ?? 0, clearcoatRoughness: opts.coatRough ?? 0.3,
  });
  if (opts.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
  const wrap = opts.wrap ?? 0;
  const bumpScale = opts.bump ?? 0;
  const freq = opts.freq ?? 1.0;
  const stretch = opts.stretch || [1, 1, 1];
  const fineAmp = opts.fine ?? 0, fineFreq = opts.fineFreq ?? 8;
  const rvar = opts.rvar ?? 0, rfreq = opts.rfreq ?? 0.6;
  const specAA = opts.specAA ?? 0;
  if (opts.spec !== undefined) m.specularIntensity = opts.spec;
  const hairAttr = !!opts.hairAttr;
  // skin: fine colour mottling drawn per pixel (vertex paint is too coarse for it) and a training
  // sweat sheen on the upper body; m.userData.sweat.value (0..1) sets how much
  const skinDetail = !!opts.skin;
  m.userData.sweat = { value: opts.sweat ?? 0.35 };
  if (opts.ior) m.ior = opts.ior;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;' + (hairAttr ? '\nattribute float hair;\nvarying float vHair;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;' + (hairAttr ? '\nvHair = hair;' : ''));
    let lp = THREE.ShaderChunk.lights_physical_pars_fragment;
    if (wrap > 0) {
      lp = lp.replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
        `float wNL = dot( geometryNormal, directLight.direction );
        float wrapNL = saturate( ( wNL + ${wrap.toFixed(3)} ) / ( 1.0 + ${wrap.toFixed(3)} ) );
        vec3 sss = directLight.color * max( wrapNL - saturate( wNL ), 0.0 ) * vec3( 1.0, 0.42, 0.3 ) * ( 1.0 - vHair );
        reflectedLight.directDiffuse += ( irradiance + sss ) * diffuseBRDF * ( 1.0 - F );`);
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE_GLSL + (hairAttr ? '\nvarying float vHair;' : '\nconst float vHair = 0.0;'))
      .replace('#include <lights_physical_pars_fragment>', lp);
    if (bumpScale > 0 || fineAmp > 0) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // procedural relief in rest space; detail fades out before it turns to pixel noise
          vec3 q = vRest * ${freq.toFixed(3)} * vec3(${stretch.map((s) => s.toFixed(3)).join(',')});
          float fw = length(fwidth(q));
          float fade = 1.0 - smoothstep(0.35, 1.0, fw);
          float h = (vnoise(q) * 0.6 + vnoise(q * 2.7) * 0.4 * fade) * ${bumpScale.toFixed(4)} * mix(0.35, 1.0, fade);
          ${fineAmp > 0 ? `vec3 q2 = vRest * ${fineFreq.toFixed(3)};
          float f2 = 1.0 - smoothstep(0.3, 0.9, length(fwidth(q2)));
          h += (vnoise(q2) * 0.65 + vnoise(q2 * 2.3) * 0.35 - 0.5) * ${fineAmp.toFixed(4)} * f2;
          ${specAA > 0 ? `roughnessFactor = min( 1.0, roughnessFactor + ${specAA.toFixed(3)} * ( 1.0 - f2 ) );` : ''}` : ''}
          normal = bumpN( - vViewPosition, normal, h, faceDirection );
        }`);
    }
    if (hairAttr) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n  material.clearcoat *= 1.0 - vHair;\n#endif\n#ifdef USE_SHEEN\n  material.sheenColor *= 1.0 - vHair;\n#endif\n  material.roughness = mix( material.roughness, 0.72, vHair );\n  material.specularColor *= 1.0 - 0.75 * vHair;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (vHair > 0.01) {
          vec3 qh = vRest * vec3(7.0, 2.2, 7.0);
          float fh = 1.0 - smoothstep(0.4, 1.1, length(fwidth(qh)));
          float hh = (vnoise(qh) * 0.6 + vnoise(qh * 2.3) * 0.4) * 0.014 * vHair * mix(0.3, 1.0, fh);
          normal = bumpN( - vViewPosition, normal, hh, faceDirection );
        }`);
    }
    if (kind === 'leather' || kind === 'mittFace') {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        {
          // Grain fixed to the leather, filtered away at training distance.
          vec3 grainP = vRest * 7.2;
          float resolved = 1.0 - smoothstep(0.39, 1.28, length(fwidth(grainP)));
          diffuseColor.rgb *= 1.0 + 0.36 * (vnoise(grainP) - 0.5) * resolved;
        }`);
    }
    if (kind === 'mittFace') {
      // Recessed sweet spot and a dashed seam. Keep the face light
      // enough for the live amber/red cue and the number overlay.
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q = vRest.xy;
        float r = length(q);
        float aa = max(fwidth(r), 0.05);
        float circle = 1.0 - smoothstep(0.18, 0.18 + aa, abs(r - 3.65));
        float oval = length(q / vec2(6.54,9.04));
        float border = abs(oval - 1.0);
        float inset = smoothstep(0.84,0.89,oval) - smoothstep(0.98,1.02,oval);
        diffuseColor.rgb *= mix(vec3(1.0),vec3(0.28,0.066,0.09),inset);
        float rim = smoothstep(0.945, 0.98, length(q / vec2(7.3,9.9)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * vec3(0.58,0.37,0.105), rim);
        float dashed = (1.0 - smoothstep(0.015,0.04,border)) * step(0.0,sin(atan(q.y,q.x)*54.0));
        diffuseColor.rgb *= 1.0 - 0.65 * circle - 0.45 * dashed;
        diffuseColor.rgb *= mix(vec3(0.37,0.20,0.105),vec3(1.0),smoothstep(2.68-aa,2.68+aa,r));`);
    }
    if (kind === 'hair' || kind === 'hairc') {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 hairPos = vec3(vRest.x + 0.46*vRest.y, vRest.y*0.48, vRest.z*0.74);
        float strands = vnoise(hairPos * 8.6);
        diffuseColor.rgb *= 0.8 + 0.4 * strands;
        diffuseColor.rgb += vec3(0.027, 0.019, 0.014) * smoothstep(0.45,0.88,strands);`);
    }
    if (skinDetail) {
      sh.uniforms.uSweat = m.userData.sweat;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uSweat;')
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          // mottling at three scales, each fading out before it would shimmer
          float f1 = 1.0 - smoothstep(0.3, 1.0, length(fwidth(vRest * 7.0)));
          float f2 = 1.0 - smoothstep(0.3, 0.9, length(fwidth(vRest * 22.0)));
          float fleck = vnoise(vRest * 7.0 + 3.0);
          float mt = (vnoise(vRest * 2.2) - 0.5) * 0.105 + (fleck - 0.5) * 0.14 * f1 + (vnoise(vRest * 22.0) - 0.5) * 0.07 * f2;
          mt -= 0.23 * smoothstep(0.78, 0.93, fleck) * f1;
          float sk = 1.0 - vHair;
          float bristle = vnoise(vRest * vec3(8.0,2.1,8.0));
          diffuseColor.rgb *= 1.0 + vHair * (bristle - 0.5) * 1.65 * f1;
          diffuseColor.rgb *= 1.0 + mt * sk;
          // patches a touch redder or more olive, as real skin is
          float rd = vnoise(vRest * 0.9 + 5.0) - 0.45;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.09, 0.92, 0.89), clamp(rd, -0.4, 0.5) * 0.6 * sk);
        }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          // sweat: wet patches and beads on the face, chest, shoulders and arms
          float sw = uSweat * smoothstep(95.0, 150.0, vRest.y) * (1.0 - 0.8 * vHair);
          float pat = smoothstep(0.42, 0.8, vnoise(vRest * 0.8 + 11.0));
          float fd = 1.0 - smoothstep(0.3, 0.9, length(fwidth(vRest * 5.0)));
          float beads = smoothstep(0.68, 0.86, vnoise(vRest * 5.0 + 2.0)) * fd;
          roughnessFactor = mix(roughnessFactor, 0.18, clamp(sw * (0.43 + 0.56 * pat + 0.75 * beads), 0.0, 0.85));
        }`);
    }
    if (rvar > 0) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp( roughnessFactor * ( 1.0 + ${rvar.toFixed(3)} * ( vnoise( vRest * ${rfreq.toFixed(3)} ) * 1.3 + vnoise( vRest * ${(rfreq * 3.1).toFixed(3)} ) * 0.7 - 1.0 ) * 2.0 ), 0.08, 1.0 );`);
    }
  };
  m.customProgramCacheKey = () => `${kind}|${specAA}|${wrap}|${bumpScale}|${freq}|${stretch.join(',')}|${fineAmp}|${fineFreq}|${rvar}|${rfreq}|${hairAttr}|${skinDetail}`;
  return m;
}

const MATS = {};
function mats(low) {
  const k = low ? 'low' : 'hi';
  if (MATS[k]) return MATS[k];
  if (low) {
    const l = () => new THREE.MeshLambertMaterial({ vertexColors: true });
    MATS[k] = { skin: l(), cloth: l(), satin: l(), boot: l(), hair: l(), hairCurly: l(), leather: l(), hg: l(), mouth: l(), eye: null };
    return MATS[k];
  }
  MATS[k] = {
    skin: physMat('skin', { hairAttr: true, skin: true, sweat: 0.54, rough: 0.48, wrap: 0.36, bump: 0.026, freq: 1.3, fine: 0.039, fineFreq: 7, specAA: 0.10, rvar: 0.17, rfreq: 0.35, ior: 1.43, spec: 0.92, sheen: 0.10, sheenRough: 0.6, sheenColor: '#d9a08a' }),
    cloth: physMat('cloth', { rough: 0.9, sheen: 0.5, sheenRough: 0.6, sheenColor: '#777777', bump: 0.04, freq: 3.5 }),
    satin: physMat('satin', { rough: 0.51, sheen: 0.65, sheenRough: 0.35, sheenColor: '#888888', bump: 0.008, freq: 1.5 }),
    boot: physMat('boot', { rough: 0.45, coat: 0.3, bump: 0.02, freq: 3 }),
    mouth: Object.assign(physMat('mouth', { rough: 0.45, coat: 0.12, coatRough: 0.35 }), { envMapIntensity: 0.06, specularIntensity: 0.25 }), // shut in by the lips: little sky reaches it
    hair: physMat('hair', { rough: 0.78, sheen: 0.3, sheenRough: 0.45, sheenColor: '#999999', bump: 0.2, freq: 4.0, stretch: [1, 0.25, 1], fine: 0.03, fineFreq: 16, specAA: 0.2, polygonOffset: true }),
    hairCurly: physMat('hairc', { rough: 0.85, sheen: 0.25, sheenRough: 0.5, sheenColor: '#999999', bump: 0.3, freq: 5.5, fine: 0.05, fineFreq: 14, specAA: 0.25, polygonOffset: true }),
    leather: physMat('leather', { rough: 0.47, coat: 0.12, coatRough: 0.39, bump: 0.082, freq: 2.2, fine: 0.17, fineFreq: 5.8, rvar: 0.3, rfreq: 0.8, sheen: 0.18, sheenRough: 0.55, sheenColor: '#f0d8d0' }),
    hg: physMat('hg', { rough: 0.52, coat: 0.16, coatRough: 0.4, bump: 0.02, freq: 9 }), // padded leather, not a plastic shell
  };
  return MATS[k];
}

// eyes: wet sclera, coloured iris, dark pupil
const EYE_TEX = {};
function eyeTexture(iris, ir = 24) {
  const key = iris + ir.toFixed(1);
  if (EYE_TEX[key]) return EYE_TEX[key];
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const rand = seeded(strHash(key));
  g.fillStyle = '#b7ada1'; g.fillRect(0, 0, 256, 128);
  // veins toward the corners
  g.strokeStyle = 'rgba(170,60,60,0.25)';
  for (let i = 0; i < 18; i++) { g.lineWidth = rand() * 1.2; g.beginPath(); const y = rand() * 128; g.moveTo(rand() < 0.5 ? 120 : 0, y); g.quadraticCurveTo(64, y + rand() * 20 - 10, 40 + rand() * 40, 64); g.stroke(); }
  // The sphere faces +z at u = 0.25.
  const cx = 64, cy = 64;
  const rg = g.createRadialGradient(cx, cy, 2, cx, cy, ir + 1);
  const ic = new THREE.Color(iris).convertLinearToSRGB();
  const css = (s) => `rgb(${Math.round(Math.min(255, ic.r * 255 * s))},${Math.round(Math.min(255, ic.g * 255 * s))},${Math.round(Math.min(255, ic.b * 255 * s))})`;
  const rg2 = rg; rg2.addColorStop(0, css(1.5)); rg2.addColorStop(0.7, css(1.0)); rg2.addColorStop(1, css(0.45));
  const k = ir / 24;
  g.fillStyle = rg; g.beginPath(); g.ellipse(cx, cy, ir, ir, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(20,12,8,0.7)'; g.lineWidth = 2.5 * k; g.beginPath(); g.ellipse(cx, cy, ir - 0.5, ir - 0.5, 0, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  for (let a = 0; a < Math.PI * 2; a += 0.15) { g.beginPath(); g.moveTo(cx + Math.cos(a) * 7 * k, cy + Math.sin(a) * 7 * k); g.lineTo(cx + Math.cos(a) * (ir - 2), cy + Math.sin(a) * (ir - 2)); g.stroke(); }
  g.fillStyle = '#060606'; g.beginPath(); g.ellipse(cx, cy, 10 * k, 10 * k, 0, 0, Math.PI * 2); g.fill();
  // Darken the top under the brow. Leave the lower iris visible in
  // side light and keep both catchlights inside its outer rim.
  const shadow = g.createLinearGradient(0, cy - ir, 0, cy + ir);
  shadow.addColorStop(0, 'rgba(32,18,12,0.52)');
  shadow.addColorStop(0.55, 'rgba(42,24,17,0.02)');
  shadow.addColorStop(1, 'rgba(241,182,109,0.16)');
  g.fillStyle = shadow;
  g.beginPath(); g.arc(cx, cy, ir - 2 * k, 0, Math.PI * 2); g.fill();
  // Small reflected softbox. Keep a dark limbal ring around the iris.
  g.fillStyle = 'rgba(255,247,226,0.94)';
  g.beginPath(); g.ellipse(cx - 6 * k, cy - 5 * k, 4.2 * k, 2.9 * k, -0.22, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(174,215,239,0.5)';
  g.beginPath(); g.arc(cx + 8 * k, cy - 4 * k, 1.4 * k, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  EYE_TEX[key] = t;
  return t;
}

// On the fitted face the moving lid casts a short shadow across the
// eye. Project the turning sphere into the head frame so the shadow
// stays under the brow even when the boxer looks up. One material
// serves both eyes, including when the actor fades.
function shadeEyes(material, axes, speech) {
  material.onBeforeCompile = sh => {
    sh.uniforms.socketUp = { value: axes.up };
    sh.uniforms.socketFront = { value: axes.front };
    sh.uniforms.uBlink = speech.uBlink;
    sh.uniforms.uLid = speech.uLid;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec3 socketUp, socketFront;
        uniform float uBlink, uLid;
        varying float vSocket;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 offset = mat3(modelMatrix) * position;
        float edge = 1.0 - smoothstep(0.48, 0.96, dot(mat3(modelMatrix) * normal, socketFront));
        float top = mix(0.20 + 0.32 * uLid, -0.24, uBlink) - 0.25 * edge;
        float upper = smoothstep(top - 0.38, top + 0.08, dot(offset, socketUp));
        vSocket = (1.0 - 0.53 * upper) * (1.0 - 0.51 * edge);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSocket;')
      .replace('#include <opaque_fragment>', 'outgoingLight *= vSocket;\n#include <opaque_fragment>');
  };
}

// A dark veil over the eyeball: the upper lid and lashes shade the top of the eye, the corners sit
// deeper in the socket. Vertex alpha, black, drawn just outside the eyeball.
function eyeVeilGeometry(r) {
  const g = new THREE.SphereGeometry(r, 32, 20);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const nx = p.getX(i) / r, ny = p.getY(i) / r, nz = p.getZ(i) / r;
    const up = 0.78 * sstep(-0.12, 0.42, ny);
    const side = 0.6 * (1 - sstep(0.5, 0.93, nz));
    const low = 0.25 * sstep(-0.2, -0.45, ny);
    const a = 1 - (1 - up) * (1 - side) * (1 - low);
    col[i * 4 + 3] = Math.min(0.92, a);
    void nx;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}
let _veil = null;
const EYE_VEIL_MAT = () => (_veil ||= new THREE.MeshBasicMaterial({ color: '#000000', vertexColors: true, transparent: true, depthWrite: false }));

// Lashes: a curved ribbon along each lid margin, alpha-cut into tapering strands.
function lashTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 64);
  const r = seeded(7);
  for (let i = 0; i < 110; i++) {
    const x = r() * 512, len = 34 + r() * 28, lean = (r() - 0.5) * 10;
    g.strokeStyle = `rgba(255,255,255,${0.75 + r() * 0.25})`;
    for (let w = 1.8; w > 0.4; w -= 0.6) {
      g.lineWidth = w;
      g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + lean * 0.3, 64 - len * 0.5, x + lean, 64 - len * (1 - w / 4)); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  return t;
}
let _lash = null;
const LASH_MAT = () => (_lash ||= new THREE.MeshStandardMaterial({ color: '#0a0807', roughness: 0.55, alphaMap: lashTexture(), alphaTest: 0.35, side: THREE.DoubleSide }));
function lashGeometry(eye, sx) {
  const pos = [], uv = [], idx = [];
  const ex = eye.x, ey = eye.y, ez = eye.z;
  const lidR = 1.3 + 0.02;
  const N = 20;
  const row = (upper) => {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const u = -1 + 2 * t;                       // inner corner -> outer corner (on the left eye, +x is outward)
      const lx = ex + 0.06 + u * 1.4;
      const hy = (upper ? 0.44 : -0.4) * Math.sqrt(Math.max(0, 1 - u * u)) * 0.98;
      let ly = ey - 0.06 + hy + 0.1 * u * 1.47 * 0.1;
      const dx = lx - ex, dy = ly - ey;
      const lz = ez + Math.sqrt(Math.max(0.05, lidR * lidR - dx * dx - dy * dy));
      const len = (upper ? 0.2 + 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.15)) : 0.07 + 0.05 * Math.sin(Math.PI * t)) * (t < 0.08 || t > 0.97 ? 0.4 : 1);
      const dir = upper ? [0.06 * u, 0.42, 0.9] : [0.04 * u, -0.5, 0.86];
      const dl = Math.hypot(...dir);
      const root = [lx * sx, ly, lz];
      const mid = [(lx + dir[0] / dl * len * 0.55) * sx, ly + dir[1] / dl * len * 0.45, lz + dir[2] / dl * len * 0.6];
      const tip = [(lx + dir[0] / dl * len) * sx, ly + dir[1] / dl * len * (upper ? 1.15 : 1), lz + dir[2] / dl * len * 0.85];
      pos.push(...root, ...mid, ...tip);
      uv.push(t * (upper ? 1 : 0.5), 0, t * (upper ? 1 : 0.5), 0.55, t * (upper ? 1 : 0.5), 1);
      if (i > 0) {
        const a = base + (i - 1) * 3, b = base + i * 3;
        idx.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
      }
    }
  };
  row(true); row(false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- the person ----------
export function expressionSeed(style) {
  return (strHash(style.seed || JSON.stringify(style)) % 997) / 997;
}

// Pure scene-time expression curves. Scrubbing, pausing and slower
// displays all show the same facial pose at a given instant.
export function faceMotion(t, seed, actions = [], exhalation) {
  const period = 9.1 + seed * 1.6;
  const cycle = ((t + seed * 2.4) % period + period) % period;
  const blinkAt = start => sstep(0, 0.062, cycle - start) * sstep(0.178, 0.078, cycle - start);
  let blink = Math.max(blinkAt(2.85), blinkAt(period - 2.35));
  let effort = 0, attention = 0;
  for (const a of actions) {
    // Keep sight of the incoming glove through the bottom of a roll
    // and as a mitt meets a punch. Avoid a second full punch exhale.
    if (a.tag === 'defence' || a.tag === 'meet') {
      const phase = t - a.t0;
      const ready = sstep(0, a.rise * 0.55, phase);
      const release = sstep(a.rise + 0.11, a.rise, phase);
      attention = Math.max(attention, ready * release);
      continue;
    }
    if (a.tag !== 'punch' && a.tag !== 'attack' && a.tag !== 'impact') continue;
    const delta = t - a.t0 - a.rise;
    const force = sstep(-0.12, -0.012, delta) * sstep(0.18, 0.02, delta);
    effort = Math.max(effort, force * (a.tag === 'impact' ? 0.38 : 1));
  }
  const focus = Math.max(effort, attention);
  blink *= 1 - sstep(0.12, 0.66, focus);
  const breath = exhalation ?? Math.max(0, -Math.cos(t * 1.634 + seed * 6.28));
  return { blink, focus: 0.12 + 0.07 * breath + 0.22 * Math.max(effort, attention * 0.7),
    exhale: 0.012 + 0.044 * breath + 0.145 * effort,
    gaze: 0.014 * Math.sin(t * 2.8 + seed * 5) * (1 - focus) };
}

// A complete blink always closes the lids, even looking up out of a roll.
export function lidFollow(pitch, blink) {
  return Math.min(0.24, Math.max(-0.14, -pitch * 0.7)) * (1 - blink);
}

export class Human {
  constructor(style, opts = {}) {
    this.style = style;
    this.expressionSeed = expressionSeed(style);
    this.low = !!opts.lowPower;
    this._opacity = 1;
    const data = buildHumanData(style);
    this.data = data;
    const M = mats(this.low);
    const g = new THREE.Group();
    this.group = g;
    this.bones = BONE_LIST.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
    const BFc = data.bind ? boneFrames(data.bind.J, { lRoll: data.bind.roll, rRoll: data.bind.roll }) : BF;
    this.bindTw = data.bind ? data.bind.tw : BIND_TW;
    const inv = BONE_LIST.map((n) => {
      const f = BFc[n];
      const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.X), new THREE.Vector3(...f.Y), new THREE.Vector3(...f.Z)).setPosition(...f.o);
      return m.invert();
    });
    this.skeleton = new THREE.Skeleton(this.bones, inv);
    const shadow = !this.low;
    const skinned = (m, mat) => {
      const mesh = new THREE.SkinnedMesh(toGeometry(m, true), mat);
      mesh.bind(this.skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
      mesh.castShadow = shadow; mesh.receiveShadow = shadow;
      g.add(mesh);
      return mesh;
    };
    this.parts = {};
    this.mouthU = mouthUniforms();
    // the neck shares the jaw's movement with the head, so the throat stretches as the mouth opens
    this.parts.body = skinned(data.body, data.head && data.head.jaw ? withJaw(M.skin, this.mouthU, 'head') : M.skin);
    if (data.head && data.head.jaw && !this.low) this.parts.body.customDepthMaterial = mouthDepthMat(this.mouthU, 'head');
    const tint = (base, hex, k) => { if (this.low) return base; const m = cloneMat(base); m.sheenColor = new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.25).multiplyScalar(k); return m; };
    const trimHex = style.trim || '#f2f2f2';
    const banded = (m, mat, band, hex) => (m.band ? withBand(mat, hex, band) : mat);
    // boxing trunks are satin; a coach's joggers and training shorts are matte cotton
    if (data.shorts) this.parts.shorts = skinned(data.shorts, banded(data.shorts, tint(style.longPants || style.trainers ? M.cloth : M.satin, style.shorts || '#222', 0.55), { w: 0.82, stitch: 1.14, waist: data.shorts.waist }, trimHex));
    if (data.top) this.parts.top = skinned(data.top, banded(data.top, tint(M.cloth, style.top || '#333', 0.4), { w: 0.81, stitch: 1.04, club: true, shield: style.mitts && style.sleeves && !this.low ? data.bind.J.hip[1] : 0 }, trimHex));
    if (data.boots) this.parts.boots = skinned(data.boots, M.boot);
    // hair: its sheen takes the hair's own colour, so dark hair does not go grey under the lights
    if (data.hairSk) this.parts.hair = skinned(data.hairSk, tint(style.hairStyle === 'curly' ? M.hairCurly : M.hair, style.hair || '#222', 0.9));
    if (data.headgearSk) this.parts.headgear = skinned(data.headgearSk, banded(data.headgearSk, M.hg, { w: 0.75, stitch: 1.0 }, '#f2f2f2'));
    // head: skinned neck, rigid face; the sculpted head is head-local so shift it into bind space
    const hg = toGeometry(data.head, true);
    if (data.head.local !== false) hg.translate(...BJ.head);
    this.headMat = data.head.jaw ? withJaw(M.skin, this.mouthU, data.head.lips ? 'lips' : 'head') : M.skin;
    this.parts.head = new THREE.SkinnedMesh(hg, this.headMat);
    this.parts.head.bind(this.skeleton, new THREE.Matrix4());
    this.parts.head.frustumCulled = false;
    this.parts.head.castShadow = shadow; this.parts.head.receiveShadow = shadow;
    if (data.head.jaw && !this.low) this.parts.head.customDepthMaterial = mouthDepthMat(this.mouthU, data.head.lips ? 'lips' : 'head');
    g.add(this.parts.head);
    // teeth and tongue: inside the lips, the lower teeth and tongue ride the jaw
    if (data.mouth && !this.low) {
      this.parts.mouth = new THREE.SkinnedMesh(toGeometry(data.mouth, true), withJaw(M.mouth, this.mouthU, 'parts'));
      this.parts.mouth.bind(this.skeleton, new THREE.Matrix4());
      this.parts.mouth.frustumCulled = false;
      this.parts.mouth.castShadow = false; this.parts.mouth.receiveShadow = shadow;
      g.add(this.parts.mouth);
    }
    // rigid head attachments
    const headGrp = new THREE.Group();
    headGrp.matrixAutoUpdate = false;
    g.add(headGrp);
    this.headGrp = headGrp;
    // The mitts are identical. Reuse the two GPU geometries on both hands
    // while allowing their cue colours to change independently.
    const rigidGeometry = new Map();
    const rigid = (m, mat, parent) => {
      if (!rigidGeometry.has(m)) rigidGeometry.set(m, toGeometry(m, false));
      const mesh = new THREE.Mesh(rigidGeometry.get(m), mat);
      mesh.frustumCulled = false;
      mesh.castShadow = shadow; mesh.receiveShadow = shadow;
      parent.add(mesh);
      return mesh;
    };
    if (data.hair) rigid(data.hair, M.hair, headGrp);
    if (data.bun) rigid(data.bun, M.hair, headGrp);
    if (data.beard) rigid(data.beard, M.hair, headGrp);
    if (data.cap) rigid(data.cap, M.cloth, headGrp);
    if (data.headgear) rigid(data.headgear, M.hg, headGrp);
    // eyes
    this.eyes = [];
    if (!this.low) {
      const eg = new THREE.SphereGeometry(data.eye.r, 32, 20);
      const em = new THREE.MeshPhysicalMaterial({ map: eyeTexture(data.eye.iris, data.eye.mh ? 24 * 1.12 / data.eye.r : 24), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 });
      if (data.eye.mh) {
        this.eyeAxes = { up: new THREE.Vector3(0, 1, 0), front: new THREE.Vector3(0, 0, 1) };
        shadeEyes(em, this.eyeAxes, this.mouthU);
      }
      for (const sx of [1, -1]) {
        const e = new THREE.Mesh(eg, em);
        e.position.set(sx * data.eye.x, data.eye.y, data.eye.z);
        const holder = new THREE.Group();
        holder.position.copy(e.position);
        e.position.set(0, 0, 0);
        holder.add(e);
        headGrp.add(holder);
        this.eyes.push(holder);
        // lid shadow and corner shading: a thin dark veil fixed to the head, not to the turning eye
if (!data.eye.mh) {
                const veil = new THREE.Mesh(eyeVeilGeometry(data.eye.r * 1.012), EYE_VEIL_MAT());
        veil.position.copy(holder.position);
        veil.renderOrder = 2;
        headGrp.add(veil);
        const lash = new THREE.Mesh(lashGeometry(data.eye, sx), LASH_MAT());
        lash.renderOrder = 3;
        headGrp.add(lash);
        }
      }
    } else {
      const em = new THREE.MeshBasicMaterial({ color: '#111' });
      for (const sx of [1, -1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), em);
        e.position.set(sx * data.eye.x, data.eye.y, data.eye.z + 1.0);
        headGrp.add(e);
      }
    }
    // hands: gloves / mitts
    this.hands = {};
    for (const s of ['l', 'r']) {
      const hgp = new THREE.Group();
      hgp.matrixAutoUpdate = false;
      g.add(hgp);
      const h = { group: hgp };
      if (style.mitts) {
        const md = mittData(style.mittColor || '#1d1d1f');
        const body = rigid(md.body, M.leather, hgp);
        if (shadow) addShadowProxy(body, md.body);
        const faceMat = this.low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : physMat('mittFace', { rough: 0.62, sheen: 0.3, sheenRough: 0.5, sheenColor: '#ffffff', bump: 0.012, freq: 5 });
        const face = rigid(md.face, faceMat, hgp);
        if (shadow) addShadowProxy(face, md.face);
        Object.assign(h, { body, face, mitt: true });
      } else if (style.gloves) {
        const gd = gloveData(style.gloves, s, gloveModelOf(style));
        const gm = rigid(gd, M.leather, hgp);
        if (shadow) addShadowProxy(gm, gd);
      }
      this.hands[s] = h;
    }
    this._m = new THREE.Matrix4();
    this._target = new THREE.Vector3();
    this._v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  }

  setVisible(v) { this.group.visible = v; }
  // mouth open 0..1 while talking (eased, so it moves like a jaw rather than flickering)
  setMouth(v) { this.setMouthShape({ jaw: v }); }
  setMouthShape(o, dt) { easeSpeech(this.mouthU, o, dt); }
  setOpacity(a) {
    if (this._opacity === a) return;
    this._opacity = a;
    const solid = a >= 0.99;
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.originalShadow ??= o.castShadow;
      o.castShadow = solid && o.userData.originalShadow;
      if (o.userData.proxy) return;
      if (!o.userData.ownMat) { o.material = cloneMat(o.material); o.userData.ownMat = true; }
      const wasTransparent = o.material.transparent;
      o.material.transparent = !solid; o.material.opacity = a; o.material.depthWrite = solid;
      if (o.material.transparent !== wasTransparent) o.material.needsUpdate = true;
    });
  }
  // first person only: my own body, top and shorts fade out right next to the camera (see NEAR_FADE)
  nearFade() {
    if (this._nearFade || this.low) return;
    this._nearFade = true;
    for (const k of ['body', 'top', 'shorts']) { const p = this.parts[k]; if (p) p.material = withNearFade(p.material); }
  }
  setHeadVisible(v) { this.parts.head.visible = v; if (this.parts.mouth) this.parts.mouth.visible = v; this.headGrp.visible = v; if (this.parts.hair) this.parts.hair.visible = v; if (this.parts.headgear) this.parts.headgear.visible = v; }

  _setMat(m, f) {
    const [X, Y, Z] = this._v;
    X.set(f.X[0], f.X[1], f.X[2]); Y.set(f.Y[0], f.Y[1], f.Y[2]); Z.set(f.Z[0], f.Z[1], f.Z[2]);
    m.makeBasis(X, Y, Z).setPosition(f.o[0], f.o[1], f.o[2]);
  }

  // J: world joints; root: {rot}; fx: mitt state; pose: raw pose (for fist roll, eye target)
  update(J, root, fx = {}, pose = {}, opts = {}) {
    const F = boneFrames(J, { lRoll: pose.lRoll ?? 0.35, rRoll: pose.rRoll ?? 0.35, look: opts.look, bootContact: this.data.boots?.contact }, this.bindTw);
    this.frames = F;
    const mir = !!opts.mirror;
    this.group.scale.x = mir ? -1 : 1;
    BONE_LIST.forEach((n, i) => {
      const m = this.bones[i].matrixWorld;
      this._setMat(m, F[n]);
      if (mir) { const e = m.elements; e[0] = -e[0]; e[4] = -e[4]; e[8] = -e[8]; e[12] = -e[12]; }
    });
    this._setMat(this.headGrp.matrix, F.head);
    this.headGrp.matrixWorldNeedsUpdate = true;
    let gaze = 0;
    // The skin shader is shared but each boxer owns these uniforms.
    // Later rounds affect the opponent without changing the other actor.
    const fatigue = clamp01(opts.sample?.fatigue || 0);
    this.mouthU.uSweat.value = 0.54 + 0.38 * fatigue;
    this.mouthU.uLid.value = 0;
    if (this.data.head.expression && Number.isFinite(opts.time)) {
      const m = faceMotion(opts.time, this.expressionSeed, opts.sample?.active, opts.sample?.exhalation);
      const u = this.mouthU;
      u.uBlink.value = m.blink;
      u.uFocus.value = m.focus;
      // The speech jaw and lip seal take priority over the breath cycle.
      u.uExhale.value = (m.exhale + fatigue * (opts.sample?.exhalation || 0) * 0.06) * (1 - sstep(0, 0.12, u.uJaw.value + u.uSeal.value + u.uRound.value));
      gaze = m.gaze;
    }
    if (this.eyeAxes) {
      const { up, front } = this.eyeAxes;
      up.fromArray(F.head.Y);
      front.fromArray(F.head.Z);
      if (mir) { up.x *= -1; front.x *= -1; }
    }
    // eyes look at the target
    if (opts.look && this.eyes.length) {
      const inv = this._m.copy(this.headGrp.matrix).invert();
      const tgt = this._target.fromArray(opts.look).applyMatrix4(inv);
      let pitchSum = 0;
      for (const e of this.eyes) {
        const x = tgt.x - e.position.x, y = tgt.y - e.position.y, z = tgt.z - e.position.z;
        const yaw = Math.max(-0.5, Math.min(0.5, Math.atan2(x, z)));
        // chin down, eyes up through the brows: a fighter's eyes turn up as far as ~20 degrees to stay on you
        const pitch = Math.max(-0.36, Math.min(0.2, Math.atan2(-y, Math.hypot(x, z))));
        pitchSum += pitch;
        e.rotation.set(pitch, yaw + gaze, 0);
      }
      this.mouthU.uLid.value = lidFollow(pitchSum / this.eyes.length, this.mouthU.uBlink.value);
    }
    for (const s of ['l', 'r']) {
      const h = this.hands[s];
      if (h.mitt) {
        // mitt: face toward the boxer (0), sideways for hooks (1), down for uppercuts (2)
        const n = mittFacing(fx, s, J, root.rot);
        const fr = frYZ(J[s + 'Hand'], orthN([0, 1, 0], n), n);
        // frYZ(o, Y, Zhint): Y = up, Z = face normal
        this._setMat(h.group.matrix, fr);
        h.group.matrixWorldNeedsUpdate = true;
        const red = fx[s + 'Red'], glow = fx[s + 'Glow'], pop = fx[s + 'Pop'];
        const fm = h.face.material;
        if (red) { fm.color.set('#ff6a6a'); fm.emissive.set('#d01818'); fm.emissiveIntensity = 0.55; }
        else if (glow) { fm.color.set(pop ? '#ffffff' : '#fff6e0'); fm.emissive.set('#ffb82a'); fm.emissiveIntensity = pop ? 0.38 : 0.14; }
        else { fm.color.set('#ffffff'); fm.emissive.set('#000000'); fm.emissiveIntensity = 0; }
      } else {
        this._setMat(h.group.matrix, F[s + 'Hand']);
        h.group.matrixWorldNeedsUpdate = true;
      }
    }
  }
}

let MITT_TEX = null;
function mittFaceTex() {
  if (MITT_TEX) return MITT_TEX;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#efe9dc'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  g.strokeStyle = '#b3262e'; g.lineWidth = 16; g.beginPath(); g.arc(128, 128, 70, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#b3262e'; g.beginPath(); g.arc(128, 128, 24, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 3; g.setLineDash([9, 7]); g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.stroke();
  MITT_TEX = new THREE.CanvasTexture(c);
  MITT_TEX.colorSpace = THREE.SRGBColorSpace;
  return MITT_TEX;
}
