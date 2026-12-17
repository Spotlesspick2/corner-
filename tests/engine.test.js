// The pad engine can perform every drill: finite poses, sensible timing, positions inside the space.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessons } from '../js/content/library.js';
import { createScene, scheduleRep, jointsAt } from '../js/engine/choreo.js';

test('every drill choreographs cleanly', () => {
  for (const l of lessons()) {
    for (const beats of l.alts) {
      const sc = createScene({ guard: l.guard });
      const end = scheduleRep(sc, beats, 0.5, { pace: l.pace, reaction: 0.6, arrows: true });
      assert.ok(Number.isFinite(end) && end > 0.5 && end < 0.5 + beats.length * 2.5 + 4, `${l.id}: rep length ${end}`);
      for (let t = 0; t <= end + 0.5; t += 0.1) {
        for (const tr of [sc.me, sc.coach]) {
          const J = jointsAt(tr, t);
          for (const k of ['head', 'lHand', 'rHand', 'hip', 'lAnk', 'rAnk']) assert.ok(J[k].every(Number.isFinite), `${l.id} NaN ${k} at ${t}`);
          const r = tr.rootAt(t);
          // a small ring is about 4.9 m across: one rep never leaves it
          assert.ok(Math.hypot(r.x, r.z - 50) < 245, `${l.id}: drifted to ${r.x},${r.z}`);
        }
      }
    }
  }
});

test('incoming punches give the boxer the configured reaction time', () => {
  const l = lessons().find((x) => x.id === 'hg-hook-block');
  for (const reaction of [0.35, 0.6, 1.2]) {
    const sc = createScene({ guard: 'high' });
    scheduleRep(sc, l.alts[0], 1, { reaction });
    const call = sc.calls.find((c) => c.kind === 'def');
    const thud = sc.sounds.find((s) => s.name === 'hitMe');
    assert.ok(call && thud);
    assert.ok(Math.abs(thud.t - call.t0 - reaction) < 1e-6, `reaction ${reaction}`);
  }
});

test('pads: straight body shots cross over like the head straights; body hooks and uppercuts stay on their side', async () => {
  const { presentInfo } = await import('../js/engine/poses.js');
  assert.equal(presentInfo('1b').hand, presentInfo('1').hand);
  assert.equal(presentInfo('2b').hand, presentInfo('2').hand);
  assert.notEqual(presentInfo('3b').hand, presentInfo('3').hand);
  assert.notEqual(presentInfo('4b').hand, presentInfo('4').hand);
  assert.equal(presentInfo('5b').hand, presentInfo('3b').hand);
});

test('catch hand Auto follows the guard: long guard lead, Philly rear, high guard both', async () => {
  const { catchLeadFor } = await import('../js/engine/poses.js');
  assert.equal(catchLeadFor('auto', 'long'), true);
  assert.equal(catchLeadFor('auto', 'philly'), false);
  const hi = Array.from({ length: 20 }, (_, i) => catchLeadFor('auto', 'high', i));
  assert.ok(hi.includes(true) && hi.includes(false));
  assert.equal(catchLeadFor('rear', 'long'), false);
  assert.equal(catchLeadFor('lead', 'philly'), true);
});

test('rolls: his hook really passes over the rolling head, which is at its lowest as it goes over', async () => {
  const { parseSequence } = await import('../js/core/notation.js');
  const loc = (root, p) => { const dx = p[0] - root.x, dz = p[2] - root.z, c = Math.cos(root.rot), s = Math.sin(root.rot); return [dx * c - dz * s, p[1], dx * s + dz * c]; };
  for (const seq of ['C: 3 → roll', 'C: 4 → roll', 'C: 3-4 → roll, roll → 2-3', 'C: 3 → roll out left → 3-2', 'C: 4-3 → roll, roll out left → 3-2']) {
    const sc = createScene({ guard: 'high' });
    scheduleRep(sc, parseSequence(seq).beats, 1, { reaction: 0.6 });
    const guardHead = jointsAt(sc.me, 0.9).head[1];
    for (const m of sc.fp.filter((f) => f.kind === 'def')) {
      let prev = null, crossed = null;
      for (let dt = -0.15; dt <= 0.2; dt += 0.01) {
        const t = m.tImpact + dt;
        const co = jointsAt(sc.coach, t), root = sc.coach.rootAt(t);
        const g = loc(root, m.attackHand === 'lh' ? co.lHand : co.rHand), h = loc(root, jointsAt(sc.me, t).head);
        const lat = g[0] - h[0];
        if (prev !== null && !crossed && Math.sign(lat) !== Math.sign(prev)) crossed = { up: g[1] - h[1], depth: g[2] - h[2], headY: h[1], dt };
        prev = lat;
      }
      assert.ok(crossed, `${seq} ${m.punch}: the glove never crosses the head`);
      assert.ok(crossed.up > 10, `${seq} ${m.punch}: glove only ${crossed.up.toFixed(0)} cm above the head`);
      assert.ok(Math.abs(crossed.depth) < 22, `${seq} ${m.punch}: glove ${crossed.depth.toFixed(0)} cm off the head's depth`);
      assert.ok(crossed.headY < guardHead - 15, `${seq} ${m.punch}: head only down to ${crossed.headY.toFixed(0)} from ${guardHead.toFixed(0)}`);
      assert.ok(Math.abs(crossed.dt) < 0.08, `${seq} ${m.punch}: crosses ${crossed.dt.toFixed(2)} s from the bottom of the roll`);
    }
  }
});

test('pads: the holder rests his pads between combos and brings them up as the cue', async () => {
  const { parseSequence } = await import('../js/core/notation.js');
  const sc = createScene({ guard: 'high' });
  const end = scheduleRep(sc, parseSequence('1-2').beats, 1.5, { reaction: 0.6 });
  const y = (t) => Math.min(jointsAt(sc.coach, t).lHand[1], jointsAt(sc.coach, t).rHand[1]);
  assert.ok(y(1.5) - y(0.4) > 12, `pads up ${y(1.5).toFixed(0)} vs rest ${y(0.4).toFixed(0)}`);
  assert.ok(y(end + 1.2) < y(1.5) - 10, 'pads down again after the combo');
});

// From the user's camera-tracking recording: the pad man's hook hung a foot in front of my face and never
// met the glove I blocked it with, and my own hook carried on through his mitt to the edge of the screen.
test('a blocked hook lands on the blocking glove, and he steps back out after', async () => {
  const { worldToLocal } = await import('../js/engine/choreo.js');
  const l = lessons().find((x) => x.id === 'hg-hook-block');
  const sc = createScene({ guard: 'high' });
  scheduleRep(sc, l.alts[0], 1, { reaction: 0.6 });
  const t = sc.sounds.find((s) => s.name === 'hitMe').t;
  const me = sc.me.rootAt(t), cJ = jointsAt(sc.coach, t), mJ = jointsAt(sc.me, t);
  const mitt = worldToLocal(me, cJ.lHand), glove = worldToLocal(me, mJ.rHand), head = worldToLocal(me, mJ.head);
  const d = Math.hypot(...mitt.map((x, i) => x - glove[i]));
  assert.ok(d < 20, `mitt ${d.toFixed(1)} cm from the blocking glove`);
  assert.ok(mitt[0] < head[0] - 15, 'the hook comes round to the side of my head');
  const dist = (tt) => { const c = sc.coach.rootAt(tt), m = sc.me.rootAt(tt); return Math.hypot(c.x - m.x, c.z - m.z); };
  assert.ok(dist(t) < 115, 'he is in hook range when it lands: ' + dist(t).toFixed(0));
  assert.ok(Math.abs(dist(sc.end || 6) - dist(0)) < 6, 'back at pad range at the end');
});

test('camera tracking: my glove stops at the pad instead of going through it', async () => {
  const { padStop, localJoints, toWorld } = await import('../js/engine/rig.js');
  const L = lessons();
  let checked = 0;
  for (const id of ['hg-hook-block', 'hg-three-roll', 'co-c12']) {
    const l = L.find((x) => x.id === id);
    const sc = createScene({ guard: l.guard || 'high' });
    scheduleRep(sc, l.alts[0], 1, { reaction: 0.6 });
    for (const m of sc.marks.filter((k) => k.kind === 'hit')) {
      const ms = sc.me.poseAt(m.t), cs = sc.coach.poseAt(m.t);
      const cJ = toWorld(localJoints(cs.pose), cs.root);
      const k = m.coachHand ? (/^[135]/.test(m.punch) ? 'lh' : 'rh') : null;
      if (!k) continue;
      const H = ms.pose[k], S = localJoints(ms.pose)[k === 'lh' ? 'lSh' : 'rSh'];
      const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      assert.ok(gap(padStop(ms.pose, ms.root, cJ, cs)[k], H) < 0.5, `${id} ${m.punch}: a clean hit is left alone`);
      if (m.orient === 0) {
        const far = H.map((x, i) => S[i] + (x - S[i]) * 1.4);
        assert.ok(gap(padStop({ ...ms.pose, [k]: far }, ms.root, cJ, cs)[k], H) < 9, `${id} ${m.punch}: a straight through the pad is held at it`);
      }
      if (m.orient === 1) {
        const round = [H[0] + (k === 'lh' ? -25 : 25), H[1], H[2]];
        assert.ok(gap(padStop({ ...ms.pose, [k]: round }, ms.root, cJ, cs)[k], H) < 9, `${id} ${m.punch}: a hook carried on round is held at the pad`);
      }
      const wide = [H[0] + (k === 'lh' ? 30 : -30), H[1], H[2]];
      // (at a quick pace the next pad is already up beside it, and a miss may just brush that one)
      assert.ok(gap(padStop({ ...ms.pose, [k]: wide }, ms.root, cJ, cs)[k], wide) < 1.5, `${id} ${m.punch}: a miss wide of the pad goes on`);
      checked++;
    }
  }
  assert.ok(checked >= 6, 'hits checked: ' + checked);
});

test('check hook: I turn right on the lead foot and leave his line to my LEFT, the normal pivot goes the other way', async () => {
  const { fwdOf, leftOf } = await import('../js/engine/choreo.js');
  const ids = lessons().filter((l) => /check pivot/.test(l.seq || '') || (l.alts || []).some((a) => a.some((b) => b.move === 'check pivot' || b.defence === 'check pivot')));
  assert.ok(ids.length >= 8, 'check hook drills: ' + ids.length);
  for (const l of ids) {
    const sc = createScene({ guard: l.guard || 'high' });
    scheduleRep(sc, l.alts[0], 1, { reaction: 0.6 });
    const m = sc.marks.find((k) => (k.kind === 'hit' && k.move === 'check pivot') || (k.kind === 'sim' && k.defence === 'check pivot'));
    assert.ok(m, l.id + ': the check hook is thrown');
    const r0 = sc.me.rootAt(m.t - 0.4), r1 = sc.me.rootAt(m.t + 0.6);
    const L = leftOf(r0.rot);
    const side = (r1.x - r0.x) * L[0] + (r1.z - r0.z) * L[1];
    assert.ok(side > 15, `${l.id}: I go left off his line (${side.toFixed(0)} cm)`);
    const turn = r1.rot - r0.rot;
    assert.ok(turn < -0.7 && turn > -1.6, `${l.id}: turned right 40-90° (${(turn * 57.3).toFixed(0)}°)`);
    const F = fwdOf(r0.rot);
    assert.ok(Math.abs((r1.x - r0.x) * F[0] + (r1.z - r0.z) * F[1]) < 30, l.id + ': a turn on the spot, not a walk');
  }
  // the usual pivot (pivot left: turning left, outside his lead foot) still goes right
  const sc = createScene({ guard: 'high' });
  scheduleRep(sc, [{ type: 'hit', punch: '1', step: 0 }, { type: 'hit', punch: '2', step: 0 }, { type: 'move', actor: 'me', move: 'pivot left', step: 1 }], 1, { reaction: 0.6 });
  const r0 = sc.me.rootAt(0.5), r1 = sc.me.rootAt(4);
  const L = leftOf(r0.rot);
  assert.ok((r1.x - r0.x) * L[0] + (r1.z - r0.z) * L[1] < -10, 'pivot left takes me to my right');
  assert.ok(r1.rot - r0.rot > 0.7, 'and turns me to my left');
});

test('pads: every punch of every drill lands on its pad, on the face of it and square to it', async () => {
  const { localJoints, toWorld, mittNormal } = await import('../js/engine/rig.js');
  const sweep = process.env.CORNER_PAD_SWEEP === '1';
  let n = 0, maxGap = 0, minCos = 1;
  const bad = [];
  for (const l of lessons()) {
    // Keep the original start phase and default pace too. The bounce
    // changes where the pad is as the glove begins its final approach.
    const cases = sweep
      ? ['fast', 'medium', 'slow'].flatMap(pace => [0.35, 0.45, 0.6, 0.85, 1.2].map(r => [0.5, pace, r]))
      : [[1, undefined, 0.6], [0.5, l.pace, 0.6], [0.5, 'fast', 0.35], [0.5, 'slow', 1.2]];
    for (const beats of l.alts) for (const [start, pace, reaction] of cases) {
      const sc = createScene({ guard: l.guard || 'high' });
      scheduleRep(sc, beats, start, { pace, reaction });
      for (const m of sc.marks.filter((k) => (k.kind === 'hit' || k.kind === 'sim') && k.coachHand)) {
        const p = m.kind === 'sim' ? m.mine : m.punch;
        const hk = (/^[135]/.test(p) !== !!m.switched) ? 'lHand' : 'rHand';
        const ms = sc.me.poseAt(m.t), cs = sc.coach.poseAt(m.t);
        const cJ = toWorld(localJoints(cs.pose), cs.root);
        const s = m.coachHand[0];
        const nrm = mittNormal(cs.fx[s + 'Mitt'] ?? 0, s, cJ, cs.root.rot);
        const M = cJ[s + 'Hand'], F = [M[0] + nrm[0] * 4, M[1] + nrm[1] * 4, M[2] + nrm[2] * 4];
        const H = toWorld(localJoints(ms.pose), ms.root)[hk];
        const gap = Math.hypot(H[0] - F[0], H[1] - F[1], H[2] - F[2]);
        // the glove's travel from my own arm (not my feet: a step-back jab still goes forward off the body)
        const a = localJoints(sc.me.poseAt(m.t - 0.03).pose)[hk], b = localJoints(ms.pose)[hk];
        const d = toWorld({ d: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] }, { x: 0, z: 0, rot: ms.root.rot }).d;
        const cos = -(d[0] * nrm[0] + d[1] * nrm[1] + d[2] * nrm[2]) / (Math.hypot(...d) || 1);
        if (!(gap <= 11 && cos >= 0.7)) bad.push(`${l.id} ${pace} ${reaction} ${p} ${gap.toFixed(1)} cm, square ${cos.toFixed(2)}`);
        maxGap = Math.max(maxGap, gap);
        minCos = Math.min(minCos, cos);
        n++;
      }
    }
  }
  if (sweep) console.log('Pad contacts', n, 'max gap (cm)', maxGap, 'minimum cosine', minCos);
  assert.ok(n > (sweep ? 19000 : 5000), 'punches checked ' + n);
  assert.deepEqual(bad.slice(0, 10), [], `${bad.length} punches off their pad`);
});

test('camera mode: his jab stops on my real catching glove; with no glove there, or on a hook, nothing changes', async () => {
  const { localJoints, toWorld, gloveStop, mittNormal, MITT_FACE } = await import('../js/engine/rig.js');
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (const id of ['ph-catch-shoot', 'hg-hook-block']) {
    const l = lessons().find((x) => x.id === id);
    const auto = createScene({ guard: l.guard || 'high' }); scheduleRep(auto, l.alts[0], 1, { reaction: 0.6 });
    const gh = createScene({ guard: l.guard || 'high' }); scheduleRep(gh, l.alts[0], 1, { reaction: 0.6, ghost: true });
    const t = auto.sounds.find((x) => x.name === 'hitMe').t;
    const msA = auto.me.poseAt(t), cs = gh.coach.poseAt(t), cJ = toWorld(localJoints(cs.pose), cs.root), msG = gh.me.poseAt(t);
    const side = cs.fx.lAtk ? 'l' : 'r';
    const face = (c, J) => { const n = mittNormal(0, side, J, c.root.rot); return J[side + 'Hand'].map((x, i) => x + n[i] * MITT_FACE); };
    const defending = toWorld(localJoints({ ...msG.pose, lh: msA.pose.lh, rh: msA.pose.rh }), msG.root);
    const idle = toWorld(localJoints(msG.pose), msG.root);
    const r0 = gloveStop(cs, cJ, idle);
    assert.ok(dist(face(r0, toWorld(localJoints(r0.pose), r0.root)), face(cs, cJ)) < 0.5, id + ': nothing to stop it on, it goes on');
    if (id === 'hg-hook-block') { const r = gloveStop(cs, cJ, defending); assert.equal(r, cs, 'a hook is not stopped like a straight'); continue; }
    const r = gloveStop(cs, cJ, defending);
    const gl = (J, g) => { const W = J[g + 'Hand'], E = J[g + 'El'], f = dist(W, E); return W.map((x, i) => x + (x - E[i]) / f * 5); };
    const F = face(r, toWorld(localJoints(r.pose), r.root));
    assert.ok(Math.min(dist(F, gl(defending, 'l')), dist(F, gl(defending, 'r'))) < 8, id + ': the pad meets the catching glove');
  }
});

test('pad catches meet the strike axis then give back, with synchronized hand recovery', () => {
  for (const digit of '123456') for (const suffix of ['', 'b']) {
    const punch = digit + suffix;
    const sc = createScene({ guard: 'high' });
    scheduleRep(sc, [{ type: 'hit', punch, step: 0 }], 1);
    const m = sc.marks.find(m => m.kind === 'hit');
    const strike = sc.me.actions.find(a => a.tag === 'punch');
    const fp = sc.fp.find(a => a.kind === 'punch');
    assert.equal(fp.hold, strike.hold);
    assert.equal(fp.fall, strike.fall);
    assert.equal(fp.hold, /[34]/.test(digit) ? 0.02 : 0.03);
    const meet = sc.coach.actions.find(a => a.tag === 'meet').add[m.coachHand];
    const recoil = sc.coach.actions.find(a => a.tag === 'impact').add[m.coachHand];
    assert.ok(meet.reduce((sum, v, i) => sum + v * recoil[i], 0) < 0);
    if (/[56]/.test(digit)) assert.ok(meet[1] < -1);
    if (/[34]/.test(digit)) assert.ok(Math.abs(meet[0]) > 1);
    const h = strike.strike[0] + 'Hand';
    const idle = createScene({ guard: 'high' });
    const gap = t => Math.hypot(...jointsAt(sc.me, t)[h].map((x, i) => x - jointsAt(idle.me, t)[h][i]));
    assert.ok(gap(m.t) > gap(m.t + 0.14), punch);
    assert.ok(gap(m.t + 0.3) < 0.001, punch);
  }
});

test('fast double jabs stay quick and level changes allow the target to travel', () => {
  for (const ghost of [false, true]) for (const next of ['1', '1b']) {
    const sc = createScene({ guard: 'high' });
    scheduleRep(sc, ['1', next].map(punch => ({ type: 'hit', punch, step: 0 })), 1, { pace: 'fast', speed: 2, ghost });
    const [a, b] = sc.marks;
    assert.ok(Math.abs(b.t - a.t - (next === '1' ? 0.24 : 0.31)) < 1e-6);
    assert.equal(sc.coach.poseAt(a.t).fx.lLabel, '1');
    assert.equal(sc.coach.poseAt(b.t).fx.lLabel, next.toUpperCase());
    if (ghost) assert.ok(!sc.me.actions.some(a => a.tag === 'punch'));
  }
});

test('the loaded knee reverses without a vertical velocity spike', () => {
  const { me } = createScene({ guard: 'high' });
  me.rhythm = null;
  me.phase = 0;
  const slope = Math.abs(me.bounceAt(0.001) - me.bounceAt(0)) / 0.001;
  assert.ok(slope < 1);
  assert.ok(me.bounceAt(0) < me.bounceAt(0.1));
});

test('the free wrist protects the moving cheek on both sides and at both levels', async () => {
  const { guardPose, punchPose } = await import('../js/engine/poses.js');
  const { localJoints } = await import('../js/engine/rig.js');
  const { mirrorPose } = await import('../js/engine/choreo.js');
  for (const guard of ['high', 'philly', 'long', 'cuban', 'peekaboo']) {
    const g = guardPose(guard);
    for (const digit of '123456') for (const suffix of ['', 'b']) {
      const p = { ...g, ...punchPose(g, digit + suffix).pose };
      for (const mirrored of [false, true]) {
        const j = localJoints(mirrored ? mirrorPose(p) : p);
        const right = /[135]/.test(digit) !== mirrored;
        const wrist = right ? j.rHand : j.lHand;
        const [x, y, z] = wrist.map((v, i) => v - j.head[i]);
        const label = [guard, digit + suffix, mirrored, x, y, z].join(' ');
        assert.ok(x * (right ? -1 : 1) > 10 && Math.abs(x) < 16, label);
        assert.ok(y > -13 && y < -6 && z > 5 && z < 15, label);
      }
    }
  }
});

test('the boxer and holder stay continuous at both ends of scheduled moves across the drill library', () => {
  const keys = ['head', 'lSh', 'rSh', 'lHand', 'rHand', 'lAnk', 'rAnk', 'lToe', 'rToe'];
  for (const lesson of lessons()) for (const beats of lesson.alts) {
    for (const [pace, reaction] of [[lesson.pace, 0.6], ['fast', 0.35], ['slow', 1.2]]) {
      const sc = createScene({ guard: lesson.guard });
      scheduleRep(sc, beats, 0.5, { pace, reaction });
      for (const actor of ['me', 'coach']) {
        const track = sc[actor];
        for (const m of track.roots.slice(1)) for (const t of [m.t0, m.t0 + m.dur]) {
          const before = jointsAt(track, t - 1e-6), after = jointsAt(track, t + 1e-6);
          for (const k of keys) {
            const a = before[k], b = after[k];
            const jump = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
            assert.ok(jump < 0.01, lesson.id + ' ' + pace + ' ' + actor + ' ' + k + ' at ' + t + ' jumps ' + jump);
          }
        }
      }
    }
  }
});
