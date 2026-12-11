// Converts the MakeHuman (CC0) base mesh, skeleton weights and a chosen set of shape targets into
// assets/mh/human.b64.txt (the binary pack, base64 so every static host serves it as text), the file
// the app sculpts every character from.
// usage: node tools/mh/convert.mjs <makehuman checkout root>  (needs makehuman/data/3dobjs, rigs, targets)
// Units are converted to cm; x = the character's own left, y up, z forward (MakeHuman uses the same axes).
import fs from 'fs';
import path from 'path';

const ROOT = process.argv[2];
if (!ROOT) { console.error('usage: node tools/mh/convert.mjs <makehuman root>'); process.exit(1); }
const D = (p) => path.join(ROOT, 'makehuman/data', p);
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '../../assets/mh/human.b64.txt');

// ---------- base mesh ----------
const V = [], VT = [], F = [], FT = [];
let group = '';
const groupFaces = {};
for (const l of fs.readFileSync(D('3dobjs/base.obj'), 'utf8').split('\n')) {
  if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
  else if (l.startsWith('vt ')) VT.push(l.split(/\s+/).slice(1, 3).map(Number));
  else if (l.startsWith('g ')) group = l.slice(2).trim();
  else if (l.startsWith('f ')) {
    const c = l.split(/\s+/).slice(1).filter(Boolean).map((t) => t.split('/').map((x) => +x - 1));
    (groupFaces[group] ||= []).push(c);
  }
}
const body = groupFaces.body;
const NB = 13380; // body vertices are 0..13379
for (const f of body) for (const [v] of f) if (v >= NB) throw new Error('unexpected body vertex index');

// ---------- skeleton: joint cubes for the joints the app uses ----------
const sk = JSON.parse(fs.readFileSync(D('rigs/default.mhskel'), 'utf8'));
const WANT = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head', 'jaw',
  'clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', 'metacarpal1', 'metacarpal2', 'metacarpal4', 'finger3-1', 'finger5-1',
  'pelvis', 'upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', 'toe1-1', 'toe3-1', 'toe5-1', 'eye'];
const jointVerts = {};
for (const w of WANT) {
  for (const b of [w, w + '.L', w + '.R']) {
    const bone = sk.bones[b];
    if (!bone) continue;
    for (const end of ['head', 'tail']) jointVerts[b + ':' + end] = sk.joints[bone[end]];
  }
}
// eyeball helpers: centre and radius come from these
const eyeVerts = { l: [...new Set(groupFaces['helper-l-eye'].flat().map((c) => c[0]))], r: [...new Set(groupFaces['helper-r-eye'].flat().map((c) => c[0]))] };
// kept vertex space: body first, then every helper vertex we need
const keep = new Map();
for (let i = 0; i < NB; i++) keep.set(i, i);
const addKeep = (i) => { if (!keep.has(i)) keep.set(i, keep.size); return keep.get(i); };
const joints = {};
for (const k in jointVerts) joints[k] = jointVerts[k].map(addKeep);
const eyes = { l: eyeVerts.l.map(addKeep), r: eyeVerts.r.map(addKeep) };
const NK = keep.size;
const pos = new Float32Array(NK * 3);
for (const [src, dst] of keep) for (let k = 0; k < 3; k++) pos[dst * 3 + k] = V[src][k] * 10;

// ---------- faces + uvs (per corner) ----------
const quads = new Uint16Array(body.length * 4);
const uvs = new Uint16Array(body.length * 8);
body.forEach((f, i) => {
  if (f.length !== 4) throw new Error('body face is not a quad');
  f.forEach(([v, t], j) => {
    quads[i * 4 + j] = v;
    const uv = VT[t];
    uvs[i * 8 + j * 2] = Math.round(Math.min(1, Math.max(0, uv[0])) * 65535);
    uvs[i * 8 + j * 2 + 1] = Math.round(Math.min(1, Math.max(0, uv[1])) * 65535);
  });
});

// ---------- skin weights, folded onto the app's 19 bones ----------
const OURS = ['pelvis', 'spine', 'chest', 'neck', 'head', 'lClav', 'lUpper', 'lFore', 'lHand', 'rClav', 'rUpper', 'rFore', 'rHand', 'lThigh', 'lShin', 'lFoot', 'rThigh', 'rShin', 'rFoot'];
function ourBone(mh) {
  const side = mh.endsWith('.L') ? 'l' : mh.endsWith('.R') ? 'r' : '';
  const n = mh.replace(/\.[LR]$/, '');
  if (/^(root|spine05|pelvis)$/.test(n) || /genital|penis|testic/.test(n)) return side && n === 'pelvis' ? 'pelvis' : 'pelvis';
  if (/^(spine04|spine03)$/.test(n)) return 'spine';
  if (/^(spine02|spine01|breast)$/.test(n)) return 'chest';
  if (/^neck0/.test(n)) return 'neck';
  if (/^(clavicle|shoulder01)$/.test(n)) return side + 'Clav';
  if (/^upperarm/.test(n)) return side + 'Upper';
  if (/^lowerarm/.test(n)) return side + 'Fore';
  if (/^(wrist|metacarpal|finger|thumb)/.test(n)) return side + 'Hand';
  if (/^upperleg/.test(n)) return side + 'Thigh';
  if (/^lowerleg/.test(n)) return side + 'Shin';
  if (/^(foot|toe)/.test(n)) return side + 'Foot';
  return 'head'; // head, jaw, eyes, tongue and every face bone
}
const mhw = JSON.parse(fs.readFileSync(D('rigs/default_weights.mhw'), 'utf8')).weights;
const acc = Array.from({ length: NB }, () => new Float32Array(OURS.length));
for (const b in mhw) {
  const ob = OURS.indexOf(ourBone(b));
  if (ob < 0) throw new Error('unmapped bone ' + b);
  for (const [v, w] of mhw[b]) if (v < NB) acc[v][ob] += w;
}
const skinIdx = new Uint8Array(NB * 4), skinW = new Uint8Array(NB * 4);
for (let v = 0; v < NB; v++) {
  const order = [...acc[v].keys()].sort((a, b) => acc[v][b] - acc[v][a]).slice(0, 4);
  let sum = 0; for (const o of order) sum += acc[v][o];
  if (sum <= 0) { skinIdx[v * 4] = OURS.indexOf('chest'); skinW[v * 4] = 255; continue; }
  let left = 255;
  order.forEach((o, j) => { skinIdx[v * 4 + j] = o; const q = j === 3 ? left : Math.min(left, Math.round((acc[v][o] / sum) * 255)); skinW[v * 4 + j] = q; left -= q; });
}

// ---------- targets ----------
function readTarget(rel) {
  const out = new Map();
  for (const l of fs.readFileSync(D('targets/' + rel), 'utf8').split('\n')) {
    if (!l || l[0] === '#') continue;
    const [i, x, y, z] = l.trim().split(/\s+/).map(Number);
    if (keep.has(i)) out.set(keep.get(i), [x * 10, y * 10, z * 10]);
  }
  return out;
}
const T = [];
const add = (name, rels) => {
  const m = new Map();
  for (const r of rels) for (const [i, d] of readTarget(r)) { const o = m.get(i) || [0, 0, 0]; m.set(i, [o[0] + d[0], o[1] + d[1], o[2] + d[2]]); }
  if (m.size) T.push([name, m]);
};
const M = 'macrodetails/';
for (const r of ['african', 'asian', 'caucasian']) add('race-' + r, [M + r + '-male-young.target']);
for (const mu of ['min', 'average', 'max']) for (const we of ['min', 'average', 'max']) {
  if (mu === 'average' && we === 'average') continue;
  add(`u-${mu}muscle-${we}weight`, [M + `universal-male-young-${mu}muscle-${we}weight.target`]);
}
// no height targets: every body is fitted to the rig's bone lengths at runtime
add('proportions-ideal', [M + 'proportions/male-young-averagemuscle-averageweight-idealproportions.target']);
const list = (dir) => fs.readdirSync(D('targets/' + dir)).filter((f) => f.endsWith('.target')).map((f) => f.replace(/\.target$/, ''));
// lengths and vertical scales are skipped too: the runtime retarget to the rig decides them
const SKIP = /^(measure-.*-(length|height)-|(torso|neck|hip)-scale-vert|measure-(ankle|knee|wrist|underbust|lowerleg|upperleg|napetowaist|waisttohip|hips)|hip-trans|hip-waist|stomach-pregnant|stomach-navel|head-trans|neck-trans|torso-trans|mouth-trans|nose-trans-(in|out))/;
for (const dir of ['head', 'forehead', 'eyebrows', 'nose', 'mouth', 'chin', 'neck', 'torso', 'stomach', 'measure', 'hip', 'buttocks', 'pelvis', 'cheek', 'eyes', 'ears']) {
  const names = list(dir);
  const done = new Set();
  for (const n of names) {
    if (SKIP.test(n) || /^bulge/.test(n)) continue;
    const m = /^([lr])-(.*)$/.exec(n);
    if (m) { // fold left and right into one symmetric target
      const key = m[2];
      if (done.has(key)) continue;
      done.add(key);
      add(key, [`${dir}/l-${key}.target`, `${dir}/r-${key}.target`].filter((r) => fs.existsSync(D('targets/' + r))));
    } else add(n, [`${dir}/${n}.target`]);
  }
}

// ---------- write ----------
const blocks = [];
const header = { v: 1, nVerts: NK, nBody: NB, nQuads: body.length, bones: OURS, joints, eyes, blocks: {}, targets: [] };
const push = (name, arr) => { header.blocks[name] = { type: arr.constructor.name, length: arr.length }; blocks.push([name, arr]); };
push('pos', pos); push('quads', quads); push('uvs', uvs); push('skinIdx', skinIdx); push('skinW', skinW);
for (const [name, m] of T) {
  const idx = new Uint16Array(m.size), d = new Int16Array(m.size * 3);
  let mx = 0; for (const v of m.values()) mx = Math.max(mx, Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2]));
  const sc = mx / 32767 || 1;
  let i = 0;
  for (const [k, v] of [...m].sort((a, b) => a[0] - b[0])) { idx[i] = k; d[i * 3] = Math.round(v[0] / sc); d[i * 3 + 1] = Math.round(v[1] / sc); d[i * 3 + 2] = Math.round(v[2] / sc); i++; }
  header.targets.push({ name, n: m.size, scale: sc });
  push('ti:' + name, idx); push('td:' + name, d);
}
// layout: 'MHB1' u32 headerBytes, header JSON, then each block 4-byte aligned in order
let off = 0;
for (const [name, arr] of blocks) { off = (off + 3) & ~3; header.blocks[name].offset = off; off += arr.byteLength; }
const hj = Buffer.from(JSON.stringify(header));
const hlen = (hj.length + 3) & ~3;
const buf = Buffer.alloc(8 + hlen + off);
buf.write('MHB1', 0, 'ascii'); buf.writeUInt32LE(hlen, 4); hj.copy(buf, 8);
for (const [name, arr] of blocks) Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).copy(buf, 8 + hlen + header.blocks[name].offset);
fs.writeFileSync(OUT, buf.toString('base64'));
console.log(`wrote ${OUT}: ${(buf.length / 1e6).toFixed(2)} MB, ${NK} verts, ${body.length} quads, ${T.length} targets`);
