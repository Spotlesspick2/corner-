// Lip sync: each clip carries its mouth-shape track (tools/voice/render.py): a string of pairs, a shape
// class letter and its length in 10 ms steps (base 36). The class comes from the sound the voice model
// actually spoke at that moment, so the lips close on m/b/p, tuck on f/v, round on oo/w and spread on ee.
//
// Real mouths do not jump from shape to shape: each sound's shape is blended with its neighbours
// (coarticulation). Every sound has a "dominance" that falls off either side of it, and at any moment the
// mouth is the dominance-weighted mix of the shapes around it (after Cohen & Massaro, 1993). Lip closure
// for p/b/m and the lip-to-teeth f/v are strongly dominant, so they always reach their shape; t/d/k/h are
// weak, so the lips keep the vowel next to them ("keep" spreads all through, "who" rounds the h).

// targets: jaw open, lips round, lips spread, lower lip tucked, lips sealed, tongue tip up (all 0..1)
const T = {
  _: { jaw: 0.0, seal: 0.4 },
  '-': { jaw: 0.18 },
  P: { jaw: 0.05, seal: 1 },
  F: { jaw: 0.14, tuck: 1 },
  T: { jaw: 0.22, spread: 0.25, tip: 1 },
  D: { jaw: 0.22, spread: 0.2, tip: 0.7 },
  S: { jaw: 0.1, spread: 0.5 },
  C: { jaw: 0.14, round: 0.75 },
  K: { jaw: 0.35 },
  R: { jaw: 0.22, round: 0.5 },
  W: { jaw: 0.12, round: 1 },
  Y: { jaw: 0.2, spread: 0.55 },
  A: { jaw: 0.85 },
  E: { jaw: 0.5, spread: 0.35 },
  I: { jaw: 0.25, spread: 0.75 },
  O: { jaw: 0.55, round: 0.75 },
  U: { jaw: 0.22, round: 0.95 },
};
// dominance: [lips, jaw, tongue]
const DOM = {
  _: [0.8, 0.6, 0.3], '-': [0.05, 0.05, 0.05],
  P: [6, 2.5, 0.3], F: [5, 1.5, 0.3], T: [0.4, 1, 3], D: [0.2, 0.8, 2], S: [1.5, 1.2, 0.5], C: [2.5, 1, 0.5],
  K: [0.15, 0.6, 0.3], R: [1.2, 1, 0.3], W: [3, 1, 0.3], Y: [1, 1, 0.3],
  A: [0.6, 2, 0.3], E: [0.6, 1.2, 0.3], I: [1.2, 1, 0.3], O: [1.5, 1.5, 0.3], U: [2, 1, 0.3],
};
const KEYS = ['jaw', 'round', 'spread', 'tuck', 'seal', 'tip'];
const GROUP = { jaw: 1, round: 0, spread: 0, tuck: 0, seal: 0, tip: 2 };

const cache = new Map();
// 'A5D8' -> [{ c, a, b, m }] (start, end, middle in seconds)
export function parseVisemes(s) {
  if (!s) return null;
  let segs = cache.get(s);
  if (segs) return segs;
  segs = [];
  let t = 0;
  for (let i = 0; i + 1 < s.length; i += 2) {
    const c = s[i], d = parseInt(s[i + 1], 36) / 100;
    if (!(d > 0)) continue;
    const last = segs[segs.length - 1];
    if (last && last.c === c && c !== '-') { last.b += d; last.m = (last.a + last.b) / 2; } // a long sound split in two
    else segs.push({ c, a: t, b: t + d, m: t + d / 2 });
    t += d;
  }
  if (cache.size > 400) cache.clear();
  cache.set(s, segs);
  return segs;
}

const TAU = 0.065;
// the mouth at time u (seconds into the clip); loud (0..1, the clip's loudness then) opens the jaw further
export function shapeAt(segs, u, loud = 0.7) {
  const out = { jaw: 0, round: 0, spread: 0, tuck: 0, seal: 0, tip: 0 };
  if (!segs || !segs.length) return out;
  // find the sound being said (binary search), then look at its neighbours either side
  let lo = 0, hi = segs.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (segs[mid].b <= u) lo = mid + 1; else hi = mid; }
  const sum = [0, 0, 0], acc = { jaw: 0, round: 0, spread: 0, tuck: 0, seal: 0, tip: 0 };
  for (let i = Math.max(0, lo - 4); i <= Math.min(segs.length - 1, lo + 4); i++) {
    const s = segs[i], tg = T[s.c], dm = DOM[s.c];
    if (!tg || !dm) continue;
    const half = (s.b - s.a) * 0.35;
    const d = Math.max(0, Math.abs(u - s.m) - half);
    const f = Math.exp(-Math.pow(d / TAU, 1.3));
    if (f < 1e-4) continue;
    for (let g = 0; g < 3; g++) sum[g] += dm[g] * f;
    for (const k of KEYS) acc[k] += dm[GROUP[k]] * f * (tg[k] || 0);
  }
  for (const k of KEYS) { const w = sum[GROUP[k]]; out[k] = w > 1e-6 ? acc[k] / w : 0; }
  // a shout opens wider than a mutter
  out.jaw = Math.min(1, out.jaw * (0.55 + 0.6 * loud));
  return out;
}
