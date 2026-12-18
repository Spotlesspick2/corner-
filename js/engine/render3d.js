// 3D renderer (WebGL via the bundled three.js). Same rig, same poses, same two cameras as the
// 2D renderer, but with real lighting, shadows, human proportions, faces, clothes and a proper
// boxing ring. Everything is built in code: no models, no photos, no external textures.
import * as THREE from '../../vendor/three.min.js';
import { localJoints, toWorld, clamp, lerp, BONES, mittFacing, padStop, gloveStop } from './rig.js';
import { fwdOf } from './choreo.js';
import { gloveBack, gloveModelOf, GLOVE_MODELS, Human, NEAR_FADE, faceMotion, expressionSeed, mouthUniforms, easeSpeech } from './human.js';
import { prepareStyles, stylesReady } from './loader.js';
import { myStyle } from '../../data/coaches.js';
import { paintPortrait } from './portrait.js';
import { Post } from './post.js';

// Soft shadows without the per-pixel noise (three's PCF expects temporal AA to hide its dither).
(function smoothPCF() {
  const ch = THREE.ShaderChunk;
  const src = ch.shadowmap_pars_fragment;
  const a = src.indexOf('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;');
  const b = src.indexOf(') * 0.2;', a);
  if (a < 0 || b < 0) return;
  const body = `shadow = 0.0;
				for ( int i = 0; i < 4; i ++ ) for ( int j = 0; j < 4; j ++ ) {
					vec2 o = ( vec2( float( i ), float( j ) ) - 1.5 ) / 1.5;
					o = vec2( o.x * 0.966 - o.y * 0.259, o.x * 0.259 + o.y * 0.966 );
					shadow += texture( shadowMap, vec3( shadowCoord.xy + o * radius, shadowCoord.z ) );
				}
				shadow *= 0.0625;`;
  ch.shadowmap_pars_fragment = src.slice(0, a) + body + src.slice(b + ') * 0.2;'.length);
})();
import { buildHall, buildPadRoom, buildSportsHall, RING } from './envs.js';
import { offsetRoot } from '../track/puppet.js';
import { Euro } from '../track/moves.js';
// the coach's mouth: a speech shape { jaw, round, spread, tuck, seal, tip } or just how open (0..1)
function mouthTo(p, m) {
  if (!p.setMouthShape) { if (p.setMouth) p.setMouth(typeof m === 'number' ? m : (m && m.jaw) || 0); return; }
  const now = performance.now();
  const dt = p._mouthT ? Math.min(0.1, Math.max(0.001, (now - p._mouthT) / 1000)) : 1 / 60;
  p._mouthT = now;
  p.setMouthShape(typeof m === 'number' ? { jaw: m } : m || {}, dt);
}
export { RING };

const UP = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
const tmpM = new THREE.Matrix4();
const eyeRotation = new THREE.Quaternion();

export const CAM_BACK_3D = 60;
// first person: the guard sits lower, a little wider and further out than in the demos, so the gloves frame
// the bottom corners of the view (visible, never in the way)
const FP_HAND_BIAS = { lead: [7, -13, 13], rear: [-6, -12, 15] };
// keep my guard gloves off the line of sight (local pose space: x = my left, y = up, z = forward)
function clearSight(pose, root, tgtW, drop) {
  if (!pose.lh || !pose.rh || !pose.hip) return pose;
  const J = localJoints(pose);
  const E = [J.head[0], J.head[1] + 1.5, J.head[2] - 2];
  const c = Math.cos(root.rot), sn = Math.sin(root.rot);
  const dX = tgtW[0] - root.x, dZ = tgtW[2] - root.z;
  const T = [dX * c - dZ * sn, tgtW[1] - drop, dX * sn + dZ * c];
  const D = [T[0] - E[0], T[1] - E[1], T[2] - E[2]];
  const L = Math.hypot(D[0], D[1], D[2]) || 1;
  const dir = [D[0] / L, D[1] / L, D[2] / L];
  const out = { ...pose };
  for (const k of ['lh', 'rh']) {
    const P = pose[k];
    const rel = [P[0] - E[0], P[1] - E[1], P[2] - E[2]];
    const sAlong = rel[0] * dir[0] + rel[1] * dir[1] + rel[2] * dir[2];
    if (sAlong < 3 || sAlong > 58) continue; // behind the eyes, or a punch well on its way out
    const w = Math.min(1, (58 - sAlong) / 16); // let go smoothly as a punch extends toward him
    const off = [rel[0] - dir[0] * sAlong, rel[1] - dir[1] * sAlong, rel[2] - dir[2] * sAlong];
    let d = Math.hypot(off[0], off[1], off[2]);
    const R = 9.5 + sAlong * 0.18; // glove half-width plus a margin that keeps the same angle clear
    if (d >= R) continue;
    let n;
    if (d < 1.5) { n = [k === 'lh' ? 1 : -1, -0.3, 0]; const m = Math.hypot(n[0], n[1]); n = [n[0] / m, n[1] / m, 0]; d = 0; }
    else n = [off[0] / d, off[1] / d, off[2] / d];
    // ease out: mostly sideways (to the glove's own side of the face), a little down
    const side = k === 'lh' ? 1 : -1;
    if (n[0] * side < 0.3) { n = [n[0] * 0.3 + side * 0.85, n[1] * 0.5 - 0.2, n[2] * 0.3]; const m = Math.hypot(n[0], n[1], n[2]); n = n.map((x) => x / m); }
    const push = (R - d) * w;
    out[k] = [P[0] + n[0] * push, P[1] + n[1] * push, P[2] + n[2] * push];
  }
  return out;
}

// ---------- procedural textures ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function noiseFill(g, w, h, base, amt, n = 4000) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * amt;
    g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.6})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}
const TEX = {};
function tex(name) {
  if (TEX[name]) return TEX[name];
  let t;
  if (name === 'canvas') {
    t = canvasTex(1024, 1024, (g, w, h) => {
      noiseFill(g, w, h, '#2b5c9e', 0.05, 9000);
      // worn centre and corners
      const rg = g.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w * 0.55);
      rg.addColorStop(0, 'rgba(255,255,255,0.08)'); rg.addColorStop(1, 'rgba(0,0,0,0.12)');
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 6;
      g.beginPath(); g.arc(w / 2, h / 2, 150, 0, Math.PI * 2); g.stroke();
      g.font = '900 110px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillText('CORNER', w / 2, h / 2);
      g.font = '700 34px system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillText('BOXING CLUB', w / 2, h / 2 + 80);
      // scuffs
      for (let i = 0; i < 60; i++) {
        g.strokeStyle = `rgba(0,0,0,${Math.random() * 0.07})`; g.lineWidth = 2 + Math.random() * 6;
        const x = Math.random() * w, y = Math.random() * h;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 80, y + (Math.random() - 0.5) * 40); g.stroke();
      }
    });
  } else if (name === 'wood') {
    t = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#6b4a2f'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        const shade = 0.85 + Math.random() * 0.3;
        g.fillStyle = `rgb(${Math.round(110 * shade)},${Math.round(76 * shade)},${Math.round(48 * shade)})`;
        g.fillRect(0, y, w, 31);
        for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(40,20,10,${Math.random() * 0.12})`; g.fillRect(Math.random() * w, y + Math.random() * 31, 30 + Math.random() * 80, 1); }
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y + 31, w, 1);
        const off = (y / 32 % 2) * 170 + 60;
        g.fillRect(off, y, 1, 31); g.fillRect(off + 256, y, 1, 31);
      }
    }, [6, 6]);
  } else if (name === 'rubber') {
    t = canvasTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#26282d', 0.08, 3000); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); }, [10, 10]);
  } else if (name === 'brick') {
    t = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#3a3633'; g.fillRect(0, 0, w, h);
      for (let row = 0; row < 16; row++) {
        for (let col = -1; col < 8; col++) {
          const x = col * 64 + (row % 2) * 32, y = row * 32;
          const s = 0.7 + Math.random() * 0.35;
          g.fillStyle = `rgb(${Math.round(98 * s)},${Math.round(72 * s)},${Math.round(62 * s)})`;
          g.fillRect(x + 2, y + 2, 60, 28);
        }
      }
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, [6, 2]);
  } else if (name === 'camp') {
    t = canvasTex(512, 512, (g, w, h) => {
      noiseFill(g, w, h, '#8f1020', 0.05, 3000);
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillRect(0, h * 0.62, w, h * 0.05);
      g.fillStyle = '#f2e6c9'; g.font = '900 54px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText('SPEED · REACTION', w / 2, h * 0.45);
    }, [3, 1]);
  } else if (name === 'mitt') {
    t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#efe9dc'; g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#b3262e'; g.lineWidth = 16; g.beginPath(); g.arc(w / 2, h / 2, w * 0.27, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#b3262e'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.09, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 4; g.setLineDash([10, 8]); g.beginPath(); g.arc(w / 2, h / 2, w * 0.45, 0, Math.PI * 2); g.stroke();
    });
  } else if (name === 'apron') {
    t = canvasTex(1024, 128, (g, w, h) => {
      g.fillStyle = '#101826'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#d4a84b'; g.fillRect(0, 6, w, 6); g.fillRect(0, h - 12, w, 6);
      g.fillStyle = '#ffffff'; g.font = '900 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('CORNER  ·  BOXING', w / 2, h / 2 + 2);
    });
  } else if (name === 'banner') {
    t = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#6b1d2a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d4a84b'; g.lineWidth = 10; g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = '#d4a84b'; g.font = '900 92px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('CORNER', w / 2, h / 2 - 16);
      g.font = '700 30px system-ui, sans-serif'; g.fillStyle = '#f2e6c9'; g.fillText('HIT · DON\'T GET HIT', w / 2, h / 2 + 52);
    });
  }
  TEX[name] = t;
  return t;
}

// ---------- geometry (shared) ----------
function lathe(profile, seg = 14) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, seg);
  g.computeVertexNormals();
  return g;
}
// A single shared profile for the lightweight rig. The seam faces the
// back. Closer rows at the eyes, cheekbones and nose replace separate
// intersecting primitives and keep the silhouette continuous in profile.
function lightHead(short) {
  // height, horizontal radius, depth, forward offset, bridge projection
  const rows = [
    [-11, 0.01, 0.01, 5, 0], [-10.55, 3, 4, 4.4, 0],
    [-9.4, 4.9, 6, 3.15, 0], [-7.5, 6.65, 7.65, 1.4, 0],
    [-5.5, 7.34, 8.46, 1.06, 0], [-4, 7.63, 8.7, 0.68, 0.27],
    [-3.22, 7.83, 8.93, 0.25, 1.85], [-2.46, 8, 9.28, 0, 2.92],
    [-1.5, 8.31, 9.46, -0.13, 2.13], [-0.15, 8.71, 9.6, -0.28, 1.45],
    [1.48, 8.8, 9.59, -0.46, 1.16], [2.94, 8.96, 10.1, -0.47, 0.5],
    [4.2, 8.91, 10.19, -0.7, 0], [6.7, 8.4, 9.52, -0.85, 0],
    [9, 7.24, 8, -0.89, 0], [10.7, 5.7, 6.4, -0.8, 0],
    [12, 3.45, 3.94, -0.6, 0], [12.4, 0.01, 0.01, -0.6, 0],
  ];
  const segments = 36;
  const g = lathe(rows.map(([y, r]) => [r, y]), segments).rotateY(Math.PI);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const [y, r, depth, centre, nose] = rows[i % rows.length];
    const x = Math.abs(pos.getX(i)), z = pos.getZ(i) / r;
    // Match the painted landmarks to height, independent of row density.
    g.attributes.uv.setY(i, (y + 11) / 24);
    const crown = short ? clamp((y - 5) / 6, 0, 1) : 0;
    if (crown) {
      pos.setX(i, pos.getX(i) * (1 + crown * 0.12));
      pos.setY(i, y + crown * 0.85);
    }
    const socket = Math.exp(-((x - 3.4) ** 2 / 5 + (y - 1.5) ** 2 / 1.5));
    const cheek = Math.exp(-((x - 4.6) ** 2 / 6 + (y + 1.2) ** 2 / 4));
    const bridge = nose * Math.exp(-x * x / (y < -2 ? 2.8 : 1.8));
    pos.setZ(i, centre + depth * z * (1 + 0.13 * crown) + Math.max(0, z) * (bridge + 0.69 * cheek - 0.46 * socket));
  }
  g.computeVertexNormals();
  return g;
}
// Joined sole, toe box and ankle cuff. Each row is height, half-width,
// back, front and tint. Both feet reuse one geometry and one material.
function lightBoot(trainer) {
  const top = trainer ? 10.5 : 13.5;
  const rows = [
    [0, 4.4, -12.8, 13, 0.026],
    [0.38, 4.7, -13.3, 13.5, 0.04],
    [1.5, 4.75, -13.4, 13.5, 0.075],
    [1.72, 4.7, -13.4, 13.4, 0.53],
    [1.96, 4.64, -13.3, 13.25, 0.88],
    [3.4, 4.68, -13, 12.95, 0.91],
    [4.6, 4.53, -12.7, 11.8, 0.7],
    [5.1, 4.47, -12.6, 10.4, 0.96],
    [6, 4.19, -12.35, 6.3, 0.87],
    [7.7, 4, -12, 1.5, 0.69],
    [9.1, 3.94, -11.7, -0.4, 0.98],
    [top - 1.2, 4.15, -11.1, -1, 0.83],
    [top - 0.95, 4.28, -11.2, -0.96, 0.38],
    [top, 4.32, -11.3, -0.9, 0.52],
    [top, 3.64, -10.6, -1.55, 0.095],
  ];
  const pos = [], colors = [], indices = [], sides = 14;
  for (const [row, [y, width, back, front, tone]] of rows.entries()) {
    for (let i = 0; i < sides; i++) {
      const angle = i * 2 * Math.PI / sides;
      const f = Math.cos(angle);
      pos.push(width * Math.sin(angle) * (1 + 0.09 * f), y, lerp(back, front, (1 + f) / 2));
      const shade = tone * (f > 0.79 && row >= 8 && row <= 10 ? 0.48 : 1);
      colors.push(shade, shade, shade);
      if (!row) continue;
      const a = (row - 1) * sides + i, b = (row - 1) * sides + (i + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const last = (rows.length - 1) * sides;
  for (let i = 1; i < sides - 1; i++) {
    indices.push(0, i + 1, i, last, last + i, last + i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
// One strip of vertex colour per profile ring. Clothing trim and
// occlusion at seams cost no extra meshes, maps or material groups.
function garment(rows, sides = 14) {
  const g = lathe(rows.map(([r, y]) => [r, y]), sides);
  const colors = [];
  for (let i = 0; i <= sides; i++) {
    for (const [, , c, shade = 1] of rows) colors.push(c.r * shade, c.g * shade, c.b * shade);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

// Add the two small chest chevrons to the shirt's own draw. They sit
// on the shallow taper between the two pectoral rings of the lathe.
function chestMark(g, color) {
  const { position, color: colors, uv } = g.attributes;
  const xyz = [...position.array], rgb = [...colors.array], tex = [...uv.array], ix = [...g.index.array];
  for (const base of [0.605, 0.668]) {
    const start = xyz.length / 3;
    for (const point of [-1, 0, 1]) {
      const a = 0.43 + point * 0.156;
      for (const edge of [0, 0.02]) {
        const y = base + Math.abs(point) * 0.047 + edge;
        const r = 0.987 + (y - 0.59) * 0.125;
        xyz.push(r * Math.sin(a), y, r * Math.cos(a));
        rgb.push(color.r, color.g, color.b);
        tex.push(0, 0);
      }
    }
    for (const i of [start, start + 2]) ix.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  g.setIndex(ix);
}

// The lightweight Lambert fabric has no environment reflections.
// Lift very dark fabric in linear space to keep folds readable under
// ACES. Preserve the selected colour outside the near-black range.
function fabricLight(c) {
  const lift = Math.max(0, 0.017 - 0.46 * Math.max(c.r, c.g, c.b));
  c.r += lift * 0.82;
  c.g += lift * 0.94;
  c.b += lift;
}

function lightKit(style, skin, shirt, shorts, trim) {
  const top = style.bare ? skin : shirt;
  const edge = style.bare || !style.trim ? top : trim;
  const chest = garment([
    [0.01, -0.04, top], [0.8, 0, top, 0.73], [0.86, 0.28, top],
    [0.98, 0.59, top], [1, 0.75, top], [0.95, 0.91, top],
    [0.59, 0.986, top], [0.58, 0.99, edge], [0.525, 1.005, edge],
    [0.5, 1.008, skin, 0.78], [0.01, 1.01, skin, 0.58],
  ], 22);
  // Drop the front of the collar towards the sternum.
  const { position: attr, color } = chest.attributes;
  const sleeve = style.tee || style.sleeves;
  for (let i = 0; i < attr.count; i++) {
    const x = attr.getX(i), y = attr.getY(i), z = attr.getZ(i);
    if (y > 0.98 && z > 0) attr.setY(i, y - z * z * (sleeve ? 0.17 : 0.3));
    if (!style.bare && !sleeve && y < 0.6 && Math.abs(x) > 3 * Math.abs(z)) {
      color.setXYZ(i, edge.r, edge.g, edge.b);
    }
  }
  if (style.trim && !style.bare) chestMark(chest, trim);
  chest.computeVertexNormals();
  // Deltoid and elbow are part of the upper arm so the shoulder follows
  // the punch and there is no stationary ball sitting on the arm.
  // The detailed kit treats sleeves as a short-sleeve gym shirt.
  const delt = sleeve ? shirt : skin;
  const upper = garment([
    [0.01, -0.205, delt], [0.62, -0.17, delt], [0.97, -0.09, delt],
    [1.15, 0.035, delt], [1.13, 0.17, delt], [1.04, 0.32, delt],
    ...(sleeve ? [[1.11, 0.45, delt], [1.12, 0.46, trim], [1.12, 0.5, trim], [0.98, 0.505, skin, 0.65]] : []),
    [0.99, 0.53, skin], [0.85, 0.77, skin], [0.72, 0.94, skin],
    [0.71, 1, skin], [0.61, 1.075, skin], [0.36, 1.13, skin], [0.01, 1.15, skin],
  ], 16);
  const hem = !style.trim ? shorts : trim;
  const shortLeg = style.longPants ? null : garment([
    [1, 0, shorts], [1.05, 0.43, shorts, 0.85], [1.045, 0.86, shorts],
    [1.04, 0.93, shorts], [1.04, 0.94, hem], [1.04, 1, hem], [0.82, 1, shorts, 0.22],
  ]);
  if (shortLeg) {
    // Fold from the waist down to the hem. The geometry is shared
    // between legs and stays fixed in the thigh's local frame.
    const { position: p, color: c } = shortLeg.attributes;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i), z = p.getZ(i);
      const fold = Math.cos(5 * Math.atan2(x, z) + 0.45 * y);
      const r = 1 + 0.05 * y * fold;
      p.setXYZ(i, x * r, y + 0.012 * y * fold, z * r);
      if (y <= 0.93) {
        const k = 1 + 0.33 * y * fold;
        c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
      }
    }
    shortLeg.computeVertexNormals();
  }
  const band = style.trim && !style.longPants ? trim : shorts;
  const waistband = garment([
    [0.01, 0, shorts], [1, 0, shorts], [1.005, 0.12, band],
    [1, 0.24, shorts], [1, 0.76, shorts], [1.005, 0.88, band],
    [1, 1, shorts], [0.01, 1, shorts, 0.6],
  ], 16);
  return { chest, upper, shortLeg, waistband };
}

const FOREARM_RADIUS = 5.21;
// One coloured mesh per glove, built once per pair. The same local
// axes and kit dimensions as the detailed hand, without meshing an SDF.
function lightGlove(style) {
  const kit = GLOVE_MODELS[gloveModelOf(style)];
  // Allow for the wider forearm near the opening and the flat edges
  // between vertices, even when the wrist turns relative to the arm.
  const sides = 14;
  const radius = FOREARM_RADIUS * (style.build || 1) / Math.cos(Math.PI / sides);
  const [w, h, d] = kit.fist;
  const [cw, cd] = kit.cuffR.map(r => Math.max(r, 0.83 * radius));
  const rim = Math.max(cw, 0.95 * radius);
  const leather = new THREE.Color(style.gloves), trim = new THREE.Color(kit.binding || '#eeeef1');
  const palm = kit.palm ? new THREE.Color(kit.palm) : leather.clone().multiplyScalar(0.55);
  const cuff = kit.cuffColor ? new THREE.Color(kit.cuffColor) : leather;
  const pos = [], colors = [], indices = [];
  // Each ring gives height, radii, centre, colour and baked seam shading.
  function panels(sides, rings) {
    for (const [row, [y, rx, rz, x, z, color, shade]] of rings.entries()) {
      const start = pos.length / 3;
      for (let i = 0; i < sides; i++) {
        const angle = i * 2 * Math.PI / sides, f = Math.cos(angle);
        pos.push(x + rx * Math.sin(angle), y, z + rz * f);
        const c = color === leather && row < 5 && f < -0.4 ? palm : color;
        colors.push(c.r * shade, c.g * shade, c.b * shade);
        if (!row) continue;
        const a = start + i, b = start + (i + 1) % sides;
        if (rings[row - 1][1]) indices.push(a - sides, b - sides, a);
        if (rx) indices.push(b - sides, b, a);
      }
    }
  }
  const end = kit.cuffEnd, band = kit.laceWrap || -4;
  panels(sides, [
    [end, 3, 3, 0, 0, cuff, 0.2],
    [end, rim, rim, 0, 0, cuff, 0.7],
    [end + 0.45, rim, rim, 0, 0, cuff, 1],
    [band - 1.6, cw, cd, 0, 0, cuff, 0.88],
    [band - 1.45, cw + 0.1, cd + 0.1, 0, 0, trim, 1],
    [band, cw + 0.1, cd + 0.1, 0, 0, trim, 1],
    [band + 0.15, cw, cd, 0, 0, cuff, 0.55],
    [0, cw, cd, 0, 0, cuff, 0.4],
  ]);
  const y = kit.fy, top = kit.target ? trim : leather;
  panels(16, [
    [y - h, cw * 0.8, cd * 0.8, 0, 0, leather, 0.24],
    [y - h * 0.87, w * 0.8, d * 0.78, 0, 0, leather, 0.7],
    [y - h * 0.58, w * 0.94, d * 0.96, 0, -0.35, leather, 0.96],
    [y, w, d, 0, -0.5, leather, 1],
    [y + h * 0.48, w * 0.97, d * 0.93, 0, -0.62, leather, 1],
    [y + h * 0.65, w * 0.91, d * 0.85, 0, -0.72, top, 1],
    [y + h * 0.89, w * 0.68, d * 0.62, 0, -0.9, top, 1],
    [y + h, 0, 0, 0, -1, top, 1],
  ]);
  const r = kit.thumb;
  panels(10, [
    [y - 6.5, 0, 0, w - 2, -2, leather, 0.5],
    [y - 4.6, r, r, w - 1, 2.6 - d, leather, 0.95],
    [y - 2, r, r, w - 0.9, 2 - d, leather, 1],
    [y, r * 0.8, r, w - 1.6, 1 - d, leather, 1],
    [y + 1.3, 0, 0, w - 3, 1 - d, leather, 0.6],
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
// Small curved surfaces for Performance faces. A strip of colour
// follows the eyelid or lip, so the rim closes with the opening.
function faceOpening(rows) {
  const width = 12;
  const pos = [], rgb = [], idx = [];
  const dark = new THREE.Color('#351919');
  for (const [j, [v, tint]] of rows.entries()) {
    const color = new THREE.Color(tint);
    for (let i = 0; i <= width; i++) {
      const x = 2 * i / width - 1;
      const span = Math.max(0.035, 1 - x * x);
      const c = color.clone().lerp(dark, Math.abs(x) ** 5);
      pos.push(x, v * span ** 0.68, Math.sqrt(span) * (1 - 0.5 * v * v));
      rgb.push(c.r, c.g, c.b);
      const k = j * (width + 1) + i;
      if (j && i) idx.push(k - width - 2, k - width - 1, k, k - width - 2, k, k - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The dark edge, iris, pupil and highlight share a single curved disc.
function lightIris() {
  const pos = [0, 0, 1], rgb = [0.001, 0.001, 0.001], idx = [];
  const count = 12;
  let base = 1;
  for (const [radius, color] of [[0.38, '#080605'], [0.49, '#51351f'], [0.79, '#70452b'], [0.92, '#25170e'], [1, '#100a06']]) {
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const a = i * 2 * Math.PI / count, y = Math.sin(a) * radius;
      const k = base + i, n = base + (i + 1) % count;
      pos.push(Math.cos(a) * radius, y, 1 - radius * radius);
      const shade = 0.8 - y * 0.47;
      if (i === 4 && radius === 0.38) rgb.push(1, 0.91, 0.8);
      else rgb.push(c.r * shade, c.g * shade, c.b * shade);
      if (base === 1) idx.push(0, k, n);
      else idx.push(k - count, k, n, k - count, n, n - count);
    }
    base += count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const GEO = {};
function geo(name) {
  if (GEO[name]) return GEO[name];
  let g;
  switch (name) {
    case 'eyeWhite': g = faceOpening([
      [-1, '#633224'], [-0.82, '#bb9384'], [-0.45, '#e0cabe'], [0.32, '#dbc8ba'],
      [0.62, '#957f70'], [0.76, '#3e2720'], [1, '#251710'],
    ]); break;
    case 'iris': g = lightIris(); break;
    case 'quiet': g = faceOpening([
      [-1, '#6d3029'], [-0.55, '#541b1a'], [0, '#1c0a0a'], [0.52, '#311112'], [1, '#58241d'],
    ]); break;
    case 'parted': case 'speaking': {
      const shaded = name === 'parted';
      g = faceOpening([
        [-1, '#6d3029'], [-0.66, '#7c3a34'], [-0.42, '#351419'], [0.31, '#1c0a0a'],
        [0.39, shaded ? '#53312b' : '#a29181'], [0.68, shaded ? '#856053' : '#d0c3ad'],
        [0.73, '#401916'], [1, '#58241d'],
      ]);
      break;
    }
    case 'foreArm': g = lathe([[0.001, -0.075], [0.73, -0.015], [0.87, 0.082], [1, 0.22], [0.95, 0.43], [0.72, 0.85], [0.6, 0.98], [0.001, 1]]); break;
    // Tracksuit legs taper across the knee and gather over the
    // trainer. Skip the separate trunks shell on this kit.
    case 'trouser': g = lathe([[0.01, -0.1], [1.09, -0.04], [1.16, 0.18], [1.08, 0.54], [0.95, 0.72], [0.98, 0.78], [0.9, 0.86], [0.85, 1], [0.72, 1.08], [0.4, 1.14], [0.01, 1.16]]); break;
    case 'trouserCalf': g = lathe([[0.01, -0.07], [1, -0.02], [1.13, 0.1], [1.24, 0.24], [1.08, 0.51], [0.91, 0.79], [0.98, 0.87], [0.83, 0.92], [0.8, 1.02], [0.01, 1.03]]); break;
    // Round off the knee on the thigh itself. The calf overlaps the
    // lower cap even in a deep squat.
    case 'thigh': g = lathe([[0.01, 0], [0.96, 0.04], [1, 0.22], [0.93, 0.46], [0.76, 0.72], [0.65, 0.9], [0.595, 1], [0.51, 1.055], [0.29, 1.098], [0.01, 1.112]]); break;
    case 'shin': g = lathe([[0.01, -0.05], [0.69, -0.012], [0.78, 0.07], [0.97, 0.24], [0.96, 0.36], [0.69, 0.63], [0.51, 0.88], [0.5, 0.99], [0.01, 1]]); break;
    case 'neck': g = new THREE.CylinderGeometry(1, 1.1, 1, 12, 1, true).translate(0, 0.5, 0); break;
    // torso pieces: unit lathes; scaled elliptically per character
    case 'abdomen': g = lathe([[0.001, -0.02], [0.9, 0], [0.86, 0.4], [0.84, 0.75], [0.86, 1], [0.001, 1.02]], 18); break;
    case 'boot': case 'trainer': g = lightBoot(name === 'trainer'); break;
    case 'lightHead': case 'shortHead': g = lightHead(name === 'shortHead'); break;
    case 'sphere': g = new THREE.SphereGeometry(1, 20, 14); break;
    case 'sphereLo': g = new THREE.SphereGeometry(1, 10, 8); break;
    case 'hairShort': {
      g = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.54);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const front = Math.max(0, p.getZ(i));
        p.setY(i, p.getY(i) + 0.48 * front ** 2 * (1 - p.getY(i)));
      }
      g.computeVertexNormals();
      break;
    }
    case 'hairBack': g = new THREE.SphereGeometry(1, 20, 12, Math.PI * 0.79, Math.PI * 1.42, 0, Math.PI * 0.7); break;
    case 'helmet': g = new THREE.SphereGeometry(1, 26, 14, Math.PI * 0.79, Math.PI * 1.42, 0, Math.PI * 0.74); break; // open face (about 100°)
    case 'capVisor': g = new THREE.CylinderGeometry(1, 1, 0.12, 20, 1, false, -Math.PI * 0.45, Math.PI * 0.9); break;
    case 'cyl': g = new THREE.CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0); break;
    case 'box': g = new THREE.BoxGeometry(1, 1, 1); break;
    case 'mittBody': g = new THREE.CylinderGeometry(1, 0.92, 1, 24).rotateX(Math.PI / 2); break;
    case 'disc': g = new THREE.CircleGeometry(1, 28); break;
    case 'capsule': g = new THREE.CapsuleGeometry(1, 1, 4, 10); break;
    default: g = new THREE.SphereGeometry(1, 12, 8);
  }
  GEO[name] = g;
  return g;
}

function mat(color, opts = {}) {
  const M = opts.lambert ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  const m = new M({ color, ...(opts.lambert ? {} : { roughness: opts.rough ?? 0.7, metalness: opts.metal ?? 0 }) });
  if (opts.map) m.map = opts.map;
  if (opts.side) m.side = opts.side;
  if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.ei ?? 1; }
  return m;
}

// Place a unit-Y mesh between two points (A at y=0, B at y=1) with radius r.
function setBone(mesh, a, b, r, rz) {
  tmpV.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = tmpV.length() || 0.001;
  tmpV.multiplyScalar(1 / len);
  mesh.position.set(a[0], a[1], a[2]);
  mesh.quaternion.setFromUnitVectors(UP, tmpV);
  mesh.scale.set(r, len, rz ?? r);
}

// Orient an object with basis: z = forward, y = up (orthogonalised).
function setBasis(obj, fwd, up) {
  tmpV.set(fwd[0], fwd[1], fwd[2]).normalize();
  tmpV2.set(up[0], up[1], up[2]);
  tmpV3.crossVectors(tmpV2, tmpV).normalize(); // x
  if (tmpV3.lengthSq() < 1e-6) tmpV3.set(1, 0, 0);
  tmpV2.crossVectors(tmpV, tmpV3).normalize(); // y
  tmpM.makeBasis(tmpV3, tmpV2, tmpV);
  obj.quaternion.setFromRotationMatrix(tmpM);
}

// ---------- the 3D person ----------
export class Person3D {
  constructor(style, opts = {}) {
    this.style = style;
    this.low = !!opts.lowPower;
    const lam = this.low;
    const g = new THREE.Group();
    this.group = g;
    const skin = mat(style.skin, { rough: 0.68, lambert: lam });
    const topCol = style.top || '#333';
    const top = mat(topCol, { rough: 0.85, lambert: lam });
    const trim = mat(style.trim || '#ccc', { rough: 0.7, lambert: lam });
    const shorts = mat(style.shorts || '#222', { rough: 0.6, lambert: lam });
    if (lam) {
      fabricLight(top.color);
      fabricLight(shorts.color);
    }
    const shoe = mat(style.shoes || '#eee', { rough: 0.5, lambert: lam });
    shoe.vertexColors = true;
    const boot = style.trainers ? 'trainer' : 'boot';
    const hair = mat(style.hair || '#1b1b1b', { rough: 0.95, lambert: lam });
    this.mats = { skin, top, trim, shorts, shoe, hair };
    const add = (geoName, m, shadow = true) => {
      const mesh = new THREE.Mesh(typeof geoName === 'string' ? geo(geoName) : geoName, m);
      mesh.castShadow = shadow && !this.low;
      mesh.frustumCulled = false;
      g.add(mesh);
      return mesh;
    };
    const kit = lightKit(style, skin.color, top.color, shorts.color, trim.color);
    const cloth = mat('#ffffff', { rough: 0.77, lambert: lam });
    cloth.vertexColors = true;
    const thigh = style.longPants ? 'trouser' : 'thigh';
    const shin = style.longPants ? 'trouserCalf' : 'shin';
    const leg = style.longPants ? shorts : skin;
    this.p = {
      chest: add(kit.chest, cloth),
      abdomen: add('abdomen', style.bare ? skin : top),
      pelvis: add('abdomen', shorts),
      waistband: add(kit.waistband, cloth, false),
      neck: add('neck', skin),
      lUp: add(kit.upper, cloth), rUp: add(kit.upper, cloth),
      lFore: add('foreArm', skin), rFore: add('foreArm', skin),
      lThigh: add(thigh, leg), rThigh: add(thigh, leg),
      lShortLeg: kit.shortLeg && add(kit.shortLeg, cloth), rShortLeg: kit.shortLeg && add(kit.shortLeg, cloth),
      lShin: add(shin, leg), rShin: add(shin, leg),
      lShoe: add(boot, shoe), rShoe: add(boot, shoe),
    };
    // head
    const head = new THREE.Group();
    g.add(head);
    this.head = head;
    const hadd = (geoName, m, x, y, z, sx, sy, sz, shadow = false) => {
      const mesh = new THREE.Mesh(geo(geoName), m);
      mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
      mesh.castShadow = shadow && !this.low;
      mesh.frustumCulled = false;
      head.add(mesh);
      return mesh;
    };
    const portrait = !style.faceless && typeof document !== 'undefined';
    this.portraitMap = portrait ? canvasTex(256, 192, (ctx, w, h) => paintPortrait(ctx, w, h, style)) : null;
    const face = portrait ? mat('#ffffff', { rough: 0.74, lambert: lam, map: this.portraitMap }) : skin;
    const short = style.hairStyle === 'short' && !style.headgear;
    hadd(short ? 'shortHead' : 'lightHead', face, 0, 0, 0, 1, 1, 1, true);
    hadd('sphereLo', skin, 8.36, 0, -0.8, 1.33, 2.91, 1.95); hadd('sphereLo', skin, -8.36, 0, -0.8, 1.33, 2.91, 1.95); // ears
    if (!style.faceless) {
      // Animate the existing pieces, with no skinned geometry on Performance.
      this.expressionSeed = expressionSeed(style);
      const browM = style.hairStyle === 'bald' && !style.beard ? mat(shadeHex(style.skin, -0.35), { lambert: lam }) : hair;
      this.eyes = [-1, 1].map(side => ({
        side,
        sclera: hadd('eyeWhite', cloth, side * 3.3, 1.5, 8.21, 1.46, 0.58, 0.55),
        iris: hadd('iris', cloth, side * 3.3, 1.5, 8.67, 0.515, 0.49, 0.21),
        brow: hadd('sphereLo', browM, side * 3.5, 3.21, 8.89, 2.12, 0.32, 0.38),
      }));
      this.speech = mouthUniforms();
      this.mouth = hadd('quiet', cloth, 0, -5.57, 9.38, 2.18, 0.15, 0.25);
      for (const eye of this.eyes) {
        eye.group = new THREE.Group();
        eye.group.add(eye.sclera, eye.iris, eye.brow);
        head.add(eye.group);
      }
    }
    if (style.headgear) {
      const hg = mat(style.headgear, { rough: 0.45, lambert: lam, side: THREE.DoubleSide });
      hadd('helmet', hg, 0, 1.3, -0.4, 10.6, 12, 11.4, true);
      hadd('sphere', hg, 7.2, -2.5, 4.8, 3.2, 5.2, 4.2); hadd('sphere', hg, -7.2, -2.5, 4.8, 3.2, 5.2, 4.2);
      hadd('box', hg, 0, 7.6, 7.2, 10, 3, 2.6);
    } else if (style.hairStyle !== 'bald' && !style.faceless) {
      if (style.hairStyle === 'cap') {
        const cm = mat(style.cap || '#222', { rough: 0.75, lambert: lam });
        hadd('hairShort', cm, 0, 2.2, -0.5, 10.1, 10.6, 10.9, true);
        const v = hadd('capVisor', cm, 0, 4.1, 6.5, 8.5, 1, 8.5); v.rotation.x = -0.08;
        hadd('hairBack', hair, 0, 0.5, -0.9, 9.6, 9.5, 10.5);
      } else if (style.hairStyle === 'curly') {
        hadd('hairShort', hair, 0, 2.6, -0.8, 10.4, 11.2, 11.0, true);
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          hadd('sphereLo', hair, Math.cos(a) * 7.4, 8.2 + Math.sin(i * 2.3) * 0.8, Math.sin(a) * 7.4 - 1, 3.2, 3, 3.2);
        }
      } else if (style.hairStyle === 'bun') {
        hadd('hairShort', hair, 0, 2, -0.6, 10, 10.6, 10.8, true);
        hadd('sphere', hair, 0, 7, -9, 3.6, 3.6, 3.6);
      } else if (!portrait || (style.hairStyle !== 'buzz' && !short)) {
        const thick = style.hairStyle === 'buzz' ? 0.25 : 0.7;
        hadd('hairShort', hair, 0, 1.9 + thick, -0.7, 9.7 + thick, 10.5 + thick * 1.5, 10.6 + thick, true);
        hadd('hairBack', hair, 0, 0.6, -1.2, 9.6 + thick * 0.4, 9.8, 10.5);
      }
    }
    if (!portrait && style.beard && !style.headgear) {
      const bm = hair;
      hadd('sphere', bm, 0, -5.6, 3.0, 7.7, 5.3, 7.9);
      hadd('box', bm, 0, -3.3, 9.7, 3.8, 0.9, 1);
    }
    // hands: gloves, mitts or bare
    this.hands = {};
    const glove = style.gloves && !style.mitts && lightGlove(style);
    for (const side of ['l', 'r']) {
      const hg = new THREE.Group();
      g.add(hg);
      if (style.mitts) {
        const body = new THREE.Mesh(geo('mittBody'), mat(style.mittColor || '#1d1d1f', { rough: 0.55, lambert: lam }));
        body.scale.set(BONES.mittR, BONES.mittR * 1.12, 6); body.castShadow = !this.low;
        const faceMat = mat('#ffffff', { map: tex('mitt'), rough: 0.6, lambert: lam });
        const face = new THREE.Mesh(geo('disc'), faceMat);
        face.position.z = 3.05; face.scale.set(BONES.mittR * 0.9, BONES.mittR * 1.0, 1);
        hg.add(body, face);
        this.hands[side] = { group: hg, body, face, faceMat };
      } else if (style.gloves) {
        const gm = mat('#ffffff', { rough: 0.32, metal: 0.05, lambert: lam });
        gm.vertexColors = true;
        const fist = new THREE.Mesh(glove, gm);
        fist.scale.x = side === 'l' ? 1 : -1;
        fist.castShadow = !this.low;
        hg.add(fist);
        this.hands[side] = { group: hg };
      } else {
        const hand = new THREE.Mesh(geo('sphere'), skin);
        hand.scale.set(3.6, 2.6, 4.6);
        hg.add(hand);
        this.hands[side] = { group: hg };
      }
    }
    // Write the opaque foreground into depth before shading the room.
    if (lam) g.traverse(o => { if (o.isMesh) o.renderOrder = -1; });
    this.dims = { sh: BONES.shoulderHalf * (style.build || 1), depth: 11.5 * (style.build || 1) };
  }

  setMouthShape(o, dt) { easeSpeech(this.speech, o, dt); }

  // Keep posing hidden features so a replay seek can reveal them
  // instantly. From an oblique rear view the near brow can still be
  // visible. Test the two sides separately in head coordinates.
  faceCamera(position) {
    if (!this.eyes) return;
    const v = tmpV.subVectors(position, this.head.position)
      .applyQuaternion(eyeRotation.copy(this.head.quaternion).invert()).normalize();
    const fade = this._opacity < 0.99;
    for (const eye of this.eyes) {
      eye.group.visible = fade || v.z + eye.side * 0.48 * v.x >= -0.89;
    }
    this.mouth.visible = fade || v.z > -0.56 || v.z - 0.45 * v.y >= -0.70;
  }

  setVisible(v) { this.group.visible = v; }
  // fade the whole figure (form demos: see through the opponent)
  setOpacity(a) {
    if (this._opacity === a) return;
    this._opacity = a;
    const solid = a >= 0.99;
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { m.transparent = !solid; m.opacity = a; m.depthWrite = solid; m.needsUpdate = true; }
      if (this.low) o.renderOrder = solid ? -1 : 0;
      o.castShadow = solid && !this.low;
    });
  }

  update(J, root, fx = {}, pose, time, sample, mirror = false, look) {
    const P = this.p;
    const b = this.style.build || 1;
    const up = norm3(sub3(J.neck, J.hip));
    const sideSh = orth(norm3(sub3(J.lSh, J.rSh)), up);
    const fwdBody = mirror ? cross3(up, sideSh) : cross3(sideSh, up);
    // chest (shoulder axis) and abdomen (hip axis)
    const chestBase = lerp3(J.hip, J.neck, 0.4);
    const chestTop = add3(J.neck, mul3(up, -2));
    placeEllipsoidBone(P.chest, chestBase, chestTop, sideSh, this.dims.sh * 1.04, this.dims.depth);
    if (mirror) P.chest.scale.z *= -1;
    const sideHip = orth(norm3(sub3(J.lHip, J.rHip)), up);
    const abTop = lerp3(J.hip, J.neck, 0.5);
    placeEllipsoidBone(P.abdomen, add3(J.hip, mul3(up, 4)), abTop, lerpDir(sideHip, sideSh, 0.5), 17.25 * b, 12.0 * b);
    placeEllipsoidBone(P.pelvis, add3(J.hip, mul3(up, -9)), add3(J.hip, mul3(up, 8)), sideHip, 18.5 * b, 13 * b);
    placeEllipsoidBone(P.waistband, add3(J.hip, mul3(up, 4.5)), add3(J.hip, mul3(up, 10)), sideHip, 16.8 * b, 11.95 * b);
    // neck & head
    setBone(P.neck, add3(J.neck, mul3(up, -3)), add3(J.neck, mul3(norm3(sub3(J.head, J.neck)), 9)), 5.2 * b, 5.6 * b);
    // Reduce the forward neck lean so the eyes stay level over the guard.
    const hUp = norm3(lerp3(sub3(J.head, J.neck), [0, 12, 0], 0.4));
    const rf = [Math.sin(root.rot), 0, Math.cos(root.rot)];
    // Aim at the other boxer through a slip or pivot. Limit the turn so
    // a crossing target cannot wrench the neck out of the guard.
    const target = look ? sub3(look, J.head) : null;
    const line = target ? norm3([target[0], 0, target[2]]) : rf;
    const toward = lerpDir(rf, line, clamp(dot3(line, rf), 0, 1));
    let hf = norm3(add3(mul3(toward, 0.7), mul3(fwdBody, 0.3)));
    hf = orth(hf, hUp);
    this.head.position.set(J.head[0], J.head[1], J.head[2]);
    setBasis(this.head, hf, hUp);
    if (this.eyes && Number.isFinite(time)) {
      const f = faceMotion(time, this.expressionSeed, sample?.active, sample?.exhalation);
      const open = 1 - 0.99 * f.blink;
      let gazeX = 0, gazeY = 0;
      if (target) {
        tmpV.fromArray(target).applyQuaternion(eyeRotation.copy(this.head.quaternion).invert());
        const depth = Math.max(12, tmpV.z);
        gazeX = clamp(tmpV.x / depth, -0.43, 0.43);
        gazeY = clamp(tmpV.y / depth, -0.13, 0.22);
      }
      const shift = gazeX + f.gaze * 5;
      for (const eye of this.eyes) {
        eye.sclera.rotation.y = eye.iris.rotation.y = eye.side * 0.32;
        eye.sclera.scale.y = 0.58 * open;
        eye.iris.scale.y = 0.49 * open;
        eye.iris.position.x = eye.side * 3.3 + shift;
        eye.iris.position.y = 1.5 + gazeY * open;
        eye.iris.position.z = 8.67 - eye.side * shift * 0.32;
        eye.brow.rotation.y = eye.side * 0.42;
        eye.brow.rotation.z = eye.side * f.focus * 0.55;
        eye.brow.position.y = 3.3 - f.focus;
      }
      // Use the same speech timing as the detailed jaw. Only the
      // mouth opening changes on this rig. A seal closes even on an
      // exhale, and silence restores the original breathing pose.
      const u = this.speech;
      const jaw = u.uJaw.value, round = u.uRound.value, spread = u.uSpread.value;
      const tuck = u.uTuck.value, seal = u.uSeal.value;
      const breath = f.exhale * 1.8 * Math.max(0, 1 - 8 * (jaw + round + seal));
      const aperture = (jaw * 0.78 + round * 0.19 + breath) * (1 - seal) * (1 - 0.58 * tuck);
      // A shared material keeps the fade intact as the upper teeth
      // come out of shadow. Breathing alone never exposes the teeth.
      const reveal = Math.min(jaw, aperture);
      this.mouth.geometry = geo(reveal < 0.23 ? 'quiet' : reveal < 0.45 ? 'parted' : 'speaking');
      this.mouth.scale.x = 2.18 + spread * 0.36 - round * 0.81;
      this.mouth.scale.y = 0.13 + aperture;
      this.mouth.position.y = -5.57 - aperture * 0.35 + tuck * 0.12;
      this.mouth.position.z = 9.38 + round * 0.17;
    }
    // shoulders
    for (const s of ['l', 'r']) {
      const sh = J[s + 'Sh'];
      setBone(P[s + 'Up'], sh, J[s + 'El'], 5.95 * b);
      const el = J[s + 'El'];
      setBone(P[s + 'Fore'], el, J[s + 'Hand'], FOREARM_RADIUS * b);
      // legs
      const hp = J[s + 'Hip'], kn = J[s + 'Kn'], an = J[s + 'Ank'];
      setBone(P[s + 'Thigh'], hp, kn, 8.2 * b);
      if (P[s + 'ShortLeg']) setBone(P[s + 'ShortLeg'], add3(hp, [0, 4, 0]), lerp3(hp, kn, 0.55), 8.9 * b);
      setBone(P[s + 'Shin'], kn, an, 6.2 * b);
      // shoe
      const heel = J[s + 'Heel'], toe = J[s + 'Toe'];
      const sf = norm3([toe[0] - heel[0], 0, toe[2] - heel[2]]);
      // A 27 cm sole extends past both markers. Keep its front edge on
      // the mat during a heel raise and lift the whole shoe on a step.
      const pitch = Math.max(0, Math.min(0.6, (heel[1] - toe[1]) / 20));
      const flat = Math.sqrt(1 - pitch * pitch);
      sf[0] *= flat; sf[1] = -pitch; sf[2] *= flat;
      const mid = lerp3(heel, toe, 0.45);
      // The front edge of the flat sole is 13 cm from the origin.
      const shoeM = P[s + 'Shoe'];
      shoeM.position.set(mid[0], toe[1] - 0.5 + pitch * 13, mid[2]);
      setBasis(shoeM, sf, [0, 1, 0]);
      // hands
      const h = this.hands[s];
      const hand = J[s + 'Hand'];
      h.group.position.set(hand[0], hand[1], hand[2]);
      if (this.style.mitts) {
        const n = mittFacing(fx, s, J, root.rot, mirror);
        setBasis(h.group, n, [0, 1, 0]);
        const red = fx[s + 'Red'], glow = fx[s + 'Glow'], pop = fx[s + 'Pop'];
        const fm = h.faceMat;
        if (red) { fm.color.set('#ff5a5a'); if (fm.emissive) { fm.emissive.set('#ff1a1a'); fm.emissiveIntensity = 0.7; } h.body.material.color.set('#c0141f'); }
        else if (glow) { fm.color.set(pop ? '#ffffff' : '#ffe08a'); if (fm.emissive) { fm.emissive.set('#ffc23a'); fm.emissiveIntensity = pop ? 1.1 : 0.55; } h.body.material.color.set(this.style.mittColor || '#1d1d1f'); }
        else { fm.color.set('#ffffff'); if (fm.emissive) { fm.emissive.set('#000000'); fm.emissiveIntensity = 0; } h.body.material.color.set(this.style.mittColor || '#1d1d1f'); }
      } else if (this.style.gloves) {
        const axis = J[s + 'HandY'] || norm3(sub3(hand, J[s + 'El']));
        const back = J[s + 'HandZ'] || gloveBack(axis, sideSh, fwdBody, s === 'l' ? 1 : -1, pose?.[s + 'Roll'], up);
        setBasis(h.group, back, axis);
        h.group.scale.x = mirror ? -1 : 1;
      } else {
        const dir = norm3(sub3(hand, J[s + 'El']));
        setBasis(h.group, dir, [0, 1, 0]);
      }
    }
  }
}

function placeEllipsoidBone(mesh, a, b, side, rx, rz) {
  const up = norm3(sub3(b, a));
  const len = Math.max(0.1, dist3(a, b));
  const x = orth(side, up);
  const z = cross3(x, up);
  tmpM.makeBasis(tmpV.set(x[0], x[1], x[2]), tmpV2.set(up[0], up[1], up[2]), tmpV3.set(z[0], z[1], z[2]));
  mesh.quaternion.setFromRotationMatrix(tmpM);
  mesh.position.set(a[0], a[1], a[2]);
  mesh.scale.set(rx, len, rz);
}

// small vector helpers on arrays
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const orth = (v, n) => norm3(sub3(v, mul3(n, dot3(v, n))));
const lerpDir = (a, b, t) => norm3(lerp3(a, b, t));
export function shadeHex(hex, amt) {
  const n = parseInt(String(hex).slice(1), 16);
  const f = (c) => clamp(Math.round(c + amt * 255), 0, 255);
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

// ---------- environments ----------
function buildGym(scene, low) {
  const grp = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mat('#ffffff', { map: tex('wood'), rough: 0.8, lambert: low }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = !low;
  grp.add(floor);
  const mats = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), mat('#ffffff', { map: tex('rubber'), rough: 0.95, lambert: low }));
  mats.rotation.x = -Math.PI / 2; mats.position.y = 0.4; mats.receiveShadow = !low;
  grp.add(mats);
  const wallM = mat('#ffffff', { map: tex('brick'), rough: 0.95, lambert: low });
  const R = 800, H = 420;
  for (const [x, z, ry] of [[0, -R, 0], [R, 0, -Math.PI / 2], [-R, 0, Math.PI / 2], [0, R, Math.PI]]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1600, H), wallM);
    w.position.set(x, H / 2, z); w.rotation.y = ry;
    grp.add(w);
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mat('#15161a', { rough: 1, lambert: low }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H; grp.add(ceil);
  // banner
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(320, 160), mat('#ffffff', { map: tex('banner'), rough: 0.9, lambert: low }));
  ban.position.set(0, 260, -R + 2); grp.add(ban);
  const ban2 = ban.clone(); ban2.position.set(0, 260, R - 2); ban2.rotation.y = Math.PI; grp.add(ban2);
  // heavy bags
  const bagM = mat('#5a2a20', { rough: 0.45, lambert: low });
  const chainM = mat('#777', { rough: 0.4, metal: 0.8, lambert: low });
  for (const [x, z] of [[-560, -520], [-260, -620], [260, -620], [560, -520], [-640, 160], [640, 160], [-400, 640], [400, 640]]) {
    const bag = new THREE.Mesh(geo('capsule'), bagM);
    bag.scale.set(18, 52, 18); bag.position.set(x, 140, z); bag.castShadow = !low;
    const ch = new THREE.Mesh(geo('cyl'), chainM); ch.scale.set(0.8, 200, 0.8); ch.position.set(x, 210, z);
    grp.add(bag, ch);
  }
  // wall bars / mirror strip
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(700, 170), mat('#2a3340', { rough: 0.1, metal: 0.6, lambert: low }));
  mirror.position.set(-R + 2, 115, -100); mirror.rotation.y = Math.PI / 2; grp.add(mirror);
  // ceiling lamps
  const lampM = mat('#fff4d6', { emissive: '#fff4d6', ei: 1.2, lambert: low });
  for (const [x, z] of [[-300, -300], [300, -300], [-300, 300], [300, 300], [0, 0]]) {
    const l = new THREE.Mesh(geo('box'), lampM); l.scale.set(140, 4, 22); l.position.set(x, H - 3, z); grp.add(l);
  }
  scene.add(grp);
  scene.background = new THREE.Color('#1a1714');
  scene.fog = new THREE.Fog('#1a1714', 900, 2200);
  return grp;
}


function buildRing(scene, low, opts = {}) {
  const grp = new THREE.Group();
  const H = RING.half, A = RING.apron, S = H + A;
  // arena floor
  const af = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), mat('#0c0d10', { rough: 1, lambert: low }));
  af.rotation.x = -Math.PI / 2; af.position.y = -110; af.receiveShadow = !low;
  grp.add(af);
  // platform + skirt
  const plat = new THREE.Mesh(new THREE.BoxGeometry(S * 2, 110, S * 2), mat('#101826', { rough: 0.8, lambert: low }));
  plat.position.y = -55.5; grp.add(plat);
  const skirtM = mat('#ffffff', { map: tex('apron'), rough: 0.85, lambert: low });
  for (const [x, z, ry] of [[0, S + 0.6, 0], [0, -S - 0.6, Math.PI], [S + 0.6, 0, Math.PI / 2], [-S - 0.6, 0, -Math.PI / 2]]) {
    const sk = new THREE.Mesh(new THREE.PlaneGeometry(S * 2, 100), skirtM);
    sk.position.set(x, -58, z); sk.rotation.y = ry; grp.add(sk);
  }
  // canvas
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(S * 2, S * 2), mat('#ffffff', { map: tex('canvas'), rough: 0.92, lambert: low }));
  canvas.rotation.x = -Math.PI / 2; canvas.position.y = 0.2; canvas.receiveShadow = !low;
  grp.add(canvas);
  // posts, corner pads
  const postM = mat('#9aa3ad', { rough: 0.3, metal: 0.8, lambert: low });
  const corners = [[-H, -H, '#c8102e'], [H, H, '#1d4fd6'], [H, -H, '#f2f2f2'], [-H, H, '#f2f2f2']];
  for (const [x, z, col] of corners) {
    const post = new THREE.Mesh(geo('cyl'), postM); post.scale.set(5, RING.postH, 5); post.position.set(x * 1.04, 0, z * 1.04); post.castShadow = !low;
    const pad = new THREE.Mesh(geo('box'), mat(col, { rough: 0.5, lambert: low }));
    pad.scale.set(22, 108, 22); pad.position.set(x, 82, z); pad.rotation.y = Math.PI / 4; pad.castShadow = !low;
    grp.add(post, pad);
  }
  // ropes with slight sag
  const ropeCols = ['#f4f4f4', '#d92b35', '#f4f4f4', '#2754c5'];
  const sides = [[[-H, -H], [H, -H]], [[H, -H], [H, H]], [[H, H], [-H, H]], [[-H, H], [-H, -H]]];
  RING.ropes.forEach((y, i) => {
    const m = mat(ropeCols[i], { rough: 0.55, lambert: low });
    for (const [[x1, z1], [x2, z2]] of sides) {
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x1, y, z1), new THREE.Vector3((x1 + x2) / 2, y - 5, (z1 + z2) / 2), new THREE.Vector3(x2, y, z2));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, low ? 8 : 20, 2.1, low ? 5 : 8, false), m);
      tube.castShadow = !low;
      grp.add(tube);
    }
  });
  // rope spacers
  const strapM = mat('#f2f2f2', { rough: 0.7, lambert: low });
  for (const [[x1, z1], [x2, z2]] of sides) {
    for (const u of [1 / 3, 2 / 3]) {
      const st = new THREE.Mesh(geo('box'), strapM);
      st.scale.set(5, 96, 3); st.position.set(x1 + (x2 - x1) * u, 84, z1 + (z2 - z1) * u);
      st.rotation.y = Math.atan2(x2 - x1, z2 - z1) + Math.PI / 2;
      grp.add(st);
    }
  }
  // lighting truss
  const trussM = mat('#202227', { rough: 0.6, metal: 0.5, lambert: low });
  const truss = new THREE.Mesh(geo('box'), trussM); truss.scale.set(S * 2.2, 12, S * 2.2); truss.position.y = 520; grp.add(truss);
  const panelM = mat('#fffbe8', { emissive: '#fffbe8', ei: 1.4, lambert: low });
  for (const [x, z] of [[-150, -150], [150, -150], [-150, 150], [150, 150]]) {
    const p = new THREE.Mesh(geo('box'), panelM); p.scale.set(110, 3, 110); p.position.set(x, 512, z); grp.add(p);
  }
  // crowd (instanced, dim)
  if (!low && opts.crowd !== false) {
    const n = 420;
    const bodyGeo = new THREE.CapsuleGeometry(1, 1, 3, 8);
    // unlit, near-black silhouettes: an arena crowd sitting in the dark beyond the ring lights
    const crowdBody = new THREE.InstancedMesh(bodyGeo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), n);
    const crowdHead = new THREE.InstancedMesh(geo('sphereLo'), new THREE.MeshBasicMaterial({ color: '#ffffff' }), n);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    const skins = ['#8d5a3b', '#c99a74', '#e8c4a0', '#5a3a26', '#b07a52', '#f0c8a0'];
    for (let i = 0; i < n; i++) {
      const row = i % 6;
      const ang = Math.random() * Math.PI * 2;
      const r = 560 + row * 95 + Math.random() * 30;
      const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
      const y = -110 + row * 38;
      o.position.set(x, y + 58, z); o.scale.set(27, 30, 15); o.rotation.set(0, Math.PI / 2 - ang, 0); o.updateMatrix();
      crowdBody.setMatrixAt(i, o.matrix);
      c.setHSL(Math.random(), 0.25, 0.05 + Math.random() * 0.06, THREE.SRGBColorSpace); crowdBody.setColorAt(i, c);
      o.position.set(x, y + 104, z); o.scale.set(9.5, 11, 10); o.updateMatrix();
      crowdHead.setMatrixAt(i, o.matrix);
      c.set(skins[i % skins.length]).multiplyScalar(0.09); crowdHead.setColorAt(i, c);
    }
    grp.add(crowdBody, crowdHead);
    // barrier between the ring and the first row
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(520, 520, 95, 48, 1, true), mat('#0d1422', { rough: 0.8, side: THREE.DoubleSide }));
    bar.position.y = -62; grp.add(bar);
  }
  scene.add(grp);
  scene.background = new THREE.Color('#050608');
  scene.fog = new THREE.Fog('#050608', 700, 1700);
  return grp;
}

// ---------- the renderer ----------
export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

// free the GPU copies of a figure that is being replaced (materials are shared, so only geometry)
function disposeTree(g) {
  g.traverse((o) => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
}

// an actor drawn at an extra offset { off: [x, z, rot], step } (world), with his feet stepping it
function shiftActor(track, cs, t, S) {
  const r0 = cs.root;
  const at = (o) => ({ x: r0.x + o[0], z: r0.z + o[1], rot: r0.rot + o[2] });
  const root = { ...r0, ...at(S.off) };
  let pose = cs.pose;
  if (S.step && !(r0.stepU >= 0)) {
    pose = { ...pose };
    for (const k of ['lf', 'rf']) pose[k] = pose[k].slice();
    root.stepU = S.step.u;
    track._plantFeet(pose, t, root, { t0: S.step.t0, dur: S.step.dur, lift: 5, from: at(S.step.from), to: at(S.step.to) });
  }
  return { ...cs, pose, root };
}

// Limit GPU uploads before the first environment probe. Cached originals
// remain untouched so switching back to Ultra restores their full detail.
function limitRoomTextures(group, limit) {
  const copies = new Map();
  group.traverse(object => {
    const m = object.material;
    if (!m) return;
    for (const key of ['map', 'bumpMap', 'metalnessMap', 'roughnessMap', 'alphaMap']) {
      const tex = m[key], src = tex?.image;
      if (!src || Math.max(src.width, src.height) <= limit) continue;
      if (!copies.has(tex)) {
        const scale = limit / Math.max(src.width, src.height);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(src.width * scale));
        c.height = Math.max(1, Math.round(src.height * scale));
        c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
        const copy = tex.clone();
        copy.source = new THREE.Source(c);
        copy.needsUpdate = true;
        copies.set(tex, copy);
      }
      m[key] = copies.get(tex);
    }
  });
}

export class Stage3D {
  constructor(canvas, opts = {}) {
    this.low = !!opts.lowPower;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.low, powerPreference: 'high-performance', alpha: false });
    // resolution governor: start at the screen's density (max 2) and step it down in 0.25s
    // when frames run long, so punches stay readable on a phone that is also running the tracker
    this.maxDpr = Math.min(globalThis.devicePixelRatio || 1, this.low ? 1 : 2);
    this.dpr = this.maxDpr;
    this.ft = { last: 0, acc: 0, n: 0, good: 0, need: 3, base: 1e9, lastUp: -1e9 };
    // the quality ladder, best first: a little resolution first (a phone's picture is mostly pixels), then
    // what shows least (shadows drawn every other frame, then a lighter glow and no background blur), then
    // resolution again
    this.ladder = [{ dpr: this.maxDpr, sh: 1, lite: false }];
    if (this.maxDpr > 1.5) this.ladder.push({ dpr: this.maxDpr - 0.25, sh: 1, lite: false });
    this.ladder.push({ dpr: Math.min(this.maxDpr, 1.5), sh: 2, lite: false }, { dpr: Math.min(this.maxDpr, 1.5), sh: 2, lite: true });
    for (let d = Math.min(this.maxDpr, 1.5) - 0.25; d >= 1 - 1e-6; d -= 0.25) this.ladder.push({ dpr: d, sh: 2, lite: true });
    if (this.maxDpr > 1) this.ladder.push({ dpr: 0.75, sh: 2, lite: true });
    this.q = 0; this.shEvery = 1; this.frameN = 0;
    this.health = null; // { avg, base } frame times (ms), for the tracker to know how the drawing is coping
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.shadowMap.enabled = !this.low;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.low ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 5, 6000);
    this.env = null;
    this.envName = null;
    this.people = {};
    // lights: ambient sky, a shadow-casting key (a spot from the ring rig), a soft front fill,
    // and up to four local fills; image-based light comes from the room itself (PMREM)
    const hemi = new THREE.HemisphereLight('#dfe6ff', '#2a2118', 0.9);
    this.scene.add(hemi);
    this.hemi = hemi;
    const key = new THREE.DirectionalLight('#fff1dc', 2.1);
    key.position.set(220, 520, 260);
    key.castShadow = !this.low;
    key.shadow.mapSize.set(1024, 1024);
    const sc = key.shadow.camera;
    sc.left = -260; sc.right = 260; sc.top = 260; sc.bottom = -260; sc.near = 50; sc.far = 1400;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.6;
    this.scene.add(key, key.target);
    this.key = key;
    const spot = new THREE.SpotLight('#fff0dc', 6, 0, 0.6, 0.5, 0);
    spot.castShadow = !this.low;
    const touch = (globalThis.navigator && navigator.maxTouchPoints > 0);
    spot.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
    spot.shadow.camera.near = 100; spot.shadow.camera.far = 1600;
    spot.shadow.bias = -0.0004; spot.shadow.normalBias = 1.4; spot.shadow.radius = 5; spot.shadow.blurSamples = 12;
    spot.visible = false;
    this.scene.add(spot, spot.target);
    this.spot = spot;
    const fill = new THREE.DirectionalLight('#ffe2c4', 0);
    this.scene.add(fill, fill.target);
    this.fill = fill;
    this.points = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight('#ffc98a', 0, 1000, 0); l.visible = false; this.scene.add(l); return l; });
    const rim = new THREE.DirectionalLight('#9fc3ff', 0.7);
    rim.position.set(-300, 260, -400);
    this.scene.add(rim);
    this.rim = rim;
    this.post = this.low ? null : new Post(this.renderer);
    this.envCfg = null;
    this.myArms = null;
    this.w = 1; this.h = 1;
  }

  setEnv(name) {
    if (this.envName === name) return;
    if (this.env) { this.scene.remove(this.env); }
    this.envName = name;
    let cfg = null;
    if (name === 'ring' || name === 'show') cfg = buildHall(this.scene, this.low, { show: name === 'show' });
    else if (name === 'camp') cfg = buildSportsHall(this.scene, this.low);
    else cfg = buildPadRoom(this.scene, this.low, { activity: this.budget?.activity });
    this.envCfg = cfg;
    if (cfg) this.env = cfg.group;
    if (this.env && this.budget) limitRoomTextures(this.env, this.budget.texture);
    const L = cfg && cfg.lights;
    if (L) {
      this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.hemi.intensity = L.hemi[2];
      this.key.visible = false; this.rim.visible = false;
      const k = L.key;
      this.spot.visible = true; this.spot.color.set(k.color); this.spot.intensity = k.intensity;
      this.spot.angle = k.angle; this.spot.penumbra = k.penumbra;
      this.fill.color.set(L.fill.color); this.fill.intensity = L.fill.intensity;
      this.points.forEach((p, i) => {
        const d = L.points[i];
        p.visible = !!d && !this.low;
        if (d) { p.position.set(...d.pos); p.color.set(d.color); p.intensity = d.intensity; p.distance = d.distance; }
      });
      this.renderer.toneMappingExposure = this.low ? 1.05 : (L.exposure ?? 1);
      this._placeLight(0, 70);
      if (this.post) this.post.set(cfg.post || {});
    } else {
      this.key.visible = true; this.rim.visible = true; this.spot.visible = false;
      this.fill.intensity = 0; this.points.forEach((p) => { p.visible = false; });
      this.hemi.color.set('#dfe6ff'); this.hemi.groundColor.set('#2a2118');
      this.hemi.intensity = 0.9; this.key.intensity = 2.1;
      this.renderer.toneMappingExposure = 1.05;
      if (this.post) this.post.set({});
    }
    if (this.post && this.budget?.reduced) this.post.s.grain = 0;
    this._bakeEnv(cfg ? cfg.probe : [0, 150, 70], L ? L.envIntensity : 0.4);
  }

  // image-based lighting: capture the room (lamps, walls, canvas) into a prefiltered environment map
  _bakeEnv(probe, intensity) {
    if (this.low) return;
    const hidden = [];
    for (const k in this.people) { const g = this.people[k].group; if (g.visible) { g.visible = false; hidden.push(g); } }
    if (this.myArms && this.myArms.group.visible) { this.myArms.group.visible = false; hidden.push(this.myArms.group); }
    const pm = new THREE.PMREMGenerator(this.renderer);
    const old = this.envRT;
    this.scene.environment = null;
    this.envRT = pm.fromScene(this.scene, 0.025, 2, 6000, { size: 256, position: new THREE.Vector3(...probe) });
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = intensity;
    pm.dispose();
    if (old) old.dispose();
    for (const g of hidden) g.visible = true;
  }

  // frame pacing: compare the average frame interval with the best the display has shown
  // (60, 120, or 30 Hz in low-power mode) and trade resolution for frame rate
  _pace(now = performance.now()) {
    const F = this.ft;
    // (very slow frames count too, or a phone drawing under 5 a second would never step down; a pause or a
    // hidden page does not)
    const dt = F.last ? now - F.last : 0;
    if (dt > 0 && dt < 1000) { F.acc += Math.min(dt, 250); F.n++; }
    // React sooner when Ultra is sustaining less than half the requested
    // cadence. Require consecutive slow draws so a single load stall cannot
    // trigger a change. Recovery still needs several full healthy windows.
    const threshold = this.budget?.fps === 30 ? 2000 / 30 : 2000 / 60;
    F.overload = this.post?.samples && dt > threshold && dt < 1000
      ? (F.overload || 0) + 1 : 0;
    F.last = now;
    if (F.n < 30 && F.overload < 6) return;
    F.overload = 0;
    const avg = F.acc / F.n; F.acc = 0; F.n = 0;
    F.base = Math.max(7, Math.min(F.base, avg));
    // the frame time to hold: the best this display has shown, and never worse than about 55 frames a second
    // (a phone that struggles from the very first frame would otherwise learn its slow pace as its best)
    const target = this.budget?.fps === 30 ? 1000 / 30 : Math.min(F.base, 1000 / 55);
    this.health = { avg, base: target, q: this.q };
    const slow = avg > Math.max(target * 1.3, 19), fast = avg < target * 1.12;
    if (slow) {
      F.good = 0;
      if (now - F.lastUp < 8000) F.need = Math.min(24, F.need * 2); // it flapped: wait longer before trying again
      // a step down that bought nothing twice running: the drawing is not what holds the phone back (a 30 Hz
      // low-power screen, a busy tracker), so the picture stays as sharp as it is
      // sharp, back where it was before the steps that did nothing
      if (F.stepAvg && avg > F.stepAvg * 0.93) { if (!F.noGain) F.backTo = F.prevQ; F.noGain = (F.noGain || 0) + 1; } else F.noGain = 0;
      if (F.noGain >= 2) { F.floor = F.backTo ?? this.q; this.setQuality(F.floor); F.stepAvg = 0; F.noGain = 0; return; }
      if (F.floor !== undefined && this.q >= F.floor) return;
      // half the frame rate or worse: two rungs at once, so a struggling phone is smooth again in seconds
      const q0 = this.q;
      this.setQuality(this.q + (avg > target * 1.7 ? 2 : 1));
      F.stepAvg = this.q !== q0 ? avg : 0; F.prevQ = q0;
    } else if (fast) {
      if (++F.good >= F.need) { F.good = 0; if (this.q > 0) { this.setQuality(this.q - 1); F.lastUp = now; } }
    } else F.good = 0;
  }
  setQuality(q) {
    q = Math.max(0, Math.min(this.ladder.length - 1, q));
    this.q = q;
    const L = this.ladder[q];
    this.setDpr(L.dpr);
    this.shEvery = this.low ? 1 : L.sh;
    if (this.post) {
      this.post.lite = L.lite;
      this.post.samples = L.samples ?? 0;
    }
  }
  setDpr(d) {
    if (d === this.dpr) return;
    this.dpr = d;
    this.renderer.setPixelRatio(d);
    this.renderer.setSize(this.w, this.h, false);
  }

  // the first-person eye with camera tracking: a One Euro filter in cm (calm below a few cm/s, no lag on a
  // real move); measured on the capture simulator it takes ~75% of the shake out at no extra delay
  _steady(v) {
    const now = performance.now() / 1000;
    const E = this._eyeF || (this._eyeF = { f: new Euro(2.5, 0.3), t: now });
    const dt = now - E.t; E.t = now;
    if (dt > 0.25) E.f.reset();
    return E.f.f(v, dt);
  }

  _render(t) {
    if (this.low) for (const id in this.people) {
      const p = this.people[id];
      if (p.group.visible) p.faceCamera(this.camera.position);
    }
    // Only spend time on background activity after a healthy frame sample.
    // A heavy frame or a step down the quality ladder immediately stops it.
    if (this.envCfg?.tick) {
      const ok = this.health && this.q === 0 && this.health.avg <= this.health.base * 1.14;
      this.envCfg.tick(t, ok && performance.now() - this.ft.last < 90);
    }
    if (!this.still) this._pace();
    // shadows: drawn every frame, or every other frame when the phone needs the time (people move little in
    // a 30th of a second, so the shadows still look attached)
    const sm = this.renderer.shadowMap;
    if (this.shEvery > 1 && !this.still) { sm.autoUpdate = false; sm.needsUpdate = (this.frameN++ % this.shEvery) === 0; }
    else sm.autoUpdate = true;
    if (this.post) this.post.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }

  // the characters a view needs (for prepare / ready)
  stylesFor(o) {
    return [o.coachStyle, o.meStyle || myStyle({ gloveColor: o.gloveColor, gloveModel: o.gloveModel })].filter(Boolean);
  }
  ready(styles) { return this.low || this.classic || stylesReady(styles); }
  prepare(styles, onProgress) {
    if (this.low || this.classic) { if (onProgress) onProgress(1); return Promise.resolve(); }
    return prepareStyles(styles, onProgress);
  }

  person(id, style) {
    const p = this.people[id];
    const key = JSON.stringify(style);
    if (p && (p.style === style || p.key === key)) return p;
    if (p) { this.scene.remove(p.group); p.portraitMap?.dispose(); disposeTree(p.group); }
    const np = this.low || this.classic ? new Person3D(style, { lowPower: this.low }) : new Human(style, { lowPower: this.low });
    np.key = key;
    this.people[id] = np;
    this.scene.add(np.group);
    return np;
  }
  hidePerson(id) { if (this.people[id]) this.people[id].setVisible(false); }

  // pose a person from RAW (unmirrored) joints; the mirror is applied by the figure itself
  _drive(p, J, root, fx, pose, mirror, look, time, sample) {
    if (p instanceof Human) { p.update(J, root, fx || {}, pose || {}, { mirror, look, time, sample }); return; }
    if (mirror) p.update(mirrorJ(J), { ...root, x: -root.x, rot: -root.rot }, fx || {}, pose, time, sample, true, look && [-look[0], look[1], look[2]]);
    else p.update(J, root, fx || {}, pose, time, sample, false, look);
  }

  resize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
  }

  // adapter so the 2D overlay code can project world points
  projector(mirror) {
    const cam = this.camera, w = this.w, h = this.h;
    const v = new THREE.Vector3();
    const fpx = (h / 2) / Math.tan((cam.fov * Math.PI / 180) / 2);
    return {
      kind: 'fp',
      scale: 1,
      project(p) {
        v.set(mirror ? -p[0] : p[0], p[1], p[2]);
        const d = v.clone().applyMatrix4(cam.matrixWorldInverse).z;
        if (d > -5) return null;
        v.project(cam);
        return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, s: fpx / -d, d: -d };
      },
    };
  }

  _placeLight(cx, cz, eye) {
    this.key.position.set(cx + 220, 520, cz + 260);
    this.key.target.position.set(cx, 0, cz);
    this.key.target.updateMatrixWorld();
    const L = this.envCfg && this.envCfg.lights;
    if (L) {
      // the rig is fixed over the ring, but the beam leans toward the action
      const k = L.key;
      const ax = cx * 0.6, az = cz * 0.6;
      this.spot.position.set(k.pos[0] + ax, k.pos[1], k.pos[2] + az);
      this.spot.target.position.set(cx, 0, cz);
      this.spot.target.updateMatrixWorld();
      // soft front fill from the viewer's side
      const e = eye || [cx + 200, 200, cz + 300];
      this.fill.position.set(e[0] * 1.0 + (e[0] - cx) * 2, e[1] + 120, e[2] + (e[2] - cz) * 2);
      this.fill.target.position.set(cx, 110, cz);
      this.fill.target.updateMatrixWorld();
    }
  }

  // FIRST-PERSON: the camera is my eyes. With the real body, my own arms, gloves and shoulders are the same
  // skinned body the demos show (head hidden), driven by the same punches, so what I see is what I throw.
  renderFP(sc, t, o = {}) {
    const mirror = !!o.mirror;
    const coach = this.person('coach', o.coachStyle);
    mouthTo(coach, o.mouth);
    coach.setVisible(true);
    if (coach.setHeadVisible) coach.setHeadVisible(true);
    this._ringClear(null);
    let cs = sc.coach.poseAt(t);
    // camera tracking: the coach keeps square in front of where I really am, stepping it like a person
    if (o.coachShift) cs = shiftActor(sc.coach, cs, t, o.coachShift);
    let cJ = toWorld(localJoints(cs.pose), cs.root);
    const real = !(this.low || this.classic);
    // in first person the guard sits a little lower and wider than in the demos, so you can see past your gloves
    if (real) sc.me.handBias = o.handBias || FP_HAND_BIAS;
    let ms = sc.me.poseAt(t);
    sc.me.handBias = null;
    // camera tracking: my real body drives the boxer I see through
    if (o.live) {
      // my guard without the first-person offset: my real guard stands for it, the offset goes on after
      const lp = o.live(real ? sc.me.poseAt(t).pose : ms.pose);
      if (lp) {
        // my real hands drive the gloves, held in the same lower, wider first-person guard as the drills so
        // the gloves frame the view instead of filling it; a punch going out takes the full line to the target
        if (real) {
          const B = o.handBias || FP_HAND_BIAS, leadK = mirror ? 'rh' : 'lh', sx = mirror ? -1 : 1;
          const P = { ...lp.pose };
          for (const k of ['lh', 'rh']) {
            if (!P[k] || !ms.pose[k]) continue;
            const b = k === leadK ? B.lead : B.rear;
            const out = Math.max(0, Math.min(1, (P[k][2] - ms.pose[k][2]) / 35));
            // gloves raised above my normal guard (a high block, a catch at the temple) come up as they are:
            // the lower, wider view guard is only for the resting guard
            const up = Math.max(0, Math.min(1, (P[k][1] - (ms.pose[k][1] - b[1])) / 9));
            const w = (1 - out) * (1 - up);
            P[k] = [P[k][0] + b[0] * sx * w, P[k][1] + b[1] * w, P[k][2]];
          }
          lp.pose = P;
        }
        ms = { ...ms, pose: lp.pose, root: offsetRoot(ms.root, lp.root) };
        if (coach.style && coach.style.mitts) ms = { ...ms, pose: padStop(ms.pose, ms.root, cJ, cs) };
      }
    }
    // You always watch him: whatever the defence (roll, slip, shell, catch), the gloves sit beside the face,
    // never over the eyes. A view-only correction: a guard glove that drifts onto the line from my eyes to
    // his chest is eased just off it (a punch going out is left alone).
    if (real) ms = { ...ms, pose: clearSight(ms.pose, ms.root, cJ.head, o.lookDrop ?? 8) };
    const mJ = toWorld(localJoints(ms.pose), ms.root);
    // camera tracking: his punch stops on my real glove (a catch, a block) instead of going through it
    if (o.live && real) { const cs2 = gloveStop(cs, cJ, mJ); if (cs2 !== cs) { cs = cs2; cJ = toWorld(localJoints(cs.pose), cs.root); } }
    const rawC = cJ;
    const aspect = this.w / this.h;
    if (real) {
      const me = this.person('me', o.meStyle || myStyle({ gloveColor: o.gloveColor, gloveModel: o.gloveModel }));
      me.setVisible(true);
      me.setHeadVisible(false);
      if (me.nearFade) me.nearFade();
      if (this.myArms) this.myArms.group.visible = false;
      this._drive(me, mJ, ms.root, {}, ms.pose, mirror, rawC.head, t, ms);
      const H = me.frames.head;
      const back = o.camBack ?? 5;
      let eye = [0, 1, 2].map((i) => H.o[i] + H.Y[i] * 1.3 + H.Z[i] * (7.5 - back));
      eye[1] -= sc.me.bounceAt(t) * 0.6; // a steadier view than the head itself
      // camera tracking: the tracker's own shake would shake the whole picture, so the view is steadied
      // (still when I am still, straight through on a slip, a step or a pivot)
      if (o.live) eye = this._steady(eye); else this._eyeF = null;
      let tgt = [rawC.head[0], rawC.head[1] - (o.lookDrop ?? 8), rawC.head[2]];
      // the eyes keep the horizon nearly level when the head rolls (the eyes counter-roll and the brain
      // steadies the view): only a fifth of the head's tilt reaches the picture
      let up = [H.Y[0] * 0.2, 0.8 + H.Y[1] * 0.2, H.Y[2] * 0.2];
      const eyeRaw = eye.slice();
      if (mirror) { eye = [-eye[0], eye[1], eye[2]]; tgt = [-tgt[0], tgt[1], tgt[2]]; up = [-up[0], up[1], up[2]]; cJ = mirrorJ(cJ); }
      this._drive(coach, rawC, cs.root, cs.fx, cs.pose, mirror, eyeRaw, t, cs);
      this.camera.fov = o.fov || (aspect < 0.8 ? 82 : aspect < 1.3 ? 74 : 66);
      this.camera.aspect = aspect;
      this.camera.near = 2.5;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(eye[0], eye[1], eye[2]);
      this.camera.up.set(up[0], up[1], up[2]).normalize();
      this.camera.lookAt(tgt[0], tgt[1], tgt[2]);
      this.camera.updateMatrixWorld();
      this._placeLight((eye[0] + cJ.hip[0]) / 2, (eye[2] + cJ.hip[2]) / 2, eye);
      NEAR_FADE.value = o.nearFade ?? 13;
      this._render(t);
      NEAR_FADE.value = 0;
      this.camera.up.set(0, 1, 0);
      this.camera.near = 5;
      this.camera.updateProjectionMatrix();
      return { coachJ: cJ, projector: this.projector(false), mirror };
    }
    if (this.people.me) this.people.me.setVisible(false);
    const target = sc.coach.rootAt(t);
    const h = mJ.head;
    const ang = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
    const aTo = Math.atan2(target.x - h[0], target.z - h[2]);
    const yaw = ms.root.rot + ang(aTo - ms.root.rot) * (o.lookFollow ?? 0.82);
    const f = fwdOf(yaw);
    const back = o.camBack ?? CAM_BACK_3D;
    let pos = [h[0] - f[0] * back, h[1] + 6, h[2] - f[1] * back];
    if (o.live) pos = this._steady(pos); else this._eyeF = null;
    const dist = Math.hypot(target.x - pos[0], target.z - pos[2]);
    let look = [pos[0] + f[0] * dist, o.lookY ?? 112, pos[2] + f[1] * dist];
    if (mirror) {
      cJ = mirrorJ(cJ); pos = [-pos[0], pos[1], pos[2]]; look = [-look[0], look[1], look[2]];
    }
    this._drive(coach, rawC, cs.root, cs.fx, cs.pose, mirror, [h[0], h[1], h[2]], t, cs);
    const fovV = aspect < 0.8 ? 74 : aspect < 1.3 ? 64 : 56;
    this.camera.fov = o.fov || fovV;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(pos[0], pos[1], pos[2]);
    this.camera.lookAt(look[0], look[1], look[2]);
    this.camera.updateMatrixWorld();
    this._placeLight((pos[0] + cJ.hip[0]) / 2, (pos[2] + cJ.hip[2]) / 2);
    this._updateArms(sc, t, cJ, o, mirror);
    this._render(t);
    return { coachJ: cJ, projector: this.projector(false), mirror };
  }

  // SIDE-ON: a broadcast-style camera from the side
  renderSide(sc, t, o = {}) {
    const mirror = !!o.mirror;
    const coach = this.person('coach', o.coachStyle);
    mouthTo(coach, o.mouth);
    const me = this.person('me', o.meStyle);
    coach.setVisible(true); me.setVisible(true);
    if (me.setHeadVisible) me.setHeadVisible(true);
    if (coach.setHeadVisible) coach.setHeadVisible(true);
    if (this.myArms) this.myArms.group.visible = false;
    const cs = sc.coach.poseAt(t), ms = sc.me.poseAt(t);
    let cJ = toWorld(localJoints(cs.pose), cs.root);
    let mJ = toWorld(localJoints(ms.pose), ms.root);
    const a = ms.root, b = cs.root;
    let ax = b.x - a.x, az = b.z - a.z;
    const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
    const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2;
    // normal toward the camera (same side as the 2D side view)
    let nx = -az, nz = ax;
    if (mirror) { nx = -nx; nz = -nz; }
    const d = o.camDist || 560;
    let camPos = [cx + nx * d, 118, cz + nz * d];
    let look = [cx, 102, cz];
    const rawC = cJ, rawM = mJ;
    if (mirror) {
      cJ = mirrorJ(cJ); mJ = mirrorJ(mJ);
      camPos = [-camPos[0], camPos[1], camPos[2]]; look = [-look[0], look[1], look[2]];
    }
    this._drive(coach, rawC, cs.root, cs.fx, cs.pose, mirror, rawM.head, t, cs);
    this._drive(me, rawM, ms.root, {}, ms.pose, mirror, rawC.head, t, ms);
    const aspect = this.w / this.h;
    // fit ~340 cm wide and ~215 cm tall
    const halfH = Math.max(108, (340 / aspect) / 2);
    this.camera.fov = 2 * Math.atan(halfH / d) * 180 / Math.PI;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(camPos[0], camPos[1], camPos[2]);
    this.camera.lookAt(look[0], look[1], look[2]);
    this.camera.updateMatrixWorld();
    this._ringClear(camPos, look);
    this._placeLight(look[0], look[2], camPos);
    this._render(t);
    const proj = this.projector(mirror);
    proj.kind = 'side';
    proj.scale = (this.h / 2) / halfH;
    return { projector: proj, mirror };
  }

  // FREE CAMERA around the boxer (perfect-form demos).
  // o.angle: radians around the boxer, relative to where he faces (0 = from the opponent's side,
  // -PI/2 = his right side, PI = behind him). o.height, o.dist (horizontal), o.lookY, o.fitH, o.fitW,
  // o.focus (0 = on me, 1 = on the coach), o.baseRot (smoothed facing), o.coachOpacity (0 hides him).
  renderCam(sc, t, o = {}) {
    const mirror = !!o.mirror;
    const coach = this.person('coach', o.coachStyle);
    mouthTo(coach, o.mouth);
    const me = this.person('me', o.meStyle);
    me.setVisible(true);
    if (me.setHeadVisible) me.setHeadVisible(true);
    if (coach.setHeadVisible) coach.setHeadVisible(true);
    if (this.myArms) this.myArms.group.visible = false;
    const cs = sc.coach.poseAt(t), ms = sc.me.poseAt(t);
    let cJ = toWorld(localJoints(cs.pose), cs.root);
    let mJ = toWorld(localJoints(ms.pose), ms.root);
    const rawM = mJ, rawC = cJ;
    const op = o.coachOpacity ?? 1;
    coach.setVisible(op > 0.02);
    coach.setOpacity(Math.max(0.02, op));
    const rot = o.baseRot ?? ms.root.rot;
    const f = o.focus ?? 0.35;
    const fx = ms.root.x + (cs.root.x - ms.root.x) * f;
    const fz = ms.root.z + (cs.root.z - ms.root.z) * f;
    const ang = rot + (o.angle ?? -Math.PI / 2);
    const dist = o.dist ?? 420;
    const camY = o.height ?? 120;
    const lookY = o.lookY ?? 100;
    let camPos = [fx + Math.sin(ang) * dist, camY, fz + Math.cos(ang) * dist];
    let look = [fx, lookY, fz];
    if (mirror) {
      cJ = mirrorJ(cJ); mJ = mirrorJ(mJ);
      camPos = [-camPos[0], camPos[1], camPos[2]]; look = [-look[0], look[1], look[2]];
    }
    if (op > 0.02) this._drive(coach, rawC, cs.root, cs.fx, cs.pose, mirror, rawM.head, t, cs);
    this._drive(me, rawM, ms.root, {}, ms.pose, mirror, rawC.head, t, ms);
    const aspect = this.w / this.h;
    const d3 = Math.hypot(dist, camY - lookY);
    const halfH = Math.max((o.fitH || 220) / 2, (o.fitW || 260) / aspect / 2);
    this.camera.fov = Math.min(100, 2 * Math.atan(halfH / d3) * 180 / Math.PI);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(camPos[0], camPos[1], camPos[2]);
    this.camera.lookAt(look[0], look[1], look[2]);
    this.camera.updateMatrixWorld();
    this._ringClear(camPos, look);
    this._placeLight(look[0], look[2], camPos);
    this._render(t);
    const proj = this.projector(mirror);
    proj.kind = 'side';
    proj.scale = (this.h / 2) / (d3 * Math.tan(this.camera.fov * Math.PI / 360));
    return { projector: proj, mirror, meJ: rawM, coachJ: rawC };
  }

  // THE COACH'S EYES: what the pad man (or an opponent) sees as the punches come at him. His own head is
  // hidden; his mitts and arms frame the bottom of the view the way they would for him. The view is steadied
  // the way eyes steady themselves, so his bounce doesn't shake it.
  renderEye(sc, t, o = {}) {
    const mirror = !!o.mirror;
    const coach = this.person('coach', o.coachStyle);
    mouthTo(coach, o.mouth);
    const me = this.person('me', o.meStyle);
    coach.setVisible(true); me.setVisible(true);
    coach.setOpacity && coach.setOpacity(1);
    if (me.setHeadVisible) me.setHeadVisible(true);
    if (coach.setHeadVisible) coach.setHeadVisible(false);
    if (this.myArms) this.myArms.group.visible = false;
    this._ringClear(null);
    const cs = sc.coach.poseAt(t), ms = sc.me.poseAt(t);
    let cJ = toWorld(localJoints(cs.pose), cs.root);
    let mJ = toWorld(localJoints(ms.pose), ms.root);
    const rawC = cJ, rawM = mJ;
    const hd = rawC.head, tg = rawM.head;
    const dir = norm3([tg[0] - hd[0], 0, tg[2] - hd[2]]);
    let eye = [hd[0] + dir[0] * 9, hd[1] + 3, hd[2] + dir[2] * 9];
    let look = [tg[0], tg[1] - 30, tg[2]];
    const k = this._eyeT != null && t > this._eyeT && t - this._eyeT < 0.25 ? 1 - Math.exp(-(t - this._eyeT) / 0.09) : 1;
    this._eyeT = t;
    if (this._eyeP && k < 1) { eye = lerp3(this._eyeP, eye, k); look = lerp3(this._eyeL, look, Math.min(1, k * 0.8)); }
    this._eyeP = eye; this._eyeL = look;
    let camPos = eye, lk = look;
    if (mirror) {
      cJ = mirrorJ(cJ); mJ = mirrorJ(mJ);
      camPos = [-camPos[0], camPos[1], camPos[2]]; lk = [-lk[0], lk[1], lk[2]];
    }
    this._drive(coach, rawC, cs.root, cs.fx, cs.pose, mirror, rawM.head, t, cs);
    this._drive(me, rawM, ms.root, {}, ms.pose, mirror, rawC.head, t, ms);
    const aspect = this.w / this.h;
    this.camera.fov = o.fov || (aspect < 0.8 ? 78 : aspect < 1.3 ? 68 : 58);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(camPos[0], camPos[1], camPos[2]);
    this.camera.lookAt(lk[0], lk[1], lk[2]);
    this.camera.updateMatrixWorld();
    this._placeLight(lk[0], lk[2], camPos);
    this._render(t);
    const proj = this.projector(mirror);
    proj.kind = 'eye';
    const d = Math.hypot(lk[0] - camPos[0], lk[1] - camPos[1], lk[2] - camPos[2]);
    proj.scale = (this.h / 2) / (d * Math.tan(this.camera.fov * Math.PI / 360));
    return { projector: proj, mirror, meJ: rawM, coachJ: rawC };
  }

  // whatever of the ring stands between the camera and the boxers is hidden: the near ropes and their ties,
  // and the corner posts on the camera's half (a demo camera outside the ropes looks straight in)
  _ringClear(camPos, look) {
    if (this._ringEnv !== this.env) {
      this._ringEnv = this.env; this._ring = null;
      if (this.env) this.env.traverse((ob) => { if (ob.userData && ob.userData.ring) this._ring = ob.userData.ring; });
    }
    const R = this._ring;
    if (!R) return;
    for (const sd of R.sides) {
      let show = true;
      if (camPos && sd.mid) show = (camPos[0] - sd.mid[0]) * sd.mid[0] + (camPos[2] - sd.mid[1]) * sd.mid[1] < 0;
      for (const ob of sd) ob.visible = show;
    }
    for (const c of R.corners) {
      let show = true;
      if (camPos) show = (c.x - look[0]) * (camPos[0] - look[0]) + (c.z - look[2]) * (camPos[2] - look[2]) < 0;
      c.obj.visible = show;
    }
  }

  // a single figure (conditioning demos, freeze-frames)
  renderFigure(id, style, J, root, o = {}) {
    for (const k in this.people) if (k !== id) this.people[k].setVisible(false);
    if (this.myArms) this.myArms.group.visible = false;
    const p = this.person(id, style);
    p.setVisible(true);
    if (p.setHeadVisible) p.setHeadVisible(true);
    this._drive(p, J, root, o.fx || {}, o.pose || {}, false, o.look);
    const aspect = this.w / this.h;
    const d = o.camDist || 520;
    const halfH = Math.max(115, (o.fitW || 260) / aspect / 2);
    this.camera.fov = 2 * Math.atan(halfH / d) * 180 / Math.PI;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const ang = o.camAngle ?? 0.35;
    const cx = o.center ? o.center[0] : 0, cz = o.center ? o.center[1] : 0;
    this.camera.position.set(cx + Math.cos(ang) * d, o.camY ?? 105, cz + Math.sin(ang) * d);
    this.camera.lookAt(cx, o.lookY ?? 95, cz);
    this.camera.updateMatrixWorld();
    this._placeLight(cx, cz);
    this._render(0);
    return { projector: this.projector(false) };
  }

  // my gloves + forearms + Philly lead shoulder, seen from my eyes
  _ensureArms(o) {
    if (this.myArms && this.myArms.color === o.gloveColor && this.myArms.skin === o.mySkin) return this.myArms;
    if (this.myArms) this.scene.remove(this.myArms.group);
    const grp = new THREE.Group();
    const gm = mat(o.gloveColor || '#c41e2a', { rough: 0.3, metal: 0.05, lambert: this.low });
    const skin = mat(o.mySkin || '#c99a74', { rough: 0.55, lambert: this.low });
    const topM = mat(o.myTop || '#2f3542', { rough: 0.85, lambert: this.low });
    const mk = (side) => {
      const g = new THREE.Group();
      const fist = new THREE.Mesh(geo('sphere'), gm); fist.scale.set(6.8, 6.4, 7.8); fist.position.z = 2;
      const thumb = new THREE.Mesh(geo('sphereLo'), gm); thumb.scale.set(2.3, 2.6, 4.2); thumb.position.set(side === 'l' ? 5.2 : -5.2, -1.2, 2.5);
      const cuff = new THREE.Mesh(geo('cyl'), gm); cuff.scale.set(4.6, 9, 4.6); cuff.rotation.x = -Math.PI / 2; cuff.position.z = -3;
      const band = new THREE.Mesh(geo('cyl'), mat('#f2f2f2', { rough: 0.5, lambert: this.low })); band.scale.set(4.75, 2, 4.75); band.rotation.x = -Math.PI / 2; band.position.z = -6.5;
      g.add(fist, thumb, cuff, band);
      const fore = new THREE.Mesh(geo('foreArm'), skin);
      for (const m of [fist, thumb, cuff, band, fore]) m.frustumCulled = false;
      grp.add(g, fore);
      return { g, fore };
    };
    const shoulder = new THREE.Mesh(geo('sphere'), topM);
    shoulder.frustumCulled = false;
    grp.add(shoulder);
    this.scene.add(grp);
    this.myArms = { group: grp, l: mk('l'), r: mk('r'), shoulder, color: o.gloveColor, skin: o.mySkin };
    return this.myArms;
  }

  _updateArms(sc, t, cJ, o, mirror) {
    const arms = this._ensureArms(o);
    arms.group.visible = true;
    const cam = this.camera;
    const toWorldCam = (x, y, z) => {
      const v = new THREE.Vector3(x, y, -z).applyMatrix4(cam.matrixWorld);
      return [v.x, v.y, v.z];
    };
    const G = ARM_GUARD[sc.myGuard] || ARM_GUARD.high;
    const st = {};
    for (const s of ['l', 'r']) {
      let g = G[s];
      if (sc.switched) g = G[s === 'l' ? 'r' : 'l'].map((v, i) => (i === 0 ? -v : v));
      // gloves are never frozen: a small float with the breathing and the bounce; the long guard's lead hand
      // keeps moving out in front, measuring and pawing
      const lead = (s === 'l') !== !!sc.switched, ph = t + (lead ? 0 : 1.9);
      if (sc.myGuard === 'long' && lead) {
        const paw = Math.max(0, Math.sin(t * 1.35 + 0.4)) ** 3;
        g = [g[0] + Math.sin(t * 0.83) * 1.6 + paw * 1.2, g[1] + Math.sin(t * 1.21 + 0.6) * 1.3 + paw * 0.8, g[2] + Math.sin(t * 0.67) * 2.5 + paw * 5];
      } else g = [g[0] + Math.sin(ph * 0.9) * 0.45, g[1] + Math.sin(ph * 1.7 + 0.5) * 0.5, g[2] + Math.sin(ph * 0.7) * 0.6];
      if (mirror) g = [-g[0], g[1], g[2]];
      st[s] = toWorldCam(g[0], g[1], g[2]);
    }
    let shoulderW = sc.myGuard === 'philly' ? 0.3 : 0;
    const env = (it) => {
      const r = t - it.t0;
      if (r < 0) return 0;
      if (r < it.rise) return 1 - (1 - r / it.rise) ** 2;
      if (r < it.rise + it.hold) return 1;
      const u = (r - it.rise - it.hold) / it.fall;
      return u >= 1 ? 0 : 1 - u * u * (3 - 2 * u);
    };
    for (const it of sc.fp) {
      const w = env(it);
      if (w <= 0) continue;
      if (it.kind === 'punch') {
        let hand = it.coachHand === 'lh' ? cJ.lHand : cJ.rHand;
        const side = it.hand;
        const g = st[side];
        const toCam = norm3(sub3(cam.position.toArray(), hand));
        const target = add3(hand, mul3(toCam, 9));
        let p = lerp3(g, target, w);
        const rising = t - it.t0 < it.rise;
        const k = it.punch[0];
        if (rising && (k === '3' || k === '4')) {
          const right = toWorldCam(1, 0, 0); const o0 = toWorldCam(0, 0, 0);
          const dir = sub3(right, o0);
          const sgn = (side === 'l' ? -1 : 1) * (mirror ? -1 : 1);
          p = add3(p, mul3(dir, Math.sin(Math.PI * w) * 22 * sgn));
        }
        if (rising && (k === '5' || k === '6')) p = add3(p, [0, -Math.sin(Math.PI * w) * 14, 0]);
        st[side] = p;
      } else if (it.kind === 'def') {
        for (const s0 of ['l', 'r']) {
          const tg = armDefTarget(it, s0);
          if (!tg) continue;
          const s = s0;
          const tw = toWorldCam(mirror ? -tg[0] : tg[0], tg[1], tg[2]);
          st[s] = lerp3(st[s], tw, w);
        }
        if (it.defence === 'shoulder roll') shoulderW = Math.max(shoulderW, w);
      }
    }
    for (const s of ['l', 'r']) {
      const p = st[s];
      const a = arms[s];
      a.g.position.set(p[0], p[1], p[2]);
      const elbowCam = (mirror ? (s === 'l' ? 1 : -1) : (s === 'l' ? -1 : 1)) * 26;
      const elbow = toWorldCam(elbowCam, -58, 18);
      const dir = norm3(sub3(p, elbow));
      setBasis(a.g, dir, [0, 1, 0]);
      setBone(a.fore, elbow, sub3(p, mul3(dir, 6)), 4.9);
    }
    const sx = mirror ? 24 : -24;
    const sp = toWorldCam(lerp(sx * 1.25, sx * 0.75, shoulderW), lerp(-46, -24, shoulderW), 40);
    arms.shoulder.position.set(sp[0], sp[1], sp[2]);
    arms.shoulder.scale.set(15, 12, 13);
    arms.shoulder.visible = shoulderW > 0.05;
  }

  dispose() {
    for (const p of Object.values(this.people)) p.portraitMap?.dispose();
    try { this.post?.dispose(); this.renderer.dispose(); } catch (e) { /* */ }
  }
}

// guard positions of my gloves in camera space (cm): x right, y up, z forward from the camera
const ARM_GUARD = {
  high: { l: [-15, -22, 62], r: [13, -20, 56] },
  philly: { l: [-6, -46, 62], r: [15, -20, 55] },
  peekaboo: { l: [-11, -19, 58], r: [11, -19, 57] },
  long: { l: [-9, -7, 92], r: [14, -21, 56] },
  cuban: { l: [-17, -34, 68], r: [14, -24, 58] },
};

function armDefTarget(it, side) {
  const d = it.defence, p = String(it.punch);
  const body = p.endsWith('b');
  if (d === 'catch' && (p[0] === '1' || p[0] === '2') && !body) return it.catchHand === 'l' ? (side === 'l' ? [-2, -5, 47] : null) : (side === 'r' ? [3, -6, 48] : null);
  if (d === 'parry' && p[0] === '1' && !body && it.catchHand === 'l') return side === 'l' ? [2, -7, 50] : null;
  if (d === 'parry') return p[0] === '2' ? (side === 'l' ? [6, -8, 50] : null) : (side === 'r' ? [-6, -8, 50] : null);
  if (d === 'shell') return side === 'l' ? [-8, -2, 44] : [8, -2, 44];
  if (d === 'forearm' || ((d === 'block' || d === 'catch') && (p[0] === '5' || p[0] === '6'))) return side === 'l' ? [-7, -18, 48] : [7, -18, 48];
  if (d === 'block' || d === 'elbow' || d === 'catch') {
    if (p[0] === '3') return side === 'r' ? (body ? [14, -44, 46] : [20, 0, 36]) : null;
    if (p[0] === '4') return side === 'l' ? (body ? [-14, -44, 46] : [-20, 0, 36]) : null;
    if (p[0] === '2') return body ? (side === 'l' ? [-6, -40, 50] : [6, -40, 50]) : (side === 'l' ? [-1, -6, 48] : null);
    if (p[0] === '1') return body ? (side === 'l' ? [-6, -40, 50] : [6, -40, 50]) : (side === 'r' ? [2, -6, 48] : null);
  }
  if (d === 'shoulder roll') return side === 'l' ? [-4, -52, 58] : [16, -16, 52];
  return null;
}

function mirrorJ(J) {
  const o = {};
  for (const k in J) { const p = J[k]; o[k] = Array.isArray(p) ? [-p[0], p[1], p[2]] : p; }
  return o;
}
