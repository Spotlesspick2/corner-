// CAMERA MODE SMOOTHNESS: the tracker's bodies arrive 30 times a second at uneven moments, the screen draws 60.
// Measured on the capture simulator: how jerky the boxer I see through moves (the part of his movement that
// changes faster than any real movement does), and how far behind me he is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MoveAnalyser, Euro } from '../js/track/moves.js';
import { puppetPose, PoseSmoother } from '../js/track/puppet.js';
import { LiveInterp, lerpAny } from '../js/track/interp.js';
import { guardPose } from '../js/engine/poses.js';
import { localJoints } from '../js/engine/rig.js';
import { SimBoxer } from './capsim.js';
import { mulberry32 } from '../js/core/rng.js';

const guard = guardPose('high');
// method 'old': the body as it last arrived, eased (the previous camera mode); 'new': played back between
// camera frames, lightly eased, and the view steadied (what the game does now)
function run(method, { fps = 30, hz = 60, T = 24, seed = 5 } = {}) {
  const sim = new SimBoxer({ seed, fps }).script(T);
  const rng = mulberry32(seed + 1);
  const an = new MoveAnalyser({ aspect: 0.75 });
  const arr = [];
  let lastArr = 0;
  for (let i = 0; i < T * fps; i++) {
    const t = i / fps + (rng() - 0.5) * 0.004;
    const a = Math.max(lastArr + 0.002, t + 0.035 + (rng() - 0.5) * 0.024); // reading time, uneven
    lastArr = a;
    arr.push({ t, a, fr: sim.frame(t) });
  }
  const sm = new PoseSmoother(method === 'new' ? { tau: 0.03 } : {}), it = new LiveInterp(), eye = new Euro(2.5, 0.3);
  const out = [], ref = [];
  let j = 0;
  for (let k = 0; k < T * hz; k++) {
    const now = k / hz;
    while (j < arr.length && arr[j].a <= now) {
      const { t, a, fr } = arr[j++];
      if (fr.lm) an.push(t, fr.lm, fr.wl);
      if (an.ready && an.live && an.live !== it.lastBody) {
        it.add(an.live, an.live.t, a);
        const p = puppetPose(guard, an.live).pose;
        ref.push({ t, z: p.lh[2], hd: localJoints(p).head });
      }
    }
    if (!an.ready || !an.live || now < 3) continue;
    let r = puppetPose(guard, method === 'new' ? it.at(now) : an.liveBody());
    r = sm.f(r, now);
    const hd = localJoints(r.pose).head;
    out.push({ now, lh: r.pose.lh.slice(), head: method === 'new' ? eye.f(hd, 1 / hz) : hd });
  }
  return { out, ref };
}
// jerkiness: frame-to-frame change of velocity, against the velocity itself
function judder(out, key) {
  let hf = 0, mv = 0;
  for (let i = 2; i < out.length - 1; i++) {
    const v = (k) => out[k][key].map((x, c) => x - out[k - 1][key][c]);
    const a = v(i - 1), b = v(i), c = v(i + 1);
    hf += Math.hypot(...b.map((x, n) => x - (a[n] + c[n]) / 2));
    mv += Math.hypot(...b);
  }
  return hf / mv;
}
// delay of the drawn lead glove behind the tracker's own reading of it, at the moment the camera took it
function lag(out, ref, get, val) {
  const at = (t) => {
    let lo = 0; while (lo < ref.length - 1 && ref[lo + 1].t < t) lo++;
    const a = ref[lo], b = ref[Math.min(ref.length - 1, lo + 1)];
    const u = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0;
    return lerpAny(get(a), get(b), u);
  };
  let best = null;
  for (let l = 0; l <= 0.16; l += 0.004) {
    let e = 0;
    for (const o of out) { const r = [].concat(at(o.now - l)), v = [].concat(val(o)); e += v.reduce((s, x, i) => s + (x - r[i]) ** 2, 0); }
    if (!best || e < best.e) best = { l, e };
  }
  return best.l;
}

test('camera mode: the boxer I see through moves smoothly, with no more delay than before', () => {
  const o = run('old'), n = run('new');
  const jo = judder(o.out, 'lh'), jn = judder(n.out, 'lh');
  const ho = judder(o.out, 'head'), hn = judder(n.out, 'head');
  const lo = lag(o.out, o.ref, (r) => r.z, (x) => x.lh[2]), ln = lag(n.out, n.ref, (r) => r.z, (x) => x.lh[2]);
  const vo = lag(o.out, o.ref, (r) => r.hd, (x) => x.head), vn = lag(n.out, n.ref, (r) => r.hd, (x) => x.head);
  // gloves at least twice as smooth, the view (my eyes) at least three times
  assert.ok(jn < jo / 2, `gloves: judder ${jn.toFixed(3)} vs ${jo.toFixed(3)} before`);
  assert.ok(hn < ho / 3, `view: judder ${hn.toFixed(3)} vs ${ho.toFixed(3)} before`);
  // and no more than a frame later than before
  assert.ok(ln <= lo + 0.017, `gloves: ${Math.round(ln * 1000)} ms behind (before ${Math.round(lo * 1000)} ms)`);
  assert.ok(vn <= vo + 0.017, `view: ${Math.round(vn * 1000)} ms behind (before ${Math.round(vo * 1000)} ms)`);
});

test('playback between camera frames: in between, a short carry-on when one is late, a fresh start after a gap', () => {
  const it = new LiveInterp();
  const body = (x, t) => ({ hand: { l: [x, 0, 0] }, yaw: x / 100, mode: 'upper', t });
  for (let i = 0; i <= 10; i++) it.add(body(i * 10, i / 30), i / 30, i / 30 + 0.03);
  // the playback runs a little behind the newest body, never ahead of it by more than a fraction of a gap
  const b = it.at(10 / 30 + 0.03);
  assert.ok(b.hand.l[0] > 70 && b.hand.l[0] < 100, 'in between: ' + b.hand.l[0]);
  assert.equal(b.mode, 'upper');
  // no body for a long while: it carries on a little and then waits (never runs off)
  const late = it.at(10 / 30 + 0.5);
  assert.ok(late.hand.l[0] <= 100 + 10 * it.lead + 1e-6, 'late: ' + late.hand.l[0]);
  // never backwards
  const back = it.at(10 / 30 + 0.2);
  assert.ok(back.hand.l[0] >= late.hand.l[0] - 1e-9);
  // after a gap of over half a second (lost me), the next body is shown as it is
  it.add(body(500, 2), 2, 2.03);
  assert.equal(it.at(2.2).hand.l[0], 500);
});
