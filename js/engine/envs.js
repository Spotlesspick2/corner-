// The 3D rooms: an old boxing hall for sparring, a modern pad room for pads, and the camp.
// All ORIGINAL designs (no real venue, logo or game look). Built entirely in code: procedural
// canvas textures, merged static geometry (few draw calls), instanced crowd/chairs/bunting.
import { gymLife } from './gym-life.js';
import * as THREE from '../../vendor/three.min.js';

export const RING = { half: 245, apron: 60, ropes: [40, 70, 100, 130], postH: 150 };

// ---------- small helpers ----------
export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function toTex(c, o = {}) {
  const t = new THREE.CanvasTexture(c);
  if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = o.aniso ?? 8;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
  return t;
}
const rgb = (r, g, b, a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
function speckle(g, w, h, rand, n, dark, light, size = 2) {
  for (let i = 0; i < n; i++) {
    const a = rand();
    g.fillStyle = rand() < 0.5 ? `rgba(0,0,0,${a * dark})` : `rgba(255,255,255,${a * light})`;
    const s = 0.6 + rand() * size;
    g.fillRect(rand() * w, rand() * h, s, s);
  }
}
// soft blotches (grime, wear)
function blotches(g, w, h, rand, n, col, maxA, rmin, rmax) {
  for (let i = 0; i < n; i++) {
    const x = rand() * w, y = rand() * h, r = rmin + rand() * (rmax - rmin);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col.replace('A', (rand() * maxA).toFixed(3))); gr.addColorStop(1, col.replace('A', '0'));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
const FONT = '"Arial Black", "Helvetica Neue", Arial, system-ui, sans-serif';
const FONT_COND = '"Arial Narrow", "Helvetica Neue", Arial, system-ui, sans-serif';

// Materials: physical-ish standard, or Lambert in low-power mode
function std(low, o = {}) {
  if (low) {
    return new THREE.MeshLambertMaterial({
      color: o.color ?? '#ffffff', map: o.map || null, emissive: o.emissive || '#000000', emissiveIntensity: o.ei ?? 1,
      emissiveMap: o.emissiveMap || null, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, alphaTest: o.alphaTest || 0,
      vertexColors: !!o.vc, depthWrite: o.depthWrite ?? true, opacity: o.opacity ?? 1,
    });
  }
  const m = new THREE.MeshStandardMaterial({
    color: o.color ?? '#ffffff', map: o.map || null, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0,
    emissive: o.emissive || '#000000', emissiveIntensity: o.ei ?? 1, emissiveMap: o.emissiveMap || null,
    side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, alphaTest: o.alphaTest || 0, vertexColors: !!o.vc,
    depthWrite: o.depthWrite ?? true, opacity: o.opacity ?? 1, envMapIntensity: o.envI ?? 1,
  });
  if (o.bump) { m.bumpMap = o.bump; m.bumpScale = o.bumpScale ?? 1; }
  if (o.rm) { m.roughnessMap = o.rm; m.metalnessMap = o.rm; }
  if (o.lightMap) { m.lightMap = o.lightMap; m.lightMap.channel = 0; m.lightMapIntensity = o.lmI ?? 1; }
  return m;
}
const basic = (o) => new THREE.MeshBasicMaterial(o);

// Merge many static pieces per material into one mesh each (keeps draw calls low)
class Batch {
  constructor() { this.groups = new Map(); }
  add(geo, mat, matrix, o = {}) {
    const key = mat.uuid + (o.cast ? '|c' : '') + (o.receive === false ? '|n' : '');
    if (!this.groups.has(key)) this.groups.set(key, { mat, cast: !!o.cast, receive: o.receive !== false, items: [] });
    this.groups.get(key).items.push([geo, matrix.clone(), o.color ? new THREE.Color(o.color) : null]);
  }
  // convenience: a box / cylinder / any geometry with position, rotation (euler) and scale
  put(geo, mat, p, r = [0, 0, 0], s = [1, 1, 1], o) {
    const m = new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s));
    this.add(geo, mat, m, o);
  }
  build(parent) {
    for (const g of this.groups.values()) {
      const mesh = new THREE.Mesh(mergeGeos(g.items), g.mat);
      mesh.castShadow = g.cast; mesh.receiveShadow = g.receive;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh);
    }
  }
}
function mergeGeos(items) {
  let nv = 0, ni = 0;
  for (const [g] of items) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  const nm = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const [g, m, c] of items) {
    nm.getNormalMatrix(m);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const k = (vo + i) * 3;
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos[k] = v.x; pos[k + 1] = v.y; pos[k + 2] = v.z;
      if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nrm[k] = v.x; nrm[k + 1] = v.y; nrm[k + 2] = v.z; }
      if (U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
      col[k] = c ? c.r : 1; col[k + 1] = c ? c.g : 1; col[k + 2] = c ? c.b : 1;
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo;
    else for (let i = 0; i < P.count; i++) idx[io + i] = vo + i;
    io += g.index ? g.index.count : P.count; vo += P.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// shared unit geometries
const G = {};
function geo(name) {
  if (G[name]) return G[name];
  let g;
  switch (name) {
    case 'box': g = new THREE.BoxGeometry(1, 1, 1); break;
    case 'plane': g = new THREE.PlaneGeometry(1, 1); break;
    case 'cyl': g = new THREE.CylinderGeometry(1, 1, 1, 16); break;
    case 'cyl8': g = new THREE.CylinderGeometry(1, 1, 1, 8); break;
    case 'sphere': g = new THREE.SphereGeometry(1, 20, 14); break;
    case 'sphereLo': g = new THREE.SphereGeometry(1, 12, 9); break;
    case 'capsule': g = new THREE.CapsuleGeometry(0.5, 1, 3, 10); break; // radius .5, total height 2
    case 'dome': g = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2); break;
    case 'disc': g = new THREE.CircleGeometry(1, 24); break;
    case 'tri': {
      g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0, -1, 0]), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 0.5, 0]), 2));
      break;
    }
    case 'pad': {
      // ring corner cushion: rounded square in plan, extruded upward, soft bevel
      const s = new THREE.Shape(); const w = 11, r = 5;
      s.moveTo(-w + r, -w); s.lineTo(w - r, -w); s.quadraticCurveTo(w, -w, w, -w + r); s.lineTo(w, w - r); s.quadraticCurveTo(w, w, w - r, w);
      s.lineTo(-w + r, w); s.quadraticCurveTo(-w, w, -w, w - r); s.lineTo(-w, -w + r); s.quadraticCurveTo(-w, -w, -w + r, -w);
      g = new THREE.ExtrudeGeometry(s, { depth: 100, bevelEnabled: true, bevelThickness: 3, bevelSize: 2.5, bevelSegments: 4, curveSegments: 6 });
      g.rotateX(-Math.PI / 2); // extrude up (+y)
      g.computeVertexNormals();
      break;
    }
    default: g = new THREE.BoxGeometry(1, 1, 1);
  }
  G[name] = g;
  return g;
}
// matrix placing a unit-height geometry (centred, y from -h/2..h/2 of 'size') between two points
function between(a, b, r, rz, unitH = 1) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length() || 0.001;
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().multiplyScalar(1 / len));
  return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V(r, len / unitH, rz ?? r));
}

// ---------- procedural textures (cached) ----------
const TX = {};
function cached(name, make) { return TX[name] || (TX[name] = make()); }

// painted brick: a neutral variation map (multiplied by the paint colour) + a height map for the joints
function brickTex() {
  return cached('brick', () => {
    const W = 1024, H = 1024, cols = 8, rows = 27;
    const [c, g] = cvs(W, H), [b, gb] = cvs(W, H);
    const rand = rng(11);
    g.fillStyle = '#8f8a84'; g.fillRect(0, 0, W, H);
    gb.fillStyle = '#202020'; gb.fillRect(0, 0, W, H);
    const bw = W / cols, bh = H / rows, mort = 5;
    for (let r = 0; r < rows; r++) {
      for (let k = -1; k <= cols; k++) {
        const x = k * bw + (r % 2) * bw / 2, y = r * bh;
        const v = 225 + (rand() - 0.5) * 30;
        g.fillStyle = rgb(v, v * 0.985, v * 0.97); g.fillRect(x + mort / 2, y + mort / 2, bw - mort, bh - mort);
        // chipped/worn edges and paint pooling
        g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x + mort / 2, y + bh - mort / 2 - 3, bw - mort, 3);
        g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x + mort / 2, y + mort / 2, bw - mort, 2);
        const hv = 170 + rand() * 40;
        gb.fillStyle = rgb(hv, hv, hv); gb.fillRect(x + mort / 2 + 1, y + mort / 2 + 1, bw - mort - 2, bh - mort - 2);
        if (rand() < 0.25) { gb.fillStyle = 'rgba(0,0,0,0.35)'; gb.beginPath(); gb.arc(x + rand() * bw, y + (rand() < 0.5 ? mort : bh - mort), 2 + rand() * 4, 0, 7); gb.fill(); }
      }
    }
    speckle(g, W, H, rand, 26000, 0.12, 0.08, 1.6);
    speckle(gb, W, H, rand, 20000, 0.25, 0.2, 1.5);
    // grime: darker toward the bottom (scuffs) and in streaks
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(60,45,30,0.10)'); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(30,20,10,0.12)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    blotches(g, W, H, rand, 30, 'rgba(70,55,40,A)', 0.08, 30, 140);
    return { map: toTex(c, { repeat: [1, 1] }), bump: toTex(b, { srgb: false, repeat: [1, 1] }) };
  });
}

function woodStripsTex() {
  return cached('woodStrips', () => {
    const W = 1024, H = 1024, rand = rng(23);
    const [c, g] = cvs(W, H);
    const sw = W / 14; // strip width
    for (let i = 0; i < 14; i++) {
      let y = -rand() * 400;
      while (y < H) {
        const len = 260 + rand() * 520;
        const t = rand();
        const base = [168 + t * 40, 112 + t * 32, 64 + t * 20];
        g.fillStyle = rgb(...base); g.fillRect(i * sw, y, sw, len);
        // grain
        for (let k = 0; k < 26; k++) {
          const gx = i * sw + rand() * sw;
          g.strokeStyle = `rgba(${70 + rand() * 30},${40 + rand() * 20},20,${0.05 + rand() * 0.12})`; g.lineWidth = 0.6 + rand() * 1.4;
          g.beginPath(); g.moveTo(gx, y); g.bezierCurveTo(gx + (rand() - 0.5) * 6, y + len * 0.3, gx + (rand() - 0.5) * 6, y + len * 0.7, gx + (rand() - 0.5) * 4, y + len); g.stroke();
        }
        g.fillStyle = 'rgba(30,15,5,0.55)'; g.fillRect(i * sw, y + len - 1.5, sw, 1.5);
        y += len;
      }
      g.fillStyle = 'rgba(30,15,5,0.5)'; g.fillRect(i * sw + sw - 1.2, 0, 1.2, H);
    }
    speckle(g, W, H, rand, 6000, 0.12, 0.05, 1.2);
    blotches(g, W, H, rand, 26, 'rgba(40,25,10,A)', 0.10, 30, 120);
    return toTex(c, { repeat: [1, 1] });
  });
}

function darkOakTex() {
  return cached('darkOak', () => {
    const W = 1024, H = 1024, rand = rng(31);
    const [c, g] = cvs(W, H);
    const rows = 8, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rand() * 300;
      while (x < W) {
        const len = 300 + rand() * 420, t = rand();
        g.fillStyle = rgb(62 + t * 22, 44 + t * 14, 30 + t * 10); g.fillRect(x, r * rh, len, rh);
        for (let k = 0; k < 30; k++) {
          const gy = r * rh + rand() * rh;
          g.strokeStyle = `rgba(${15 + rand() * 20},${10 + rand() * 10},5,${0.08 + rand() * 0.15})`; g.lineWidth = 0.5 + rand() * 1.5;
          g.beginPath(); g.moveTo(x, gy); g.bezierCurveTo(x + len * 0.3, gy + (rand() - 0.5) * 8, x + len * 0.7, gy + (rand() - 0.5) * 8, x + len, gy + (rand() - 0.5) * 5); g.stroke();
        }
        g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x + len - 1.5, r * rh, 1.5, rh);
        x += len;
      }
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, r * rh + rh - 1.5, W, 1.5);
    }
    speckle(g, W, H, rand, 5000, 0.1, 0.04, 1.2);
    return toTex(c, { repeat: [1, 1] });
  });
}

// fine fabric weave (tiles), used as a bump map on canvas, banners and cloth
function weaveTex() {
  return cached('weave', () => {
    const [c, g] = cvs(128, 128), rand = rng(5);
    g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) {
      const on = ((x + y) / 4) % 2 === 0;
      g.fillStyle = on ? `rgba(255,255,255,${0.25 + rand() * 0.1})` : `rgba(0,0,0,${0.25 + rand() * 0.1})`;
      g.fillRect(x, y, on ? 4 : 3, on ? 3 : 4);
    }
    return toTex(c, { srgb: false, repeat: [1, 1], aniso: 4 });
  });
}

// radial soft shadow (alpha) for contact shadows under people, chairs, the ring
function blobTex() {
  return cached('blob', () => {
    const [c, g] = cvs(128, 128);
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return toTex(c, { srgb: false, aniso: 1 });
  });
}
// edge shadow (alpha gradient along v), e.g. where the ring platform meets the floor
function edgeTex() {
  return cached('edge', () => {
    const [c, g] = cvs(4, 128);
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.35, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    return toTex(c, { srgb: false, aniso: 1 });
  });
}

// the hexagonal "C" emblem of CORNER, drawn with parallel lines (original design)
function hexC(g, cx, cy, R, lines, gap, lw, color, openFrac = 0.28) {
  g.strokeStyle = color; g.lineWidth = lw; g.lineJoin = 'miter'; g.lineCap = 'butt';
  for (let i = 0; i < lines; i++) {
    const r = R - i * gap;
    // hexagon (flat sides left/right), open on the right-hand side
    const pts = [];
    for (let k = 0; k <= 6; k++) {
      const a = Math.PI / 6 + k * Math.PI / 3;
      pts.push([cx + Math.cos(a) * r, cy - Math.sin(a) * r]);
    }
    // start just above the right side, go round through the top, left, bottom, stop just below the right side
    g.beginPath();
    const a0 = Math.PI / 6;
    const open = openFrac;
    const p0 = [cx + Math.cos(a0) * r, cy - Math.sin(a0) * r];
    const pStart = [p0[0] + (pts[1][0] - p0[0]) * open * 0.0, p0[1] + (pts[1][1] - p0[1]) * open];
    g.moveTo(pStart[0], pStart[1] - 0);
    for (let k = 1; k <= 5; k++) g.lineTo(pts[k][0], pts[k][1]);
    const p6 = pts[5], p7 = [cx + Math.cos(-a0) * r, cy - Math.sin(-a0) * r];
    g.lineTo(p6[0] + (p7[0] - p6[0]) * (1 - open), p6[1] + (p7[1] - p6[1]) * (1 - open));
    g.stroke();
  }
}

// royal blue ring canvas with an original printed CORNER logo, wear, resin and scuffs
function blueCanvasTex() {
  return cached('blueCanvas', () => {
    const W = 2048, H = 2048, rand = rng(41);
    const [c, g] = cvs(W, H);
    g.fillStyle = '#21509f'; g.fillRect(0, 0, W, H);
    // dye variation
    blotches(g, W, H, rand, 70, 'rgba(10,25,70,A)', 0.12, 80, 300);
    blotches(g, W, H, rand, 50, 'rgba(120,160,230,A)', 0.06, 60, 260);
    // footwork wear: lighter worn ring around the centre and in the corners
    const wear = g.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 900);
    wear.addColorStop(0, 'rgba(255,255,255,0.0)'); wear.addColorStop(0.55, 'rgba(200,220,255,0.07)'); wear.addColorStop(1, 'rgba(0,0,0,0.0)');
    g.fillStyle = wear; g.fillRect(0, 0, W, H);
    // centre emblem
    g.save();
    g.globalAlpha = 0.82;
    g.strokeStyle = '#f3f5fa'; g.lineWidth = 10;
    g.beginPath(); g.arc(W / 2, H / 2, 300, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.arc(W / 2, H / 2, 280, 0, Math.PI * 2); g.stroke();
    hexC(g, W / 2, H / 2 - 40, 140, 4, 22, 9, '#f3f5fa');
    g.fillStyle = '#f3f5fa'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 92px ${FONT}`; g.fillText('CORNER', W / 2, H / 2 + 160);
    g.font = `700 30px ${FONT_COND}`; g.fillText('AMATEUR  BOXING  CLUB', W / 2, H / 2 + 222);
    g.restore();
    // corner print (two opposite neutral corners), angled like real ring sponsors
    for (const [x, y, a] of [[W * 0.2, H * 0.8, -Math.PI / 4], [W * 0.8, H * 0.2, -Math.PI / 4 + Math.PI]]) {
      g.save(); g.translate(x, y); g.rotate(a);
      g.globalAlpha = 0.85; g.fillStyle = '#f3f5fa'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `italic 900 86px ${FONT}`; g.fillText('CORNER', 0, 0);
      g.fillStyle = '#d6303a'; g.fillRect(-190, 44, 380, 9);
      g.restore();
    }
    // wear the print: knock holes in it with canvas-coloured speckle
    for (let i = 0; i < 9000; i++) {
      const x = W / 2 + (rand() - 0.5) * 760, y = H / 2 + (rand() - 0.5) * 760;
      g.fillStyle = `rgba(33,80,159,${rand() * 0.5})`; g.fillRect(x, y, 1 + rand() * 4, 1 + rand() * 3);
    }
    // resin / chalk dust, sweat stains, scuffs
    blotches(g, W, H, rand, 40, 'rgba(230,235,245,A)', 0.07, 20, 90);
    blotches(g, W, H, rand, 40, 'rgba(5,15,45,A)', 0.15, 15, 70);
    for (let i = 0; i < 260; i++) {
      const x = rand() * W, y = rand() * H, l = 10 + rand() * 60, a = rand() * Math.PI;
      g.strokeStyle = rand() < 0.5 ? `rgba(0,0,30,${0.05 + rand() * 0.12})` : `rgba(220,230,255,${0.03 + rand() * 0.07})`;
      g.lineWidth = 1 + rand() * 5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    speckle(g, W, H, rand, 60000, 0.08, 0.05, 1.4);
    // apron edge band (outside the ropes): a white border
    const e = Math.round(W * (RING.apron - 8) / ((RING.half + RING.apron) * 2));
    g.fillStyle = 'rgba(245,245,250,0.9)';
    g.fillRect(0, 0, W, 10); g.fillRect(0, H - 10, W, 10); g.fillRect(0, 0, 10, H); g.fillRect(W - 10, 0, 10, H);
    void e;
    return toTex(c, { aniso: 16 });
  });
}

// black canvas with gold line art (pad room)
function blackCanvasTex() {
  return cached('blackCanvas', () => {
    const W = 2048, H = 2048, rand = rng(43);
    const [c, g] = cvs(W, H);
    // Bake the soft pool of light, tension seams and weave into the
    // existing canvas. These surface details cost no additional draws.
    const pool = g.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, W * 0.64);
    pool.addColorStop(0, '#32343b'); pool.addColorStop(0.7, '#1b1e25'); pool.addColorStop(1, '#101118');
    g.fillStyle = pool; g.fillRect(0, 0, W, H);
    for (let i = 0; i < H; i += 3) {
      g.fillStyle = 'rgba(255,244,221,0.034)'; g.fillRect(0, i, W, 1);
      g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(i, 0, 1, H);
    }
    for (const y of [480, H - 480]) {
      g.fillStyle = '#0000004a'; g.fillRect(0, y, W, 4);
      g.fillStyle = '#f0dbac22'; g.fillRect(0, y + 4, W, 2);
      for (let x = 0; x < W; x += 13) g.fillRect(x, y - 5, 6, 2);
    }
    blotches(g, W, H, rand, 60, 'rgba(60,60,64,A)', 0.12, 60, 280);
    const gold = '#b99a5f';
    // inset frame lines
    g.strokeStyle = gold; g.globalAlpha = 0.85;
    for (const [inset, lw] of [[150, 6], [172, 3]]) { g.lineWidth = lw; g.strokeRect(inset, inset, W - inset * 2, H - inset * 2); }
    // big hexagonal C off-centre (as seen from the coach side), parallel-line style
    hexC(g, W * 0.5, H * 0.5, 430, 7, 34, 11, gold, 0.3);
    // diagonal stripe block in two corners
    g.lineWidth = 9;
    for (const [ox, oy, sx] of [[220, H - 220, 1], [W - 220, 220, -1]]) {
      for (let i = 0; i < 7; i++) {
        g.beginPath(); g.moveTo(ox + sx * i * 30, oy - (oy > H / 2 ? 1 : -1) * 0); g.lineTo(ox + sx * (i * 30 + 230), oy + (oy > H / 2 ? -230 : 230)); g.stroke();
      }
    }
    g.globalAlpha = 0.9;
    g.fillStyle = gold; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 70px ${FONT_COND}`;
    g.save(); g.translate(W / 2, H * 0.5 + 560); g.fillText('C  O  R  N  E  R', 0, 0); g.restore();
    g.globalAlpha = 1;
    // wear and dust
    for (let i = 0; i < 14000; i++) { g.fillStyle = `rgba(24,25,27,${rand() * 0.6})`; g.fillRect(rand() * W, rand() * H, 1 + rand() * 4, 1 + rand() * 3); }
    blotches(g, W, H, rand, 50, 'rgba(190,190,200,A)', 0.05, 15, 80);
    speckle(g, W, H, rand, 50000, 0.1, 0.05, 1.3);
    return toTex(c, { aniso: 16 });
  });
}
function goldMaskTex(drawFn, name, W, H) {
  // roughness (G) / metalness (B) map that makes the gold lines satin-metallic
  return cached(name, () => {
    const [c, g] = cvs(W, H);
    g.fillStyle = 'rgb(0,235,0)'; g.fillRect(0, 0, W, H);
    drawFn(g, W, H, 'rgb(0,110,200)');
    return toTex(c, { srgb: false, aniso: 8 });
  });
}

function skirtTex(kind) {
  return cached('skirt' + kind, () => {
    const W = 2048, H = 256, rand = rng(51);
    const [c, g] = cvs(W, H);
    if (kind === 'hall') {
      g.fillStyle = '#121a2c'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#c42a33'; g.fillRect(0, 18, W, 10);
      g.fillStyle = '#f2f2f2'; g.fillRect(0, 30, W, 6);
      g.fillStyle = '#f2f2f2'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `900 92px ${FONT}`;
      g.fillText('CORNER', W * 0.25, H * 0.58); g.fillText('CORNER', W * 0.75, H * 0.58);
      g.font = `700 34px ${FONT_COND}`; g.fillStyle = '#c9ced8';
      g.fillText('AMATEUR BOXING CLUB', W * 0.5, H * 0.58);
    } else {
      g.fillStyle = '#0e0e10'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#b99a5f'; g.fillRect(0, 16, W, 4); g.fillRect(0, H - 22, W, 4);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 64px ${FONT_COND}`;
      for (const x of [0.2, 0.5, 0.8]) g.fillText('C  O  R  N  E  R', W * x, H * 0.52);
    }
    speckle(g, W, H, rand, 8000, 0.15, 0.05, 1.5);
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    return toTex(c);
  });
}

// rope sleeve: subtle seam and wrinkles (u along the rope); 'braid' for natural tan rope
function ropeTex(kind) {
  return cached('rope' + kind, () => {
    const W = 256, H = 64, rand = rng(61);
    const [c, g] = cvs(W, H);
    if (kind === 'braid') {
      g.fillStyle = '#9c7a55'; g.fillRect(0, 0, W, H);
      for (let i = -H; i < W + H; i += 8) {
        const t = rand();
        g.fillStyle = rgb(170 + t * 30, 132 + t * 24, 92 + t * 18);
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 5, 0); g.lineTo(i + 5 + H * 0.6, H); g.lineTo(i + H * 0.6, H); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(60,40,20,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(i + 5.5, 0); g.lineTo(i + 5.5 + H * 0.6, H); g.stroke();
      }
      speckle(g, W, H, rand, 1500, 0.2, 0.1, 1);
    } else {
      g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${rand() * 0.05})`; g.fillRect(rand() * W, 0, 2 + rand() * 10, H); }
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, H * 0.72, W, 2);
      speckle(g, W, H, rand, 800, 0.08, 0.05, 1);
    }
    return toTex(c, { repeat: [1, 1], aniso: 4 });
  });
}

// ---------- hall-specific textures ----------
function honoursTex(seed) {
  return cached('honours' + seed, () => {
    const W = 512, H = 768, rand = rng(seed);
    const [c, g] = cvs(W, H);
    const wood = g.createLinearGradient(0, 0, W, 0); wood.addColorStop(0, '#2a160c'); wood.addColorStop(0.5, '#3a2112'); wood.addColorStop(1, '#2a160c');
    g.fillStyle = wood; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) { g.strokeStyle = `rgba(0,0,0,${rand() * 0.2})`; g.lineWidth = 1; const y = rand() * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (rand() - 0.5) * 10); g.stroke(); }
    g.strokeStyle = '#b8913f'; g.lineWidth = 6; g.strokeRect(16, 16, W - 32, H - 32);
    g.fillStyle = '#d3ab55'; g.textAlign = 'center'; g.font = `700 38px Georgia, serif`;
    g.fillText(seed % 2 ? 'CLUB CHAMPIONS' : 'HONOURS', W / 2, 74);
    g.fillRect(70, 92, W - 140, 2);
    g.font = '24px Georgia, serif';
    for (let i = 0; i < 22; i++) {
      const y = 130 + i * 27;
      g.fillStyle = `rgba(211,171,85,${0.75 + rand() * 0.25})`;
      g.textAlign = 'left'; g.fillText(String(1968 + i * 2 + (seed % 2)), 50, y);
      // illegible names: gold dashes of word-like lengths
      let x = 150;
      const words = 2 + Math.floor(rand() * 2);
      for (let k = 0; k < words; k++) { const l = 40 + rand() * 90; g.fillRect(x, y - 12, l, 11); x += l + 14; }
    }
    return toTex(c);
  });
}
function posterTex(i) {
  return cached('poster' + i, () => {
    const W = 360, H = 512, rand = rng(70 + i);
    const [c, g] = cvs(W, H);
    const pal = [['#f1e7cf', '#b3172a', '#14213d'], ['#efdc4a', '#151515', '#c0262d'], ['#e9e2d0', '#1d3d7a', '#c42a33'], ['#fafafa', '#101010', '#d4a84b']][i % 4];
    g.fillStyle = pal[0]; g.fillRect(0, 0, W, H);
    g.fillStyle = pal[1]; g.textAlign = 'center';
    g.font = `900 64px ${FONT}`; g.fillText('BOXING', W / 2, 80);
    g.fillStyle = pal[2]; g.fillRect(20, 100, W - 40, 8);
    // two silhouettes squaring up (simple shapes)
    g.fillStyle = pal[1];
    for (const sx of [-1, 1]) {
      const x = W / 2 + sx * 70;
      g.beginPath(); g.arc(x, 175, 26, 0, 7); g.fill();
      g.fillRect(x - 30, 200, 60, 110);
      g.beginPath(); g.arc(x - sx * 40, 215, 20, 0, 7); g.fill();
    }
    g.fillStyle = pal[2]; g.font = `900 40px ${FONT}`; g.fillText('CLUB SHOW', W / 2, 365);
    g.fillStyle = pal[1]; g.font = `700 26px ${FONT_COND}`;
    g.fillText(['SAT 14 MARCH', 'FRI 2 OCTOBER', 'SAT 9 MAY', 'FRI 27 NOV'][i % 4], W / 2, 405);
    g.fillText('CORNER A.B.C.', W / 2, 440);
    g.font = `500 18px ${FONT_COND}`; g.fillText('DOORS 6PM · 10 BOUTS', W / 2, 478);
    // aged paper
    blotches(g, W, H, rand, 20, 'rgba(120,90,40,A)', 0.12, 20, 120);
    speckle(g, W, H, rand, 3000, 0.1, 0.05, 1.4);
    return toTex(c);
  });
}
function clubBannerTex() {
  return cached('clubBanner', () => {
    const W = 1600, H = 400, rand = rng(81);
    const [c, g] = cvs(W, H);
    g.fillStyle = '#5c1620'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#c9a24e'; g.lineWidth = 10; g.strokeRect(22, 22, W - 44, H - 44);
    g.lineWidth = 3; g.strokeRect(40, 40, W - 80, H - 80);
    hexC(g, 200, H / 2, 110, 3, 20, 8, '#c9a24e');
    hexC(g, W - 200, H / 2, 110, 3, 20, 8, '#c9a24e');
    g.fillStyle = '#e8c77a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 150px ${FONT}`; g.fillText('CORNER', W / 2, H / 2 - 30);
    g.font = `700 48px ${FONT_COND}`; g.fillStyle = '#f1e6cf';
    g.fillText('AMATEUR  BOXING  CLUB  ·  EST. 1968', W / 2, H / 2 + 92);
    // cloth folds: soft vertical shading
    for (let x = 0; x < W; x += 4) { const s = Math.sin(x / 90) * 0.06 + Math.sin(x / 23) * 0.02; g.fillStyle = s > 0 ? `rgba(255,255,255,${s})` : `rgba(0,0,0,${-s * 1.6})`; g.fillRect(x, 0, 4, H); }
    speckle(g, W, H, rand, 12000, 0.1, 0.04, 1.4);
    return toTex(c);
  });
}
function windowTex() {
  return cached('window', () => {
    const W = 256, H = 512, rand = rng(91);
    const [c, g] = cvs(W, H);
    g.clearRect(0, 0, W, H);
    const arch = () => { g.beginPath(); g.moveTo(0, H); g.lineTo(0, W / 2); g.arc(W / 2, W / 2, W / 2, Math.PI, 0); g.lineTo(W, H); g.closePath(); };
    // frame
    g.fillStyle = '#d9d2c2'; arch(); g.fill();
    // glass: night sky with a little sodium street-lamp glow low down
    g.save(); g.beginPath(); g.moveTo(14, H - 14); g.lineTo(14, W / 2); g.arc(W / 2, W / 2, W / 2 - 14, Math.PI, 0); g.lineTo(W - 14, H - 14); g.closePath(); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0b1426'); gr.addColorStop(0.75, '#1b2a44'); gr.addColorStop(1, '#5a4a3a');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${rand() * 0.04})`; g.fillRect(rand() * W, rand() * H, 2, 2); }
    g.restore();
    // glazing bars
    g.fillStyle = '#d9d2c2';
    for (let x = 1; x < 4; x++) g.fillRect(x * W / 4 - 3, 40, 6, H - 40);
    for (let y = 1; y < 7; y++) g.fillRect(10, W / 2 + y * (H - W / 2) / 7 - 3, W - 20, 6);
    return toTex(c);
  });
}
function exitTex() {
  return cached('exit', () => {
    const [c, g] = cvs(256, 96);
    g.fillStyle = '#0f8a3c'; g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#f4fff6'; g.font = `900 56px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('EXIT', 150, 50);
    g.beginPath(); g.arc(46, 26, 8, 0, 7); g.fill(); g.fillRect(40, 36, 12, 30);
    return toTex(c);
  });
}
function clockTex() {
  return cached('clock', () => {
    const [c, g] = cvs(256, 256);
    g.fillStyle = '#f4f0e6'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
    g.strokeStyle = '#151515'; g.lineWidth = 10; g.stroke();
    g.fillStyle = '#151515';
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.save(); g.translate(128, 128); g.rotate(a); g.fillRect(-3, -108, 6, i % 3 ? 12 : 22); g.restore(); }
    g.lineCap = 'round';
    g.lineWidth = 8; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + 50 * Math.cos(-0.9), 128 + 50 * Math.sin(-0.9)); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + 85 * Math.cos(1.2), 128 + 85 * Math.sin(1.2)); g.stroke();
    return toTex(c);
  });
}
function curtainTex() {
  return cached('curtain', () => {
    const W = 512, H = 256, rand = rng(97);
    const [c, g] = cvs(W, H);
    for (let x = 0; x < W; x++) {
      const s = 0.55 + 0.45 * Math.sin(x / 9) * Math.sin(x / 31 + 1) + (rand() - 0.5) * 0.04;
      g.fillStyle = rgb(110 * s + 20, 14 * s + 6, 22 * s + 8); g.fillRect(x, 0, 1, H);
    }
    return toTex(c, { repeat: [3, 1] });
  });
}
function boardsTex() {
  return cached('boards', () => {
    const W = 512, H = 512, rand = rng(99);
    const [c, g] = cvs(W, H);
    for (let i = 0; i < 16; i++) { const t = rand(); g.fillStyle = rgb(70 + t * 25, 50 + t * 16, 34 + t * 10); g.fillRect(0, i * 32, W, 31); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, i * 32 + 31, W, 1); }
    speckle(g, W, H, rand, 3000, 0.15, 0.05, 1.5);
    return toTex(c, { repeat: [6, 6] });
  });
}

// ---------- pad-room textures ----------
// charcoal plaster with original gold line art: parallel-line hexagonal C + stripe chevrons
function drawMuralLines(g, W, H, color) {
  hexC(g, W * 0.68, H * 0.5, H * 0.36, 8, H * 0.024, H * 0.008, color, 0.3);
  g.strokeStyle = color; g.lineWidth = H * 0.008;
  // stepped chevrons to the left (rhythm motif)
  for (let k = 0; k < 3; k++) {
    const x0 = W * 0.12 + k * W * 0.085;
    for (let i = 0; i < 6; i++) {
      const o = i * H * 0.024;
      g.beginPath(); g.moveTo(x0 + o, H * 0.22); g.lineTo(x0 + o + H * 0.2, H * 0.5); g.lineTo(x0 + o, H * 0.78); g.stroke();
    }
  }
  // thin rule and wordmark
  g.fillStyle = color; g.fillRect(W * 0.12, H * 0.86, W * 0.3, H * 0.004);
}
// Hand-drawn club history behind the pads. Bake the frames, trophy
// reflections and shelf shadows into the existing wall texture once.
function clubArchive(g) {
  g.save();
  const rect = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const brass = (x, w) => {
    const metal = g.createLinearGradient(x, 0, x + w, 0);
    for (const [t, c] of [[0,'#7c4328'],[0.23,'#f7be69'],[0.4,'#fff6cb'],[0.52,'#bc773f'],[0.8,'#ffd67d'],[1,'#855232']]) metal.addColorStop(t, c);
    return metal;
  };
  // Screen-printed bills. All lettering and glove silhouettes are local.
  g.textAlign = 'center';
  for (const [x, ink, title, number] of [[285,'#9e2431','OPEN','01'],[495,'#243455','FINALS','02'],[705,'#792b23','CLUB','03']]) {
    g.save(); g.translate(x, 222);
    rect('#090d16aa', -93, -119, 198, 264);
    rect('#121521', -96, -132, 192, 264);
    rect('#ebe0c2', -89, -125, 178, 250);
    rect(ink, -82, -118, 164, 207);
    g.font = '900 39px ' + FONT_COND; g.fillStyle = '#fff1d4';
    g.fillText(title, 0, -76, 146);
    rect('#ffdaa0', -72, -65, 144, 3);
    g.font = '900 112px ' + FONT_COND; g.fillStyle = '#ffffff38'; g.fillText(number, 0, 48);
    for (const sign of [-1,1]) {
      g.save(); g.translate(35*sign, 13 - 9*sign); g.rotate(0.38*sign);
      rect('#151728', -22, 16, 44, 40);
      g.fillStyle = '#151728'; g.beginPath();
      g.ellipse(0,0,29,36,0,0,Math.PI*2); g.ellipse(-21*sign,10,13,21,0,0,Math.PI*2); g.fill();
      rect('#fae7c5', -22, 37, 44, 7);
      g.restore();
    }
    g.font = '900 21px ' + FONT_COND; g.fillStyle = '#191b25'; g.fillText('CORNER  /  '+number, 0, 114, 157);
    g.restore();
  }
  // Three different cup sizes with loop handles, fluted stems and plinths.
  rect('#090e19ae', 1585, 363, 422, 30);
  rect('#151823', 1575, 350, 435, 19);
  rect('#c49a64', 1575, 350, 435, 4);
  for (const [x, scale] of [[1650,0.74],[1793,1.03],[1936,0.83]]) {
    g.save(); g.translate(x, 350); g.scale(scale, scale);
    const gold = brass(-49, 98);
    g.strokeStyle = gold; g.lineWidth = 7;
    for (const sign of [-1,1]) {
      g.beginPath(); g.moveTo(sign*41,-152); g.bezierCurveTo(sign*93,-174,sign*55,-96,sign*22,-103); g.stroke();
    }
    rect(brass(-11,22), -11, -94, 22, 59);
    g.fillStyle = gold; g.beginPath(); g.moveTo(-45,-167);
    g.bezierCurveTo(-42,-56,42,-56,45,-167); g.fill();
    rect(gold,-50,-174,100,10); rect(gold,-30,-40,60,9);
    rect('#0c111d',-46,-31,92,31); rect('#dec092',-29,-24,58,16);
    g.restore();
  }
  g.restore();
}
function muralTex(low) {
  return cached(low ? 'mural' : 'muralClub', () => {
    const W = 2048, H = 640, rand = rng(101);
    // The lightweight room only needs a distant, matte wall.
    const scale = low ? 0.5 : 1;
    const [c, g] = cvs(W * scale, H * scale);
    g.scale(scale, scale);
    g.fillStyle = low ? '#252933' : '#626779'; g.fillRect(0, 0, W, H);
    for (const x of [270, 1024, 1778]) {
      const wash = g.createRadialGradient(x, 40, 0, x, 155, 445);
      wash.addColorStop(0, '#ffda978a'); wash.addColorStop(0.46, '#ffdeb337'); wash.addColorStop(1, '#11172200');
      g.fillStyle = wash; g.fillRect(0, 0, W, H);
      g.fillStyle = '#f5cc8d'; g.fillRect(x - 94, 46, 188, 5);
    }
    for (let y = 0; y < H; y += 64) {
      g.fillStyle = '#07091259'; g.fillRect(0, y, W, 3);
      for (let x = y % 128 ? 0 : 78; x < W; x += 156) g.fillRect(x, y, 3, 64);
      g.fillStyle = '#ffffff0c'; g.fillRect(0, y + 3, W, 2);
    }
    blotches(g, W, H, rand, 80, 'rgba(10,10,12,A)', 0.12, 40, 200);
    blotches(g, W, H, rand, 60, 'rgba(80,80,86,A)', 0.06, 40, 200);
    speckle(g, W, H, rand, 40000, 0.1, 0.05, 1.3);
    drawMuralLines(g, W, H, '#c2a066');
    if (!low) clubArchive(g);
    g.fillStyle = '#c2a066'; g.font = `700 ${Math.round(H * 0.05)}px ${FONT_COND}`; g.textAlign = 'left';
    g.fillText('C  O  R  N  E  R     B  O  X  I  N  G', W * 0.12, H * 0.93);
    return toTex(c);
  });
}
function muralRM() {
  return goldMaskTex((g, W, H, col) => {
    drawMuralLines(g, W, H, col);
    g.fillStyle = 'rgb(0,235,0)';
    for (const x of [285, 495, 705]) g.fillRect(x - 96, 90, 192, 264);
    g.fillStyle = col;
    g.font = `700 ${Math.round(H * 0.05)}px ${FONT_COND}`;
    g.fillText('C  O  R  N  E  R     B  O  X  I  N  G', W * 0.12, H * 0.93);
  }, 'muralClubRM', 2048, 640);
}
function vBannerTex() {
  return cached('vbanner', () => {
    const W = 256, H = 768, rand = rng(111);
    const [c, g] = cvs(W, H);
    g.fillStyle = '#121214'; g.fillRect(0, 0, W, H);
    hexC(g, W / 2, 130, 70, 3, 13, 6, '#f2f2f2');
    g.save(); g.translate(W / 2 + 8, 470); g.rotate(-Math.PI / 2);
    g.fillStyle = '#f2f2f2'; g.font = `900 92px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('CORNER', 0, 0); g.restore();
    g.fillStyle = '#c2a066'; g.fillRect(40, 680, W - 80, 4);
    g.fillStyle = '#c9c9c9'; g.font = `700 22px ${FONT_COND}`; g.textAlign = 'center'; g.fillText('BOXING CLUB', W / 2, 716);
    for (let y = 0; y < H; y += 3) { const s = Math.sin(y / 40) * 0.03; g.fillStyle = s > 0 ? `rgba(255,255,255,${s})` : `rgba(0,0,0,${-s})`; g.fillRect(0, y, W, 3); }
    speckle(g, W, H, rand, 4000, 0.1, 0.04, 1.3);
    return toTex(c);
  });
}
function timerTex() {
  return cached('timer', () => {
    const [c, g] = cvs(512, 192);
    g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, 512, 192);
    g.fillStyle = '#ff2a1e'; g.font = `700 130px "Courier New", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ff2a1e'; g.shadowBlur = 18;
    g.fillText('3:00', 300, 100);
    g.fillStyle = '#20e060'; g.shadowColor = '#20e060'; g.font = `700 60px "Courier New", monospace`; g.fillText('R1', 70, 100);
    return toTex(c);
  });
}

// ---------- crowd (instanced, seated, lit, with variety) ----------
const SKINS = ['#f1d0b5', '#e8bf9c', '#d9a77f', '#c48d64', '#a8714a', '#8b5a3a', '#6e4429', '#4f301e', '#ecc7a8', '#d1a07a'];
const HAIRS = ['#1a1410', '#2b1d14', '#3d2a1b', '#5a3f28', '#8a6a45', '#b89466', '#0c0c0c', '#6b6b6b', '#a7a7a7', '#3a2618'];
const TOPS = ['#1f2533', '#2d3140', '#e9e9e6', '#7d1f2b', '#2f4f3a', '#3a4c6b', '#151515', '#8a8f98', '#6a5a46', '#b23a3a', '#d9cbb0', '#24456b', '#5b3b5e', '#c9a24e', '#3e3e40', '#efefef'];
const LEGS = ['#22304a', '#2d3a55', '#141414', '#3b3b3e', '#5c5244', '#1f2a3d', '#6f6a5f'];
const SHOES = ['#121212', '#e8e8e8', '#3b2a1c', '#202020', '#7a7a7a'];

// A small head for the crowd: jaw, nose, brow and shaded eyes, mouth and chin, so faces read at a distance.
let _crowdHead = null;
function crowdHeadGeo() {
  if (_crowdHead) return _crowdHead;
  const g = new THREE.SphereGeometry(1, 22, 16);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const gs = (dx, dy, sx, sy) => Math.exp(-(dx * dx) / (sx * sx) - (dy * dy) / (sy * sy));
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const front = Math.max(0, z);
    // jaw narrows toward the chin; chin comes forward a little
    if (y < -0.15) { const t = (-y - 0.15) / 0.85; x *= 1 - 0.32 * t; z = z * (1 - 0.12 * t) + 0.08 * t * front; }
    // forehead back slope, brow ridge, nose, cheekbones
    let r = 1;
    r += 0.06 * gs(x, y - 0.22, 0.7, 0.1) * front;
    r += 0.2 * gs(x, y + 0.08, 0.12, 0.22) * front * front;
    r -= 0.07 * (gs(x - 0.36, y - 0.1, 0.18, 0.12) + gs(x + 0.36, y - 0.1, 0.18, 0.12)) * front;
    x *= r; y *= r; z *= r;
    p.setXYZ(i, x, y, z);
    // shading: eyes, brows, under the nose, mouth line, under the chin
    let c = 1;
    const ex = Math.abs(x) - 0.36;
    c -= 0.55 * gs(ex, y - 0.08, 0.13, 0.07) * front;
    c -= 0.3 * gs(ex, y - 0.24, 0.17, 0.05) * front;
    c -= 0.25 * gs(x, y + 0.3, 0.14, 0.05) * front;
    c -= 0.35 * gs(x, y + 0.46, 0.22, 0.04) * front;
    c -= 0.35 * Math.max(0, -y - 0.6) * 1.6;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = Math.max(0.25, c);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  _crowdHead = g;
  return g;
}

function crowdBuild(people, low, rand) {
  // people: [{x,y,z,yaw,look,scale}]
  const n = people.length;
  if (!n) return null;
  const grp = new THREE.Group();
  const mk = (g, count, rough = 0.85, vc = false) => {
    const m = low ? new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: vc }) : new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: rough, metalness: 0, vertexColors: vc });
    const im = new THREE.InstancedMesh(g, m, count);
    im.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    im.frustumCulled = false;
    grp.add(im);
    return im;
  };
  const caps = mk(geo('capsule'), n * 9);
  const boxes = mk(geo('box'), n * 3);
  const heads = mk(crowdHeadGeo(), n, 0.6, true);
  const hairs = mk(geo('sphereLo'), n, 0.75);
  let ci = 0, bi = 0, hi = 0, ri = 0;
  const col = new THREE.Color();
  const M = new THREE.Matrix4(), L = new THREE.Matrix4(), S = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (const p of people) {
    const skin = SKINS[Math.floor(rand() * SKINS.length)];
    const top = TOPS[Math.floor(rand() * TOPS.length)];
    const legs = LEGS[Math.floor(rand() * LEGS.length)];
    const shoe = SHOES[Math.floor(rand() * SHOES.length)];
    const bald = rand() < 0.14;
    const hair = HAIRS[Math.floor(rand() * HAIRS.length)];
    const longHair = !bald && rand() < 0.28;
    const shortSleeve = rand() < 0.35;
    const bulk = 0.9 + rand() * 0.3;
    const lean = (rand() - 0.3) * 0.25;
    const arms = rand() < 0.25 ? 'crossed' : 'lap';
    M.compose(V(p.x, p.y, p.z), q.setFromEuler(new THREE.Euler(0, p.yaw, 0)), V(p.scale, p.scale, p.scale));
    const cap = (a, b, r, c, sx = 1, sz = 1) => {
      const m = between(a, b, r * 2 * sx, r * 2 * sz, 2);
      caps.setMatrixAt(ci, L.multiplyMatrices(M, m)); caps.setColorAt(ci, col.set(c)); ci++;
    };
    const box = (p0, s, c, rx = 0) => {
      S.compose(p0, q.setFromEuler(new THREE.Euler(rx, 0, 0)), s);
      boxes.setMatrixAt(bi, L.multiplyMatrices(M, S)); boxes.setColorAt(bi, col.set(c)); bi++;
    };
    const sph = (p0, s, c, isHair) => {
      S.compose(p0, q.setFromEuler(new THREE.Euler(0, p.look, 0)), s);
      const im = isHair ? hairs : heads;
      const k = isHair ? ri++ : hi++;
      im.setMatrixAt(k, L.multiplyMatrices(M, S)); im.setColorAt(k, col.set(c));
    };
    const w = 9 * bulk;
    // legs: thighs forward, shins down
    cap(V(-w, 52, -4), V(-10, 53, 34), 7.4 * bulk, legs);
    cap(V(w, 52, -4), V(10, 53, 34), 7.4 * bulk, legs);
    cap(V(-10, 50, 36), V(-11, 7, 38), 5.4, legs);
    cap(V(10, 50, 36), V(11, 7, 38), 5.4, legs);
    box(V(-11, 4, 42), V(10, 8, 24), shoe);
    box(V(11, 4, 42), V(10, 8, 24), shoe);
    box(V(0, 53, -3), V(32 * bulk, 15, 24), legs);
    // torso with a little lean toward the ring
    const sh = V(0, 101, -3 + lean * 40);
    cap(V(0, 60, -5), sh, 13.5 * bulk, top, 1.32, 0.78);
    // arms
    const fa = shortSleeve ? skin : top;
    if (arms === 'lap') {
      cap(V(-18 * bulk, 97, -3 + lean * 30), V(-20 * bulk, 75, 4), 4.9, top);
      cap(V(18 * bulk, 97, -3 + lean * 30), V(20 * bulk, 75, 4), 4.9, top);
      cap(V(-20 * bulk, 75, 4), V(-11, 62, 28), 4.2, fa);
      cap(V(20 * bulk, 75, 4), V(11, 62, 28), 4.2, fa);
    } else {
      cap(V(-18 * bulk, 97, -3 + lean * 30), V(-17 * bulk, 79, 6), 4.9, top);
      cap(V(18 * bulk, 97, -3 + lean * 30), V(17 * bulk, 79, 6), 4.9, top);
      cap(V(-17 * bulk, 79, 8), V(12, 85, 13), 4.2, fa);
      cap(V(17 * bulk, 79, 8), V(-12, 83, 12), 4.2, fa);
    }
    cap(V(0, 100, -3 + lean * 40), V(0, 113, -2 + lean * 44), 5.2, skin);
    // head and hair
    const hp = V(0, 123, lean * 46);
    sph(hp, V(8.6, 10.8, 9.8), skin);
    if (bald) sph(V(0, 0, 0), V(0.001, 0.001, 0.001), skin, true);
    else if (longHair) sph(V(hp.x, hp.y + 1, hp.z - 2.4), V(9.6, 11.6, 10.0), hair, true);
    else sph(V(hp.x, hp.y + 3.6, hp.z - 1.8), V(9.1, 8.6, 10.2), hair, true);
  }
  for (const im of [caps, boxes, heads, hairs]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); }
  if (!low) for (const im of [caps, boxes, heads, hairs]) { im.castShadow = false; im.receiveShadow = false; }
  return grp;
}

// folding chairs (instanced): wooden seat and back on a dark steel frame
function chairsBuild(seats, low) {
  const grp = new THREE.Group();
  const n = seats.length;
  if (!n) return grp;
  const wood = low ? new THREE.MeshLambertMaterial({ color: '#ffffff' }) : new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
  const steel = low ? new THREE.MeshLambertMaterial({ color: '#2a2b2e' }) : new THREE.MeshStandardMaterial({ color: '#2a2b2e', roughness: 0.4, metalness: 0.7 });
  const parts = new THREE.InstancedMesh(geo('box'), wood, n * 2);
  const legs = new THREE.InstancedMesh(geo('box'), steel, n * 4);
  const M = new THREE.Matrix4(), L = new THREE.Matrix4(), S = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  let pi = 0, li = 0;
  for (const s of seats) {
    M.compose(V(s.x, s.y, s.z), q.setFromEuler(new THREE.Euler(0, s.yaw, 0)), V(1, 1, 1));
    const col = s.col || '#6b4a30';
    S.compose(V(0, 45, 0), q.setFromEuler(new THREE.Euler(0, 0, 0)), V(44, 2.5, 41)); parts.setMatrixAt(pi, L.multiplyMatrices(M, S)); parts.setColorAt(pi++, c.set(col));
    S.compose(V(0, 74, -21), q.setFromEuler(new THREE.Euler(-0.12, 0, 0)), V(42, 22, 2)); parts.setMatrixAt(pi, L.multiplyMatrices(M, S)); parts.setColorAt(pi++, c.set(col));
    for (const [x, z, h, yc] of [[-20, 18, 45, 22], [20, 18, 45, 22], [-20, -20, 86, 43], [20, -20, 86, 43]]) {
      S.compose(V(x, yc, z), q.identity(), V(2, h, 2)); legs.setMatrixAt(li++, L.multiplyMatrices(M, S));
    }
  }
  for (const im of [parts, legs]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.frustumCulled = false; grp.add(im); }
  return grp;
}

// contact shadows (instanced soft blobs on the floor)
function blobsBuild(spots, opacity = 0.55) {
  const m = new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: blobTex(), transparent: true, opacity, depthWrite: false });
  const im = new THREE.InstancedMesh(geo('plane'), m, spots.length);
  const S = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  spots.forEach((s, i) => { S.compose(V(s.x, s.y + 0.6, s.z), q, V(s.w, s.d, 1)); im.setMatrixAt(i, S); });
  im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.frustumCulled = false;
  im.renderOrder = 1;
  return im;
}

// ---------- the ring (shared by the hall and the pad room) ----------
function buildRingInto(grp, B, low, o) {
  const Hh = RING.half, A = RING.apron, S = Hh + A, base = o.floorY;
  const platH = -base;
  // platform body + skirt
  const skirtM = std(low, { map: skirtTex(o.skirt), rough: 0.85, bump: weaveTex(), bumpScale: 0.6 });
  skirtM.map.wrapS = THREE.RepeatWrapping;
  const platM = std(low, { color: '#111214', rough: 0.9 });
  B.put(geo('box'), platM, [0, base + platH / 2 - 1, 0], [0, 0, 0], [S * 2 - 2, platH - 2, S * 2 - 2]);
  for (const [x, z, ry] of [[0, S + 0.5, 0], [0, -S - 0.5, Math.PI], [S + 0.5, 0, Math.PI / 2], [-S - 0.5, 0, -Math.PI / 2]]) {
    B.put(geo('plane'), skirtM, [x, base + platH / 2 - 4, z], [0, ry, 0], [S * 2, platH - 6, 1]);
  }
  // canvas as a slab with rounded padded edge
  const canvasM = std(low, { map: o.canvasTex, rough: 0.88, bump: weaveTex(), bumpScale: 0.45, rm: o.canvasRM || null });
  if (!low) { canvasM.bumpMap = weaveTex().clone(); canvasM.bumpMap.repeat.set(160, 160); canvasM.bumpMap.needsUpdate = true; }
  const canvas = new THREE.Mesh(new THREE.BoxGeometry(S * 2 + 4, 6, S * 2 + 4), [std(low, { color: o.edgeColor, rough: 0.8 }), std(low, { color: o.edgeColor, rough: 0.8 }), canvasM, std(low, { color: '#000' }), std(low, { color: o.edgeColor, rough: 0.8 }), std(low, { color: o.edgeColor, rough: 0.8 })]);
  canvas.position.y = -3;
  canvas.receiveShadow = !low;
  grp.add(canvas);
  // posts, turnbuckle cushions; each corner and each side of ropes is its own object, so a demo camera
  // outside the ring can hide whatever stands between it and the boxers
  const ring = { half: Hh, sides: [[], [], [], []], corners: [] };
  grp.userData.ring = ring;
  const postM = std(low, { color: o.postColor, rough: 0.35, metal: 0.8 });
  const corners = o.corners;
  corners.forEach(([x, z, col]) => {
    const cg = new THREE.Group();
    const CB = new Batch();
    CB.put(geo('cyl'), postM, [x * 1.035, RING.postH / 2 - 6, z * 1.035], [0, 0, 0], [5.5, RING.postH + 12, 5.5], { cast: true });
    const padM = std(low, { color: col, rough: 0.42, envI: 0.8 });
    const m = new THREE.Matrix4().compose(V(x * 0.995, 24, z * 0.995), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), V(1, 1.02, 1));
    CB.add(geo('pad'), padM, m, { cast: true });
    if (o.padStripe) {
      const sm = std(low, { color: o.padStripe, rough: 0.5 });
      const m2 = new THREE.Matrix4().compose(V(x * 0.995, 100, z * 0.995), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), V(1.04, 0.05, 1.04));
      CB.add(geo('pad'), sm, m2);
    }
    CB.build(cg);
    grp.add(cg);
    ring.corners.push({ x: x * 1.035, z: z * 1.035, obj: cg });
  });
  // ropes (with sag) and sleeve texture
  const sides = [[[-Hh, -Hh], [Hh, -Hh]], [[Hh, -Hh], [Hh, Hh]], [[Hh, Hh], [-Hh, Hh]], [[-Hh, Hh], [-Hh, -Hh]]];
  const t = ropeTex(o.ropeTex || 'sleeve').clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.ropeTex === 'braid' ? 70 : 4, 1); t.needsUpdate = true;
  RING.ropes.forEach((y, i) => {
    const m = std(low, { color: o.ropeCols[i], map: t, rough: o.ropeTex === 'braid' ? 0.85 : 0.5, envI: 0.9 });
    for (const [si, [[x1, z1], [x2, z2]]] of sides.entries()) {
      const inset = 11;
      const dx = Math.sign(x2 - x1), dz = Math.sign(z2 - z1);
      const a = V(x1 + dx * inset, y, z1 + dz * inset), b = V(x2 - dx * inset, y, z2 - dz * inset);
      const curve = new THREE.QuadraticBezierCurve3(a, V((x1 + x2) / 2, y - 4.5, (z1 + z2) / 2), b);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, low ? 10 : 36, 2.3, low ? 6 : 10, false), m);
      tube.castShadow = !low;
      grp.add(tube);
      ring.sides[si].push(tube);
    }
  });
  // rope ties (vertical straps at the thirds)
  const strapM = std(low, { color: o.strapColor, rough: 0.75, bump: weaveTex(), bumpScale: 0.3 });
  for (const [si, [[x1, z1], [x2, z2]]] of sides.entries()) {
    const SB = new Batch(), sg = new THREE.Group();
    for (const u of [1 / 3, 2 / 3]) {
      const x = x1 + (x2 - x1) * u, z = z1 + (z2 - z1) * u;
      SB.put(geo('box'), strapM, [x, 82, z], [0, Math.atan2(x2 - x1, z2 - z1) + Math.PI / 2, 0], [6, 98, 1.2], { cast: true });
    }
    SB.build(sg); grp.add(sg); ring.sides[si].push(sg);
    ring.sides[si].mid = [(x1 + x2) / 2, (z1 + z2) / 2];
  }
  // contact shadow where the platform meets the floor
  const em = new THREE.MeshBasicMaterial({ color: '#000', alphaMap: edgeTex(), transparent: true, opacity: 0.65, depthWrite: false });
  for (const [x, z, ry] of [[0, S + 60, 0], [0, -S - 60, Math.PI], [S + 60, 0, Math.PI / 2], [-S - 60, 0, -Math.PI / 2]]) {
    const p = new THREE.Mesh(geo('plane'), em);
    p.scale.set(S * 2 + 120, 120, 1); p.position.set(x, base + 0.4, z);
    p.rotation.set(-Math.PI / 2, 0, ry, 'YXZ');
    p.rotation.order = 'YXZ'; p.rotation.y = ry; p.rotation.x = -Math.PI / 2;
    p.renderOrder = 1;
    grp.add(p);
  }
}

// ---------- the HALL (sparring) ----------
// An old municipal boxing hall at night: painted brick, honours boards, a balcony, a timber roof
// on black trusses, a ring rig of warm lamps, bunting, folding chairs on risers and a full house.
// A whiteboard with the night's sparring plan in marker (generic text only).
function boardTex() {
  return cached('board', () => {
    const [c, g] = cvs(512, 340);
    g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, 512, 340);
    const r = rng(5); g.strokeStyle = 'rgba(0,0,0,0.06)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.moveTo(r() * 512, r() * 340); g.lineTo(r() * 512, r() * 340); g.stroke(); }
    g.fillStyle = '#1b2a6b'; g.font = `700 40px ${FONT_COND}`; g.fillText('SPARRING', 28, 58);
    g.fillStyle = '#222'; g.font = `600 28px ${FONT_COND}`;
    ['3 x 3 min  -  1 min rest', 'Jab first. Hands home.', 'Body - head - body', 'Skip 3 rounds after'].forEach((t, i) => g.fillText(t, 34, 112 + i * 52));
    g.strokeStyle = '#b11e2a'; g.lineWidth = 4; g.beginPath(); g.moveTo(28, 72); g.lineTo(220, 70); g.stroke();
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 326, 512, 14);
    return toTex(c);
  });
}

// A steel beam with heavy bags on chains and straps (classic, long, teardrop; optional tape repair band).
function bagRow(batch, low, o) {
  const { FLOOR, BY, BZ, top, blobs, bags, steelM, chainM } = o;
  const capM = std(low, { color: '#121212', rough: 0.5 });
  const tapeM = std(low, { color: '#9da1a6', rough: 0.35, metal: 0.2 });
  batch.put(geo('box'), steelM, [0, BY, BZ], [0, 0, 0], [o.len, 16, 10], { cast: true });
  for (const x of o.posts) batch.put(geo('cyl8'), steelM, [x, (BY + top) / 2, BZ], [0, 0, 0], [1.2, top - BY, 1.2]);
  for (const b of bags) {
    const active = o.live && o.live.length < o.activity && b.dir;
    const pieces = active ? new Batch() : batch;
    const yTop = FLOOR + b.top;
    if (b.teardrop) {
      pieces.put(geo('sphere'), b.m, [b.x, yTop - 42, BZ], [0, 0, 0], [27, 40, 27], { cast: true });
      pieces.put(geo('cyl'), capM, [b.x, yTop - 4, BZ], [0, 0, 0], [8, 6, 8]);
    } else {
      pieces.put(geo('capsule'), b.m, [b.x, yTop - b.h / 2, BZ], [0, 0, 0], [b.r * 2, b.h / 2, b.r * 2], { cast: true });
      pieces.put(geo('cyl'), capM, [b.x, yTop - b.r * 0.45, BZ], [0, 0, 0], [b.r * 0.86, 4, b.r * 0.86]);
      if (b.tape) pieces.put(geo('cyl'), tapeM, [b.x, yTop - b.h * 0.55, BZ], [0, 0, 0], [b.r + 0.4, 12, b.r + 0.4]);
      if (b.band) for (const f of [0.18, 0.82]) pieces.put(geo('cyl'), b.band, [b.x, yTop - b.h * f, BZ], [0, 0, 0], [b.r + 0.3, f < 0.5 ? 7 : 4, b.r + 0.3]);
      for (const a of [0.8, 2.4, 3.9, 5.5]) pieces.add(geo('cyl8'), chainM, between(V(b.x + Math.cos(a) * b.r * 0.8, yTop - b.r * 0.3, BZ + Math.sin(a) * b.r * 0.8), V(b.x, yTop + 26, BZ), 0.5));
    }
    pieces.put(geo('cyl8'), chainM, [b.x, (yTop + 26 + BY) / 2, BZ], [0, 0, 0], [0.9, BY - yTop - 26, 0.9]);
    if (active) {
      const pivot = new THREE.Group(), local = new THREE.Group();
      pivot.position.set(b.x, BY, BZ);
      local.position.copy(pivot.position).negate();
      pieces.build(local); pivot.add(local); o.group.add(pivot);
      o.live.push({ pivot, x: b.x, z: BZ, dir: b.dir, offset: b.dir > 0 ? 0 : 1.6 });
      blobs.push({ x: b.x - b.dir * 100, y: FLOOR, z: BZ, w: 98, d: 72 });
    }
    blobs.push({ x: b.x, y: FLOOR, z: BZ, w: 70, d: 70 });
  }
}

// Club night kit for the hall: a row of hanging bags, a double-end bag, speed-bag platforms,
// mirrors, gloves on hooks, a bench, medicine balls, mats, the round timer and a few chairs.
function clubKit(batch, grp, low, o) {
  const { FLOOR, HX, HZ, CEIL, balY, balD, seats, blobs } = o;
  const steelM = std(low, { color: '#1c1d20', rough: 0.55, metal: 0.6 });
  const chainM = std(low, { color: '#8f949b', rough: 0.3, metal: 1 });
  const LM = {};
  const leather = (color, rough = 0.42) => LM[color + rough] || (LM[color + rough] = std(low, { color, rough, envI: 1.0 }));
  const capM = std(low, { color: '#121212', rough: 0.5 });
  // bag beam behind the far side of the ring, hung from the roof trusses
  const BZ = -640, BY = FLOOR + 380;
  bagRow(batch, low, { FLOOR, BY, BZ, top: CEIL - 120, blobs, len: 1340, posts: [-650, 0, 650], steelM, chainM, leather, bags: [
    { x: -560, r: 18, h: 120, top: 195, m: leather('#1d1d20') },
    { x: -290, r: 17, h: 170, top: 205, m: leather('#7a2127') },
    { x: 290, teardrop: true, top: 200, m: leather('#8a6440', 0.5) },
    { x: 560, r: 18, h: 120, top: 195, m: leather('#9c1c24', 0.45), tape: true },
  ] });
  // double-end bag (floor to ceiling cords) and a slip ball on a rope
  const deX = -880, deZ = -330;
  batch.put(geo('sphereLo'), leather('#b3122a', 0.4), [deX, FLOOR + 150, deZ], [0, 0, 0], [10, 11, 10], { cast: true });
  batch.put(geo('cyl8'), chainM, [deX, (FLOOR + 161 + CEIL - 120) / 2, deZ], [0, 0, 0], [0.4, CEIL - 120 - FLOOR - 161, 0.4]);
  batch.put(geo('cyl8'), chainM, [deX, FLOOR + 70, deZ], [0, 0, 0], [0.4, 140, 0.4]);
  batch.put(geo('cyl'), steelM, [deX, FLOOR + 1, deZ], [0, 0, 0], [6, 2, 6]);
  batch.put(geo('sphereLo'), leather('#1e1e20'), [880, FLOOR + 160, -330], [0, 0, 0], [9, 9, 9], { cast: true });
  batch.put(geo('cyl8'), chainM, [880, (FLOOR + 169 + BY) / 2, -330], [0, 0, 0], [0.4, BY - FLOOR - 169, 0.4]);
  batch.put(geo('box'), steelM, [880, BY, -330], [0, 0, 0], [30, 6, 6]);
  // speed-bag platforms on the right wall
  const woodM = std(low, { color: '#6a4a30', rough: 0.55 });
  for (const z of [-560, -200]) {
    batch.put(geo('box'), woodM, [HX - 3, FLOOR + 205, z], [0, 0, 0], [6, 70, 96]);
    batch.put(geo('box'), woodM, [HX - 40, FLOOR + 238, z], [0, 0, 0], [74, 6, 74], { cast: true });
    for (const s of [-30, 30]) batch.add(geo('box'), steelM, between(V(HX - 6, FLOOR + 185, z + s), V(HX - 40, FLOOR + 235, z + s), 2.5, 2.5));
    batch.put(geo('sphereLo'), leather('#7a1a1f', 0.38), [HX - 46, FLOOR + 222, z], [0, 0, 0], [8.5, 12, 8.5], { cast: true });
    batch.put(geo('cyl8'), steelM, [HX - 46, FLOOR + 234, z], [0, 0, 0], [1.2, 5, 1.2]);
  }
  // mirrors on the left wall (over the dado) with a black frame
  const mirrorM = std(low, { color: '#4a5058', rough: 0.05, metal: 1, envI: 1.1 });
  const frameM = std(low, { color: '#151517', rough: 0.4, metal: 0.4 });
  for (let z = -620; z <= 260; z += 220) {
    batch.put(geo('box'), mirrorM, [-HX + 3, FLOOR + 130, z], [0, 0, 0], [2, 196, 212]);
    batch.put(geo('box'), frameM, [-HX + 4, FLOOR + 130, z + 108], [0, 0, 0], [3, 200, 4]);
  }
  batch.put(geo('box'), frameM, [-HX + 4, FLOOR + 230, -180], [0, 0, 0], [3, 4, 892]);
  batch.put(geo('box'), frameM, [-HX + 4, FLOOR + 30, -180], [0, 0, 0], [3, 4, 892]);
  // gloves hanging by their laces on a rail (right wall)
  batch.put(geo('box'), steelM, [HX - 6, FLOOR + 178, 330], [0, 0, 0], [5, 4, 320]);
  const gc = ['#b1122a', '#111111', '#1d3a8a', '#5a1a1e', '#f0f0ee', '#b1122a', '#111111', '#2a5a3a'];
  gc.forEach((col, i) => {
    const z = 200 + i * 38, m = leather(col, 0.35);
    batch.put(geo('sphereLo'), m, [HX - 16, FLOOR + 150 - (i % 2) * 6, z], [0.2, 0, 0], [9, 12, 10]);
    batch.put(geo('sphereLo'), m, [HX - 15, FLOOR + 146 - (i % 2) * 6, z + 14], [-0.2, 0, 0], [9, 12, 10]);
    batch.put(geo('cyl8'), capM, [HX - 10, FLOOR + 166, z + 7], [0, 0, 0], [0.4, 20, 0.4]);
  });
  // whiteboard with the night's plan
  const wb = new THREE.Mesh(geo('plane'), std(low, { map: boardTex(), rough: 0.25, envI: 0.6 }));
  wb.scale.set(150, 100, 1); wb.position.set(HX - 3, FLOOR + 200, 620); wb.rotation.y = -Math.PI / 2; grp.add(wb);
  batch.put(geo('box'), std(low, { color: '#b9bcc0', rough: 0.3, metal: 0.8 }), [HX - 3, FLOOR + 200, 620], [0, 0, 0], [2, 104, 154]);
  // bench, towel and medicine balls by the mirrors
  batch.put(geo('box'), woodM, [-HX + 70, FLOOR + 44, 560], [0, 0, 0], [38, 5, 200], { cast: true });
  for (const z of [480, 640]) batch.put(geo('box'), steelM, [-HX + 70, FLOOR + 21, z], [0, 0, 0], [34, 42, 4]);
  batch.put(geo('box'), std(low, { color: '#e9e6dc', rough: 0.95, bump: weaveTex(), bumpScale: 0.5 }), [-HX + 72, FLOOR + 47.5, 600], [0, 0.1, 0], [34, 2, 40]);
  ['#4a3426', '#151517', '#7a1a1f'].forEach((col, i) => batch.put(geo('sphereLo'), leather(col, 0.6), [-HX + 150 + i * 32, FLOOR + 14, 720], [0, i, 0], [14, 14, 14], { cast: true }));
  // stacked mats in the far corner
  ['#1f3d7a', '#203f7e', '#1c3770', '#2a2a2c'].forEach((col, i) => batch.put(geo('box'), std(low, { color: col, rough: 0.7 }), [-900, FLOOR + 3 + i * 6, -1000 + i * 2], [0, 0.05 * i, 0], [110, 6, 200], { cast: i === 3 }));
  // round timer on the balcony front
  const tm = new THREE.Mesh(geo('plane'), basic({ map: timerTex(), color: new THREE.Color(1.8, 1.8, 1.8) }));
  tm.scale.set(120, 45, 1); tm.position.set(-420, balY - 10, -HZ + balD + 4.5); grp.add(tm);
  batch.put(geo('box'), frameM, [-420, balY - 10, -HZ + balD + 2], [0, 0, 0], [130, 54, 5]);
  // water bottles on the apron at the corners, folding chairs by the ring
  const bottleM = std(low, { color: '#d8e4ee', rough: 0.15, metal: 0.1, envI: 1.2 });
  for (const [x, z] of [[-RING.half - 32, -RING.half - 22], [RING.half + 30, RING.half + 24], [-RING.half - 22, -RING.half - 34]]) {
    batch.put(geo('cyl8'), bottleM, [x, 11, z], [0, 0, 0], [3.6, 22, 3.6]);
    batch.put(geo('cyl8'), std(low, { color: '#1b3a8a', rough: 0.4 }), [x, 23, z], [0, 0, 0], [1.8, 3, 1.8]);
  }
  for (const [x, z, yaw] of [[-RING.half - 110, 120, Math.PI / 2], [-RING.half - 110, 190, Math.PI / 2], [RING.half + 110, -120, -Math.PI / 2], [RING.half + 120, 420, -Math.PI / 2 - 0.3]]) {
    seats.push({ x, y: FLOOR, z, yaw, col: '#2a2b2e' });
  }
}

export function buildHall(scene, low, opts = {}) {
  // show: a fight night (crowd, judges, bunting, lighting rig). Otherwise the same hall on a
  // normal club night: no crowd, bags, speed bags, mirrors and kit around the ring.
  const show = !!opts.show;
  const grp = new THREE.Group();
  const B = new THREE.Group();
  const batch = new Batch();
  const rand = rng(1234);
  const FLOOR = -105, HX = 1150, HZ = 1350, CEIL = 800;
  const WALL_H = CEIL - FLOOR;
  // floor
  const floorT = woodStripsTex().clone(); floorT.repeat.set(HX * 2 / 300, HZ * 2 / 300); floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.needsUpdate = true;
  const floorM = std(low, { map: floorT, rough: 0.45, color: '#c9b49a', envI: 0.6 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), floorM);
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; floor.receiveShadow = !low;
  grp.add(floor);
  // old court lines painted on the floor
  const lineM = std(low, { color: '#d8b83a', rough: 0.5 });
  for (const [x, z, w, d] of [[0, -980, 1700, 5], [0, 980, 1700, 5], [-850, 0, 5, 1960], [850, 0, 5, 1960], [0, 0, 1700, 5]]) {
    batch.put(geo('plane'), lineM, [x, FLOOR + 0.3, z], [-Math.PI / 2, 0, 0], [w, d, 1]);
  }
  // walls: painted brick (deep red dado, cream above), dark skirting, picture rail
  const bt = brickTex();
  const mkBrick = (color, w, h) => {
    const m = bt.map.clone(); m.repeat.set(w / 200, h / 200); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.needsUpdate = true;
    const b = bt.bump.clone(); b.repeat.copy(m.repeat); b.wrapS = b.wrapT = THREE.RepeatWrapping; b.needsUpdate = true;
    return std(low, { color, map: m, bump: b, bumpScale: 1.2, rough: 0.82 });
  };
  const DADO = 230;
  const walls = [
    { p: [0, 0, -HZ], ry: 0, w: HX * 2 }, { p: [0, 0, HZ], ry: Math.PI, w: HX * 2 },
    { p: [-HX, 0, 0], ry: Math.PI / 2, w: HZ * 2 }, { p: [HX, 0, 0], ry: -Math.PI / 2, w: HZ * 2 },
  ];
  for (const wl of walls) {
    const lower = new THREE.Mesh(geo('plane'), mkBrick('#6a1d22', wl.w, DADO));
    lower.scale.set(wl.w, DADO, 1); lower.position.set(wl.p[0], FLOOR + DADO / 2, wl.p[2]); lower.rotation.y = wl.ry; lower.receiveShadow = !low;
    const upper = new THREE.Mesh(geo('plane'), mkBrick('#d8ccb2', wl.w, WALL_H - DADO));
    upper.scale.set(wl.w, WALL_H - DADO, 1); upper.position.set(wl.p[0], FLOOR + DADO + (WALL_H - DADO) / 2, wl.p[2]); upper.rotation.y = wl.ry;
    grp.add(lower, upper);
    // rails
    const nx = Math.round(Math.sin(wl.ry) * 1), nz = Math.round(Math.cos(wl.ry) * 1);
    const along = (len, y, h, dpt, m) => batch.put(geo('box'), m, [wl.p[0] + nx * dpt / 2, y, wl.p[2] + nz * dpt / 2], [0, wl.ry, 0], [len, h, dpt]);
    along(wl.w, FLOOR + 9, 18, 3, std(low, { color: '#1b0e0c', rough: 0.5 }));
    along(wl.w, FLOOR + DADO, 7, 4, std(low, { color: '#1a1414', rough: 0.4 }));
    along(wl.w, FLOOR + 470, 5, 3, std(low, { color: '#a89a7e', rough: 0.6 }));
  }
  // ceiling: timber boards, black steel trusses, silver ducts
  const ceilT = boardsTex().clone(); ceilT.repeat.set(HX * 2 / 320, HZ * 2 / 320); ceilT.wrapS = ceilT.wrapT = THREE.RepeatWrapping; ceilT.needsUpdate = true;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), std(low, { map: ceilT, rough: 0.85, color: '#9a8a7a' }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = CEIL; grp.add(ceil);
  const steelM = std(low, { color: '#1c1d20', rough: 0.55, metal: 0.6 });
  for (let z = -HZ + 250; z < HZ; z += 380) {
    batch.put(geo('box'), steelM, [0, CEIL - 120, z], [0, 0, 0], [HX * 2, 12, 9]);
    batch.put(geo('box'), steelM, [0, CEIL - 12, z], [0, 0, 0], [HX * 2, 12, 9]);
    for (let x = -HX; x < HX; x += 110) {
      const a = V(x, CEIL - 120, z), b = V(x + 55, CEIL - 12, z), c = V(x + 110, CEIL - 120, z);
      batch.add(geo('box'), steelM, between(a, b, 5, 5));
      batch.add(geo('box'), steelM, between(b, c, 5, 5));
    }
  }
  const ductM = std(low, { color: '#a7abb2', rough: 0.35, metal: 0.9 });
  for (const x of [-700, 700]) {
    batch.put(geo('cyl'), ductM, [x, CEIL - 70, 0], [Math.PI / 2, 0, 0], [30, HZ * 2, 30]);
    for (let z = -HZ + 100; z < HZ; z += 240) batch.put(geo('cyl'), steelM, [x, CEIL - 70, z], [Math.PI / 2, 0, 0], [31.5, 5, 31.5]);
  }
  // tall arched windows on the side walls (night outside)
  const winM = std(low, { map: windowTex(), alphaTest: 0.5, rough: 0.2, metal: 0.1, emissive: '#ffffff', emissiveMap: windowTex(), ei: 0.35 });
  for (const sx of [-1, 1]) {
    for (let z = -900; z <= 900; z += 450) {
      const w = new THREE.Mesh(geo('plane'), winM);
      w.scale.set(170, 340, 1); w.position.set(sx * (HX - 1), FLOOR + 560, z); w.rotation.y = -sx * Math.PI / 2;
      grp.add(w);
      // radiator under each window
      batch.put(geo('box'), std(low, { color: '#d9d4c8', rough: 0.5 }), [sx * (HX - 8), FLOOR + 50, z], [0, 0, 0], [10, 60, 140]);
    }
  }
  // far end (behind the opponent in first person): balcony, banner, clock, doors, honours boards
  const balY = FLOOR + 330, balD = 270;
  const fasciaM = std(low, { color: '#d6c9ab', rough: 0.7 });
  const trimM = std(low, { color: '#5c1620', rough: 0.55 });
  batch.put(geo('box'), std(low, { color: '#2a2420', rough: 0.9 }), [0, balY, -HZ + balD / 2], [0, 0, 0], [HX * 2, 14, balD], { cast: false });
  batch.put(geo('box'), fasciaM, [0, balY - 10, -HZ + balD], [0, 0, 0], [HX * 2, 50, 8]);
  batch.put(geo('box'), trimM, [0, balY + 15, -HZ + balD], [0, 0, 0], [HX * 2, 6, 9]);
  // balustrade: rail and balusters
  batch.put(geo('box'), std(low, { color: '#2a1a10', rough: 0.45 }), [0, balY + 100, -HZ + balD - 2], [0, 0, 0], [HX * 2, 8, 12]);
  const balM = std(low, { color: '#1b1b1d', rough: 0.4, metal: 0.6 });
  for (let x = -HX + 10; x < HX; x += 22) batch.put(geo('cyl8'), balM, [x, balY + 55, -HZ + balD - 2], [0, 0, 0], [1.6, 85, 1.6]);
  // columns under the balcony
  for (const x of [-700, -240, 240, 700]) batch.put(geo('cyl'), std(low, { color: '#cdbf9f', rough: 0.6 }), [x, FLOOR + (balY - FLOOR) / 2, -HZ + balD - 20], [0, 0, 0], [14, balY - FLOOR, 14], { cast: false });
  // double doors + exit sign
  const doorM = std(low, { color: '#3a2214', rough: 0.5 });
  batch.put(geo('box'), doorM, [0, FLOOR + 115, -HZ + 3], [0, 0, 0], [220, 230, 4]);
  batch.put(geo('box'), std(low, { color: '#b8913f', rough: 0.3, metal: 0.9 }), [-12, FLOOR + 110, -HZ + 6], [0, 0, 0], [3, 40, 3]);
  batch.put(geo('box'), std(low, { color: '#b8913f', rough: 0.3, metal: 0.9 }), [12, FLOOR + 110, -HZ + 6], [0, 0, 0], [3, 40, 3]);
  const exit = new THREE.Mesh(geo('plane'), basic({ map: exitTex(), toneMapped: true }));
  exit.material.color = new THREE.Color(2.2, 2.2, 2.2);
  exit.scale.set(80, 30, 1); exit.position.set(0, FLOOR + 260, -HZ + 6); grp.add(exit);
  // honours boards and posters
  [[-420, 1], [-640, 2], [420, 3], [640, 4]].forEach(([x, s]) => {
    const hb = new THREE.Mesh(geo('plane'), std(low, { map: honoursTex(s), rough: 0.35, envI: 0.7 }));
    hb.scale.set(120, 180, 1); hb.position.set(x, FLOOR + 160, -HZ + 3); grp.add(hb);
  });
  // club banner + clock above the balcony
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 6), std(low, { map: clubBannerTex(), rough: 0.9, bump: weaveTex(), bumpScale: 0.4, side: THREE.DoubleSide }));
  { const p = banner.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.004 + (0.5 - p.getY(i)) * 0.006); banner.geometry.computeVertexNormals(); }
  banner.scale.set(640, 160, 600); banner.position.set(0, balY + 280, -HZ + 6); grp.add(banner);
  const clock = new THREE.Mesh(geo('disc'), std(low, { map: clockTex(), rough: 0.3 }));
  clock.scale.set(32, 32, 1); clock.position.set(560, balY + 300, -HZ + 3); grp.add(clock);
  // posters on the side walls
  for (let i = 0; i < 6; i++) {
    const sx = i % 2 ? 1 : -1;
    const z = -1050 + Math.floor(i / 2) * 260 + (sx > 0 ? 80 : 0);
    const ps = new THREE.Mesh(geo('plane'), std(low, { map: posterTex(i), rough: 0.7 }));
    ps.scale.set(60, 85, 1); ps.position.set(sx * (HX - 2), FLOOR + 160, z); ps.rotation.y = -sx * Math.PI / 2; ps.rotation.z = (rand() - 0.5) * 0.04;
    grp.add(ps);
  }
  // near end: a small stage with red curtains (seen in the demo cameras)
  const stage = std(low, { color: '#2a1a12', rough: 0.6 });
  batch.put(geo('box'), stage, [0, FLOOR + 50, HZ - 150], [0, 0, 0], [900, 100, 300]);
  const curtT = curtainTex();
  const curt = new THREE.Mesh(geo('plane'), std(low, { map: curtT, rough: 0.95, color: '#ffffff' }));
  curt.scale.set(900, 420, 1); curt.position.set(0, FLOOR + 100 + 210, HZ - 10); curt.rotation.y = Math.PI; grp.add(curt);
  batch.put(geo('box'), std(low, { color: '#c9a24e', rough: 0.4, metal: 0.6 }), [0, FLOOR + 530, HZ - 12], [0, 0, 0], [960, 30, 6]);

  // the ring
  buildRingInto(grp, batch, low, {
    floorY: FLOOR, skirt: 'hall', canvasTex: blueCanvasTex(), edgeColor: '#e8eaef',
    postColor: '#9aa3ad', strapColor: '#efefef',
    corners: [[-RING.half, -RING.half, '#c4202c'], [RING.half, RING.half, '#1f49b8'], [RING.half, -RING.half, '#efefef'], [-RING.half, RING.half, '#efefef']],
    padStripe: null, ropeCols: ['#c4202c', '#f0f0f0', '#2048b0', '#f0f0f0'],
  });
  // ring steps at the red corner, stools + buckets
  const stepM = std(low, { color: '#2b2d33', rough: 0.6, metal: 0.3 });
  for (let i = 0; i < 4; i++) batch.put(geo('box'), stepM, [-RING.half - 95 - i * 28, FLOOR + 13 + i * 24, -RING.half - 95 - i * 28], [0, Math.PI / 4, 0], [110, 26 + i * 48, 28], { cast: true });
  const stoolM = std(low, { color: '#6a4a2e', rough: 0.55 });
  for (const [x, z] of [[-RING.half - 140, -RING.half + 30], [RING.half + 140, RING.half - 30]]) {
    batch.put(geo('cyl'), stoolM, [x, FLOOR + 48, z], [0, 0, 0], [20, 4, 20]);
    for (const a of [0, 2.1, 4.2]) batch.put(geo('cyl8'), stoolM, [x + Math.cos(a) * 13, FLOOR + 23, z + Math.sin(a) * 13], [Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15], [1.6, 48, 1.6]);
    batch.put(geo('cyl'), std(low, { color: '#c8c9cc', rough: 0.3, metal: 0.8 }), [x + 40, FLOOR + 16, z + 30], [0, 0, 0], [13, 32, 13]);
  }
  // ringside tables (judges, timekeeper) with white cloths and a brass bell
  const clothM = std(low, { color: '#eeeeea', rough: 0.9, bump: weaveTex(), bumpScale: 0.3 });
  const tables = show ? [[0, -RING.half - 130, 0], [RING.half + 130, 0, Math.PI / 2], [-RING.half - 130, 0, -Math.PI / 2]] : [];
  for (const [x, z, ry] of tables) batch.put(geo('box'), clothM, [x, FLOOR + 38, z], [0, ry, 0], [170, 76, 60], { cast: false });
  if (show) batch.put(geo('dome'), std(low, { color: '#c9a24e', rough: 0.25, metal: 1 }), [60, FLOOR + 77, -RING.half - 130], [0, 0, 0], [8, 7, 8]);

  // seating on risers around the ring + the crowd
  const seats = [], people = [], blobs = [];
  if (show) {
  const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  const riser = (r) => (r < 2 ? 0 : (r - 1) * 36);
  const riserM = std(low, { color: '#2a2320', rough: 0.85 });
  for (const [nx, nz] of sides) {
    const yaw = Math.atan2(-nx, -nz); // face the ring
    const far = nz === -1; // behind the opponent in first person: the fullest stand
    for (let r = 0; r < 6; r++) {
      const d = 440 + r * 84;
      const y = FLOOR + riser(r);
      if (r >= 2) {
        const len = 2 * (d + 30);
        batch.put(geo('box'), riserM, [nx * d, FLOOR + riser(r) / 2, nz * d], [0, yaw, 0], [len, riser(r), 84], { cast: false });
      }
      const half = d - 70;
      for (let s = -half; s <= half; s += 57) {
        if (Math.abs(s) < 40 && !far) continue; // centre aisle on three sides
        const x = nx !== 0 ? nx * d : s, z = nz !== 0 ? nz * d : s;
        // judges' tables block the first row in front of them
        if (r === 0 && Math.abs(s) < 110 && (nz === -1 || nx !== 0)) continue;
        seats.push({ x, y, z, yaw, col: ['#6b4a30', '#5d3f29', '#704c32'][Math.floor(rand() * 3)] });
        if (rand() < (far ? 0.9 : 0.8)) {
          const look = Math.atan2(-x * 0.2, 1) * 0 + (rand() - 0.5) * 0.5;
          people.push({ x: x + (rand() - 0.5) * 4, y, z: z + (rand() - 0.5) * 4, yaw, look, scale: 0.94 + rand() * 0.12 });
          blobs.push({ x, y, z, w: 70, d: 70 });
        } else blobs.push({ x, y, z, w: 52, d: 52 });
      }
    }
  }
  // balcony crowd (two rows)
  for (let r = 0; r < 2; r++) {
    for (let x = -HX + 80; x < HX - 60; x += 56) {
      const z = -HZ + balD - 60 - r * 80, y = balY + 7 + r * 30;
      if (r === 1) batch.put(geo('box'), riserM, [x, balY + 7 + 15, z], [0, 0, 0], [56, 30, 80]);
      seats.push({ x, y, z, yaw: 0, col: '#4a2e1e' });
      if (rand() < 0.8) people.push({ x, y, z, yaw: 0, look: (rand() - 0.5) * 0.5, scale: 0.94 + rand() * 0.12 });
    }
  }
  // judges + timekeeper at the ringside tables
  for (const [x, z, ry] of tables) {
    for (const k of [-45, 45]) {
      const yaw = ry + Math.PI;
      const px = x + Math.cos(ry) * k + Math.sin(yaw) * -50, pz = z - Math.sin(ry) * k + Math.cos(yaw) * -50;
      seats.push({ x: px, y: FLOOR, z: pz, yaw, col: '#202020' });
      people.push({ x: px, y: FLOOR, z: pz, yaw, look: 0, scale: 1 });
    }
  }
  }
  if (!show) clubKit(batch, grp, low, { FLOOR, HX, HZ, CEIL, balY, balD, seats, blobs, rand });
  grp.add(chairsBuild(seats, low));
  if (show && opts.crowd !== false) { const cg = crowdBuild(people, low, rand); if (cg) grp.add(cg); }
  if (!low) grp.add(blobsBuild(blobs, 0.5));

  // bunting: strings of red/white/blue pennants across the hall
  if (show) {
  const flags = [];
  const strings = [];
  for (const zz of [-1000, -560, -120, 320, 760]) strings.push([V(-HX, FLOOR + 690, zz + 120), V(HX, FLOOR + 690, zz - 120)]);
  for (const xx of [-700, 0, 700]) strings.push([V(xx, FLOOR + 720, -HZ), V(xx, FLOOR + 720, HZ)]);
  const lineMat = std(low, { color: '#2a2a2a', rough: 0.8 });
  for (const [a, b] of strings) {
    const mid = a.clone().add(b).multiplyScalar(0.5); mid.y -= 70;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const len = a.distanceTo(b);
    grp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.5, 4, false), lineMat));
    const n = Math.floor(len / 34);
    for (let i = 1; i < n; i++) {
      const u = i / n, p = curve.getPoint(u), tng = curve.getTangent(u);
      flags.push({ p, yaw: Math.atan2(tng.x, tng.z) + Math.PI / 2, col: ['#c4202c', '#f2f2f2', '#2048b0'][i % 3], sw: (rand() - 0.5) * 0.35 });
    }
  }
  {
    const fm = low ? new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 });
    const im = new THREE.InstancedMesh(geo('tri'), fm, flags.length);
    const S = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    flags.forEach((f, i) => { S.compose(f.p, q.setFromEuler(new THREE.Euler(f.sw, f.yaw, 0, 'YXZ')), V(26, 32, 1)); im.setMatrixAt(i, S); im.setColorAt(i, c.set(f.col)); });
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.frustumCulled = false;
    grp.add(im);
  }
  }
  // pendant lamps over the seating (enamel domes with warm bulbs)
  const domeOut = std(low, { color: '#1f3a2c', rough: 0.4, metal: 0.3, side: THREE.DoubleSide });
  const bulbM = basic({ color: new THREE.Color(2.6, 2.1, 1.5) });
  const lamps = [];
  for (const [x, z] of [[-800, -800], [0, -820], [800, -800], [-820, 0], [820, 0], [-800, 800], [0, 820], [800, 800], [-430, -880], [430, -880]]) lamps.push([x, z]);
  for (const [x, z] of lamps) {
    batch.put(geo('dome'), domeOut, [x, FLOOR + 600, z], [0, 0, 0], [34, 20, 34]);
    batch.put(geo('cyl8'), steelM, [x, (FLOOR + 620 + CEIL - 120) / 2, z], [0, 0, 0], [0.6, CEIL - 120 - FLOOR - 620, 0.6]);
    batch.put(geo('sphereLo'), bulbM, [x, FLOOR + 598, z], [0, 0, 0], [9, 7, 9]);
  }
  // ring light rig: square truss with sixteen warm cans (fight night); big enamel shades on a club night
  if (!show) {
    const shadeM = std(low, { color: '#24352b', rough: 0.45, metal: 0.3, side: THREE.DoubleSide });
    const innerM = basic({ color: new THREE.Color(0.95, 0.85, 0.7), side: THREE.BackSide });
    for (const [x, z] of [[-150, -150], [150, -150], [-150, 150], [150, 150]]) {
      batch.put(geo('dome'), shadeM, [x, FLOOR + 480, z], [0, 0, 0], [42, 24, 42]);
      batch.put(geo('dome'), innerM, [x, FLOOR + 479, z], [0, 0, 0], [40, 22, 40]);
      batch.put(geo('sphereLo'), bulbM, [x, FLOOR + 479, z], [0, 0, 0], [8, 6, 8]);
      batch.put(geo('cyl8'), steelM, [x, (FLOOR + 504 + CEIL - 120) / 2, z], [0, 0, 0], [0.6, CEIL - 120 - FLOOR - 504, 0.6]);
    }
  } else {
  const rigY = 420, rs = 280;
  const rigM = std(low, { color: '#141416', rough: 0.5, metal: 0.6 });
  for (const [x, z, w, d] of [[0, -rs, rs * 2 + 10, 10], [0, rs, rs * 2 + 10, 10], [-rs, 0, 10, rs * 2], [rs, 0, 10, rs * 2]]) {
    batch.put(geo('box'), rigM, [x, rigY, z], [0, 0, 0], [w, 10, d]);
    batch.put(geo('box'), rigM, [x, rigY + 28, z], [0, 0, 0], [w, 6, d]);
  }
  for (const [x, z] of [[-rs, -rs], [rs, -rs], [-rs, rs], [rs, rs]]) batch.put(geo('cyl8'), steelM, [x, (rigY + CEIL - 120) / 2, z], [0, 0, 0], [0.7, CEIL - 120 - rigY, 0.7]);
  const canM = std(low, { color: '#18181a', rough: 0.45, metal: 0.5 });
  const lensM = basic({ color: new THREE.Color(3.2, 3.0, 2.6) });
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) {
      const t = -rs + 70 + i * ((rs * 2 - 140) / 3);
      for (const [x, z] of [[t, s * rs], [s * rs, t]]) {
        batch.put(geo('cyl'), canM, [x, rigY - 14, z], [0, 0, 0], [10, 22, 10]);
        batch.put(geo('disc'), lensM, [x, rigY - 25.2, z], [Math.PI / 2, 0, 0], [8, 8, 1]);
      }
    }
  }
  }
  batch.build(grp);
  grp.add(B);
  scene.add(grp);
  scene.background = new THREE.Color('#0f0b09');
  scene.fog = null;
  return {
    group: grp,
    probe: [0, 160, -200],
    lights: {
      hemi: ['#f3dcc0', '#3a2a1e', low ? 0.2 : 0.32],
      key: { type: 'spot', color: '#fff2e0', intensity: 9.5, pos: [40, 760, 160], target: [0, 0, 40], angle: 0.42, penumbra: 0.6 },
      fill: { color: '#ffe2c4', intensity: 0.5 },
      points: [
        { pos: [-166, 362, -520], color: '#aecfff', intensity: 3.5, distance: 1030 },
        { pos: [-850, FLOOR + 500, -300], color: '#ffc98a', intensity: 0.6, distance: 1000 },
        { pos: [850, FLOOR + 500, -300], color: '#ffc98a', intensity: 0.6, distance: 1000 },
        { pos: [188, 332, 620], color: '#ffe2c6', intensity: 2.85, distance: 1100 },
      ],
      envIntensity: 0.85,
      exposure: 1.0,
    },
    post: { bloom: 0, dof: 0, focus: 500, range: 900, vignette: 0.28, grain: 0.022, tint: [1.04, 1.0, 0.94], shadowTint: [0.97, 0.98, 1.04], sat: 1.06, contrast: 1.05 },
  };
}

// ---------- the PAD ROOM ----------
// A modern private gym: charcoal walls with gold line art, a white feature wall with a black banner,
// a ring with natural tan ropes on a black canvas, LED strip lighting, bags and a round timer.
// The pad gym's two side elevations are painted once. The window light,
// distant buildings and reflected light on the brickwork are all in the
// colour maps. No transparent glass, view through a second room or new lights.
function clubWall(rear, low) {
  return cached('clubWall' + rear + low, () => {
    const w = rear ? 1800 : 2000, h = 530;
    const width = low ? 512 : w;
    const [c, g] = cvs(width, Math.round(width * h / w));
    g.scale(c.width / w, c.height / h);
    const rand = rng(rear ? 341 : 222);
    function rect(color, x, y, dx, dy) {
      g.fillStyle = color;
      g.fillRect(x, y, dx, dy);
    }
    function wash(x, y, radius, color) {
      const glow = g.createRadialGradient(x, y, 1, x, y, radius);
      glow.addColorStop(0, color); glow.addColorStop(1, 'rgba(0,0,0,0)');
      rect(glow, x - radius, y - radius, 2 * radius, 2 * radius);
    }
    rect(rear ? '#323c49' : '#bdbbb1', 0, 0, w, h);
    // Deep blue painted lower wall, worn parallel stripes and block joints.
    rect(rear ? '#171d26' : '#2e3946', 0, 346, w, 184);
    rect('#131923', 0, 330, w, 16);
    rect('#ca9e5b', 0, 333, w, 4);
    rect('#b99250', 0, 341, w, 1);
    if (!rear) {
      g.save();
      g.translate(1070, 220); g.transform(1, 0, -0.13, 1, 0, 0);
      g.fillStyle = '#243043'; g.textAlign = 'center';
      g.font = '900 127px ' + FONT_COND;
      g.fillText('CORNER', 0, 0, 598);
      g.font = 'bold 34px ' + FONT_COND;
      g.fillText('B O X I N G   C L U B', 0, 55);
      for (const x of [-270, 188]) rect('#926c39', x, 40, 82, 6);
      g.restore();
    }
    if (!low) {
      // Match the repeat and bottom origin of the existing relief map.
      const image = brickTex().map.image;
      g.globalCompositeOperation = 'multiply';
      g.globalAlpha = rear ? 0.68 : 0.89;
      for (let x = 0; x < w; x += 200)
        for (let y = h - 200; y > -200; y -= 200) g.drawImage(image, x, y, 200, 200);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    if (rear) {
      for (let i = 0; i < 5; i++) {
        const x = 47 + i * 360, y = 86;
        wash(x + 130, 194, 237, '#85a5bd68');
        rect('#10141b', x - 8, y - 8, 282, 221);
        const dusk = g.createLinearGradient(0, y, 0, y + 203);
        dusk.addColorStop(0, '#475c79'); dusk.addColorStop(0.72, '#bcb8ae'); dusk.addColorStop(1, '#dbab77');
        rect(dusk, x, y, 266, 203);
        for (let j = 0; j < 14; j++) {
          const ht = 16 + rand() * 64;
          const bx = x + j * 19, by = y + 203 - ht;
          rect(rand() < 0.5 ? '#515966' : '#434b5a', bx, by, 19.5, ht);
          rect('#515966', bx + 3, by - 6, 9, 6);
          for (let k = 5; k < ht - 4; k += 9) {
            for (let col = 0; col < 3; col++) if (rand() < 0.26) rect('#ffd38b94', bx + 3 + col * 5, by + k, 2.8, 4);
          }
        }
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 6; col++) {
            const px = x + col * 44.5, py = y + row * 51;
            rect(rgb(14, 28, 52, rand() * 0.21), px, py, 45, 51);
            rect('#141d29', px - 2, py - 2, col === 3 ? 6 : 3, 53);
          }
          rect('#111b26', x, y + row * 51 - 2, 266, 4);
        }
        rect('#646970', x - 14, y + 207, 294, 3);
        rect('#10151f', x - 14, y + 210, 294, 9);
      }
    } else {
      for (const x of [239, 795, 1350, 1820]) {
        wash(x, 138, 256, '#fff0c9dd');
        rect('#24252a', x - 65, 52, 130, 13);
        rect('#fff4d7', x - 59, 64, 118, 6);
      }
    }
    for (let x = 0; x <= w; x += rear ? 360 : 500) {
      rect('#090e1780', x - 13, 0, 37, h);
      rect('#161e29', x - 10, 0, 20, h);
      rect('#535961', x - 10, 0, 3, h);
      for (let y = 30; y < h; y += 94) rect('#77766e', x - 3, y, 4, 4);
    }
    const shade = g.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, '#070911cc'); shade.addColorStop(0.24, '#1018230a');
    shade.addColorStop(0.68, '#10182300'); shade.addColorStop(1, '#090c12cc');
    rect(shade, 0, 0, w, h);
    rect('#101116', 0, h - 15, w, 15);
    if (!low) speckle(g, w, h, rand, 11500, 0.12, 0.08, 2);
    return toTex(c);
  });
}

export function buildPadRoom(scene, low, opts = {}) {
  const grp = new THREE.Group();
  const batch = new Batch();
  const rand = rng(777);
  const FLOOR = -60, HX = 900, HZ = 1000, CEIL = 470;
  const WALL_H = CEIL - FLOOR;
  // floor: dark oak
  const ft = darkOakTex().clone(); ft.repeat.set(HX * 2 / 260, HZ * 2 / 260); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.needsUpdate = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), std(low, { map: ft, rough: 0.38, envI: 0.8 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; floor.receiveShadow = !low; grp.add(floor);
  // walls
  const mural = new THREE.Mesh(geo('plane'), std(low, { map: muralTex(low), rm: low ? null : muralRM(), rough: 1, metal: 1, envI: 1.4 }));
  mural.scale.set(HX * 2, WALL_H, 1); mural.position.set(0, FLOOR + WALL_H / 2, -HZ); grp.add(mural);
  const charcoal = std(low, { color: '#2b2c2f', rough: 0.9 });
  const back = new THREE.Mesh(geo('plane'), basic({ map: clubWall(true, low), color: '#c1c5ce' })); back.scale.set(HX * 2, WALL_H, 1); back.position.set(0, FLOOR + WALL_H / 2, HZ); back.rotation.y = Math.PI; grp.add(back);
  const goldM = std(low, { color: '#c2a066', rough: 0.35, metal: 0.8 });
  const wm = clubWall(false, low);
  const wb = low ? null : brickTex().bump.clone();
  if (wb) { wb.repeat.set(HZ * 2 / 200, WALL_H / 200); wb.needsUpdate = true; }
  const white = new THREE.Mesh(geo('plane'), std(low, { color: '#f0eee9', map: wm, bump: wb, bumpScale: 0.9, rough: 0.85 }));
  white.scale.set(HZ * 2, WALL_H, 1); white.position.set(-HX, FLOOR + WALL_H / 2, 0); white.rotation.y = Math.PI / 2; grp.add(white);
  for (const z of [-520, 380]) {
    const vb = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 16), std(low, { map: vBannerTex(), rough: 0.9, bump: weaveTex(), bumpScale: 0.4 }));
    { const p = vb.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 7 + z) * 0.01); vb.geometry.computeVertexNormals(); }
    vb.scale.set(110, 330, 300); vb.position.set(-HX + 3, FLOOR + 250, z); vb.rotation.y = Math.PI / 2; grp.add(vb);
    batch.put(geo('cyl8'), goldM, [-HX + 6, FLOOR + 418, z], [Math.PI / 2, 0, 0], [1.5, 124, 1.5]);
  }
  const right = new THREE.Mesh(geo('plane'), charcoal); right.scale.set(HZ * 2, WALL_H, 1); right.position.set(HX, FLOOR + WALL_H / 2, 0); right.rotation.y = -Math.PI / 2; grp.add(right);
  const mirrorM = std(low, { color: '#4a5058', rough: 0.04, metal: 1, envI: 1.0 });
  for (let z = -700; z <= 700; z += 200) batch.put(geo('box'), mirrorM, [HX - 3, FLOOR + 140, z], [0, 0, 0], [2, 220, 194]);
  batch.put(geo('box'), std(low, { color: '#151517', rough: 0.4, metal: 0.5 }), [HX - 4, FLOOR + 252, 0], [0, 0, 0], [4, 6, 1420]);
  // round timer above the mirrors
  const timer = new THREE.Mesh(geo('plane'), basic({ map: timerTex(), color: new THREE.Color(1.8, 1.8, 1.8) }));
  timer.scale.set(120, 45, 1); timer.position.set(HX - 3, FLOOR + 330, -100); timer.rotation.y = -Math.PI / 2; grp.add(timer);
  // ceiling: black, with LED strip lights in a grid
  const ceil = new THREE.Mesh(geo('plane'), std(low, { color: '#202124', rough: 0.95 }));
  ceil.scale.set(HX * 2, HZ * 2, 1); ceil.rotation.x = Math.PI / 2; ceil.position.y = CEIL; grp.add(ceil);
  const ledM = basic({ color: new THREE.Color(1.3, 1.27, 1.2) });
  const ledHousing = std(low, { color: '#202022', rough: 0.5, metal: 0.4 });
  // Crossmembers between the lights and the air ducts, in the same batch.
  if (!low) for (const z of [-820, -410, 0, 410, 820]) {
    batch.put(geo('box'), ledHousing, [0, CEIL - 12, z], [0, 0, 0], [HX * 2, 9, 5]);
    batch.put(geo('box'), ledHousing, [0, CEIL - 16, z], [0, 0, 0], [HX * 2, 2, 16]);
  }
  for (const x of [-560, -280, 0, 280, 560]) {
    batch.put(geo('box'), ledHousing, [x, CEIL - 3, 0], [0, 0, 0], [30, 6, HZ * 1.7]);
    batch.put(geo('box'), ledM, [x, CEIL - 6.2, 0], [0, 0, 0], [24, 0.5, HZ * 1.7 - 10]);
  }
  for (const z of [-700, 700]) {
    batch.put(geo('box'), ledHousing, [0, CEIL - 3, z], [0, 0, 0], [HX * 1.5, 6, 30]);
    batch.put(geo('box'), ledM, [0, CEIL - 6.2, z], [0, 0, 0], [HX * 1.5 - 10, 0.5, 24]);
  }
  const ductM = std(low, { color: '#9da2a9', rough: 0.35, metal: 0.9 });
  for (const x of [-420, 420]) {
    batch.put(geo('cyl'), ductM, [x, CEIL - 38, 0], [Math.PI / 2, 0, 0], [22, HZ * 2, 22]);
    for (let z = -HZ + 150; z < HZ; z += 260) {
      batch.put(geo('cyl'), ledHousing, [x, CEIL - 38, z], [Math.PI / 2, 0, 0], [23.2, 4, 23.2]);
      batch.put(geo('cyl8'), ledHousing, [x, CEIL - 8, z], [0, 0, 0], [0.6, 16, 0.6]);
    }
  }
  // the ring: tan ropes, black canvas with gold art, black cushions with a gold band
  buildRingInto(grp, batch, low, {
    floorY: FLOOR, skirt: 'pad', canvasTex: blackCanvasTex(), edgeColor: '#141416',
    postColor: '#1a1a1c', strapColor: '#1a1a1c',
    corners: [[-RING.half, -RING.half, '#151517'], [RING.half, RING.half, '#151517'], [RING.half, -RING.half, '#151517'], [-RING.half, RING.half, '#151517']],
    padStripe: '#c2a066', ropeCols: ['#ffffff', '#ffffff', '#ffffff', '#ffffff'], ropeTex: 'braid',
  });
  // heavy bags along the white wall, a glove rack, a bench, kettlebells
  const bagM = std(low, { color: '#151517', rough: 0.38, envI: 1.1 });
  const bandM = std(low, { color: '#c2a066', rough: 0.35, metal: 0.8 });
  const chainM = std(low, { color: '#9a9ea6', rough: 0.3, metal: 1 });
  const blobs = [];
  for (const z of [-760, -380, 0, 380, 760]) {
    const x = -HX + 150;
    const bag = new THREE.Mesh(geo('capsule'), bagM); bag.scale.set(36, 60, 36); bag.position.set(x, FLOOR + 130, z); bag.castShadow = !low; grp.add(bag);
    batch.put(geo('cyl'), bandM, [x, FLOOR + 170, z], [0, 0, 0], [18.3, 8, 18.3]);
    batch.put(geo('cyl'), bandM, [x, FLOOR + 90, z], [0, 0, 0], [18.3, 4, 18.3]);
    batch.put(geo('cyl8'), chainM, [x, (FLOOR + 190 + CEIL) / 2, z], [0, 0, 0], [0.8, CEIL - FLOOR - 190, 0.8]);
    blobs.push({ x, y: FLOOR, z, w: 60, d: 60 });
  }
  const rackM = std(low, { color: '#1b1b1d', rough: 0.45, metal: 0.6 });
  batch.put(geo('box'), rackM, [HX - 60, FLOOR + 60, 820], [0, 0, 0], [40, 120, 160]);
  const gloveCols = ['#b1122a', '#111111', '#f2f2f2', '#c2a066', '#1d3a8a', '#111111'];
  for (let i = 0; i < 6; i++) batch.put(geo('sphereLo'), std(low, { color: gloveCols[i], rough: 0.35 }), [HX - 60, FLOOR + 125 - (i % 2) * 45, 760 + Math.floor(i / 2) * 55], [0, 0, 0], [8, 10, 11]);
  batch.put(geo('box'), std(low, { color: '#151517', rough: 0.6 }), [500, FLOOR + 22, -820], [0, 0, 0], [180, 6, 40]);
  for (const x of [430, 570]) batch.put(geo('box'), rackM, [x, FLOOR + 10, -820], [0, 0, 0], [6, 20, 36]);
  for (let i = 0; i < 4; i++) batch.put(geo('sphereLo'), std(low, { color: '#1c1c1e', rough: 0.5, metal: 0.4 }), [-120 + i * 40, FLOOR + 11, -900], [0, 0, 0], [11, 11, 11]);
  // a row of bags on a beam behind the far ropes (what you see past the coach)
  const steelP = std(low, { color: '#1a1a1c', rough: 0.45, metal: 0.6 });
  const LP = {};
  const leatherP = (color, rough = 0.38) => LP[color + rough] || (LP[color + rough] = std(low, { color, rough, envI: 1.1 }));
  const live = [];
  bagRow(batch, low, { live, group: grp, activity: opts.activity, FLOOR, BY: FLOOR + 400, BZ: -620, top: CEIL, blobs, len: 1200, posts: [-560, 0, 560], steelM: steelP, chainM, bags: [
    { x: -470, r: 18, h: 120, top: 200, m: bagM, band: bandM },
    { x: -230, dir: -1, r: 17, h: 165, top: 210, m: leatherP('#1b1b1d') , band: bandM },
    { x: 230, teardrop: true, top: 205, m: leatherP('#8a6a48', 0.48) },
    { x: 470, dir: 1, r: 18, h: 120, top: 200, m: leatherP('#5c1a1f'), band: bandM },
  ] });
  // far wall: dumbbell rack, medicine-ball shelf, plyo boxes, round timer
  batch.put(geo('box'), rackM, [560, FLOOR + 40, -HZ + 45], [0, 0, 0], [300, 6, 50]);
  batch.put(geo('box'), rackM, [560, FLOOR + 70, -HZ + 30], [0, -0.0, 0], [300, 6, 30]);
  for (const x of [415, 705]) batch.put(geo('box'), rackM, [x, FLOOR + 36, -HZ + 40], [0, 0, 0], [6, 72, 56]);
  const iron = std(low, { color: '#1e1f22', rough: 0.4, metal: 0.7 });
  const chrome = std(low, { color: '#c9ccd1', rough: 0.2, metal: 1 });
  for (let i = 0; i < 6; i++) {
    const x = 435 + i * 50, sz = 6 + i * 1.2;
    for (const [y, z] of [[FLOOR + 43 + sz, -HZ + 45], [FLOOR + 73 + sz * 0.8, -HZ + 30]]) {
      for (const dx of [-11, 11]) batch.put(geo('cyl'), iron, [x + dx, y, z], [0, 0, Math.PI / 2], [sz, 7, sz]);
      batch.put(geo('cyl8'), chrome, [x, y, z], [0, 0, Math.PI / 2], [1.6, 16, 1.6]);
    }
  }
  batch.put(geo('box'), rackM, [-560, FLOOR + 62, -HZ + 30], [0, 0, 0], [240, 4, 40]);
  for (const x of [-670, -450]) batch.put(geo('box'), rackM, [x, FLOOR + 31, -HZ + 30], [0, 0, 0], [5, 62, 38]);
  ['#3b2a20', '#151517', '#7a1a1f', '#2a3550'].forEach((col, i) => batch.put(geo('sphereLo'), leatherP(col, 0.6), [-640 + i * 55, FLOOR + 77, -HZ + 30], [0, i, 0], [15, 15, 15], { cast: true }));
  ['#151517', '#151517'].forEach((col, i) => batch.put(geo('sphereLo'), leatherP(col, 0.6), [-610 + i * 70, FLOOR + 15, -HZ + 34], [0, i, 0], [15, 15, 15]));
  const plyoM = std(low, { color: '#2a2b2e', rough: 0.7 });
  batch.put(geo('box'), plyoM, [-250, FLOOR + 30, -HZ + 60], [0, 0.15, 0], [76, 60, 60], { cast: true });
  batch.put(geo('box'), plyoM, [-250, FLOOR + 75, -HZ + 60], [0, 0.05, 0], [60, 30, 50], { cast: true });
  const timer2 = new THREE.Mesh(geo('plane'), basic({ map: timerTex(), color: new THREE.Color(1.8, 1.8, 1.8) }));
  timer2.scale.set(130, 49, 1); timer2.position.set(0, FLOOR + 330, -HZ + 3.5); grp.add(timer2);
  batch.put(geo('box'), rackM, [0, FLOOR + 330, -HZ + 1.5], [0, 0, 0], [140, 58, 3]);
  if (!low) grp.add(blobsBuild(blobs, 0.5));
  batch.build(grp);
  scene.add(grp);
  scene.background = new THREE.Color('#101012');
  scene.fog = null;
  return {
    group: grp,
    probe: [0, 160, 0],
    tick: gymLife(grp, live, FLOOR),
    lights: {
      // The warm overhead light models the front of the boxer. Let the
      // cool window and opposite wall pick out the shoulder silhouettes.
      hemi: ['#e1edff', '#634d42', low ? 1.27 : 0.49],
      key: { type: 'spot', color: '#fff0de', intensity: low ? 5.15 : 5.45, pos: low ? [132, 408, 184] : [196, 422, 164], target: [0, 0, 40], angle: 0.95, penumbra: 0.7 },
      fill: { color: '#d6eaff', intensity: low ? 0.78 : 0.49 },
      points: [
        { pos: [-158, 276, -308], color: '#a4cbff', intensity: 3.15, distance: 755 },
        { pos: [250, 280, 362], color: '#ffddbd', intensity: 2.05, distance: 790 },
      ],
      envIntensity: 0.82,
      exposure: 1.0,
    },
    post: { bloom: 0, dof: 0, focus: 500, range: 900, vignette: 0.21, grain: 0.008, tint: [1.01, 1.0, 0.98], shadowTint: [0.97, 0.99, 1.03], sat: 1.02, contrast: 1.06 },
  };
}

// ---------- the Conditioning Camp: an old school sports hall ----------
// Pale maple court boards with painted lines, a green-grey dado under cream walls, tall daylight windows,
// wooden wall bars, a climbing rope, blue gym mats, medicine balls, plyo boxes and a red banner.
function mapleTex() {
  return cached('maple', () => {
    const W = 1024, H = 1024, rand = rng(61);
    const [c, g] = cvs(W, H);
    const rows = 16, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rand() * 400;
      while (x < W) {
        const len = 360 + rand() * 520, t = rand();
        g.fillStyle = rgb(206 + t * 22, 168 + t * 20, 118 + t * 16); g.fillRect(x, r * rh, len, rh);
        for (let k = 0; k < 18; k++) {
          const gy = r * rh + rand() * rh;
          g.strokeStyle = `rgba(${120 + rand() * 30},${80 + rand() * 20},40,${0.05 + rand() * 0.09})`; g.lineWidth = 0.5 + rand() * 1.2;
          g.beginPath(); g.moveTo(x, gy); g.bezierCurveTo(x + len * 0.3, gy + (rand() - 0.5) * 5, x + len * 0.7, gy + (rand() - 0.5) * 5, x + len, gy + (rand() - 0.5) * 3); g.stroke();
        }
        g.fillStyle = 'rgba(70,45,20,0.45)'; g.fillRect(x + len - 1.2, r * rh, 1.2, rh);
        x += len;
      }
      g.fillStyle = 'rgba(70,45,20,0.4)'; g.fillRect(0, r * rh + rh - 1, W, 1);
    }
    speckle(g, W, H, rand, 3000, 0.06, 0.03, 1);
    blotches(g, W, H, rand, 18, 'rgba(90,60,30,A)', 0.06, 40, 140);
    return toTex(c, { repeat: [1, 1] });
  });
}
// court lines: a painted overlay (transparent canvas) laid over the boards
function courtLinesTex() {
  return cached('courtLines', () => {
    const W = 2048, H = 1536;
    const [c, g] = cvs(W, H);
    g.clearRect(0, 0, W, H);
    const s = W / 1800; // canvas px per cm (the hall is 1800 x 1350)
    g.lineWidth = 5 * s;
    g.strokeStyle = 'rgba(176,24,30,0.92)'; g.strokeRect(150 * s, 125 * s, 1500 * s, 1100 * s);
    g.beginPath(); g.moveTo(900 * s, 125 * s); g.lineTo(900 * s, 1225 * s); g.stroke();
    g.beginPath(); g.arc(900 * s, 675 * s, 180 * s, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(240,236,226,0.85)';
    g.strokeRect(260 * s, 230 * s, 1280 * s, 890 * s);
    g.beginPath(); g.arc(150 * s, 675 * s, 420 * s, -1.2, 1.2); g.stroke();
    g.beginPath(); g.arc(1650 * s, 675 * s, 420 * s, Math.PI - 1.2, Math.PI + 1.2); g.stroke();
    return toTex(c);
  });
}
function campBannerTex() {
  return cached('campBanner', () => {
    const W = 2048, H = 256;
    const [c, g] = cvs(W, H);
    g.fillStyle = '#9d141b'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#f1e6cf'; g.fillRect(0, 18, W, 6); g.fillRect(0, H - 24, W, 6);
    g.font = `900 120px ${FONT_COND}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('SPEED  ·  REACTION  ·  COORDINATION', W / 2, H / 2 + 6);
    return toTex(c);
  });
}
function daylightTex() {
  return cached('daylight', () => {
    const W = 256, H = 512, rand = rng(17);
    const [c, g] = cvs(W, H);
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#dfeaf7'); gr.addColorStop(0.6, '#c9dcef'); gr.addColorStop(1, '#a9bfa0');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // a hint of trees outside, low down
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${60 + rand() * 40},${90 + rand() * 40},${60 + rand() * 30},0.35)`; g.beginPath(); g.arc(rand() * W, H * 0.8 + rand() * H * 0.2, 20 + rand() * 40, 0, 7); g.fill(); }
    g.fillStyle = '#e8e4da';
    for (let x = 1; x < 3; x++) g.fillRect(x * W / 3 - 4, 0, 8, H);
    for (let y = 1; y < 4; y++) g.fillRect(0, y * H / 4 - 4, W, 8);
    g.strokeStyle = '#e8e4da'; g.lineWidth = 18; g.strokeRect(0, 0, W, H);
    return toTex(c);
  });
}
export function buildSportsHall(scene, low) {
  const grp = new THREE.Group();
  const batch = new Batch();
  const FLOOR = 0, HX = 900, HZ = 675, CEIL = 720;
  const WALL_H = CEIL - FLOOR;
  const ft = mapleTex().clone(); ft.repeat.set(HX * 2 / 240, HZ * 2 / 240); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.needsUpdate = true;
  const floor = new THREE.Mesh(geo('plane'), std(low, { map: ft, rough: 0.32, envI: 0.9 }));
  floor.scale.set(HX * 2, HZ * 2, 1); floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; floor.receiveShadow = !low; grp.add(floor);
  const lines = new THREE.Mesh(geo('plane'), std(low, { map: courtLinesTex(), transparent: true, rough: 0.3, depthWrite: false }));
  lines.scale.set(HX * 2, HZ * 2, 1); lines.rotation.x = -Math.PI / 2; lines.position.y = FLOOR + 0.15; lines.receiveShadow = !low; grp.add(lines);
  // walls: green-grey dado, cream above, a red line between
  const cream = std(low, { color: '#ebe3d2', rough: 0.92 });
  const dado = std(low, { color: '#3d5149', rough: 0.7 });
  const redM = std(low, { color: '#9d141b', rough: 0.6 });
  const walls = [[0, -HZ, 0, HX * 2], [0, HZ, Math.PI, HX * 2], [-HX, 0, Math.PI / 2, HZ * 2], [HX, 0, -Math.PI / 2, HZ * 2]];
  for (const [x, z, ry, w] of walls) {
    const up = new THREE.Mesh(geo('plane'), cream); up.scale.set(w, WALL_H, 1); up.position.set(x, FLOOR + WALL_H / 2, z); up.rotation.y = ry; up.receiveShadow = !low; grp.add(up);
    const nx = Math.sin(ry), nz = Math.cos(ry);
    batch.put(geo('box'), dado, [x + nx * 1, FLOOR + 70, z + nz * 1], [0, ry, 0], [w, 140, 1.5]);
    batch.put(geo('box'), redM, [x + nx * 1.4, FLOOR + 142, z + nz * 1.4], [0, ry, 0], [w, 5, 1.5]);
  }
  // the banner over the wall bars
  const ban = new THREE.Mesh(geo('plane'), std(low, { map: campBannerTex(), rough: 0.85, bump: weaveTex(), bumpScale: 0.3 }));
  ban.scale.set(900, 112, 1); ban.position.set(0, FLOOR + 470, -HZ + 2); grp.add(ban);
  // wooden wall bars along the back wall (six sections)
  const ash = std(low, { color: '#c89b62', rough: 0.45 });
  for (let s = 0; s < 6; s++) {
    const x0 = -435 + s * 150;
    for (const dx of [0, 120]) batch.put(geo('box'), ash, [x0 + dx - 60, FLOOR + 135, -HZ + 9], [0, 0, 0], [7, 270, 10], { cast: true });
    for (let j = 0; j < 16; j++) batch.put(geo('cyl8'), ash, [x0, FLOOR + 14 + j * 16.5, -HZ + 9], [0, 0, Math.PI / 2], [1.7, 118, 1.7]);
  }
  // tall windows down the left wall, radiators under them
  const glass = basic({ map: daylightTex(), color: new THREE.Color(1.35, 1.35, 1.35) });
  const frameM = std(low, { color: '#e8e4da', rough: 0.6 });
  const radM = std(low, { color: '#d9d3c6', rough: 0.5, metal: 0.2 });
  for (const z of [-450, -150, 150, 450]) {
    const w = new THREE.Mesh(geo('plane'), glass); w.scale.set(190, 330, 1); w.position.set(-HX + 1.5, FLOOR + 380, z); w.rotation.y = Math.PI / 2; grp.add(w);
    batch.put(geo('box'), frameM, [-HX + 3, FLOOR + 212, z], [0, 0, 0], [6, 8, 200]);
    for (let k = 0; k < 14; k++) batch.put(geo('box'), radM, [-HX + 8, FLOOR + 75, z - 65 + k * 10], [0, 0, 0], [8, 60, 5]);
  }
  // ceiling: dark steel trusses and round lamp shades
  const ceil = new THREE.Mesh(geo('plane'), std(low, { color: '#d8d2c4', rough: 0.95 }));
  ceil.scale.set(HX * 2, HZ * 2, 1); ceil.rotation.x = Math.PI / 2; ceil.position.y = CEIL; grp.add(ceil);
  const steel = std(low, { color: '#2c3033', rough: 0.5, metal: 0.6 });
  const shade = std(low, { color: '#22302b', rough: 0.4, metal: 0.4, side: THREE.DoubleSide });
  const bulb = basic({ color: new THREE.Color(2.2, 2.1, 1.85) });
  for (const x of [-600, -200, 200, 600]) {
    batch.put(geo('box'), steel, [x, CEIL - 30, 0], [0, 0, 0], [14, 12, HZ * 2]);
    batch.put(geo('box'), steel, [x, CEIL - 70, 0], [0, 0, 0], [10, 8, HZ * 2]);
    for (let z = -HZ + 60; z < HZ; z += 120) batch.put(geo('box'), steel, [x, CEIL - 50, z], [0.6, 0, 0], [4, 46, 4]);
    for (const z of [-360, 0, 360]) {
      batch.put(geo('cyl8'), steel, [x, CEIL - 110, z], [0, 0, 0], [0.5, 80, 0.5]);
      batch.put(geo('dome'), shade, [x, CEIL - 168, z], [0, 0, 0], [34, 22, 34]);
      batch.put(geo('sphereLo'), bulb, [x, CEIL - 170, z], [0, 0, 0], [9, 7, 9]);
    }
  }
  // right wall: a climbing rope, a pull-up station, stacked blue mats, a medicine-ball rack, plyo boxes, a clock
  const rope = std(low, { color: '#b49867', rough: 0.9, bump: weaveTex(), bumpScale: 0.5 });
  batch.put(geo('cyl8'), rope, [HX - 160, (CEIL + FLOOR + 30) / 2, -330], [0, 0, 0], [2.4, CEIL - FLOOR - 30, 2.4], { cast: true });
  batch.put(geo('box'), steel, [HX - 160, CEIL - 6, -330], [0, 0, 0], [8, 10, 8]);
  for (const z of [80, 230]) batch.put(geo('box'), steel, [HX - 30, FLOOR + 232, z], [0, 0, 0], [60, 6, 6]);
  batch.put(geo('cyl'), std(low, { color: '#c3c7cc', rough: 0.25, metal: 1 }), [HX - 58, FLOOR + 232, 155], [Math.PI / 2, 0, 0], [1.8, 160, 1.8], { cast: true });
  const blueMat = std(low, { color: '#24479a', rough: 0.78 });
  for (let i = 0; i < 5; i++) batch.put(geo('box'), blueMat, [HX - 110, FLOOR + 5 + i * 10.2, 420 + (i % 2) * 4], [0, (i % 3) * 0.02, 0], [200, 10, 120], { cast: true });
  const rackM = std(low, { color: '#2a2d30', rough: 0.5, metal: 0.5 });
  batch.put(geo('box'), rackM, [HX - 40, FLOOR + 40, -560], [0, 0, 0], [50, 4, 170]);
  batch.put(geo('box'), rackM, [HX - 40, FLOOR + 80, -560], [0, 0, 0], [50, 4, 170]);
  const ballCols = ['#2b2523', '#7a1a1f', '#1d2b44', '#3b2a20', '#232323', '#5a4630'];
  ballCols.forEach((col, i) => batch.put(geo('sphereLo'), std(low, { color: col, rough: 0.7 }), [HX - 40, FLOOR + (i < 3 ? 54 : 94), -620 + (i % 3) * 58], [0, i, 0], [13, 13, 13], { cast: true }));
  const plyo = std(low, { color: '#6e4d2e', rough: 0.6 });
  batch.put(geo('box'), plyo, [HX - 260, FLOOR + 30, -590], [0, 0.2, 0], [76, 60, 60], { cast: true });
  batch.put(geo('box'), plyo, [HX - 360, FLOOR + 22.5, -600], [0, -0.1, 0], [76, 45, 60], { cast: true });
  const clock = new THREE.Mesh(geo('disc'), std(low, { map: clockTex(), rough: 0.5 }));
  clock.scale.set(30, 30, 1); clock.position.set(HX - 1.5, FLOOR + 330, 0); clock.rotation.y = -Math.PI / 2; grp.add(clock);
  // near wall: double doors and benches
  const benchM = std(low, { color: '#a77a48', rough: 0.55 });
  for (const x of [-520, 520]) {
    batch.put(geo('box'), benchM, [x, FLOOR + 42, HZ - 30], [0, 0, 0], [300, 5, 34]);
    for (const dx of [-130, 130]) batch.put(geo('box'), rackM, [x + dx, FLOOR + 20, HZ - 30], [0, 0, 0], [5, 40, 30]);
  }
  batch.put(geo('box'), std(low, { color: '#6f3a26', rough: 0.6 }), [0, FLOOR + 115, HZ - 1.5], [0, 0, 0], [180, 230, 2]);
  batch.build(grp);
  scene.add(grp);
  scene.background = new THREE.Color('#d8d2c4');
  scene.fog = null;
  return {
    group: grp,
    probe: [0, 170, 0],
    lights: {
      hemi: ['#eef3fa', '#7a6247', 0.55],
      key: { type: 'spot', color: '#fff7ea', intensity: 5.0, pos: [-160, 520, 260], target: [0, 0, 0], angle: 0.9, penumbra: 0.8 },
      fill: { color: '#e6efff', intensity: 0.75 },
      points: [
        { pos: [-700, 360, -150], color: '#dce8ff', intensity: 1.1, distance: 1100 },
        { pos: [-700, 360, 350], color: '#dce8ff', intensity: 0.9, distance: 1100 },
        { pos: [400, 520, -300], color: '#fff1dc', intensity: 0.7, distance: 1000 },
      ],
      envIntensity: 1.0,
      exposure: 1.02,
    },
    post: { bloom: 0, dof: 0, focus: 450, range: 900, vignette: 0.2, grain: 0.015, tint: [1.0, 1.0, 1.0], shadowTint: [0.98, 1.0, 1.02], sat: 1.04, contrast: 1.04 },
  };
}
