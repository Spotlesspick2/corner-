// Characters on the human base mesh (MakeHuman, CC0): each style becomes an original person by
// mixing shape targets, is fitted to CORNER's skeleton, smoothed (Catmull-Clark), and then skinned,
// painted, haired and dressed in code. Output matches buildHumanData's format.
import { getBase, morph, jointAt, macroWeights } from './mhbase.js';
import { V, noise3, fbm3 } from './sdf.js';

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scl3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const lin = (hex) => { const h = hex.replace('#', ''); return [0, 2, 4].map((i) => s2l(parseInt(h.slice(i, i + 2), 16) / 255)); };
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
function seeded(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function strHash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---------------- style -> target weights ----------------
export function shapeWeights(style, fp) {
  const r = seeded(strHash('mh' + JSON.stringify([style.skin, style.hair, style.hairStyle, style.top, style.build, style.face || ''])));
  const j = (a) => (r() * 2 - 1) * a;
  const skin = lin(style.skin || '#c99a74');
  const L = lum(skin);
  const f = style.face || {};
  // ancestry mix follows skin tone, with a seeded share so faces differ
  const af = style.race?.african ?? sstep(0.3, 0.07, L) * (0.85 + 0.15 * r());
  const as = style.race?.asian ?? (1 - af) * (0.08 + 0.3 * r());
  const ca = style.race?.caucasian ?? Math.max(0, 1 - af - as);
  const b = style.build || 1;
  const older = style.age ? style.age > 35 : /^#(8|9|a|b|c)/i.test(style.hair || '') && (style.hair || '').length === 7 && lum(lin(style.hair)) > 0.15;
  const coach = !!style.mitts;
  const muscle = Math.min(1, Math.max(0.3, (coach ? 0.62 : 0.78) + (b - 1) * 1.2 + j(0.06)));
  const weight = Math.min(1, Math.max(0.2, (coach ? 0.5 : 0.36) + (b - 1) * 2.2 + j(0.05)));
  const w = macroWeights({ african: af, asian: as, caucasian: ca, muscle, weight, proportions: 0.8 });
  const pm = (name, v) => { if (v > 0) w[name + '-incr'] = (w[name + '-incr'] || 0) + v; else if (v < 0) w[name + '-decr'] = (w[name + '-decr'] || 0) - v; };
  const pm2 = (a, bName, v) => { if (v > 0) w[a] = (w[a] || 0) + v; else if (v < 0) w[bName] = (w[bName] || 0) - v; };
  // athlete's body: V taper, chest and back, thick neck, flat stomach
  pm('torso-vshape', 0.35 + (coach ? 0 : 0.25) + j(0.1));
  pm('torso-muscle-dorsi', 0.35 + j(0.15));
  pm('torso-muscle-pectoral', 0.25 + j(0.15));
  pm('neck-scale-horiz', 0.3 + j(0.15));
  pm('measure-neck-circ', 0.25 + j(0.1));
  pm('stomach-tone', coach ? 0 : 0.4);
  pm('measure-upperarm-circ', 0.15 + j(0.15));
  pm('measure-waist-circ', -0.2 + (b - 1) * 2 + j(0.1));
  // face: CORNER's face parameters drive the matching targets, then a seeded mix makes it unique
  if (fp) {
    pm('chin-width', (fp.jaw - 1) * 5);
    w['head-square'] = Math.max(0, (fp.jaw - 1) * 4 + 0.15 + j(0.1));
    pm('chin-prominent', (fp.chin - 1) * 3);
    pm('chin-height', (fp.chin - 1) * 2);
    pm('nose-scale-vert', (fp.nose - 1) * 3);
    pm('nose-scale-depth', (fp.nose - 1) * 2);
    pm('nose-scale-horiz', (fp.noseW - 1) * 3);
    pm('nose-flaring', (fp.noseW - 1) * 2);
    pm('forehead-nubian', (fp.brow - 1) * 2);
    pm('cheek-bones', (fp.cheek - 1) * 3);
    pm('mouth-lowerlip-volume', (fp.lips - 1) * 1.8);
    pm('mouth-upperlip-volume', (fp.lips - 1) * 1.8);
    pm2('eye-trans-up', 'eye-trans-down', fp.eyeY * 2);
    pm2('eye-trans-out', 'eye-trans-in', fp.eyeSp * 2);
    pm('head-scale-horiz', (fp.skull - 1) * 4);
    pm('ear-scale', (fp.ear - 1) * 3);
    if (fp.broken) { w['nose-hump-incr'] = (w['nose-hump-incr'] || 0) + 0.5 + r() * 0.4; pm('nose-scale-horiz', 0.2); w['nose-point-width-incr'] = 0.3; }
  }
  const shapes = ['head-oval', 'head-round', 'head-rectangular', 'head-diamond', 'head-invertedtriangular', 'head-triangular'];
  w[shapes[Math.floor(r() * shapes.length)]] = (w[shapes[0]] || 0) + 0.2 + r() * 0.35;
  for (const name of ['nose-point-width', 'nose-nostrils-width', 'nose-width3', 'nose-septumangle', 'mouth-scale-horiz', 'mouth-upperlip-width', 'mouth-cupidsbow',
    'chin-bones', 'chin-prognathism', 'cheek-volume', 'cheek-inner', 'eye-scale', 'eye-bag', 'eye-height2', 'eye-height3', 'eyebrows-angle', 'forehead-scale-vert', 'forehead-temple',
    'ear-flap', 'ear-rot', 'head-fat', 'neck-double']) {
    if (name === 'eyebrows-angle') { pm2('eyebrows-angle-up', 'eyebrows-angle-down', j(0.5)); continue; }
    if (name === 'ear-rot') { pm2('ear-rot-backward', 'ear-rot-forward', j(0.4)); continue; }
    pm(name, j(name.startsWith('eye-scale') ? 0.25 : 0.45));
  }
  // boxers: slightly heavier brow and cheekbones, tighter cheeks; older coaches: age the face
  pm('cheek-volume', coach ? -0.1 : -0.4);
  pm('head-fat', coach ? -0.1 : -0.35);
  w['eye-height2-incr'] = (w['eye-height2-incr'] || 0) + 0.4;
  pm('chin-prominent', 0.15);
  // a man's skull: brow ridge forward, squarer jaw angle
  w['eyebrows-trans-forward'] = (w['eyebrows-trans-forward'] || 0) + 0.35 + j(0.1);
  pm('chin-bones', 0.25);
  pm('chin-width', 0.12);
  if (older) { w['head-age-incr'] = 0.5 + r() * 0.3; pm('neck-double', 0.2); }
  else if (coach) w['head-age-incr'] = 0.25 + r() * 0.2;
  else w['head-age-decr'] = 0.1 + r() * 0.2;
  for (const k in f) if (typeof f[k] === 'number' && k.includes('-')) w[k] = f[k]; // raw target weights
  return w;
}

// ---------------- skeleton fit ----------------
// MakeHuman joints in CORNER's naming, from the morphed positions (left side; right is the mirror)
function mhJoints(pos) {
  const J = (k) => jointAt(pos, k);
  const hipL = J('upperleg01.L:head'), hipR = J('upperleg01.R:head');
  const hip = V.lerp(hipL, hipR, 0.5);
  const clav = J('clavicle.L:head');
  const n1 = J('neck01:head');
  const neck = [0, clav[1] + 4, n1[2]];
  const wrist = J('wrist.L:head'), k3 = J('finger3-1.L:head');
  const out = {
    hip, neck, head: J('head:head'),
    lSh: J('upperarm01.L:head'), lEl: J('lowerarm01.L:head'), lHand: V.lerp(wrist, k3, 0.5), lWrist: wrist,
    lHip: hipL, lKn: J('lowerleg01.L:head'), lAnk: J('foot.L:head'), lToe: J('toe3-1.L:head'),
    lMc2: J('metacarpal2.L:tail'), lK5: J('finger5-1.L:head'), lK3: k3,
    eyeL: J('eye.L:head'),
  };
  return out;
}

// the same joints with CORNER's bone lengths (directions from the mesh), as bind joints
function fitJoints(M, B) {
  const T = {};
  T.hip = [0, M.hip[1], M.hip[2]];
  T.neck = V.add(T.hip, V.mul(V.norm(V.sub(M.neck, M.hip)), B.spine));
  T.head = V.add(T.neck, V.mul(V.norm(V.sub(M.head, M.neck)), B.neckToHead));
  T.lSh = V.add(T.neck, [B.shoulderHalf, -B.shoulderDrop, M.lSh[2] - M.neck[2]]);
  T.lEl = V.add(T.lSh, V.mul(V.norm(V.sub(M.lEl, M.lSh)), B.upperArm));
  T.lHand = V.add(T.lEl, V.mul(V.norm(V.sub(M.lHand, M.lEl)), B.foreArm));
  T.lHip = V.add(T.hip, [B.hipHalf, 0, M.lHip[2] - M.hip[2]]);
  T.lKn = V.add(T.lHip, V.mul(V.norm(V.sub(M.lKn, M.lHip)), B.thigh));
  T.lAnk = V.add(T.lKn, V.mul(V.norm(V.sub(M.lAnk, M.lKn)), B.shin));
  T.lToe = V.add(T.lAnk, V.sub(M.lToe, M.lAnk));
  T.lHeel = [T.lAnk[0], T.lToe[1], T.lAnk[2]];
  for (const k of ['Sh', 'El', 'Hand', 'Hip', 'Kn', 'Ank', 'Toe', 'Heel']) T['r' + k] = V.mirror(T['l' + k]);
  return T;
}

// rotation taking unit a to unit b (Rodrigues), as a function
function rotBetween(a, b) {
  const c = V.dot(a, b);
  const ax = V.cross(a, b);
  const s = V.len(ax);
  if (s < 1e-6) return (v) => v.slice();
  const k = V.mul(ax, 1 / s);
  return (v) => {
    const kv = V.cross(k, v), kd = V.dot(k, v);
    return [v[0] * c + kv[0] * s + k[0] * kd * (1 - c), v[1] * c + kv[1] * s + k[1] * kd * (1 - c), v[2] * c + kv[2] * s + k[2] * kd * (1 - c)];
  };
}
// a bone segment P0->P1 mapped onto Q0->Q1: rotate, stretch along the bone only
function segMap(P0, P1, Q0, Q1, stretch = true) {
  const dp = V.sub(P1, P0), dq = V.sub(Q1, Q0);
  const lp = V.len(dp), lq = V.len(dq);
  const a = V.mul(dp, 1 / lp), R = rotBetween(a, V.mul(dq, 1 / lq));
  const s = stretch ? lq / lp : 1;
  return (v) => {
    const d = V.sub(v, P0);
    const t = V.dot(d, a);
    const r = V.add(V.sub(d, V.mul(a, t)), V.mul(a, t * s));
    return V.add(Q0, R(r));
  };
}

// ---------------- Catmull-Clark (one level) ----------------
// quads: Uint32/Uint16 [nQ*4]; attrs: per-vertex Float32 arrays with their item size; uvs per corner
function subdivide(nV, quads, pos, attrs, uvs) {
  const nQ = quads.length / 4;
  const edgeId = new Map();
  const E = []; // [a, b, f0, f1]
  const key = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a);
  const qe = new Int32Array(nQ * 4);
  for (let f = 0; f < nQ; f++) for (let i = 0; i < 4; i++) {
    const a = quads[f * 4 + i], b = quads[f * 4 + ((i + 1) & 3)];
    const k = key(a, b);
    let e = edgeId.get(k);
    if (e === undefined) { e = E.length; edgeId.set(k, e); E.push([a, b, f, -1]); } else E[e][3] = f;
    qe[f * 4 + i] = e;
  }
  const nE = E.length;
  const NV = nV + nE + nQ;
  const P = new Float32Array(NV * 3);
  const FP = new Float32Array(nQ * 3);
  for (let f = 0; f < nQ; f++) for (let i = 0; i < 4; i++) { const v = quads[f * 4 + i]; for (let k = 0; k < 3; k++) FP[f * 3 + k] += pos[v * 3 + k] * 0.25; }
  // edge points
  const boundary = new Uint8Array(nV);
  for (let e = 0; e < nE; e++) {
    const [a, b, f0, f1] = E[e];
    const o = (nV + e) * 3;
    if (f1 < 0) { boundary[a] = 1; boundary[b] = 1; for (let k = 0; k < 3; k++) P[o + k] = (pos[a * 3 + k] + pos[b * 3 + k]) * 0.5; }
    else for (let k = 0; k < 3; k++) P[o + k] = (pos[a * 3 + k] + pos[b * 3 + k] + FP[f0 * 3 + k] + FP[f1 * 3 + k]) * 0.25;
  }
  // vertex points
  const Q = new Float32Array(nV * 3), R = new Float32Array(nV * 3), val = new Uint16Array(nV), fc = new Uint16Array(nV);
  const bn = new Float32Array(nV * 3), bc = new Uint8Array(nV);
  for (let f = 0; f < nQ; f++) for (let i = 0; i < 4; i++) { const v = quads[f * 4 + i]; fc[v]++; for (let k = 0; k < 3; k++) Q[v * 3 + k] += FP[f * 3 + k]; }
  for (let e = 0; e < nE; e++) {
    const [a, b, , f1] = E[e];
    for (const [v, o] of [[a, b], [b, a]]) {
      val[v]++;
      for (let k = 0; k < 3; k++) R[v * 3 + k] += (pos[a * 3 + k] + pos[b * 3 + k]) * 0.5;
      if (f1 < 0) { bc[v]++; for (let k = 0; k < 3; k++) bn[v * 3 + k] += pos[o * 3 + k]; }
    }
  }
  for (let v = 0; v < nV; v++) {
    const n = val[v];
    if (!n) { for (let k = 0; k < 3; k++) P[v * 3 + k] = pos[v * 3 + k]; continue; }
    if (boundary[v] && bc[v] === 2) { for (let k = 0; k < 3; k++) P[v * 3 + k] = (bn[v * 3 + k] + 6 * pos[v * 3 + k]) / 8; continue; }
    if (boundary[v]) { for (let k = 0; k < 3; k++) P[v * 3 + k] = pos[v * 3 + k]; continue; }
    for (let k = 0; k < 3; k++) P[v * 3 + k] = (Q[v * 3 + k] / fc[v] + 2 * R[v * 3 + k] / n + (n - 3) * pos[v * 3 + k]) / n;
  }
  for (let f = 0; f < nQ; f++) for (let k = 0; k < 3; k++) P[(nV + nE + f) * 3 + k] = FP[f * 3 + k];
  // attributes: corners keep theirs, edge points average the ends, face points the corners
  const A = attrs.map(([arr, sz]) => {
    const out = new Float32Array(NV * sz);
    out.set(arr.subarray(0, nV * sz));
    for (let e = 0; e < nE; e++) { const [a, b] = E[e]; for (let k = 0; k < sz; k++) out[(nV + e) * sz + k] = (arr[a * sz + k] + arr[b * sz + k]) * 0.5; }
    for (let f = 0; f < nQ; f++) for (let k = 0; k < sz; k++) { let s = 0; for (let i = 0; i < 4; i++) s += arr[quads[f * 4 + i] * sz + k]; out[(nV + nE + f) * sz + k] = s * 0.25; }
    return out;
  });
  const NQ = new Uint32Array(nQ * 16);
  const NUV = uvs ? new Float32Array(nQ * 32) : null;
  for (let f = 0; f < nQ; f++) {
    const fpI = nV + nE + f;
    for (let i = 0; i < 4; i++) {
      const c = quads[f * 4 + i], eN = nV + qe[f * 4 + i], eP = nV + qe[f * 4 + ((i + 3) & 3)];
      const o = (f * 4 + i) * 4;
      NQ[o] = c; NQ[o + 1] = eN; NQ[o + 2] = fpI; NQ[o + 3] = eP;
      if (uvs) {
        const uv = (j) => [uvs[(f * 4 + (j & 3)) * 2], uvs[(f * 4 + (j & 3)) * 2 + 1]];
        const u0 = uv(i), u1 = uv(i + 1), u3 = uv(i + 3);
        let cu = 0, cv = 0; for (let j = 0; j < 4; j++) { cu += uvs[(f * 4 + j) * 2] / 4; cv += uvs[(f * 4 + j) * 2 + 1] / 4; }
        const W = [u0, [(u0[0] + u1[0]) / 2, (u0[1] + u1[1]) / 2], [cu, cv], [(u0[0] + u3[0]) / 2, (u0[1] + u3[1]) / 2]];
        for (let j = 0; j < 4; j++) { NUV[(o + j) * 2] = W[j][0]; NUV[(o + j) * 2 + 1] = W[j][1]; }
      }
    }
  }
  return { nV: NV, quads: NQ, pos: P, attrs: A, uvs: NUV };
}

function quadsToTris(quads, pos) {
  const nQ = quads.length / 4;
  const idx = new Uint32Array(nQ * 6);
  const d2 = (a, b) => { const x = pos[a * 3] - pos[b * 3], y = pos[a * 3 + 1] - pos[b * 3 + 1], z = pos[a * 3 + 2] - pos[b * 3 + 2]; return x * x + y * y + z * z; };
  for (let f = 0; f < nQ; f++) {
    const [a, b, c, d] = [quads[f * 4], quads[f * 4 + 1], quads[f * 4 + 2], quads[f * 4 + 3]];
    const o = f * 6;
    if (d2(a, c) <= d2(b, d)) { idx[o] = a; idx[o + 1] = b; idx[o + 2] = c; idx[o + 3] = a; idx[o + 4] = c; idx[o + 5] = d; }
    else { idx[o] = a; idx[o + 1] = b; idx[o + 2] = d; idx[o + 3] = b; idx[o + 4] = c; idx[o + 5] = d; }
  }
  return idx;
}

function vertexNormals(pos, idx, nV) {
  const n = new Float32Array(nV * 3);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) { n[o] += nx; n[o + 1] += ny; n[o + 2] += nz; }
  }
  for (let v = 0; v < nV; v++) { const l = Math.hypot(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]) || 1; n[v * 3] /= l; n[v * 3 + 1] /= l; n[v * 3 + 2] /= l; }
  return n;
}

// vertex neighbours (CSR) from triangles
function neighbours(idx, nV) {
  const deg = new Uint32Array(nV + 1);
  const pairs = [];
  const seen = new Set();
  for (let i = 0; i < idx.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = idx[i + j], b = idx[i + ((j + 1) % 3)];
    const k = a < b ? a * 4194304 + b : b * 4194304 + a;
    if (seen.has(k)) continue;
    seen.add(k); pairs.push(a, b); deg[a]++; deg[b]++;
  }
  const start = new Uint32Array(nV + 1);
  for (let v = 0; v < nV; v++) start[v + 1] = start[v] + deg[v];
  const fill = start.slice(0, nV), list = new Uint32Array(start[nV]);
  for (let i = 0; i < pairs.length; i += 2) { const a = pairs[i], b = pairs[i + 1]; list[fill[a]++] = b; list[fill[b]++] = a; }
  return { start, list };
}
function smoothField(vals, nb, iters, sz = 1) {
  let a = Float32Array.from(vals), b = new Float32Array(a.length);
  const nV = nb.start.length - 1;
  for (let it = 0; it < iters; it++) {
    for (let v = 0; v < nV; v++) {
      const s = nb.start[v], e = nb.start[v + 1];
      for (let k = 0; k < sz; k++) {
        let acc = 0;
        for (let i = s; i < e; i++) acc += a[nb.list[i] * sz + k];
        b[v * sz + k] = e > s ? a[v * sz + k] * 0.5 + 0.5 * acc / (e - s) : a[v * sz + k];
      }
    }
    [a, b] = [b, a];
  }
  return a;
}
// occlusion from concavity at several scales: creases, folds, under the chin, between the lips
function cavityAO(pos, nrm, nb, scales = [[3, 0.9], [12, 0.55], [40, 0.35]], k = 1) {
  const nV = pos.length / 3;
  const ao = new Float32Array(nV).fill(1);
  for (const [it, wgt] of scales) {
    const sm = smoothField(pos, nb, it, 3);
    const scale = Math.sqrt(it) * 0.35;
    for (let v = 0; v < nV; v++) {
      const d = (sm[v * 3] - pos[v * 3]) * nrm[v * 3] + (sm[v * 3 + 1] - pos[v * 3 + 1]) * nrm[v * 3 + 1] + (sm[v * 3 + 2] - pos[v * 3 + 2]) * nrm[v * 3 + 2];
      ao[v] *= 1 - wgt * k * sstep(0, scale, d) * 0.55;
    }
  }
  return ao;
}

// mask of vertices a target moves (normalised), e.g. the lips from the lip-volume targets
function targetMask(names, nBase) {
  const B = getBase();
  const m = new Float32Array(nBase);
  for (const name of names) {
    const t = B.targets[name];
    if (!t) continue;
    for (let i = 0; i < t.n; i++) {
      const v = t.idx[i];
      if (v >= nBase) continue;
      const d = Math.hypot(t.d[i * 3], t.d[i * 3 + 1], t.d[i * 3 + 2]) * t.scale;
      m[v] = Math.max(m[v], d);
    }
  }
  let mx = 0; for (let i = 0; i < nBase; i++) mx = Math.max(mx, m[i]);
  if (mx > 0) for (let i = 0; i < nBase; i++) m[i] /= mx;
  return m;
}


// ---------------- garments: shells over the body ----------------
// Keep the part of a triangle mesh where g >= 0, cutting triangles along the zero line so edges are
// clean. attrs: [array, itemSize][] interpolated onto the new vertices. Returns compact arrays.
function clipMesh(idx, g, attrs) {
  const src = []; // [a, b, t] (b < 0: original vertex a)
  const vmap = new Map(), emap = new Map();
  const ov = (a) => { let i = vmap.get(a); if (i === undefined) { i = src.length; vmap.set(a, i); src.push([a, -1, 0]); } return i; };
  const ev = (a, b) => {
    const k = a < b ? a * 4194304 + b : b * 4194304 + a;
    let i = emap.get(k);
    if (i === undefined) { i = src.length; emap.set(k, i); const t = g[a] / (g[a] - g[b]); src.push([a, b, t]); }
    return i;
  };
  const out = [];
  for (let i = 0; i < idx.length; i += 3) {
    const v = [idx[i], idx[i + 1], idx[i + 2]];
    const pos = v.map((x) => g[x] >= 0);
    const n = pos[0] + pos[1] + pos[2];
    if (n === 0) continue;
    if (n === 3) { out.push(ov(v[0]), ov(v[1]), ov(v[2])); continue; }
    for (let r = 0; r < 3; r++) {
      const a = v[r], b = v[(r + 1) % 3], c = v[(r + 2) % 3];
      if (n === 1 && g[a] >= 0) { out.push(ov(a), ev(a, b), ev(a, c)); break; }
      if (n === 2 && g[a] < 0) { out.push(ov(b), ov(c), ev(c, a)); out.push(ov(b), ev(c, a), ev(a, b)); break; }
    }
  }
  const N = src.length;
  const res = attrs.map(([arr, sz]) => {
    const o = new Float32Array(N * sz);
    src.forEach(([a, b, t], i) => {
      for (let k = 0; k < sz; k++) o[i * sz + k] = b < 0 ? arr[a * sz + k] : arr[a * sz + k] * (1 - t) + arr[b * sz + k] * t;
    });
    return o;
  });
  return { n: N, idx: new Uint32Array(out), attrs: res };
}

function boundaryEdges(idx) {
  const cnt = new Map();
  for (let i = 0; i < idx.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = idx[i + j], b = idx[i + ((j + 1) % 3)];
    const k = a < b ? a * 4194304 + b : b * 4194304 + a;
    const e = cnt.get(k);
    if (e) e[2]++; else cnt.set(k, [a, b, 1]);
  }
  const out = [];
  for (const [a, b, c] of cnt.values()) if (c === 1) out.push(a, b);
  return out;
}

// A garment: the body where g >= 0, pushed out along the normals by off(p, g, v), relaxed so cloth
// bridges the hollows, never closer to the skin than minOff, with a turned hem along every edge.
// drop small islands of a triangle list (stray scraps of cloth), keeping pieces at least frac of the largest
function dropIslands(idx, frac = 0.04) {
  const par = new Map();
  const find = (a) => { let r = a; while (par.get(r) !== r) r = par.get(r); let x = a; while (par.get(x) !== r) { const nx = par.get(x); par.set(x, r); x = nx; } return r; };
  for (const v of idx) if (!par.has(v)) par.set(v, v);
  for (let i = 0; i < idx.length; i += 3) {
    const a = find(idx[i]), b = find(idx[i + 1]), c = find(idx[i + 2]);
    par.set(b, a); par.set(find(c), a);
  }
  const cnt = new Map();
  for (let i = 0; i < idx.length; i += 3) { const r = find(idx[i]); cnt.set(r, (cnt.get(r) || 0) + 1); }
  const big = Math.max(...cnt.values());
  const out = [];
  for (let i = 0; i < idx.length; i += 3) if (cnt.get(find(idx[i])) >= big * frac) out.push(idx[i], idx[i + 1], idx[i + 2]);
  return new Uint32Array(out);
}
function shell(body, g, o) {
  const { pos, nrm, Wt } = o.base ? { ...body, ...o.base } : body;
  const C = clipMesh(body.idx, g, [[pos, 3], [nrm, 3], [Wt, 19], [g, 1]]);
  C.idx = dropIslands(C.idx, o.islands ?? 0.04);
  const [bp, bn, bw, bg] = C.attrs;
  const n = C.n;
  const nb = neighbours(C.idx, n);
  // push out along softened normals, so the cloth does not echo every crease of the skin
  const ns = smoothField(bn, nb, o.nsmooth ?? 4, 3);
  for (let v = 0; v < n; v++) {
    const l = Math.hypot(ns[v * 3], ns[v * 3 + 1], ns[v * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) ns[v * 3 + k] /= l;
  }
  const P = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const p = [bp[v * 3], bp[v * 3 + 1], bp[v * 3 + 2]];
    const d = o.off(p, bg[v], v);
    for (let k = 0; k < 3; k++) P[v * 3 + k] = bp[v * 3 + k] + ns[v * 3 + k] * d;
  }
  const beL = boundaryEdges(C.idx);
  const bset = new Set(beL);
  // neighbours along the edge loop, so the edge is relaxed along itself and stays a clean curve
  const bnb = new Map();
  for (let i = 0; i < beL.length; i += 2) {
    const a = beL[i], b = beL[i + 1];
    if (!bnb.has(a)) bnb.set(a, []);
    if (!bnb.has(b)) bnb.set(b, []);
    bnb.get(a).push(b); bnb.get(b).push(a);
  }
  let Q = P;
  for (let it = 0; it < (o.smooth || 0); it++) {
    const R = smoothField(Q, nb, 1, 3);
    for (let v = 0; v < n; v++) {
      if (bset.has(v)) {
        const L = bnb.get(v);
        for (let k = 0; k < 3; k++) {
          let a = 0;
          for (const u of L) a += Q[u * 3 + k];
          R[v * 3 + k] = Q[v * 3 + k] * 0.5 + 0.5 * a / L.length;
        }
      }
      // stay outside the skin by at least minOff
      const d = (R[v * 3] - bp[v * 3]) * bn[v * 3] + (R[v * 3 + 1] - bp[v * 3 + 1]) * bn[v * 3 + 1] + (R[v * 3 + 2] - bp[v * 3 + 2]) * bn[v * 3 + 2];
      const m = o.minOff ?? 0.2;
      if (d < m) for (let k = 0; k < 3; k++) R[v * 3 + k] += bn[v * 3 + k] * (m - d);
    }
    Q = R;
  }
  if (o.post) for (let v = 0; v < n; v++) o.post(Q, v, bp, bn);
  // hem: a strip from every edge in toward the skin
  let idx = Array.from(C.idx);
  const be = boundaryEdges(C.idx);
  const extra = new Map();
  const total = { n };
  const inner = (v) => {
    let i = extra.get(v);
    if (i === undefined) { i = total.n++; extra.set(v, i); }
    return i;
  };
  // orientation of each boundary edge as it appears in its triangle
  const dir = new Map();
  for (let i = 0; i < C.idx.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = C.idx[i + j], b = C.idx[i + ((j + 1) % 3)];
    dir.set(a * 4194304 + b, true);
  }
  for (let i = 0; i < be.length; i += 2) {
    let a = be[i], b = be[i + 1];
    if (!dir.has(a * 4194304 + b)) [a, b] = [b, a];
    const a2 = inner(a), b2 = inner(b);
    idx.push(a, b2, b, a, a2, b2);
  }
  const N = total.n;
  const fp = new Float32Array(N * 3); fp.set(Q);
  const fw = new Float32Array(N * 19); fw.set(bw);
  const fg = new Float32Array(N); fg.set(bg);
  for (const [v, i] of extra) {
    // the hem is a wall straight back down to the skin under the edge
    const h = (Q[v * 3] - bp[v * 3]) * bn[v * 3] + (Q[v * 3 + 1] - bp[v * 3 + 1]) * bn[v * 3 + 1] + (Q[v * 3 + 2] - bp[v * 3 + 2]) * bn[v * 3 + 2];
    const lift = Math.min(0.15, Math.max(0, h) * 0.3);
    for (let k = 0; k < 3; k++) fp[i * 3 + k] = bp[v * 3 + k] + bn[v * 3 + k] * lift;
    for (let k = 0; k < 19; k++) fw[i * 19 + k] = bw[v * 19 + k];
    fg[i] = bg[v];
  }
  const fidx = new Uint32Array(idx);
  const fn = vertexNormals(fp, fidx, N);
  // distance from each vertex to the nearest edge of the garment, for bindings and trims
  let edge = null;
  if (o.edgeDist) {
    edge = new Float32Array(N).fill(1e9);
    const keep = typeof o.edgeDist === 'function' ? o.edgeDist : () => true;
    const bv = [...new Set(be)].filter((b) => keep([Q[b * 3], Q[b * 3 + 1], Q[b * 3 + 2]]));
    for (let v = 0; v < n; v++) {
      const x = fp[v * 3], y = fp[v * 3 + 1], z = fp[v * 3 + 2];
      let m = 1e18;
      for (const b of bv) {
        const dx = x - Q[b * 3], dy = y - Q[b * 3 + 1], dz = z - Q[b * 3 + 2];
        const d = dx * dx + dy * dy + dz * dz;
        if (d < m) m = d;
      }
      edge[v] = Math.sqrt(m);
    }
    for (const [v, i] of extra) edge[i] = edge[v];
  }
  return { pos: fp, nrm: fn, idx: fidx, Wt: fw, g: fg, n: N, base: bp, nBase: n, edge };
}

function skinTop4(Wt, n) {
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const tmp = new Array(19);
  for (let v = 0; v < n; v++) {
    for (let b = 0; b < 19; b++) tmp[b] = [b, Wt[v * 19 + b]];
    tmp.sort((a, b) => b[1] - a[1]);
    let s = 0; for (let j = 0; j < 4; j++) s += tmp[j][1];
    s = s || 1;
    for (let j = 0; j < 4; j++) { si[v * 4 + j] = tmp[j][0]; sw[v * 4 + j] = tmp[j][1] / s; }
  }
  return { si, sw };
}

// ---------------- build ----------------
export function buildMH(style, ctx) {
  const { boneFrames, BONES, BONE_LIST, faceParams, hairlineY, tt } = ctx;
  const t0 = Date.now();
  const tick = (k) => { if (tt) tt[k] = Date.now() - (tick.t || t0); tick.t = Date.now(); };
  const B = getBase();
  const fp = style.faceless ? null : faceParams(style);
  const W = shapeWeights(style, fp);
  const raw = morph(W);
  // feet on the floor, hips on the centre line
  let minY = 1e9;
  for (let v = 0; v < B.nBody; v++) minY = Math.min(minY, raw[v * 3 + 1]);
  const MJ0 = mhJoints(raw);
  for (let v = 0; v < B.nVerts; v++) { raw[v * 3] -= 0; raw[v * 3 + 1] -= minY; raw[v * 3 + 2] -= MJ0.hip[2]; }
  const MJ = mhJoints(raw);
  const TJ = fitJoints(MJ, BONES);
  // per-bone maps from MakeHuman's joints to the fitted ones, blended by the skin weights
  const up = (p, d) => V.add(p, [0, d, 0]);
  const maps = {};
  const mirrorMap = (m) => (v) => V.mirror(m(V.mirror(v)));
  maps.pelvis = (v) => V.add(v, V.sub(TJ.hip, MJ.hip));
  maps.spine = maps.chest = segMap(MJ.hip, MJ.neck, TJ.hip, TJ.neck);
  maps.neck = segMap(MJ.neck, MJ.head, TJ.neck, TJ.head);
  const headM = segMap(MJ.neck, MJ.head, TJ.neck, TJ.head, false);
  maps.head = (v) => V.add(headM(v), V.sub(TJ.head, headM(MJ.head)));
  maps.lClav = segMap(up(MJ.neck, -4), MJ.lSh, up(TJ.neck, -4), TJ.lSh);
  maps.lUpper = segMap(MJ.lSh, MJ.lEl, TJ.lSh, TJ.lEl);
  maps.lFore = segMap(MJ.lEl, MJ.lHand, TJ.lEl, TJ.lHand);
  const handM = segMap(MJ.lEl, MJ.lHand, TJ.lEl, TJ.lHand, false);
  maps.lHand = (v) => V.add(handM(v), V.sub(TJ.lHand, handM(MJ.lHand)));
  maps.lThigh = segMap(MJ.lHip, MJ.lKn, TJ.lHip, TJ.lKn);
  maps.lShin = segMap(MJ.lKn, MJ.lAnk, TJ.lKn, TJ.lAnk);
  const footM = segMap(MJ.lKn, MJ.lAnk, TJ.lKn, TJ.lAnk, false);
  maps.lFoot = (v) => V.add(footM(v), V.sub(TJ.lAnk, footM(MJ.lAnk)));
  for (const k of ['Clav', 'Upper', 'Fore', 'Hand', 'Thigh', 'Shin', 'Foot']) maps['r' + k] = mirrorMap(maps['l' + k]);
  const bones = B.bones;
  const NB = B.nBody;
  const W19 = new Float32Array(NB * 19);
  for (let v = 0; v < NB; v++) for (let j = 0; j < 4; j++) W19[v * 19 + B.skinIdx[v * 4 + j]] += B.skinW[v * 4 + j] / 255;
  const pos0 = new Float32Array(NB * 3);
  for (let v = 0; v < NB; v++) {
    const p = [raw[v * 3], raw[v * 3 + 1], raw[v * 3 + 2]];
    let x = 0, y = 0, z = 0;
    for (let b = 0; b < 19; b++) {
      const w = W19[v * 19 + b];
      if (w < 1e-4) continue;
      const q = maps[bones[b]](p);
      x += q[0] * w; y += q[1] * w; z += q[2] * w;
    }
    pos0[v * 3] = x; pos0[v * 3 + 1] = y; pos0[v * 3 + 2] = z;
  }
  // eyes (centre and radius) in fitted space
  // eyeball: rotation centre from the eye joint, radius from the helper sphere's width
  const eyeOf = (ids) => {
    const pts = ids.map((i) => maps.head([raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]]));
    let mn = 1e9, mx = -1e9; for (const p of pts) { mn = Math.min(mn, p[0]); mx = Math.max(mx, p[0]); }
    return { c: maps.head(MJ.eyeL), r: (mx - mn) / 2 };
  };
  const eyeL = eyeOf(B.eyes.l);
  tick('fit');
  // bind frames: hand roll from the mesh's own palm
  const F0 = boneFrames(TJ, { lRoll: 0, rRoll: 0 });
  const fY = V.norm(V.sub(TJ.lHand, TJ.lEl));
  const along = V.norm(V.sub(MJ.lK3, MJ.lWrist)), across = V.norm(V.sub(MJ.lK5, MJ.lMc2));
  const palm = V.norm(V.cross(across, along));
  const orthN = (a, n) => V.norm(V.sub(a, V.mul(n, V.dot(a, n))));
  const med = orthN(V.mul(F0.chest.X, -1), fY);
  let down = V.sub([0, -1, 0], V.mul(fY, -fY[1]));
  down = orthN(down, fY);
  const roll = Math.atan2(V.dot(palm, down), V.dot(palm, med));
  const BFc = boneFrames(TJ, { lRoll: roll, rRoll: roll });
  // ---- smooth ----
  const quads = B.quads;
  const uv16 = B.uvs;
  const uv0 = new Float32Array(uv16.length);
  for (let i = 0; i < uv16.length; i++) uv0[i] = uv16[i] / 65535;
  const lipsM = targetMask(['mouth-lowerlip-volume-incr', 'mouth-upperlip-volume-incr', 'mouth-lowerlip-height-incr', 'mouth-upperlip-height-incr'], NB);
  const browM = targetMask(['eyebrows-trans-up', 'eyebrows-trans-down'], NB);
  const nostrilM = targetMask(['nose-nostrils-width-incr', 'nose-flaring-incr'], NB);
  const lidM = targetMask(['eye-eyefold-down', 'eye-height1-incr', 'eye-height2-incr', 'eye-height3-incr'], NB);
  const ears = targetMask(['ear-scale-incr'], NB);
  const masks = new Float32Array(NB * 5);
  for (let v = 0; v < NB; v++) { masks[v * 5] = lipsM[v]; masks[v * 5 + 1] = browM[v]; masks[v * 5 + 2] = nostrilM[v]; masks[v * 5 + 3] = lidM[v]; masks[v * 5 + 4] = ears[v]; }
  const S = subdivide(NB, quads, pos0, [[W19, 19], [masks, 5]], uv0);
  const nV = S.nV;
  const pos = S.pos, Wt = S.attrs[0], Mk = S.attrs[1];
  const idxAll = quadsToTris(S.quads, pos);
  const nrm = vertexNormals(pos, idxAll, nV);
  const nb = neighbours(idxAll, nV);
  tick('smooth');
  // ---- head-local frame: the old sculpt's convention (ear canal origin, eye line y = 1.25, eye at z 7.05)
  const eyeC = eyeL.c;
  const HO = [0, eyeC[1] - 1.25, eyeC[2] - 7.05];
  const hl = (p) => [p[0] - HO[0], p[1] - HO[1], p[2] - HO[2]];
  // ---- regions ----
  const BI = (n) => BONE_LIST.indexOf(n);
  const wOf = (v, ...names) => { let s = 0; for (const n of names) s += Wt[v * 19 + BI(n)]; return s; };
  const headW = new Float32Array(nV);
  for (let v = 0; v < nV; v++) headW[v] = wOf(v, 'head');
  // ---- paint ----
  const skinC = (() => { const c = lin(style.skin || '#c99a74'); const l = lum(c); return mix3(c, [l, l, l], 0.12); })();
  const hairC = lin(style.hair || '#1b1b1b');
  const darkSkin = sstep(0.25, 0.06, lum(skinC));
  const lipC = mix3(scl3(mix3(skinC, [0.42, 0.12, 0.11], 0.3 - darkSkin * 0.16), 0.84 - darkSkin * 0.12), [0.12, 0.05, 0.06], darkSkin * 0.42);
  const browC = scl3(mix3(skinC, hairC, 0.9), 0.85);
  const col = new Float32Array(nV * 3);
  const hairMask = new Float32Array(nV);
  const hs = style.hairStyle || 'short';
  const beard = !!style.beard;
  // landmarks for the beard line, in the head frame: the mouth (from the lip mask) and the base of the nose
  const LM = { mouthW: 2.4, lipTop: -3.4, noseBot: -2.4 };
  const P3v = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
  {
    let n = 0, top = -1e9, bot = 1e9, w = 0, nb0 = 1e9;
    for (let v = 0; v < nV; v++) {
      if (headW[v] < 0.5) continue;
      if (Mk[v * 5] > 0.5) { const q = hl(P3v(v)); n++; top = Math.max(top, q[1]); bot = Math.min(bot, q[1]); }
      if (Mk[v * 5] > 0.15) w = Math.max(w, Math.abs(hl(P3v(v))[0]));
      if (Mk[v * 5 + 2] > 0.3) nb0 = Math.min(nb0, hl(P3v(v))[1]);
    }
    if (n > 20) { LM.mouthW = Math.max(2.0, Math.min(3.0, w)); LM.lipTop = top; LM.lipBot = bot; }
    LM.noseBot = nb0 < 1e8 && nb0 > LM.lipTop + 0.6 ? nb0 : LM.lipTop + 1.5;
    if (tt) tt.lm = [LM.mouthW, LM.lipTop, LM.noseBot].map((x) => +x.toFixed(2));
  }
  for (let v = 0; v < nV; v++) {
    const p = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    const n1 = noise3(p[0] * 0.18, p[1] * 0.18, p[2] * 0.18), n2 = noise3(p[0] * 0.9 + 3, p[1] * 0.9, p[2] * 0.9);
    let c = scl3(skinC, 1 + (n1 - 0.5) * 0.14 + (n2 - 0.5) * 0.05);
    // warmer, redder where skin is thin or flushed: cheeks, nose, ears, knuckles, elbows, knees
    const hw = headW[v];
    if (hw > 0.5) {
      const q = hl(p);
      const ax = Math.abs(q[0]);
      const flush = Math.exp(-((ax - 3.6) ** 2 / 3.2 + (q[1] + 1.4) ** 2 / 3.0)) * sstep(4, 7, q[2]) + Math.exp(-(ax * ax / 1.2 + (q[1] + 2.2) ** 2 / 2.2)) * sstep(8, 11, q[2]);
      c = mix3(c, [c[0] * 1.08, c[1] * 0.9, c[2] * 0.88], flush * (0.6 - darkSkin * 0.35));
      c = mix3(c, [c[0] * 1.05, c[1] * 0.93, c[2] * 0.92], Mk[v * 5 + 4] * 0.5);
      // lips
      const lm = sstep(0.32, 0.62, Mk[v * 5]);
      c = mix3(c, lipC, lm);
      // brows: short strands over a soft band
      // brows: an arch above each eye, thick at the head, tapering to the tail
      const ey = eyeC[1] - HO[1];
      const bt = clamp01((ax - 0.9) / 4.4);
      const bcY = ey + 1.75 + 0.45 * Math.sin(Math.PI * Math.min(1, bt * 1.3)) - 0.35 * bt * bt;
      const bh = 0.5 * (1 - 0.55 * bt);
      const bm = sstep(bh + 0.15, bh - 0.12, Math.abs(q[1] - bcY)) * sstep(0.7, 1.2, ax) * sstep(5.8, 5.0, ax) * sstep(3, 6, q[2]);
      if (bm > 0) {
        const strand = sstep(0.35, 0.7, noise3(q[0] * 6, q[1] * 1.4, q[2] * 6));
        c = mix3(c, browC, bm * (0.55 + 0.45 * strand));
        hairMask[v] = Math.max(hairMask[v], bm * 0.8);
      }
      // stubble / beard: the cheek line runs from the sideburn down to the corner of the mouth,
      // the moustache fills the lip up to the nose, the chin and jaw below
      const tSide = clamp01((ax - LM.mouthW) / (6.2 - LM.mouthW));
      const yCheek = LM.lipTop - 0.2 + tSide * (eyeC[1] - HO[1] - 1.6 - LM.lipTop + 0.2);
      const side = sstep(0.3, -0.3, q[1] - yCheek);
      const stache = sstep(LM.mouthW + 0.4, LM.mouthW - 0.2, ax) * sstep(LM.lipTop - 0.1, LM.lipTop + 0.25, q[1]) * sstep(LM.noseBot - 0.05, LM.noseBot - 0.45, q[1]);
      const jawZone = Math.max(side, stache) * sstep(-0.8, 1.2, q[2]) * (1 - lm) * (1 - sstep(0.3, 0.6, Mk[v * 5 + 2]) * sstep(LM.noseBot - 0.4, LM.noseBot, q[1]));
      const beardA = jawZone * (beard ? 0.94 : 0.2 * (1 - darkSkin * 0.6));
      if (beardA > 0.01) {
        // fairly even cover with some patchiness; fine grain is the hair relief in the shader
        const dots = 0.86 + 0.08 * noise3(q[0] * 1.3, q[1] * 1.3, q[2] * 1.3) + 0.08 * noise3(q[0] * 3.1 + 7, q[1] * 3.1, q[2] * 3.1);
        c = mix3(c, scl3(mix3(skinC, hairC, 0.88), 0.62), beardA * dots);
        if (beard) hairMask[v] = Math.max(hairMask[v], beardA * 0.9);
      }
      // eyelids slightly darker, inner corners pinker
      c = mix3(c, scl3(c, 0.88), sstep(0.3, 0.8, Mk[v * 5 + 3]) * 0.5);
      // scalp
      const hy = hairlineY(q[0], q[2]);
      const scalp = sstep(hy - 0.4, hy + 0.5, q[1]) * sstep(-9, -4, q[1] + q[2] * 0.15);
      if (hs !== 'bald' && scalp > 0.01) {
        const hc = hs === 'buzz' || (hs === 'short' && !style.headgear && q[1] < 3.6) ? mix3(skinC, hairC, hs === 'buzz' ? 0.75 : 0.86) : hairC;
        const grain = 0.82 + 0.3 * noise3(q[0] * 4, q[1] * 4, q[2] * 4);
        c = mix3(c, scl3(hc, grain), scalp * (hs === 'buzz' ? 0.85 : 1));
        hairMask[v] = Math.max(hairMask[v], scalp);
      }
    }
    // body: nipples, navel shading, knuckle/elbow/knee redness
    col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2];
  }
  const ao = cavityAO(pos, nrm, nb);
  for (let v = 0; v < nV; v++) {
    const a = ao[v];
    col[v * 3] *= Math.pow(a, 0.8); col[v * 3 + 1] *= a; col[v * 3 + 2] *= Math.pow(a, 1.15);
  }
  tick('paint');
  // ---- kit: shorts, top, boots, hair and headgear are shells over the body ----
  const body = { pos, nrm, Wt, idx: idxAll };
  const arm = (v) => wOf(v, 'lUpper', 'rUpper', 'lFore', 'rFore', 'lHand', 'rHand');
  const legLow = (v) => wOf(v, 'lShin', 'rShin', 'lFoot', 'rFoot');
  const P3 = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
  const alongB = (p, a, b) => { const d = V.sub(b, a); const L = V.len(d); return V.dot(V.sub(p, a), V.mul(d, 1 / L)); };
  const fabric = (p, base, k = 0.06) => scl3(base, 1 + (noise3(p[0] * 0.7, p[1] * 0.7, p[2] * 0.7) - 0.5) * k);
  const kit = {};
  const covered = { shorts: null, top: null, boots: null };
  // shorts (or long trousers): waistband just under the navel, hem mid-thigh
  {
    const yTop = TJ.hip[1] + 13.5;
    const long = !!style.longPants;
    const g = new Float32Array(nV);
    for (let v = 0; v < nV; v++) {
      const p = P3(v);
      if (arm(v) > 0.35 || headW[v] > 0.3) { g[v] = -20; continue; }
      const s = p[0] >= 0 ? 'l' : 'r';
      let gh;
      if (long) gh = legLow(v) > 0.5 ? BONES.shin * 0.93 - alongB(p, TJ[s + 'Kn'], TJ[s + 'Ank']) : 30;
      else gh = BONES.thigh * 0.5 - alongB(p, TJ[s + 'Hip'], TJ[s + 'Kn']);
      if (!long && legLow(v) > 0.4) gh = -20;
      g[v] = Math.min(yTop - p[1], gh);
    }
    const sh = shell(body, g, {
      off: (p, gv) => (long ? 1.1 : 1.3) + (long ? 0 : 1.3 * sstep(BONES.thigh * 0.5 - 8, -1, -gv + 0)) * sstep(TJ.hip[1] - 4, TJ.hip[1] - 14, p[1]) + 0.5 * sstep(2.5, 0, gv),
      smooth: 14, minOff: 0.9, hem: 0.9, edgeDist: (q) => q[1] < yTop - 3,
    });
    const base = lin(style.shorts || '#202020'), trim = lin(style.trim || '#f2f2f2');
    const c = new Float32Array(sh.n * 3);
    for (let v = 0; v < sh.n; v++) {
      const p = [sh.pos[v * 3], sh.pos[v * 3 + 1], sh.pos[v * 3 + 2]];
      let cc = fabric(p, base, 0.05);
      const gv = sh.g[v];
      // waistband (top 5 cm) and a thin trim at the leg hem
      if (p[1] > yTop - 5.2) { cc = scl3(base, 0.8); if (p[1] > yTop - 5.2 && p[1] < yTop - 4.4) cc = trim; }
      // side stripe
      if (!long && Math.abs(p[2] - TJ.hip[2] + 1) < 1.1 && p[1] < yTop - 5.2) cc = mix3(cc, trim, 0.9);
      c[v * 3] = cc[0]; c[v * 3 + 1] = cc[1]; c[v * 3 + 2] = cc[2];
    }
    kit.shorts = { pos: sh.pos, nrm: sh.nrm, idx: sh.idx, col: c, band: sh.edge, ...skinTop4(sh.Wt, sh.n) };
    covered.shorts = g;
  }
  // top: vest by default, t-shirt with sleeves; tucked under the waistband
  if (style.top && !style.bare) {
    const sleeves = !!style.sleeves;
    const g = new Float32Array(nV);
    const neck = TJ.neck;
    for (let v = 0; v < nV; v++) {
      const p = P3(v);
      if (headW[v] > 0.25 || legLow(v) > 0.2) { g[v] = -20; continue; }
      const gBot = p[1] - (TJ.hip[1] + 7);
      // neck hole with a scoop at the front
      const rh = Math.hypot(p[0], p[2] - neck[2] - 1);
      const front = clamp01((p[2] - neck[2]) / 7);
      const yN = neck[1] - 4.5 - (sleeves ? 2.5 : 6) * front;
      const gNeck = Math.max(rh - (sleeves ? 8.2 : 9.0), yN - p[1]);
      let gArm;
      const s = p[0] >= 0 ? 'l' : 'r';
      if (sleeves) {
        gArm = arm(v) > 0.4 ? BONES.upperArm * 0.42 - alongB(p, TJ[s + 'Sh'], TJ[s + 'El']) : 20;
        if (wOf(v, s + 'Fore', s + 'Hand') > 0.3) gArm = -20;
      } else {
        // deep armholes, from the shoulder down to below the armpit
        const sh0 = V.add(TJ[s + 'Sh'], [s === 'l' ? -3.2 : 3.2, -5.5, -0.5]);
        const q = V.sub(p, sh0);
        gArm = (Math.hypot(q[0] / 7.5, q[1] / 12, q[2] / 9.5) - 1) * 8;
        if (arm(v) > 0.5) gArm = -20;
      }
      g[v] = Math.min(gBot, gNeck, gArm);
    }
    const sh = shell(body, g, { off: (p, gv) => (sleeves ? 0.45 : 0.32) + 0.15 * sstep(1.5, 0, gv), smooth: 10, minOff: 0.22, hem: 0.5, edgeDist: (q) => q[1] > TJ.hip[1] + 12 });
    const base = lin(style.top);
    const c = new Float32Array(sh.n * 3);
    for (let v = 0; v < sh.n; v++) {
      const p = [sh.pos[v * 3], sh.pos[v * 3 + 1], sh.pos[v * 3 + 2]];
      let cc = fabric(p, base, 0.07);
      c[v * 3] = cc[0]; c[v * 3 + 1] = cc[1]; c[v * 3 + 2] = cc[2];
    }
    kit.top = { pos: sh.pos, nrm: sh.nrm, idx: sh.idx, col: c, band: sh.edge, ...skinTop4(sh.Wt, sh.n) };
    covered.top = g;
  }
  // boots: high-top boxing boots with a flat sole
  {
    const yTop = 27;
    const g = new Float32Array(nV);
    for (let v = 0; v < nV; v++) g[v] = legLow(v) > 0.5 ? yTop - pos[v * 3 + 1] : -20;
    const sh = shell(body, g, {
      off: (p) => 0.55 + 0.35 * sstep(6, 1, p[1]),
      smooth: 8, minOff: 0.35, hem: 0.6,
      post: (Q, v) => { if (Q[v * 3 + 1] < 0.4) Q[v * 3 + 1] = Math.max(-0.1, Q[v * 3 + 1] * 0.3); },
    });
    const base = lin(style.shoes || '#f2f2f2');
    const soleC = lum(base) > 0.4 ? lin('#2a2a2a') : lin('#e8e8e8');
    const c = new Float32Array(sh.n * 3);
    for (let v = 0; v < sh.n; v++) {
      const p = [sh.pos[v * 3], sh.pos[v * 3 + 1], sh.pos[v * 3 + 2]];
      let cc = fabric(p, base, 0.05);
      if (p[1] < 1.6) cc = soleC;
      const s = p[0] >= 0 ? 'l' : 'r';
      const an = TJ[s + 'Ank'];
      // laces down the front of the shin and instep
      const lx = Math.abs(p[0] - an[0]);
      if (p[2] > an[2] + 2.5 && lx < 1.6 && p[1] > 6 && p[1] < yTop - 1.5) cc = scl3(cc, ((p[1] * 1.6) % 1) < 0.45 ? 0.55 : 0.85);
      if (sh.g[v] < 0.9) cc = scl3(cc, 0.8);
      c[v * 3] = cc[0]; c[v * 3 + 1] = cc[1]; c[v * 3 + 2] = cc[2];
    }
    kit.boots = { pos: sh.pos, nrm: sh.nrm, idx: sh.idx, col: c, ...skinTop4(sh.Wt, sh.n) };
    covered.boots = g;
  }
  // hair with volume (buzz and bald stay painted)
  if (['short', 'curly', 'bun'].includes(hs) && !style.headgear) {
    const curly = hs === 'curly';
    const g = new Float32Array(nV);
    for (let v = 0; v < nV; v++) {
      if (headW[v] < 0.5) { g[v] = -20; continue; }
      const q = hl(P3(v));
      g[v] = Math.min(q[1] - hairlineY(q[0], q[2]), (q[1] + q[2] * 0.15 + 6) * 1.5);
      // short: the sides and back are clipped close (painted), the hair itself sits on top
      if (!curly) g[v] = Math.min(g[v], (q[1] - 3.2 + Math.max(0, -q[2] - 2) * 0.35) * 1.5);
    }
    const th = curly ? 1.5 : 1.0;
    const sh = shell(body, g, {
      off: (p, gv) => {
        const q = hl(p);
        // short back and sides: close on the sides and nape, fuller on top, clumped
        const top = curly ? 1 : 0.5 + 0.5 * sstep(4, 8, q[1]);
        const f = curly ? 2.2 : 0.9;
        const nz = curly ? 0.35 + 1.3 * sstep(0.25, 0.75, noise3(q[0] * f, q[1] * f, q[2] * f)) : 0.8 + 0.4 * noise3(q[0] * f, q[1] * f, q[2] * f);
        return th * top * sstep(-0.1, curly ? 1.6 : 2.4, gv) * nz + 0.04;
      },
      smooth: curly ? 1 : 3, minOff: 0.05, hem: 0.1,
    });
    const c = new Float32Array(sh.n * 3);
    for (let v = 0; v < sh.n; v++) {
      const q = hl([sh.pos[v * 3], sh.pos[v * 3 + 1], sh.pos[v * 3 + 2]]);
      const grain = 0.75 + 0.4 * noise3(q[0] * 5, q[1] * 1.2, q[2] * 5) + (curly ? 0.25 * (noise3(q[0] * 3, q[1] * 3, q[2] * 3) - 0.5) : 0);
      const cc = scl3(hairC, grain);
      c[v * 3] = cc[0]; c[v * 3 + 1] = cc[1]; c[v * 3 + 2] = cc[2];
    }
    kit.hair = { pos: sh.pos, nrm: sh.nrm, idx: sh.idx, col: c, ...skinTop4(sh.Wt, sh.n) };
  }
  // amateur headgear: padded crown, forehead roll, cheek and ear guards round an open face
  if (style.headgear) {
    const g = new Float32Array(nV);
    const opening = (q) => Math.max(Math.pow(Math.abs(q[0] / 5.6) ** 2.4 + Math.abs((q[1] + 2.0) / 6.7) ** 2.4, 1 / 2.4) - 1, (2.5 - q[2]) / 5);
    for (let v = 0; v < nV; v++) {
      if (headW[v] < 0.5) { g[v] = -20; continue; }
      const q = hl(P3(v));
      g[v] = Math.min(opening(q) * 6, q[1] + 7.2 - Math.max(0, -q[2]) * 0.3);
    }
    // the padding sits on the skull, not on the ears: fill each ear in with a membrane over its base
    const earW = new Float32Array(nV);
    // each ear's centre from the mask, then everything round it, concha included
    const ec = { l: [0, 0, 0, 0], r: [0, 0, 0, 0] };
    for (let v = 0; v < nV; v++) {
      const m = Mk[v * 5 + 4];
      if (m < 0.3) continue;
      const e = pos[v * 3] >= 0 ? ec.l : ec.r;
      e[0] += pos[v * 3] * m; e[1] += pos[v * 3 + 1] * m; e[2] += pos[v * 3 + 2] * m; e[3] += m;
    }
    for (const e of [ec.l, ec.r]) for (let k = 0; k < 3; k++) e[k] /= e[3] || 1;
    for (let v = 0; v < nV; v++) {
      const e = pos[v * 3] >= 0 ? ec.l : ec.r;
      const r = Math.hypot((pos[v * 3 + 1] - e[1]) / 3.6, (pos[v * 3 + 2] - e[2]) / 2.6);
      const inside = Math.abs(pos[v * 3]) > Math.abs(e[0]) - 2.2 ? sstep(1.15, 0.9, r) : 0;
      earW[v] = Math.max(Math.min(1, Mk[v * 5 + 4] * 2.5), inside);
    }
    const earV = [];
    for (let v = 0; v < nV; v++) if (earW[v] > 0.01) earV.push(v);
    const pf = Float32Array.from(pos);
    for (let it = 0; it < 150; it++) for (const v of earV) {
      const s0 = nb.start[v], e0 = nb.start[v + 1];
      for (let k = 0; k < 3; k++) {
        let acc = 0;
        for (let i = s0; i < e0; i++) acc += pf[nb.list[i] * 3 + k];
        const avg = acc / (e0 - s0);
        pf[v * 3 + k] = pf[v * 3 + k] + (avg - pf[v * 3 + k]) * earW[v];
      }
    }
    const nf = vertexNormals(pf, idxAll, nV);
    const sh = shell(body, g, {
      base: { pos: pf, nrm: nf },
      off: (p) => {
        const q = hl(p);
        const roll = Math.exp(-(((q[1] - 6.8) / 2.2) ** 2)) * sstep(3, 7, q[2]);
        const cheek = Math.exp(-(((q[1] + 3) / 3.5) ** 2)) * sstep(2, 5, q[2]) * sstep(3.5, 5.5, Math.abs(q[0]));
        const ear = sstep(4.8, 2.6, Math.hypot(q[1] - 0.3, q[2] + 0.4)) * sstep(4, 6, Math.abs(q[0]));
        return 1.6 + 0.9 * roll + 0.8 * cheek + 1.1 * ear;
      },
      smooth: 16, minOff: 1.1, edgeDist: true,
    });
    const hgC = lin(style.headgear), white = lin('#f2f2f2');
    const c = new Float32Array(sh.n * 3);
    for (let v = 0; v < sh.n; v++) {
      const q = hl([sh.pos[v * 3], sh.pos[v * 3 + 1], sh.pos[v * 3 + 2]]);
      let cc = fabric(q, hgC, 0.05);
      // white binding round every edge, a stitch line just inside it
      // ear hole in the guard
      const er = Math.hypot(q[1] - 0.3, q[2] + 0.4);
      if (Math.abs(q[0]) > 6 && er < 1.1) cc = scl3(cc, 0.25);
      else if (Math.abs(q[0]) > 6 && er < 1.4) cc = scl3(cc, 0.7);
      c[v * 3] = cc[0]; c[v * 3 + 1] = cc[1]; c[v * 3 + 2] = cc[2];
    }
    kit.headgear = { pos: sh.pos, nrm: sh.nrm, idx: sh.idx, col: c, band: sh.edge, ...skinTop4(sh.Wt, sh.n) };
  }
  tick('kit');
  // ---- split: head (hidden in first person) and body, same vertices so no seam ----
  const skin4 = (v) => {
    const arr = [];
    for (let b = 0; b < 19; b++) arr.push([b, Wt[v * 19 + b]]);
    arr.sort((a, b) => b[1] - a[1]);
    const top = arr.slice(0, 4);
    const s = top.reduce((t, x) => t + x[1], 0) || 1;
    return top.map(([b, w]) => [b, w / s]);
  };
  const si = new Uint16Array(nV * 4), sw = new Float32Array(nV * 4);
  for (let v = 0; v < nV; v++) skin4(v).forEach(([b, w], j) => { si[v * 4 + j] = b; sw[v * 4 + j] = w; });
  // hide hands under gloves and feet in boots
  // skin that is fully under kit is not drawn
  const cover = (v) => {
    if ((style.gloves || style.mitts) && wOf(v, 'lHand', 'rHand') > 0.5) return true;
    if (covered.shorts && covered.shorts[v] > 2.5) return true;
    if (covered.top && covered.top[v] > 2.0) return true;
    if (covered.boots && covered.boots[v] > 1.5) return true;
    return false;
  };
  const headTri = [], bodyTri = [];
  for (let i = 0; i < idxAll.length; i += 3) {
    const a = idxAll[i], b = idxAll[i + 1], c = idxAll[i + 2];
    if (cover(a) && cover(b) && cover(c)) continue;
    const hwT = (headW[a] + headW[b] + headW[c]) / 3;
    (hwT > 0.5 ? headTri : bodyTri).push(a, b, c);
  }
  const mk = (tri) => ({ pos, nrm, col, si, sw, idx: new Uint32Array(tri) });
  const out = {};
  out.body = mk(bodyTri);
  out.head = { ...mk(headTri), hair: hairMask, local: false, jaw: jawOpen() };
  // Mouth: the lower jaw, lower lip and chin turn about the jaw hinge (just in front of the ear),
  // the upper lip stays. Stored as the offset at full open (about 9 degrees); speech scales it.
  function jawOpen() {
    const D = new Float32Array(nV * 3);
    // the lip line: down the middle of the face, the dip in the profile between the upper lip and the lower lip
    const band = new Map();
    const B = 0.15;
    for (let v = 0; v < nV; v++) {
      if (headW[v] < 0.6) continue;
      const q = hl(P3v(v));
      if (Math.abs(q[0]) > 0.35 || q[1] > LM.noseBot + 0.5 || q[1] < LM.noseBot - 5) continue;
      const k = Math.round(q[1] / B);
      band.set(k, Math.max(band.get(k) ?? -1e9, q[2]));
    }
    const ks = [...band.keys()].sort((x, y) => y - x);
    let slit = LM.lipTop - 0.8;
    if (ks.length > 8) {
      let pk = 0;
      for (let i = 0; i < ks.length; i++) if (ks[i] * B < LM.noseBot - 0.3 && ks[i] * B > LM.noseBot - 3 && band.get(ks[i]) > band.get(ks[pk])) pk = i;
      for (let i = pk + 1; i < ks.length - 1; i++) {
        if (ks[i] * B < ks[pk] * B - 2.5) break;
        if (band.get(ks[i]) <= band.get(ks[i - 1]) && band.get(ks[i]) < band.get(ks[i + 1])) { slit = ks[i] * B; break; }
      }
    }
    const frontAt = (y) => band.get(Math.round(y / B)) ?? -1e9;
    if (tt) tt.slit = +slit.toFixed(2);
    // nothing the neck mesh shares may move, or the seam would open
    const bodyV = new Uint8Array(nV);
    for (let i = 0; i < bodyTri.length; i++) bodyV[bodyTri[i]] = 1;
    const piv = [0, -0.6, 0.9], a = 0.18, ca = Math.cos(a), sa = Math.sin(a);
    const mouthIn = lin('#3a1414');
    for (let v = 0; v < nV; v++) {
      if (bodyV[v] || headW[v] < 0.35) continue;
      const q = hl(P3v(v));
      // inside the mouth: dark, so an open mouth reads as a mouth
      if (Math.abs(q[0]) < LM.mouthW + 0.2 && q[1] < slit + 1.8 && q[1] > slit - 2.2 && q[2] < frontAt(q[1]) - 0.9 && q[2] > frontAt(q[1]) - 5) {
        const t = sstep(0.9, 1.6, frontAt(q[1]) - q[2]);
        col[v * 3] += (mouthIn[0] - col[v * 3]) * t; col[v * 3 + 1] += (mouthIn[1] - col[v * 3 + 1]) * t; col[v * 3 + 2] += (mouthIn[2] - col[v * 3 + 2]) * t;
      }
      // the lip seam: the rows either side of the slit stretch apart when the jaw drops, so shade them
      // like the inside of the mouth (closed, they are the dark line where the lips meet)
      const ax = Math.abs(q[0]);
      if (ax < LM.mouthW + 0.1 && q[1] < slit + 0.18 && q[1] > slit - 0.2 && q[2] > frontAt(q[1]) - 1.2) {
        const t = 0.85 * sstep(LM.mouthW + 0.1, LM.mouthW * 0.55, ax);
        col[v * 3] += (mouthIn[0] - col[v * 3]) * t; col[v * 3 + 1] += (mouthIn[1] - col[v * 3 + 1]) * t; col[v * 3 + 2] += (mouthIn[2] - col[v * 3 + 2]) * t;
      }
      // below the lip line, in front of the hinge, fading out down the throat and toward the ears
      const wy = sstep(slit + 0.06, slit - 0.22, q[1] + Math.max(0, ax - LM.mouthW) * 0.35);
      const wz = sstep(-0.2, 2.2, q[2]);
      const wn = sstep(0.35, 0.85, headW[v]);
      const wgt = wy * wz * wn;
      if (wgt <= 0) continue;
      const y = q[1] - piv[1], z = q[2] - piv[2];
      const ny = y * ca - z * sa, nz = y * sa + z * ca; // chin goes down and back (z is forward, y up)
      D[v * 3 + 1] = (ny - y) * wgt;
      D[v * 3 + 2] = (nz - z) * wgt;
    }
    return D;
  }
  Object.assign(out, { shorts: kit.shorts, top: kit.top, boots: kit.boots, hairSk: kit.hair, headgearSk: kit.headgear });
  // eyes in head-bone space (the eye group rides the head frame)
  const hf = BFc.head;
  const toHead = (p) => { const d = V.sub(p, hf.o); return [V.dot(d, hf.X), V.dot(d, hf.Y), V.dot(d, hf.Z)]; };
  const el = toHead(eyeL.c);
  out.eye = { x: Math.abs(el[0]), y: el[1], z: el[2], r: eyeL.r * 0.98, iris: style.eyes || (lum(skinC) < 0.12 ? '#2b1a10' : '#3b2a1c'), mh: true };
  out.bind = { J: TJ, roll, tw: BFc._tw };
  out.mh = true;
  tick('split');
  return out;
}
