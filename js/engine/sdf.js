// Signed-distance modelling and a surface-nets mesher. Every body, face, glove, boot and piece of
// kit in CORNER is sculpted from simple shapes (round cones, ellipsoids, rounded boxes) blended
// together, then turned into a smooth triangle mesh at load time. No models, no scans, no photos.

export const smin = (a, b, k) => {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return (a < b ? a : b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

// ---------- small vector helpers (arrays) ----------
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  mirror: (a) => [-a[0], a[1], a[2]],
};

// rotation matrix (rows = local axes in world) from a y axis and a z hint
export function basis(y, zHint) {
  const Y = V.norm(y);
  let X = V.cross(Y, zHint);
  if (V.len(X) < 1e-5) X = V.cross(Y, [0, 0, 1]);
  if (V.len(X) < 1e-5) X = [1, 0, 0];
  X = V.norm(X);
  const Z = V.cross(X, Y);
  return [X, Y, Z];
}
const IDENT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export function rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, s], [0, -s, c]]; }
export function rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, -s], [0, 1, 0], [s, 0, c]]; }
export function rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [[c, s, 0], [-s, c, 0], [0, 0, 1]]; }
// compose: apply A's local axes inside B's frame
export function rmul(A, B) {
  return A.map((row) => [
    row[0] * B[0][0] + row[1] * B[1][0] + row[2] * B[2][0],
    row[0] * B[0][1] + row[1] * B[1][1] + row[2] * B[2][1],
    row[0] * B[0][2] + row[1] * B[1][2] + row[2] * B[2][2],
  ]);
}

// ---------- primitives ----------
// Every primitive: {kind, op:'add'|'sub'|'int', k: blend, tag, bone, ...params}. bound: {c, r}.
export function cone(a, b, ra, rb, o = {}) {
  const ab = V.sub(b, a);
  const l = V.len(ab);
  const c = V.lerp(a, b, 0.5);
  return { kind: 'cone', a, b, ra, rb, l, ...o, bound: { c, r: l / 2 + Math.max(ra, rb) } };
}
export function ell(c, r, R = IDENT, o = {}) {
  return { kind: 'ell', c, r, R, ...o, bound: { c, r: Math.max(r[0], r[1], r[2]) } };
}
export function sphere(c, r, o = {}) { return ell(c, [r, r, r], IDENT, o); }
// A smooth Gaussian swell (amp > 0) or dent (amp < 0) on whatever surface passes through it: sculpting
// with an inflate brush instead of adding another blob, so forms flow into each other without creases.
export function bump(c, r, amp, R = IDENT, o = {}) {
  return { kind: 'ell', c, r, R, ...o, op: 'bump', amp, bound: { c, r: 3 * Math.max(r[0], r[1], r[2]) } };
}
function bumpVal(p, x, y, z) {
  const dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
  const R = p.R;
  const ax = (dx * R[0][0] + dy * R[0][1] + dz * R[0][2]) / p.r[0];
  const ay = (dx * R[1][0] + dy * R[1][1] + dz * R[1][2]) / p.r[1];
  const az = (dx * R[2][0] + dy * R[2][1] + dz * R[2][2]) / p.r[2];
  const q = ax * ax + ay * ay + az * az;
  return q > 9 ? 0 : p.amp * Math.exp(-q);
}
export function rbox(c, h, rad, R = IDENT, o = {}) {
  return { kind: 'box', c, h, rad, R, ...o, bound: { c, r: Math.hypot(h[0], h[1], h[2]) + rad } };
}
export function mirrorPrim(p) {
  const m = { ...p };
  const mR = (R) => R.map((row) => [-row[0], row[1], row[2]]);
  if (p.kind === 'cone') { m.a = V.mirror(p.a); m.b = V.mirror(p.b); }
  else { m.c = V.mirror(p.c); m.R = mR(p.R); }
  m.bound = { c: V.mirror(p.bound.c), r: p.bound.r };
  if (p.bone && p.mirrorBone) m.bone = p.mirrorBone;
  return m;
}

// distance to one primitive (ignores op)
export function primDist(p, x, y, z) {
  if (p.kind === 'cone') {
    // round cone (iq), a -> b, radii ra, rb
    const ax = p.b[0] - p.a[0], ay = p.b[1] - p.a[1], az = p.b[2] - p.a[2];
    const px = x - p.a[0], py = y - p.a[1], pz = z - p.a[2];
    const l2 = p.l * p.l;
    const rr = p.ra - p.rb;
    const a2 = l2 - rr * rr;
    const il2 = 1 / l2;
    const yv = px * ax + py * ay + pz * az;
    const zv = yv - l2;
    const qx = px * l2 - ax * yv, qy = py * l2 - ay * yv, qz = pz * l2 - az * yv;
    const x2 = qx * qx + qy * qy + qz * qz;
    const y2 = yv * yv * l2;
    const z2 = zv * zv * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zv) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - p.rb;
    if (Math.sign(yv) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - p.ra;
    return (Math.sqrt(x2 * a2 * il2) + yv * rr) * il2 - p.ra;
  }
  const dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
  const R = p.R;
  const lx = dx * R[0][0] + dy * R[0][1] + dz * R[0][2];
  const ly = dx * R[1][0] + dy * R[1][1] + dz * R[1][2];
  const lz = dx * R[2][0] + dy * R[2][1] + dz * R[2][2];
  if (p.kind === 'ell') {
    const r = p.r;
    const ax = lx / r[0], ay = ly / r[1], az = lz / r[2];
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = ax / r[0], by = ay / r[1], bz = az / r[2];
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    if (k1 < 1e-9) return -Math.min(r[0], r[1], r[2]);
    return k0 * (k0 - 1) / k1;
  }
  // rounded box
  const qx = Math.abs(lx) - p.h[0], qy = Math.abs(ly) - p.h[1], qz = Math.abs(lz) - p.h[2];
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - p.rad;
}

// Build a field function from a primitive list (+ optional extra fn(x,y,z,d) -> d).
export function field(prims, extra) {
  const n = prims.length;
  const bc = new Float64Array(n * 4);
  prims.forEach((p, i) => { bc[i * 4] = p.bound.c[0]; bc[i * 4 + 1] = p.bound.c[1]; bc[i * 4 + 2] = p.bound.c[2]; bc[i * 4 + 3] = p.bound.r; });
  const f = (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < n; i++) {
      const p = prims[i];
      const k = p.k || 0;
      const bx = x - bc[i * 4], by = y - bc[i * 4 + 1], bz = z - bc[i * 4 + 2];
      const lb = Math.sqrt(bx * bx + by * by + bz * bz) - bc[i * 4 + 3];
      if (p.op === 'bump') {
        if (lb < 0) d -= bumpVal(p, x, y, z);
      } else if (p.op === 'sub') {
        if (lb >= k - d && d < 1e8) continue;
        d = smax(d, -primDist(p, x, y, z), k);
      } else if (p.op === 'int') {
        d = smax(d, primDist(p, x, y, z), k);
      } else {
        if (lb >= d + k) continue;
        d = smin(d, primDist(p, x, y, z), k);
      }
    }
    return extra ? extra(x, y, z, d) : d;
  };
  // evaluator restricted to the primitives that can matter inside a ball (c, R) around value dc
  f.local = (cx, cy, cz, R, dc) => {
    const ids = [];
    const M = R + 1.0;
    for (let i = 0; i < n; i++) {
      const p = prims[i];
      const k = p.k || 0;
      const bx = cx - bc[i * 4], by = cy - bc[i * 4 + 1], bz = cz - bc[i * 4 + 2];
      let lb = Math.sqrt(bx * bx + by * by + bz * bz) - bc[i * 4 + 3] - M;
      if (p.op === 'bump') { if (lb < 0) ids.push(i); continue; }
      if (lb < dc + M + k + 2) lb = primDist(p, cx, cy, cz) * 0.9 - M;
      if (p.op === 'sub') { if (lb >= k - dc + M) continue; }
      else if (p.op !== 'int') { if (lb >= dc + M + k) continue; }
      ids.push(i);
    }
    const m = ids.length;
    return (x, y, z) => {
      let d = 1e9;
      for (let q = 0; q < m; q++) {
        const p = prims[ids[q]];
        const k = p.k || 0;
        if (p.op === 'bump') d -= bumpVal(p, x, y, z);
        else if (p.op === 'sub') d = smax(d, -primDist(p, x, y, z), k);
        else if (p.op === 'int') d = smax(d, primDist(p, x, y, z), k);
        else d = smin(d, primDist(p, x, y, z), k);
      }
      return extra ? extra(x, y, z, d) : d;
    };
  };
  return f;
}

// ---------- surface nets ----------
// f: (x,y,z) -> signed distance (negative inside). Returns {pos: Float32Array, nrm, idx: Uint32Array}.
export function mesh(f, bmin, bmax, cell, opts = {}) {
  const nx = Math.ceil((bmax[0] - bmin[0]) / cell) + 1;
  const ny = Math.ceil((bmax[1] - bmin[1]) / cell) + 1;
  const nz = Math.ceil((bmax[2] - bmin[2]) / cell) + 1;
  const N = nx * ny * nz;
  const val = new Float32Array(N);
  const idx = (i, j, k) => i + nx * (j + ny * k);
  // coarse blocks: skip far-from-surface regions
  const B = 4;
  const half = (B * cell * Math.sqrt(3)) / 2;
  for (let bk = 0; bk < nz; bk += B) {
    for (let bj = 0; bj < ny; bj += B) {
      for (let bi = 0; bi < nx; bi += B) {
        const ie = Math.min(bi + B, nx - 1), je = Math.min(bj + B, ny - 1), ke = Math.min(bk + B, nz - 1);
        const cx = bmin[0] + (bi + ie) / 2 * cell, cy = bmin[1] + (bj + je) / 2 * cell, cz = bmin[2] + (bk + ke) / 2 * cell;
        const dc = f(cx, cy, cz);
        const far = Math.abs(dc) > half * 1.6 + cell + (opts.margin || 0);
        if (far || !f.local) {
          for (let k = bk; k <= ke; k++) for (let j = bj; j <= je; j++) {
            let id = bi + nx * (j + ny * k);
            for (let i = bi; i <= ie; i++, id++) val[id] = far ? dc : f(bmin[0] + i * cell, bmin[1] + j * cell, bmin[2] + k * cell);
          }
          continue;
        }
        const fl = f.local(cx, cy, cz, half, dc);
        for (let k = bk; k <= ke; k++) for (let j = bj; j <= je; j++) {
          let id = bi + nx * (j + ny * k);
          for (let i = bi; i <= ie; i++, id++) val[id] = fl(bmin[0] + i * cell, bmin[1] + j * cell, bmin[2] + k * cell);
        }
      }
    }
  }
  // vertices: one per cube with a sign change
  const cx1 = nx - 1, cy1 = ny - 1;
  const cubeIdx = (i, j, k) => i + cx1 * (j + cy1 * k);
  const vmap = new Int32Array(cx1 * cy1 * (nz - 1)).fill(-1);
  const pos = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  const sY = nx, sZ = nx * ny;
  const coff = corner.map(([a, b, c]) => a + b * sY + c * sZ);
  const EA = new Int8Array(edges.map((e) => e[0])), EB = new Int8Array(edges.map((e) => e[1]));
  const CX = new Float32Array(corner.map((c) => c[0])), CY = new Float32Array(corner.map((c) => c[1])), CZ = new Float32Array(corner.map((c) => c[2]));
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      let base = nx * (j + ny * k);
      for (let i = 0; i < nx - 1; i++, base++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const v = val[base + coff[c]];
          cv[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, cnt = 0;
        for (let e = 0; e < 12; e++) {
          const a = EA[e], b = EB[e];
          const va = cv[a], vb = cv[b];
          if ((va < 0) === (vb < 0)) continue;
          const t = va / (va - vb);
          sx += CX[a] + (CX[b] - CX[a]) * t;
          sy += CY[a] + (CY[b] - CY[a]) * t;
          sz += CZ[a] + (CZ[b] - CZ[a]) * t;
          cnt++;
        }
        vmap[cubeIdx(i, j, k)] = pos.length / 3;
        pos.push(bmin[0] + (i + sx / cnt) * cell, bmin[1] + (j + sy / cnt) * cell, bmin[2] + (k + sz / cnt) * cell);
      }
    }
  }
  // faces: one quad per grid edge with a sign change
  const tris = [];
  const P = pos;
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // pick the shorter diagonal
    const d1 = (P[a * 3] - P[c * 3]) ** 2 + (P[a * 3 + 1] - P[c * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[c * 3 + 2]) ** 2;
    const d2 = (P[b * 3] - P[d * 3]) ** 2 + (P[b * 3 + 1] - P[d * 3 + 1]) ** 2 + (P[b * 3 + 2] - P[d * 3 + 2]) ** 2;
    if (flip) { const t = b; b = d; d = t; }
    if (d1 <= d2) tris.push(a, b, c, a, c, d);
    else tris.push(a, b, d, b, c, d);
  };
  const cY = cx1, cZ = cx1 * cy1;
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      let id = 1 + nx * (j + ny * k);
      let cb = 1 + cx1 * (j + cy1 * k);
      for (let i = 1; i < nx - 1; i++, id++, cb++) {
        const in0 = val[id] < 0;
        if (in0 !== (val[id + 1] < 0)) quad(vmap[cb - cY - cZ], vmap[cb - cZ], vmap[cb], vmap[cb - cY], !in0);
        if (in0 !== (val[id + sY] < 0)) quad(vmap[cb - 1 - cZ], vmap[cb - 1], vmap[cb], vmap[cb - cZ], !in0);
        if (in0 !== (val[id + sZ] < 0)) quad(vmap[cb - 1 - cY], vmap[cb - cY], vmap[cb], vmap[cb - 1], !in0);
      }
    }
  }
  // project onto the true surface and take normals from the field gradient
  const nv = pos.length / 3;
  const out = new Float32Array(nv * 3);
  const nrm = new Float32Array(nv * 3);
  const e = cell * 0.35;
  const iters = opts.project ?? 1;
  for (let n = 0; n < nv; n++) {
    let x = pos[n * 3], y = pos[n * 3 + 1], z = pos[n * 3 + 2];
    let gx = 0, gy = 0, gz = 1;
    for (let it = 0; it <= iters; it++) {
      const d = f(x, y, z);
      gx = f(x + e, y, z) - d;
      gy = f(x, y + e, z) - d;
      gz = f(x, y, z + e) - d;
      const gl = Math.hypot(gx, gy, gz) || 1;
      gx /= gl; gy /= gl; gz /= gl;
      if (it === iters) break;
      const step = Math.max(-cell, Math.min(cell, d));
      x -= gx * step; y -= gy * step; z -= gz * step;
    }
    out[n * 3] = x; out[n * 3 + 1] = y; out[n * 3 + 2] = z;
    nrm[n * 3] = gx; nrm[n * 3 + 1] = gy; nrm[n * 3 + 2] = gz;
  }
  const res = { pos: out, nrm, idx: new Uint32Array(tris) };
  if (opts.keepGrid) res.grid = { val, bmin, cell, nx, ny, nz };
  return res;
}

// trilinear sampler over a kept grid (fast re-use of an expensive field for shells and kit)
export function sampler(grid, outside = 50) {
  const { val, bmin, cell, nx, ny, nz } = grid;
  const inv = 1 / cell;
  return (x, y, z) => {
    let fx = (x - bmin[0]) * inv, fy = (y - bmin[1]) * inv, fz = (z - bmin[2]) * inv;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) return outside;
    const i = fx | 0, j = fy | 0, k = fz | 0;
    fx -= i; fy -= j; fz -= k;
    const o = i + nx * (j + ny * k);
    const sx = 1, sy = nx, sz = nx * ny;
    const c00 = val[o] + (val[o + sx] - val[o]) * fx;
    const c10 = val[o + sy] + (val[o + sy + sx] - val[o + sy]) * fx;
    const c01 = val[o + sz] + (val[o + sz + sx] - val[o + sz]) * fx;
    const c11 = val[o + sz + sy] + (val[o + sz + sy + sx] - val[o + sz + sy]) * fx;
    const c0 = c00 + (c10 - c00) * fy, c1 = c01 + (c11 - c01) * fy;
    return c0 + (c1 - c0) * fz;
  };
}

// ---------- noise (for sculpt detail and vertex colours) ----------
function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
export function fbm3(x, y, z, oct = 3) {
  let a = 0.5, s = 0;
  for (let i = 0; i < oct; i++) { s += a * noise3(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; }
  return s;
}

// Split the triangles that touch a region of interest (1 to 2, 3 or 4, crack-free) and put the new
// vertices on the true surface. Gives fine detail (lids, lips, ears) without a finer grid everywhere.
export function refine(m, f, inRegion, opts = {}) {
  const P = Array.from(m.pos), Nn = Array.from(m.nrm), I = m.idx;
  const nv0 = P.length / 3;
  let want = opts.want;
  if (!want) { want = new Uint8Array(nv0); for (let v = 0; v < nv0; v++) want[v] = inRegion(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]) ? 1 : 0; }
  const mid = new Map();
  const key = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
  const split = (a, b) => want[a] || want[b];
  const midOf = (a, b) => {
    const k = key(a, b);
    let id = mid.get(k);
    if (id !== undefined) return id;
    id = P.length / 3;
    P.push((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2);
    let nx = Nn[a * 3] + Nn[b * 3], ny = Nn[a * 3 + 1] + Nn[b * 3 + 1], nz = Nn[a * 3 + 2] + Nn[b * 3 + 2];
    const l = Math.hypot(nx, ny, nz) || 1;
    Nn.push(nx / l, ny / l, nz / l);
    mid.set(k, id);
    return id;
  };
  const T = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const sab = split(a, b), sbc = split(b, c), sca = split(c, a);
    const n = sab + sbc + sca;
    if (!n) { T.push(a, b, c); continue; }
    if (n === 3) {
      const ab = midOf(a, b), bc = midOf(b, c), ca = midOf(c, a);
      T.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      continue;
    }
    // rotate so the pattern starts at a known edge
    let v = [a, b, c], s = [sab, sbc, sca];
    while (!(n === 1 ? s[0] : !s[2])) { v = [v[1], v[2], v[0]]; s = [s[1], s[2], s[0]]; }
    const [x, y, z] = v;
    if (n === 1) { const m1 = midOf(x, y); T.push(x, m1, z, m1, y, z); }
    else { const m1 = midOf(x, y), m2 = midOf(y, z); T.push(x, m1, z, m1, y, m2, m1, m2, z); }
  }
  // project the new vertices; one local evaluator per 1 cm bucket keeps this cheap
  const e = opts.eps || 0.02, iters = opts.iters ?? 1;
  const BS = 1.0;
  const buckets = new Map();
  for (let n = nv0; n < P.length / 3; n++) {
    const k = Math.floor(P[n * 3] / BS) + 512 + 1024 * (Math.floor(P[n * 3 + 1] / BS) + 512 + 1024 * (Math.floor(P[n * 3 + 2] / BS) + 512));
    let b = buckets.get(k);
    if (!b) { b = []; buckets.set(k, b); }
    b.push(n);
  }
  for (const list of buckets.values()) {
    const n0 = list[0];
    const cx = (Math.floor(P[n0 * 3] / BS) + 0.5) * BS, cy = (Math.floor(P[n0 * 3 + 1] / BS) + 0.5) * BS, cz = (Math.floor(P[n0 * 3 + 2] / BS) + 0.5) * BS;
    const fl = f.local ? f.local(cx, cy, cz, BS * 0.87 + 0.4, f(cx, cy, cz)) : f;
    for (const n of list) projectOne(n, fl);
  }
  function projectOne(n, fl) {
    let x = P[n * 3], y = P[n * 3 + 1], z = P[n * 3 + 2];
    let gx = Nn[n * 3], gy = Nn[n * 3 + 1], gz = Nn[n * 3 + 2];
    for (let it = 0; it <= iters; it++) {
      const d = fl(x, y, z);
      gx = fl(x + e, y, z) - d;
      gy = fl(x, y + e, z) - d;
      gz = fl(x, y, z + e) - d;
      const gl = Math.hypot(gx, gy, gz) || 1;
      gx /= gl; gy /= gl; gz /= gl;
      if (it === iters) break;
      const st = Math.max(-0.3, Math.min(0.3, d));
      x -= gx * st; y -= gy * st; z -= gz * st;
    }
    P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z;
    Nn[n * 3] = gx; Nn[n * 3 + 1] = gy; Nn[n * 3 + 2] = gz;
  }
  return { ...m, pos: new Float32Array(P), nrm: new Float32Array(Nn), idx: new Uint32Array(T) };
}
