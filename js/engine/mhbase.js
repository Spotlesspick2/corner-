// The human base mesh (MakeHuman, CC0) and its shape targets, loaded from assets/mh/human.b64.txt.
// Every character is this one average body, morphed by targets into an original person.
// bump when assets/mh/human.b64.txt is regenerated (tools/mh/convert.mjs): it is part of the model cache key
export const MH_ASSET = 3;
let BASE = null;
let baseP = null;

export function parseBase(buf) {
  const ab = buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const magic = String.fromCharCode(...new Uint8Array(ab, 0, 4));
  if (magic !== 'MHB1') throw new Error('bad human base mesh file');
  const hlen = new DataView(ab).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, hlen)).replace(/\0+$/, '').trim());
  const T = { Float32Array, Uint16Array, Int16Array, Uint8Array, Uint32Array };
  const blk = (name) => { const b = header.blocks[name]; return new T[b.type](ab, 8 + hlen + b.offset, b.length); };
  const targets = {};
  for (const t of header.targets) targets[t.name] = { n: t.n, scale: t.scale, idx: blk('ti:' + t.name), d: blk('td:' + t.name) };
  BASE = {
    nVerts: header.nVerts, nBody: header.nBody, nQuads: header.nQuads, bones: header.bones,
    joints: header.joints, eyes: header.eyes,
    pos: blk('pos'), quads: blk('quads'), uvs: blk('uvs'), skinIdx: blk('skinIdx'), skinW: blk('skinW'), targets,
  };
  return BASE;
}

function fromBase64(txt) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(txt.trim());
  const bin = atob(txt.trim());
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

export function baseReady() { return !!BASE; }
export function getBase() {
  if (!BASE) throw new Error('human base mesh not loaded');
  return BASE;
}

// browser / worker: fetch once
export function loadBase() {
  if (BASE) return Promise.resolve(BASE);
  if (!baseP) {
    // base64 text, so any static host (and the artifact viewer) serves it; decoded once per thread
    const url = new URL('../../assets/mh/human.b64.txt', import.meta.url);
    baseP = (async () => {
      if (url.protocol === 'file:') {
        const fs = await import('fs');
        return parseBase(new Uint8Array(Buffer.from(fs.readFileSync(url, 'utf8'), 'base64')));
      }
      const r = await fetch(url);
      if (!r.ok) throw new Error('could not load the human base mesh');
      return parseBase(fromBase64(await r.text()));
    })();
    baseP.catch(() => { baseP = null; });
  }
  return baseP;
}

// base positions plus weighted targets: weights = { targetName: amount }
export function morph(weights) {
  const B = getBase();
  const out = new Float32Array(B.pos);
  for (const name in weights) {
    const w = weights[name];
    const t = B.targets[name];
    if (!w || !t) continue;
    const s = w * t.scale;
    const { idx, d } = t;
    for (let i = 0; i < t.n; i++) {
      const o = idx[i] * 3;
      out[o] += d[i * 3] * s; out[o + 1] += d[i * 3 + 1] * s; out[o + 2] += d[i * 3 + 2] * s;
    }
  }
  return out;
}

// centre of a MakeHuman joint ('upperarm01.L:head') in morphed positions
export function jointAt(pos, key) {
  const ids = getBase().joints[key];
  if (!ids) throw new Error('no joint ' + key);
  let x = 0, y = 0, z = 0;
  for (const i of ids) { x += pos[i * 3]; y += pos[i * 3 + 1]; z += pos[i * 3 + 2]; }
  return [x / ids.length, y / ids.length, z / ids.length];
}

// MakeHuman's macro sliders for a young adult man: race mix, muscle and weight (0..1, 0.5 = average),
// race, muscle, weight and proportions (0..1) become target weights the way MakeHuman blends them.
export function macroWeights({ african = 1 / 3, asian = 1 / 3, caucasian = 1 / 3, muscle = 0.5, weight = 0.5, proportions = 0.5 } = {}) {
  const w = {};
  const sum = african + asian + caucasian || 1;
  w['race-african'] = african / sum; w['race-asian'] = asian / sum; w['race-caucasian'] = caucasian / sum;
  const tri = (v) => (v < 0.5 ? { min: 1 - v / 0.5, average: v / 0.5, max: 0 } : { min: 0, average: 1 - (v - 0.5) / 0.5, max: (v - 0.5) / 0.5 });
  const mu = tri(muscle), we = tri(weight);
  for (const a of ['min', 'average', 'max']) for (const b of ['min', 'average', 'max']) {
    if (a === 'average' && b === 'average') continue;
    const k = mu[a] * we[b];
    if (k) w[`u-${a}muscle-${b}weight`] = k;
  }
  if (proportions) w['proportions-ideal'] = proportions;
  return w;
}
