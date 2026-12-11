// FOLLOWING ME LIKE A PERSON: a pad man (or partner) who keeps square in front of me when I move.
// He sees my move late (his reaction time), then steps and turns to cover it in real steps of up to
// ~half a metre, a short pause between steps, and never exactly to the centimetre. Pure maths.
// Everything is an offset [x, z, rot] from where the choreography already puts him.
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);

export class Follower {
  constructor({ delay = 0.28, band = 9, turnBand = 0.12, maxStep = 50, stepDur = 0.34, rng = Math.random } = {}) {
    Object.assign(this, { delay, band, turnBand, maxStep, stepDur, rng });
    this.pos = [0, 0, 0];
    this.hist = [];
    this.step = null;
    this.restUntil = 0;
  }
  reset() { this.pos = [0, 0, 0]; this.hist = []; this.step = null; this.restUntil = 0; }
  // what he saw of my position `delay` seconds ago
  seen(t) {
    const h = this.hist;
    const tt = t - this.delay;
    let best = h[0];
    for (const x of h) { if (x[0] <= tt) best = x; else break; }
    return best ? best.slice(1) : null;
  }
  // target: where he wants to be now [x, z, rot] (offset). Returns the offset to draw him at, and the
  // step in progress ({ from, to, t0, dur, u }) so his feet can step it.
  update(t, target) {
    this.hist.push([t, ...target]);
    while (this.hist.length > 2 && this.hist[1][0] < t - 2) this.hist.shift();
    if (this.step) {
      const s = this.step;
      const u = Math.min(1, (t - s.t0) / s.dur);
      const e = ease(u);
      this.pos = s.from.map((a, i) => a + (s.to[i] - a) * e);
      if (u >= 1) { this.step = null; this.restUntil = t + 0.05 + this.rng() * 0.14; }
      else return { off: this.pos.slice(), step: { ...s, u } };
    }
    const want = this.seen(t);
    if (want && t >= this.restUntil) {
      const dx = want[0] - this.pos[0], dz = want[1] - this.pos[1], dr = want[2] - this.pos[2];
      const d = Math.hypot(dx, dz);
      if (d > this.band || Math.abs(dr) > this.turnBand) {
        const k = d > this.maxStep ? this.maxStep / d : 1;
        // a person is never exact: a few cm short or long, a little under-turned
        const miss = 1 + (this.rng() - 0.5) * 0.16;
        const to = [this.pos[0] + dx * k * miss, this.pos[1] + dz * k * miss, this.pos[2] + dr * (0.85 + this.rng() * 0.15)];
        const dur = this.stepDur * (0.8 + 0.4 * Math.min(1, d / this.maxStep)) * (0.9 + this.rng() * 0.2);
        this.step = { from: this.pos.slice(), to, t0: t, dur };
        return { off: this.pos.slice(), step: { ...this.step, u: 0 } };
      }
    }
    return { off: this.pos.slice(), step: null };
  }
}

// shortest signed angle a - b
export function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
