// Footwork: 40+ real drills, every token understood, the feet never cross, and the session stays inside a
// small-ring-sized space: never more than 2–3 steps one way before coming back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOOTWORK, FOOT_CATS } from '../data/footwork.js';
import { parseSeq, tokKind, footPlan, poseAt, moveTrail, feetOf, flipTok, FOOT_MOVES, spaceLimit } from '../js/core/feet.js';

const ang = (v) => Math.atan2(v[1], v[0]);
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('40+ footwork drills across every category, every token understood', () => {
  assert.ok(FOOTWORK.length >= 40, `only ${FOOTWORK.length}`);
  for (const c of FOOT_CATS) assert.ok(FOOTWORK.filter((d) => d.cat === c.id).length >= 4, c.id);
  assert.equal(new Set(FOOTWORK.map((d) => d.id)).size, FOOTWORK.length, 'ids unique');
  for (const d of FOOTWORK) {
    for (const tok of parseSeq(d.seq)) assert.ok(tokKind(tok), `${d.id}: "${tok}"`);
    assert.equal(d.key.length, 3, d.id);
  }
  for (const k of Object.keys(FOOT_MOVES)) assert.ok(FOOT_MOVES[flipTok(k)], `mirror of ${k}`);
});

test('a stance is a real stance: lead foot forward and on its own side', () => {
  for (const sw of [false, true]) {
    const f = feetOf({ x: 0, y: 0, h: 0, sw });
    const lead = sw ? f.R : f.L, rear = sw ? f.L : f.R;
    assert.ok(lead.p[1] - rear.p[1] > 35, 'lead foot in front');
    assert.ok(sw ? lead.p[0] > rear.p[0] + 20 : lead.p[0] < rear.p[0] - 20, 'railroad tracks, not a tightrope');
  }
});

for (const sw of [false, true]) {
  test(`every drill stays in a 3 m space and the feet never cross (${sw ? 'southpaw' : 'orthodox'})`, () => {
    for (const d of FOOTWORK) {
      const plan = footPlan(d, { rounds: 2, work: 120, rest: 30, space: 3, southpaw: sw }, 3);
      assert.ok(plan.calls.length > 20, `${d.id}: only ${plan.calls.length} calls`);
      // distance from the middle
      const lim = d.opp === 'centre' ? 125 : spaceLimit(3) + 75;
      for (const m of moveTrail(plan)) assert.ok(Math.hypot(...m.at) <= lim, `${d.id} at ${Math.round(Math.hypot(...m.at))} cm`);
      // no more than 3 steps the same way in a row
      let run = 0, dir = null, lastT = 0;
      for (const m of moveTrail(plan)) {
        if (Math.hypot(...m.d) < 10) continue;
        if (m.t - lastT > 5) dir = null; // a rest between rounds
        lastT = m.t;
        const a = ang(m.d);
        if (dir !== null && angDiff(a, dir) < Math.PI / 4) run++; else { run = 1; dir = a; }
        assert.ok(run <= 3, `${d.id}: ${run} steps the same way at ${m.t.toFixed(1)}s (${m.tok})`);
      }
      // feet never cross (except the switch-step itself)
      for (let t = plan.tl.segs[1].t0; t < plan.tl.total; t += 0.07) {
        const p = poseAt(plan, t);
        if (p.seg.swap && t < p.seg.t1) continue;
        const loc = (q) => { const dx = q[0] - p.c[0], dy = q[1] - p.c[1]; return dx * Math.cos(-p.h) - dy * Math.sin(-p.h); };
        const xl = loc(p.feet.L.p), xr = loc(p.feet.R.p);
        assert.ok(xl < xr - 4, `${d.id}: feet crossed at ${t.toFixed(2)}s (${p.seg.tok || p.seg.punch || ''})`);
      }
    }
  });
}

test('calls only inside the rounds, never on top of each other', () => {
  const plan = footPlan(FOOTWORK.slice(0, 12), { rounds: 3, work: 90, rest: 30 }, 9);
  const work = plan.tl.segs.filter((s) => s.type === 'work');
  for (const c of plan.calls) assert.ok(work.some((s) => c.t >= s.t0 && c.t <= s.t1), `call at ${c.t}`);
  for (let i = 1; i < plan.calls.length; i++) assert.ok(plan.calls[i].t - plan.calls[i - 1].t >= 0.3, `calls ${i} too close`);
});
