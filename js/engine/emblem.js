// CORNER's own mark and wordmark, as 2D signed distances (negative inside), so they can be painted
// onto kit at any size with clean edges. Original design: three blades (a centre leaf and two
// out-curving crescents) over a swoosh. Not based on any maker's logo.

const circ = (u, v, cx, cy, r) => Math.hypot(u - cx, v - cy) - r;
// lune between two circles through the same two tips: inside a, outside b
const lune = (u, v, a, b) => Math.max(circ(u, v, a[0], a[1], a[2]), -circ(u, v, b[0], b[1], b[2]));

// the shapes, in cm at scale 1 (about 9.2 wide by 8.3 tall, centred on 0,0)
export const EMBLEM = {
  leaf: [[8.565, 1.0, 9.215], [-8.565, 1.0, 9.215]],                 // centre leaf: intersection of two circles
  blade: [[4.121, -0.63, 3.65], [5.417, -1.384, 4.48]],       // right blade, flaring out (mirrored for the left)
  swoosh: [[0, 1.053, 4.953], [0, 4.038, 7.188]],                // smile underneath
  box: [-4.6, -3.95, 4.6, 4.25],
};

export function emblemD(u, v) {
  const E = EMBLEM;
  const leaf = Math.max(circ(u, v, ...E.leaf[0]), circ(u, v, ...E.leaf[1]));
  const au = Math.abs(u);
  const blade = lune(au, v, E.blade[0], E.blade[1]);
  const sw = lune(u, v, E.swoosh[0], E.swoosh[1]);
  return Math.min(leaf, blade, sw);
}

// "CORNER" in a bold, slightly slanted block face. Letter height 1, centred on 0,0.
const L = {
  C: [[[0.7, 0.84], [0.52, 1], [0.2, 1], [0, 0.8], [0, 0.2], [0.2, 0], [0.52, 0], [0.7, 0.16]]],
  O: [[[0.2, 0], [0.5, 0], [0.7, 0.2], [0.7, 0.8], [0.5, 1], [0.2, 1], [0, 0.8], [0, 0.2], [0.2, 0]]],
  R: [[[0, 0], [0, 1], [0.5, 1], [0.7, 0.84], [0.7, 0.66], [0.5, 0.5], [0, 0.5]], [[0.36, 0.5], [0.7, 0]]],
  N: [[[0, 0], [0, 1], [0.7, 0], [0.7, 1]]],
  E: [[[0.7, 1], [0, 1], [0, 0], [0.7, 0]], [[0, 0.5], [0.56, 0.5]]],
};
const WORD = 'CORNER', ADV = 0.98, HALF = 0.11, SLANT = 0.2;
const segs = [];
[...WORD].forEach((ch, i) => {
  for (const pl of L[ch]) for (let k = 0; k + 1 < pl.length; k++) segs.push([pl[k][0] + i * ADV, pl[k][1], pl[k + 1][0] + i * ADV, pl[k + 1][1]]);
});
export const WORD_W = (WORD.length - 1) * ADV + 0.7;
export const WORD_SEGS = segs;
export const WORD_STROKE = HALF * 2;
export const WORD_SLANT = SLANT;
export function wordD(u, v) {
  // to the font's frame: bottom-left at 0,0, undo the slant
  const y = v + 0.5, x = u + WORD_W / 2 - SLANT * (y - 0.5);
  if (x < -0.4 || x > WORD_W + 0.4 || y < -0.4 || y > 1.4) return 0.4;
  let d = 1e9;
  for (const [ax, ay, bx, by] of segs) {
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return d - HALF;
}
