// CAMERA TRACKING · PLAYBACK: my tracked body drawn at the screen's frame rate, as smooth as the automatic mode.
// The tracker sends a new body 15-60 times a second, at uneven moments (each camera frame takes its own time
// to read). Holding each body until the next arrives moves the boxer in little steps; easing toward the latest
// still steps (fast just after each new body, slow before the next). Instead each screen frame shows where I
// was a moment ago, in between the two bodies either side of that moment, so the movement is continuous.
// The moment is kept as short as it can be: how long a body takes to arrive plus one gap between bodies,
// learnt as it goes. If the next body is late, the movement carries on a little way along its line and then
// waits, rather than stopping dead and jumping.
// Pure maths: works on any body object of numbers, arrays of numbers and nested objects (MoveAnalyser.live).

const lerpAny = (a, b, u) => {
  if (typeof b === 'number') return typeof a === 'number' ? a + (b - a) * u : b;
  if (Array.isArray(b)) {
    if (!Array.isArray(a) || a.length !== b.length) return b.slice();
    return b.map((x, i) => (typeof x === 'number' && typeof a[i] === 'number' ? a[i] + (x - a[i]) * u : x));
  }
  if (b && typeof b === 'object') {
    const o = {};
    for (const k in b) o[k] = lerpAny(a && typeof a === 'object' ? a[k] : undefined, b[k], u);
    return o;
  }
  return b;
};
export { lerpAny };

export class LiveInterp {
  // lead: how far past the newest body a late frame may carry on, in gaps between bodies
  constructor({ minDelay = 0.012, maxDelay = 0.12, lead = 0.35, keep = 0.6 } = {}) {
    Object.assign(this, { minDelay, maxDelay, lead, keep });
    this.reset();
  }
  reset() {
    this.buf = []; // { t: capture time, body }
    this.lat = null; this.iv = null; this.jit = 0;
    this.delay = null; this.lastShow = -Infinity; this.lastBody = null;
  }
  // a new body: t = when the camera took the frame, arrive = when it got here (both seconds, one clock)
  add(body, t, arrive = t) {
    if (!body || body === this.lastBody) return;
    this.lastBody = body;
    const b = this.buf, last = b[b.length - 1];
    if (last && t <= last.t) return;
    // a long gap (lost me, or a pause): start afresh, nothing to join up
    if (last && t - last.t > 0.5) { this.buf = []; this.lastShow = -Infinity; }
    if (this.buf.length) {
      const g = t - this.buf[this.buf.length - 1].t;
      this.jit = this.iv === null ? 0 : this.jit * 0.9 + Math.abs(g - this.iv) * 0.1;
      this.iv = this.iv === null ? g : this.iv * 0.9 + g * 0.1;
    }
    const l = Math.max(0, arrive - t);
    this.lat = this.lat === null ? l : this.lat * 0.9 + l * 0.1;
    this.buf.push({ t, body });
    while (this.buf.length > 2 && this.buf[1].t < t - this.keep) this.buf.shift();
  }
  // how far behind now the playback runs (seconds): settles slowly, so the playback never lurches
  wantDelay() {
    const iv = this.iv ?? 1 / 30;
    return Math.max(this.minDelay, Math.min(this.maxDelay, (this.lat ?? 0) + iv * (1 - this.lead) + this.jit * 1.5));
  }
  // the body to draw now (same clock as add), or null before the first one
  at(now) {
    const b = this.buf;
    if (!b.length) return null;
    const want = this.wantDelay();
    this.delay = this.delay === null ? want : this.delay + (want - this.delay) * 0.05;
    // playback time never runs backwards (a frame that would show an older moment shows the same one)
    let ts = Math.max(now - this.delay, Math.min(this.lastShow, now));
    this.lastShow = ts;
    if (b.length === 1 || ts <= b[0].t) return b.length === 1 || ts <= b[0].t ? b[ts <= b[0].t ? 0 : b.length - 1].body : null;
    const n = b.length - 1;
    if (ts >= b[n].t) {
      // late: carry on along the last line for a short way, then wait at its end
      const iv = this.iv ?? 1 / 30;
      const over = Math.min(ts - b[n].t, iv * this.lead);
      const g = b[n].t - b[n - 1].t;
      if (g <= 0 || g > 0.25) return b[n].body;
      return lerpAny(b[n - 1].body, b[n].body, 1 + over / g);
    }
    let i = n - 1;
    while (i > 0 && b[i].t > ts) i--;
    const A = b[i], B = b[i + 1];
    return lerpAny(A.body, B.body, (ts - A.t) / (B.t - A.t));
  }
}
