// Seeded and true randomness.
// Seeded RNG (mulberry32) is used wherever a round must be reproducible from its seed
// (sparring rounds, free pads). True randomness (crypto) is used for reaction signals,
// so the athlete can never learn the pattern.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(input) {
  const s = String(input);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function makeRng(seed) {
  const next = mulberry32(typeof seed === 'number' ? seed : hashSeed(seed));
  const rng = {
    seed,
    next,
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
    weighted(items, weightOf = (x) => x.w) {
      let total = 0;
      for (const it of items) total += Math.max(0, weightOf(it));
      let r = next() * total;
      for (const it of items) {
        r -= Math.max(0, weightOf(it));
        if (r <= 0) return it;
      }
      return items[items.length - 1];
    },
  };
  return rng;
}

// Cryptographically random float in [0,1). Used for reaction signals.
export function trueRandom() {
  const c = globalThis.crypto;
  if (c && c.getRandomValues) {
    const buf = new Uint32Array(1);
    c.getRandomValues(buf);
    return buf[0] / 4294967296;
  }
  return Math.random();
}

export function trueRange(a, b) {
  return a + (b - a) * trueRandom();
}

export function truePick(arr) {
  return arr[Math.floor(trueRandom() * arr.length)];
}

export function freshSeed() {
  return Math.floor(trueRandom() * 4294967295) >>> 0;
}
