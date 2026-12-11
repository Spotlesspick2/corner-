// CONSTANT CUES: every 15–40 s a short cue that fits the drill, school, guard and moment.
// Never the same cue twice in a row.
import { CUES } from '../../data/cues.js';

const SCHOOL_POOL = { cuban: 'cuban', soviet: 'soviet', peekaboo: 'peekaboo', highguard: 'high', philly: 'philly' };

export function cuePools(c = {}) {
  const w = [['general', 3]];
  if (c.guard && CUES[c.guard]) w.push([c.guard, 4]);
  const sp = SCHOOL_POOL[c.school];
  if (sp && sp !== c.guard && CUES[sp]) w.push([sp, 2]);
  const types = c.types || new Set();
  if (types.has('incoming') || types.has('simultaneous')) { w.push(['defence', 2]); w.push(['calm', 2]); }
  if (types.has('movement')) w.push(['footwork', 1]);
  if (c.kind === 'conditioning') return [['conditioning', 5], ['general', 1], ['encourage', 1]];
  if (c.kind === 'bag') w.push(['bag', 3]);
  if (c.position === 'ropes') w.push(['ropes', 4]);
  if (c.position === 'center') w.push(['center', 2]);
  w.push(['encourage', 1]);
  return w.filter(([k]) => CUES[k] && CUES[k].length);
}

export class CueEngine {
  constructor({ rng = Math.random, min = 15, max = 40 } = {}) {
    this.rng = rng; this.min = min; this.max = max;
    this.last = null; this.nextAt = null; this.history = [];
  }
  setGap(min, max) { this.min = Math.min(min, max); this.max = Math.max(min, max); }
  reset(t) { this.nextAt = t + this.min + this.rng() * (this.max - this.min); }
  pick(c) {
    const pools = cuePools(c);
    const total = pools.reduce((a, [, n]) => a + n, 0);
    let r = this.rng() * total, pool = pools[0][0];
    for (const [k, n] of pools) { r -= n; if (r <= 0) { pool = k; break; } }
    const opts = CUES[pool].filter((x) => x !== this.last);
    const line = opts.length ? opts[Math.floor(this.rng() * opts.length)] : CUES.general.find((x) => x !== this.last);
    this.last = line;
    this.history.push(line);
    if (this.history.length > 50) this.history.shift();
    return line;
  }
  // Call every frame with the session clock; returns a cue line when one is due.
  tick(t, c) {
    if (this.nextAt === null) this.reset(t);
    if (t < this.nextAt) return null;
    this.reset(t);
    return this.pick(c);
  }
}
