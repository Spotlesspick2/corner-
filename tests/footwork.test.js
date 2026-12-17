// Footwork: 40+ real drills, every token understood, the feet never cross, and the session stays inside a
// small-ring-sized space: never more than 2–3 steps one way before coming back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOOTWORK, FOOT_CATS } from '../data/footwork.js';
import { footLesson, upperPose, UPPER, feetIn, footSummary, parseSeq, tokKind, footPlan, poseAt, moveTrail, feetOf, flipTok, FOOT_MOVES, spaceLimit } from '../js/core/feet.js';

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

test('4,992 plans fit whole sequences and foot paths inside the bell and selected square', () => {
  const mixed = FOOTWORK.filter(d => d.opp !== 'centre');
  for (const drills of [...FOOTWORK, mixed]) for (const southpaw of [false, true])
    for (const work of [60, 90, 120, 180]) for (const tempo of [0.8, 1, 1.25]) for (const space of [2.5, 3, 4, 5]) {
      const cfg = { rounds: 1, work, tempo, space, southpaw };
      const plan = footPlan(drills, cfg, 7);
      const msg = (drills.id || 'mixed') + JSON.stringify(cfg);
      assert.ok(plan.reps.length && plan.calls.length, msg);
      assert.ok(plan.calls.every(c => c.t >= 8 && c.t < plan.tl.total), msg);
      assert.ok(plan.segs.every(s => s.t0 >= 8 && s.t1 <= plan.tl.total), msg);
      for (const seg of plan.segs) {
        if (seg.still) continue;
        for (let i = 0; i <= 8; i++) {
          const feet = feetIn(seg, i / 8);
          for (const foot of [feet.L, feet.R]) {
            assert.ok(Math.max(Math.abs(foot.p[0]), Math.abs(foot.p[1])) + 19 <= space * 50, msg);
          }
        }
      }
    }
});

test('mixed practice counts completed repetitions and rounds once, including stops in a rest', () => {
  const plan = footPlan(FOOTWORK.slice(0, 12), { rounds: 3, work: 60, rest: 30 }, 4);
  assert.equal(footSummary(plan, 6), null);
  const partial = footSummary(plan, 61);
  assert.equal(partial.rounds, 0);
  const rest = footSummary(plan, 75);
  assert.equal(rest.rounds, 1);
  assert.equal(rest.mins, 1.25);
  assert.ok(rest.ids.length < 12);
  assert.deepEqual(rest.ids, [...new Set(plan.reps.filter(rep => rep.round === 1).map(rep => 'feet:' + rep.id))]);
  const full = footSummary(plan, plan.tl.total + 1);
  assert.equal(full.rounds, 3);
  assert.equal(full.mins, plan.tl.total / 60);
});

test('overhead rolls, catches and punches enter and leave guard continuously in both stances', () => {
  for (const sw of [false, true]) {
    const guard = upperPose(sw, null);
    for (const tok of [...UPPER, '1', '2', '3', '4', '5', '6', '1-2-3']) {
      for (const u of [0.00001, 0.99999]) {
        const pose = upperPose(sw, { tok, u, punch: !UPPER.includes(tok) });
        for (const key of ['head', 'lead', 'rear']) {
          for (const i of [0, 1]) assert.ok(Math.abs(pose[key][i] - guard[key][i]) < 0.001, tok);
        }
        assert.ok(Math.abs(guard.shoulders - pose.shoulders) < 0.001);
      }
    }
    const at = (tok, u) => upperPose(sw, { tok, u, punch: !UPPER.includes(tok) });
    assert.deepEqual(at('catch', 0.5).lead, guard.lead);
    assert.ok(Math.abs(at('catch', 0.5).rear[0]) < Math.abs(guard.rear[0]));
    assert.ok(at('roll', 0.25).head[0] * at('roll', 0.75).head[0] < 0);
    assert.ok(Math.abs(at('3', 0.23).lead[0]) > Math.abs(guard.lead[0]));
    assert.deepEqual(at('1', 0.42).rear, guard.rear);
    assert.deepEqual(at('2', 0.42).lead, guard.lead);
    assert.ok(at('1', 0.42).lead[1] > at('1', 0.84).lead[1]);
    assert.ok(at('2', 0.4).shoulders * guard.shoulders < 0);
    assert.deepEqual(at('1-2', 0.5), guard);
  }
});

test('moving jabs arrive with the specified foot at every pace in either stance', () => {
  for (const southpaw of [false, true]) for (const tempo of [0.8, 1, 1.25]) {
    for (const id of ['fw-jab-inout', 'fw-lat-jab']) {
      const drill = FOOTWORK.find(d => d.id === id);
      const plan = footPlan(drill, { rounds: 1, work: 45, southpaw, tempo });
      const cues = plan.calls.filter(x => x.kind === 'punch');
      assert.ok(cues.length);
      for (const cue of cues) {
        const p = poseAt(plan, cue.hold);
        assert.equal(p.act.tok, '1');
        assert.ok(Math.abs(p.act.u - 0.42) < 1e-6);
        const lead = southpaw ? 'R' : 'L';
        const first = p.seg.tok === 'step back' ? (southpaw ? 'L' : 'R') : lead;
        const foot = drill.jabOn === 'first' ? first : p.seg.win.L[1] === 1 ? 'L' : 'R';
        assert.ok(Math.abs(p.u - p.seg.win[foot][1]) < 1e-6);
        assert.ok(Math.abs(upperPose(southpaw, p.act).lead[1] - 64) < 1e-6);
      }
    }
  }
});

test('southpaw footwork copy follows the shown direction, stance and opponent', () => {
  const read = id => footLesson(FOOTWORK.find(d => d.id === id), true);
  assert.match(read('fw-circle-r').key[0], /southpaw.*left hand.*circle to your left/);
  assert.match(read('fw-circle-l').title, /right against an orthodox boxer/);
  assert.match(read('fw-pivot-r').key[1], /Pivot left/);
  assert.match(read('fw-mirror').key[1], /right in front/);
  for (const d of FOOTWORK) {
    for (const southpaw of [false, true]) {
      const plan = footPlan(d, { rounds: 1, work: 45, prep: 0, southpaw, tempo: 0.8, space: 2.5 });
      const preview = plan.calls.filter(c => c.t < plan.reps[0].end);
      assert.equal(preview.length, parseSeq(d.seq).length, d.id);
    }
  }
});
