// Animation track for one actor: a base pose plus time-windowed pose actions and root moves.
// A pose is a pure function of time, so slow motion, replays and scrubbing come for free.
import { lerp, ease, easeOut } from './rig.js';

function blendInto(out, target, w) {
  for (const k in target) {
    const tv = target[k];
    const ov = out[k];
    if (Array.isArray(tv)) {
      const base = Array.isArray(ov) ? ov : tv;
      out[k] = [lerp(base[0], tv[0], w), lerp(base[1], tv[1], w), lerp(base[2], tv[2], w)];
    } else if (typeof tv === 'number') {
      out[k] = lerp(typeof ov === 'number' ? ov : tv, tv, w);
    }
  }
}

function addInto(out, add, w) {
  for (const k in add) {
    const a = add[k];
    if (Array.isArray(a)) {
      const o = out[k] || [0, 0, 0];
      out[k] = [o[0] + a[0] * w, o[1] + a[1] * w, o[2] + a[2] * w];
    } else if (typeof a === 'number') out[k] = (out[k] || 0) + a * w;
  }
}

export class Track {
  constructor(base, root, opts = {}) {
    this.base = base;
    this.baseChanges = []; // {t, base}
    this.actions = [];
    this.roots = [{ t0: -1e9, dur: 0, from: { ...root }, to: { ...root } }];
    this.fx = []; // {t0, t1, key, value}
    this.bounce = opts.bounce ?? 2.2;
    this.bounceHz = opts.bounceHz ?? 1.9;
    this.bounces = []; // {t0, t1, amp, hz}
    this.phase = opts.phase || 0;
  }

  setBase(t, base) { this.baseChanges.push({ t, base }); this.baseChanges.sort((a, b) => a.t - b.t); }
  baseAt(t) {
    let b = this.base;
    for (const c of this.baseChanges) if (c.t <= t) b = c.base;
    return b;
  }

  // action: {t0, rise, hold, fall, pose, add, arc, ease:'out'|'smooth', tag, meta}
  add(a) {
    const act = { rise: 0.15, hold: 0.05, fall: 0.2, ...a };
    act.t1 = act.t0 + act.rise + act.hold + act.fall;
    this.actions.push(act);
    return act;
  }

  addFx(t0, t1, key, value = true) { this.fx.push({ t0, t1, key, value }); }

  addBounce(t0, t1, amp, hz) { this.bounces.push({ t0, t1, amp, hz }); }

  // Root move. to: {x,z,rot} absolute. pivot: optional world point that stays fixed.
  moveRoot(t0, dur, to, opts = {}) {
    const from = this.rootAt(t0);
    this.roots.push({ t0, dur, from, to: { ...from, ...to }, lift: opts.lift ?? 7, pivot: opts.pivot || null });
    this.roots.sort((a, b) => a.t0 - b.t0);
  }

  lastRoot() { return this.roots[this.roots.length - 1].to; }

  rootAt(t) {
    let cur = this.roots[0];
    for (const r of this.roots) {
      if (r.t0 > t) break;
      cur = r;
    }
    const u = cur.dur > 0 ? Math.min(1, Math.max(0, (t - cur.t0) / cur.dur)) : 1;
    const e = ease(u);
    const out = {
      x: lerp(cur.from.x, cur.to.x, e),
      z: lerp(cur.from.z, cur.to.z, e),
      rot: lerp(cur.from.rot, cur.to.rot, e),
      stepU: u < 1 ? u : -1,
      lift: cur.lift || 0,
    };
    return out;
  }

  envelope(a, t) {
    if (t < a.t0 || t > a.t1) return 0;
    const r = t - a.t0;
    if (r < a.rise) {
      const u = r / a.rise;
      return a.ease === 'smooth' ? ease(u) : easeOut(u);
    }
    if (r < a.rise + a.hold) return 1;
    return 1 - ease((r - a.rise - a.hold) / a.fall);
  }

  poseAt(t) {
    const base = this.baseAt(t);
    const pose = { ...base };
    for (const k in base) if (Array.isArray(base[k])) pose[k] = base[k].slice();
    // bounce: light rhythmic bounce through the knees
    let amp = this.bounce, hz = this.bounceHz;
    for (const b of this.bounces) if (t >= b.t0 && t <= b.t1) { amp = b.amp; hz = b.hz; }
    const ph = Math.sin((t + this.phase) * Math.PI * 2 * hz);
    pose.hip = [pose.hip[0], pose.hip[1] - amp * (0.5 + 0.5 * ph), pose.hip[2]];
    const active = [];
    for (const a of this.actions) {
      if (t < a.t0 || t > a.t1) continue;
      active.push(a);
    }
    active.sort((a, b) => a.t0 - b.t0);
    for (const a of active) {
      const w = this.envelope(a, t);
      if (a.pose) blendInto(pose, a.pose, w);
      if (a.add) addInto(pose, a.add, w);
      if (a.arc) {
        const r = t - a.t0;
        const u = r < a.rise ? r / a.rise : 1;
        const s = Math.sin(Math.PI * u) * (r < a.rise ? 1 : 0);
        addInto(pose, a.arc, s);
      }
    }
    // stepping feet during root moves
    const root = this.rootAt(t);
    if (root.stepU >= 0 && root.lift) {
      const u = root.stepU;
      if (u < 0.5) pose.lf = [pose.lf[0], pose.lf[1] + Math.sin(u * 2 * Math.PI) * root.lift * 0.8, pose.lf[2]];
      else pose.rf = [pose.rf[0], pose.rf[1] + Math.sin((u - 0.5) * 2 * Math.PI) * root.lift, pose.rf[2]];
    }
    const fx = {};
    for (const f of this.fx) if (t >= f.t0 && t <= f.t1) fx[f.key] = f.value;
    return { pose, root, fx, active };
  }

  prune(t, keep = 6) {
    const cut = t - keep;
    this.actions = this.actions.filter((a) => a.t1 > cut);
    this.fx = this.fx.filter((f) => f.t1 > cut);
    this.bounces = this.bounces.filter((b) => b.t1 > cut);
    if (this.roots.length > 8) {
      const idx = this.roots.findIndex((r) => r.t0 + r.dur > cut);
      if (idx > 1) this.roots = this.roots.slice(idx - 1);
    }
    if (this.baseChanges.length > 4) {
      const last = this.baseChanges.filter((c) => c.t <= cut).pop();
      this.baseChanges = this.baseChanges.filter((c) => c.t > cut);
      if (last) this.base = last.base;
    }
  }
}
