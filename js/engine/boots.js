// Boxing boots for the MakeHuman bodies: a real boot, not a sock painted on the foot.
// The shape is lofted from the body's own lower leg: every centimetre up the leg, the convex outline of the
// skin there (toes, arch and ankle bones all smoothed away, like a boot last does), grown a little, with a
// flat rubber sole that sticks out a few millimetres, a roomier toe box and a padded collar at the top.
// Then painted like a boxing boot: rubber sole and welt stitching, toe cap and heel counter, eyestays with
// eyelets and laces down a tongue, a collar band in the trim colour. No brands, no logos.
import { mesh } from './sdf.js';

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = clamp01(0.5 + 0.5 * (b - a) / k); return b + (a - b) * h - k * h * (1 - h); };
const smax = (a, b, k) => -smin(-a, -b, k);

// convex hull of 2D points (monotone chain), counter-clockwise
function hull(pts) {
  if (pts.length < 3) return pts.slice();
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  lo.pop(); hi.pop();
  return lo.concat(hi);
}
// signed distance from (x, z) to a convex polygon (negative inside)
function polyDist(H, x, z) {
  let dmin = Infinity, inside = true;
  for (let i = 0, n = H.length; i < n; i++) {
    const a = H[i], b = H[(i + 1) % n];
    const ex = b[0] - a[0], ez = b[1] - a[1];
    const px = x - a[0], pz = z - a[1];
    if (ex * pz - ez * px < 0) inside = false;
    const t = clamp01((px * ex + pz * ez) / (ex * ex + ez * ez || 1));
    const dx = px - ex * t, dz = pz - ez * t;
    const d = dx * dx + dz * dz;
    if (d < dmin) dmin = d;
  }
  const d = Math.sqrt(dmin);
  return inside ? -d : d;
}

// o: { pos, Wt (19 per vertex), nV, legW(v) 0..1, TJ, yTop, base, trim, cell }
export function buildBoots(o) {
  const { pos, Wt, nV, legW, TJ, yTop } = o;
  const cell = o.cell || 0.62;
  const STEP = 1.0;
  const sides = {};
  for (const s of ['l', 'r']) {
    const an = TJ[s + 'Ank'], toe = TJ[s + 'Toe'];
    const ff = [toe[0] - an[0], toe[2] - an[2]];
    const fl = Math.hypot(ff[0], ff[1]) || 1;
    ff[0] /= fl; ff[1] /= fl;
    const pts = [], ids = [];
    for (let v = 0; v < nV; v++) {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      if ((s === 'l') !== (x >= 0) || y > yTop + 5 || legW(v) < 0.5) continue;
      pts.push([x, y, z]); ids.push(v);
    }
    let yMin = Infinity, uMin = Infinity, uMax = -Infinity;
    for (const p of pts) {
      yMin = Math.min(yMin, p[1]);
      const u = (p[0] - an[0]) * ff[0] + (p[2] - an[2]) * ff[1];
      if (p[1] < 8) { uMin = Math.min(uMin, u); uMax = Math.max(uMax, u); }
    }
    // slices up the leg; below 3 cm the whole footprint (a flat sole as big as the foot)
    const n = Math.ceil((yTop + 4) / STEP) + 1;
    const slices = [];
    const foot = hull(pts.filter((p) => p[1] < 4.5).map((p) => [p[0], p[2]]));
    // the true cross-section of the skin at each height: where the leg's triangle edges cross that height
    const mine = new Uint8Array(nV);
    for (const v of ids) mine[v] = 1;
    const edges = [];
    for (let t = 0; t < o.idx.length; t += 3) {
      const a = o.idx[t], b = o.idx[t + 1], c = o.idx[t + 2];
      if (!(mine[a] || mine[b] || mine[c])) continue;
      edges.push(a, b, b, c, c, a);
    }
    for (let i = 0; i < n; i++) {
      const yc = i * STEP;
      if (yc < 3) { slices.push(foot); continue; }
      const sl = [];
      for (let e = 0; e < edges.length; e += 2) {
        const a = edges[e], b = edges[e + 1];
        const ya = pos[a * 3 + 1], yb = pos[b * 3 + 1];
        if ((ya < yc) === (yb < yc)) continue;
        const t = (yc - ya) / (yb - ya);
        sl.push([pos[a * 3] + (pos[b * 3] - pos[a * 3]) * t, pos[a * 3 + 2] + (pos[b * 3 + 2] - pos[a * 3 + 2]) * t]);
      }
      slices.push(sl.length >= 3 ? hull(sl) : slices[i - 1]);
    }
    // each slice's distance field rasterised once over its own outline (bilinear look-ups after that)
    const R = 0.4;
    const ras = [];
    for (let i = 0; i < slices.length; i++) {
      const H = slices[i];
      if (i > 0 && H === slices[i - 1]) { ras.push(ras[i - 1]); continue; }
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const p of H) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      x0 -= 4; z0 -= 4; x1 += 4; z1 += 4;
      const gx = Math.ceil((x1 - x0) / R) + 1, gz = Math.ceil((z1 - z0) / R) + 1;
      const a = new Float32Array(gx * gz);
      for (let k = 0; k < gz; k++) for (let j = 0; j < gx; j++) a[j + gx * k] = polyDist(H, x0 + j * R, z0 + k * R);
      ras.push({ a, x0, z0, gx, gz, H });
    }
    // the toes' footprint: where the toe cap goes
    let wa = Infinity, wb = -Infinity;
    for (const p of pts) {
      if (p[1] > 5) continue;
      const lx = p[0] - an[0], lz = p[2] - an[2];
      const u = lx * ff[0] + lz * ff[1];
      if (u < uMax - 8 || u > uMax - 2) continue;
      const w = lx * ff[1] - lz * ff[0];
      wa = Math.min(wa, w); wb = Math.max(wb, w);
    }
    if (!isFinite(wa)) { wa = -4; wb = 4; }
    const toeCap = { u: uMax - 4.6, y: yMin + 1.6, w: (wa + wb) / 2, ru: 5.6, ry: 4.3, rw: (wb - wa) / 2 + 0.55 };
    sides[s] = { an, ff, slices, yMin, uMin, uMax, n, ids, pts, ras, R, toe: toeCap };
  }
  const look = (S, g, x, z) => {
    const fx = (x - g.x0) / S.R, fz = (z - g.z0) / S.R;
    if (fx < 0 || fz < 0 || fx >= g.gx - 1 || fz >= g.gz - 1) return polyDist(g.H, x, z);
    const a = g.a, j = Math.floor(fx), k = Math.floor(fz), tx = fx - j, tz = fz - k, o0 = j + g.gx * k;
    const a0 = a[o0] + (a[o0 + 1] - a[o0]) * tx, a1 = a[o0 + g.gx] + (a[o0 + g.gx + 1] - a[o0 + g.gx]) * tx;
    return a0 + (a1 - a0) * tz;
  };
  const sliceD = (S, x, y, z) => {
    const fi = Math.max(0, Math.min(S.n - 1.001, y / STEP));
    const i = Math.floor(fi), t = fi - i;
    const a = look(S, S.ras[i], x, z), b = look(S, S.ras[Math.min(S.n - 1, i + 1)], x, z);
    return a + (b - a) * t;
  };
  const yBot = Math.min(sides.l.yMin, sides.r.yMin) - 0.35;
  const SOLE = 1.25; // rubber sole height
  const field = (x, y, z) => {
    const S = x >= 0 ? sides.l : sides.r;
    // a vertically smoothed loft (no terraces between slices)
    const u = (x - S.an[0]) * S.ff[0] + (z - S.an[2]) * S.ff[1];
    let d = (sliceD(S, x, y - 0.8, z) + 2 * sliceD(S, x, y, z) + sliceD(S, x, y + 0.8, z)) / 4;
    // leather over a sock: 0.75 cm; the toe box has room in front of the toes; the shaft stands off the ankle
    let m = 0.75 + 0.55 * sstep(S.uMax - 7, S.uMax - 1, u) * (1 - sstep(4, 8, y)) + 0.35 * sstep(5, 9, y) * (1 - sstep(14, 20, y));
    // padded collar
    m += 0.55 * Math.exp(-(((y - (yTop - 1.4)) / 1.3) ** 2));
    // the sole sticks out a few millimetres all round
    if (y < yBot + SOLE + 0.2) m += 0.32 * (1 - sstep(yBot + SOLE - 0.1, yBot + SOLE + 0.2, y));
    d -= m;
    // the toe box: a rounded cap over the toes (bare toes are flat; a boot's toe box is not)
    {
      const w = (x - S.an[0]) * S.ff[1] - (z - S.an[2]) * S.ff[0];
      const T = S.toe;
      const k0 = Math.hypot((u - T.u) / T.ru, (y - T.y) / T.ry, (w - T.w) / T.rw);
      d = smin(d, (k0 - 1) * Math.min(T.ru, T.ry, T.rw), 1.6);
    }
    d = smax(d, yBot - y, 0.25);                                  // flat bottom
    d = smax(d, y - yTop - Math.max(0, u - 2) * 0.06, 0.7);       // collar top, a touch higher at the front
    return d;
  };
  const xs = [], zs = [];
  for (const s of ['l', 'r']) for (const p of sides[s].pts) { if (p[1] < yTop + 2) { xs.push(p[0]); zs.push(p[2]); } }
  const lo = [Math.min(...xs) - 3, yBot - 1, Math.min(...zs) - 3], hi = [Math.max(...xs) + 3, yTop + 2, Math.max(...zs) + 3];
  const m = mesh(field, lo, hi, cell, { project: 2 });
  const N = m.pos.length / 3;

  // skin weights: from the nearest skin of the same leg (inverse-distance blend of the closest few)
  const W = new Float32Array(N * 19);
  const G = 3, grid = new Map();
  const key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
  for (const s of ['l', 'r']) for (const v of sides[s].ids) {
    const k = key(Math.floor(pos[v * 3] / G), Math.floor(pos[v * 3 + 1] / G), Math.floor(pos[v * 3 + 2] / G));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(v);
  }
  for (let q = 0; q < N; q++) {
    const x = m.pos[q * 3], y = m.pos[q * 3 + 1], z = m.pos[q * 3 + 2];
    const gi = Math.floor(x / G), gj = Math.floor(y / G), gk = Math.floor(z / G);
    // the six closest, kept in a small sorted buffer
    const bd = [1e9, 1e9, 1e9, 1e9, 1e9, 1e9], bv = [-1, -1, -1, -1, -1, -1];
    for (let r = 1; r <= 3 && bv[3] < 0; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
        if (r > 1 && Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) < r) continue; // inner shell already seen
        const L = grid.get(key(gi + a, gj + b, gk + c));
        if (!L) continue;
        for (const v of L) {
          if ((x >= 0) !== (pos[v * 3] >= 0)) continue;
          const d = (pos[v * 3] - x) ** 2 + (pos[v * 3 + 1] - y) ** 2 + (pos[v * 3 + 2] - z) ** 2;
          if (d >= bd[5]) continue;
          let i = 5;
          while (i > 0 && bd[i - 1] > d) { bd[i] = bd[i - 1]; bv[i] = bv[i - 1]; i--; }
          bd[i] = d; bv[i] = v;
        }
      }
    }
    let tw = 0;
    for (let i = 0; i < 6; i++) {
      const v = bv[i];
      if (v < 0) continue;
      const w = 1 / (bd[i] + 0.25);
      tw += w;
      for (let b = 0; b < 19; b++) W[q * 19 + b] += Wt[v * 19 + b] * w;
    }
    if (tw > 0) for (let b = 0; b < 19; b++) W[q * 19 + b] /= tw;
  }

  // The ankle height and toe slope in the fitted human vary by build.
  // Measure the sole once while painting, in the same units as the rig.
  const contact = {};
  for (const side of ['l', 'r']) {
    const an = sides[side].an, toe = TJ[side + 'Toe'];
    contact[side] = {
      height: an[1] - yBot,
      slope: Math.atan2(an[1] - toe[1], Math.hypot(toe[0] - an[0], toe[2] - an[2])),
      front: 0,
    };
  }
  // paint
  const base = o.base, trim = o.trim;
  const lumC = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const light = lumC(base) > 0.35;
  const scl = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const lin1 = (h) => { const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return [0, 2, 4].map((i) => s2l(parseInt(h.slice(i, i + 2), 16) / 255)); };
  const sole = light ? lin1('3b3936') : lin1('dcd9d2');
  // Broad leather panels read at phone size. Bake the contrast into
  // the existing colours, including the lace shadows and welt.
  const panel = light ? scl(base, 0.53) : mix(base, trim, 0.13);
  const binding = light ? lin1('293344') : lin1('17191d');
  const tongue = light ? lin1('424e60') : lin1('252a31');
  const lace = lin1('ecebe5');
  const eyelet = lin1('101318');
  const stitch = light ? scl(base, 0.9) : mix(base, trim, 0.45);
  const eyestay = mix(binding, trim, 0.3);
  const highTop = yTop > 16;
  const yS = yBot + SOLE;
  const laceTop = yTop - (highTop ? 3.8 : 1.6);
  const col = new Float32Array(N * 3);
  for (let q = 0; q < N; q++) {
    const x = m.pos[q * 3], y = m.pos[q * 3 + 1], z = m.pos[q * 3 + 2];
    const nx = m.nrm[q * 3], ny = m.nrm[q * 3 + 1], nz = m.nrm[q * 3 + 2];
    const S = x >= 0 ? sides.l : sides.r;
    const lx = x - S.an[0], lz = z - S.an[2];
    const u = lx * S.ff[0] + lz * S.ff[1];                      // along the foot, from the ankle
    const soleFit = contact[x >= 0 ? 'l' : 'r'];
    if (y < yBot + 0.035 && u > soleFit.front) soleFit.front = u;
    const w = (lx * S.ff[1] - lz * S.ff[0]) * (x >= 0 ? 1 : -1); // across, + = outside of the foot
    const front = (nx * S.ff[0] + nz * S.ff[1]) / (Math.hypot(nx, nz) || 1);
    let c = scl(base, 1 + (Math.sin(x * 1.7 + z * 2.3) * Math.sin(y * 2.1 - x) * 0.02));
    const h = y - yS;
    // Shape the toe and heel relative to the fitted sole. Coaches'
    // trainers and the taller boxing boots have different bind heights.
    const toeEdge = S.uMax - 5.5 - 0.8 * h;
    const heelEdge = S.uMin + 7 - 0.48 * h;
    if (u > toeEdge && h < 5.5) c = mix(c, panel, sstep(0, 0.8, u - toeEdge));
    if (u < heelEdge && h < 8) c = mix(binding, panel, sstep(1, 6, h));
    if (highTop && h > 0) {
      // The rear reinforcement tapers into the ankle and wraps around
      // the sides. A single bound seam follows the edge of the panel.
      const edge = 6 - Math.min(h, 10) * 0.82 - Math.max(0, h - 10) * 0.22;
      const fade = 1 - sstep(13, 19, h);
      if (u < edge) c = mix(c, panel, fade * 0.85);
      const seam = 1 - sstep(0.5, 1.15, Math.abs(u - edge));
      c = mix(c, binding, seam * fade);
      if (u < -3 && Math.abs(w) < 1.15) c = eyestay;
    }
    // The lace path climbs the instep onto the tongue. A periodic
    // triangle wave connects alternating eyelets on the two sides.
    if (front > 0.35 && h > 2.6 && y < laceTop && u > 0 && u < S.uMax - 6.2) {
      const aw = Math.abs(w);
      const row = (y - Math.max(0, u - 4) * 0.75 - laceTop) / 2.35;
      const wave = Math.abs(row - 2 * Math.round(row / 2));
      if (aw < 2.05) {
        const across = 1 - sstep(0.05, 0.28, Math.abs(wave - (w + 2) * 0.25));
        c = mix(tongue, lace, across);
      } else if (aw < 2.85) {
        c = Math.abs(row - Math.round(row)) < 0.21 ? eyelet : eyestay;
      } else if (aw < 3.3) c = stitch;
    }
    // Wrap the cuff in the boxer's trim between two dark edges.
    const cuff = yTop - y;
    if (highTop && cuff < 4) {
      const band = sstep(0.4, 1.1, cuff) * (1 - sstep(2.6, 3.25, cuff));
      c = mix(binding, trim, band);
    } else if (!highTop) c = mix(c, trim, sstep(yTop - 1.65, yTop - 0.95, y));
    // sole, its top edge and the welt stitching just above it
    if (y < yS) {
      c = sole;
      if (y > yS - 0.25) c = scl(sole, 0.75);
      if (ny < -0.5) c = scl(sole, 0.8);                        // tread
    } else if (y < yS + 0.45 && Math.abs(y - yS - 0.22) < 0.12) c = stitch;
    // a little grime and wear toward the ground
    c = scl(c, 0.86 + 0.14 * sstep(yBot, yBot + 5, y));
    col[q * 3] = c[0]; col[q * 3 + 1] = c[1]; col[q * 3 + 2] = c[2];
  }
  return { pos: m.pos, nrm: m.nrm, idx: m.idx, col, Wt: W, n: N, contact };
}
