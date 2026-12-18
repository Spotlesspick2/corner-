import { lessons } from '../js/content/library.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createScene, jointsAt, mirrorPose, scheduleRep } from '../js/engine/choreo.js';
import { BONES, localJoints } from '../js/engine/rig.js';
import { Person3D } from '../js/engine/render3d.js';
import { myStyle } from '../data/coaches.js';
import { Vector3 } from '../vendor/three.min.js';

function footwork(move, guard = 'high', switched = false) {
  const sc = createScene({ guard, myRoot: { x: 28, z: -45, rot: 1.04 } });
  if (switched) {
    sc.me.base = mirrorPose(sc.me.base);
    sc.switched = true;
  }
  scheduleRep(sc, [{ type: 'move', actor: 'me', move, step: 0 }], 1, { reaction: 0.6, keepSwitched: true });
  const { t0, dur } = sc.me.roots[1];
  return { track: sc.me, time: u => t0 + u * dur };
}

test('lead ball stays planted while the rear boot swings around it in either stance', () => {
  for (const guard of ['high', 'philly', 'peekaboo', 'long', 'cuban']) {
    for (const switched of [false, true]) {
      const [lead, rear] = switched ? ['r', 'l'] : ['l', 'r'];
      for (const move of ['pivot left', 'pivot right', 'check pivot', 'pivot 90', 'pivot 90 right']) {
        const { track, time } = footwork(move, guard, switched);
        let pivot, radius;
        for (let i = 0; i <= 100; i++) {
          const j = jointsAt(track, time(i / 100));
          const ankle = j[lead + 'Ank'], toe = j[lead + 'Toe'], other = j[rear + 'Ank'];
          const ball = [0, 2].map(k => ankle[k] + (toe[k] - ankle[k]) * BONES.ballFraction);
          pivot ??= ball;
          assert.ok(Math.hypot(ball[0] - pivot[0], ball[1] - pivot[1]) < 0.01, guard + ' ' + move);
          const r = Math.hypot(other[0] - pivot[0], other[2] - pivot[1]);
          radius ??= r;
          assert.ok(Math.abs(r - radius) < 0.25, guard + ' ' + move + ' radius ' + r);
          assert.equal(toe[1], 0.5);
          if (i === 50) {
            assert.ok(j[lead + 'Heel'][1] > 1.5);
            assert.ok(j[rear + 'Toe'][1] > 3);
          }
        }
      }
    }
  }
});

test('travelling steps lift the correct shoe first and settle without a vertical snap', () => {
  for (const [move, first] of [['step in', 'l'], ['step back', 'r'], ['step left', 'l'], ['step right', 'r']]) {
    const { track, time } = footwork(move);
    const next = first === 'l' ? 'r' : 'l';
    for (const [u, moving, planted] of [[0.25, first, next], [0.75, next, first]]) {
      const j = jointsAt(track, time(u));
      assert.equal(j[planted + 'Toe'][1], 0.5);
      assert.ok(j[moving + 'Toe'][1] > 3);
      assert.equal(j[moving + 'Heel'][1], j[moving + 'Toe'][1]);
    }
    for (const [side, start, end] of [[first, 0, 0.5], [next, 0.5, 1]]) {
      for (const u of [start + 0.001, end - 0.001]) {
        assert.ok(jointsAt(track, time(u))[side + 'Toe'][1] < 0.501);
      }
    }
    const sample = track.poseAt(time(0.31)).pose;
    const mirrored = localJoints(mirrorPose(sample), 0.8);
    assert.ok(mirrored[next + 'Toe'][1] > 2.4);
    assert.equal(mirrored[first + 'Toe'][1], 0.4);
  }
});

test('step and follow keeps one forefoot down and lifts the heel through release and landing', () => {
  for (const guard of ['high', 'philly', 'peekaboo', 'long', 'cuban']) {
    for (const switched of [false, true]) for (const move of ['step in', 'step back', 'step left', 'step right']) {
      const { track, time } = footwork(move, guard, switched);
      const highest = { l: 0, r: 0 }, clear = { l: 0, r: 0 };
      for (let i = 0; i <= 100; i++) {
        const j = jointsAt(track, time(i / 100));
        assert.equal(Math.min(j.lToe[1], j.rToe[1]), 0.5, move);
        for (const side of ['l', 'r']) {
          const gap = j[side + 'Toe'][1] - 0.5;
          highest[side] = Math.max(highest[side], gap);
          if (gap > 2) clear[side]++;
          if (i % 50 === 12 || i % 50 === 38) {
            if (gap > 0.5) assert.ok(j[side + 'Heel'][1] > j[side + 'Toe'][1] + 0.5);
          }
        }
      }
      for (const side of ['l', 'r']) {
        assert.ok(highest[side] > 5 && highest[side] <= 6, move + ' ' + highest[side]);
        assert.ok(clear[side] >= 30, move);
      }
    }
  }
});

test('view-only following moves the feet without mutating the shared hip or pad height', () => {
  const { coach } = createScene();
  const { pose, root } = coach.poseAt(1);
  const original = structuredClone(pose);
  const view = { ...pose, lf: pose.lf.slice(), rf: pose.rf.slice() };
  const to = { ...root, x: root.x + 32 };
  coach._plantFeet(view, 1, { ...root, x: root.x + 8, stepU: 0.25 },
    { from: root, to, dur: 0.4, t0: 0.9, lift: 5 });
  assert.deepEqual(pose, original);
  assert.ok(view.lLift > 0 || view.rLift > 0);
});

test('Performance sole clears the floor on a step and rolls onto its front during a pivot', () => {
  const actor = new Person3D(myStyle(), { lowPower: true });
  const point = new Vector3();
  for (const move of ['step in', 'pivot 90']) {
    const { track, time } = footwork(move);
    const t = time(move === 'step in' ? 0.31 : 0.5);
    const j = jointsAt(track, t), sample = track.poseAt(t);
    actor.update(j, sample.root, {}, sample.pose, t, sample);
    const boot = actor.p.lShoe;
    assert.equal(boot.geometry, actor.p.rShoe.geometry);
    assert.ok(boot.geometry.index.count / 3 < 500);
    boot.updateMatrixWorld(true);
    const pos = boot.geometry.getAttribute('position');
    let min = Infinity;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(boot.matrixWorld);
      min = Math.min(min, point.y);
    }
    assert.ok(Math.abs(min - (j.lToe[1] - 0.5)) < 0.01);
    if (move === 'pivot 90') assert.ok(boot.localToWorld(point.set(0, 0, -12.8)).y > 1);
  }
});

function strikeScene(guard, switched, punch, move, counter = false) {
  const sc = createScene({ guard });
  if (switched) {
    sc.me.base = mirrorPose(sc.me.base);
    sc.switched = true;
  }
  const beat = counter ? { type: 'sim', punch: '1', mine: punch, defence: move } : { type: 'hit', punch, move };
  scheduleRep(sc, [{ ...beat, step: 0 }], 1, { reaction: 0.6, keepSwitched: true });
  return sc;
}

function forefoot(j, side) {
  const ankle = j[side + 'Ank'], toe = j[side + 'Toe'];
  return [0, 2].map(k => ankle[k] + (toe[k] - ankle[k]) * BONES.ballFraction);
}

const guards = ['high', 'philly', 'peekaboo', 'long', 'cuban'];

test('stationary strikes turn on the ball and recover without dragging either shoe', () => {
  for (const guard of guards) for (const switched of [false, true]) {
    for (const punch of ['1', '2', '3', '4', '5', '6', '2b', '3b', '4b']) {
      const { me } = strikeScene(guard, switched, punch);
      const a = me.actions.find(a => a.tag === 'punch');
      const start = jointsAt(me, a.t0);
      for (let i = 0; i <= 40; i++) {
        const j = jointsAt(me, a.t0 + (a.t1 - a.t0) * i / 40);
        for (const s of ['l', 'r']) {
          const [x, z] = forefoot(start, s), [u, v] = forefoot(j, s);
          assert.ok(Math.hypot(x - u, z - v) < 0.01, guard + ' ' + punch);
          assert.equal(j[s + 'Toe'][1], 0.5);
        }
      }
      if ('2346'.includes(punch[0])) {
        const s = (punch[0] === '3') !== switched ? 'l' : 'r';
        const j = jointsAt(me, a.t0 + a.rise);
        assert.ok(j[s + 'Heel'][1] > 1.5);
        assert.ok(Math.abs(j[s + 'Ank'][0] - start[s + 'Ank'][0]) > 4);
      }
    }
  }
});

test('step-cross and stepping hook keep the turn through landing and respect leg reach', () => {
  for (const guard of guards) for (const switched of [false, true]) {
    for (const move of ['step in', 'step back', 'step left', 'step right']) for (const punch of ['2', '3']) {
      const { me } = strikeScene(guard, switched, punch, move);
      const a = me.actions.find(a => a.tag === 'punch'), m = me.roots[1];
      const key = (punch === '3') !== switched ? 'lfa' : 'rfa';
      assert.ok(Math.abs(me.poseAt(a.t0 + a.rise).pose[key] - a.pose[key]) < 1e-6);
      for (const t of [m.t0, m.t0 + m.dur]) {
        const before = jointsAt(me, t - 1e-6), after = jointsAt(me, t + 1e-6);
        for (const k of ['lToe', 'rToe', 'lAnk', 'rAnk']) {
          assert.ok(before[k].every((v, i) => Math.abs(after[k][i] - v) < 0.001), move + ' ' + k);
        }
      }
      for (let i = 0; i <= 40; i++) {
        const { pose } = me.poseAt(m.t0 + m.dur * i / 40);
        const j = localJoints(pose);
        for (const s of ['l', 'r']) {
          assert.ok(Math.abs(j[s + 'Ank'][1] - BONES.ankle - pose[s + 'f'][1]) < 0.01, guard + ' ' + move);
        }
      }
    }
  }
});

test('check hooks and simultaneous counters turn once around the correct lead shoe', () => {
  for (const switched of [false, true]) for (const counter of [false, true]) {
    const { me, fp } = strikeScene('high', switched, '3', 'check pivot', counter);
    const m = me.roots[1], lead = switched ? 'r' : 'l';
    assert.equal(me.actions.find(a => a.tag === 'punch').strike, lead + 'h');
    assert.equal(fp.find(a => a.kind === 'punch').hand, lead);
    const [x, z] = forefoot(jointsAt(me, m.t0 - 0.1), lead);
    let last;
    for (let i = -10; i <= 120; i++) {
      const t = m.t0 + i * m.dur / 100;
      const [u, v] = forefoot(jointsAt(me, t), lead);
      assert.ok(Math.hypot(x - u, z - v) < 0.01);
      const { root, pose } = me.poseAt(t);
      const yaw = (switched ? 1 : -1) * (root.rot - m.from.rot) - pose[lead + 'fa'];
      assert.ok(last === undefined || yaw >= last - 1e-6, 'shoe must not reverse at recovery');
      last = yaw;
    }
    assert.ok(last > 0.8);
  }
});

test('stance switches pass through a compact guard and replay the same in reverse order', () => {
  for (const guard of guards) {
    const sc = createScene({ guard });
    scheduleRep(sc, [{ type: 'move', actor: 'me', move: 'switch step', step: 0 }], 1);
    const moves = sc.me.roots.slice(1);
    assert.equal(moves.length, 2);
    for (const { t0, dur } of moves) {
      const middle = t0 + dur / 2, j = jointsAt(sc.me, middle);
      const a = jointsAt(sc.me, middle - 1e-6), b = jointsAt(sc.me, middle + 1e-6);
      for (const key of ['lHand', 'rHand', 'lSh', 'rSh', 'head', 'hip']) {
        assert.ok(a[key].every((x, i) => Math.abs(b[key][i] - x) < 0.001), guard + ' ' + key);
      }
      assert.ok(j.lHand[1] > j.hip[1] + 47 && j.rHand[1] > j.hip[1] + 47);
      assert.ok(Math.abs(j.lHand[0] - j.rHand[0]) > 19);
      const before = sc.me.poseAt(t0 - 0.001).pose, after = sc.me.poseAt(t0 + dur + 0.001).pose;
      assert.ok(before.hipYaw * after.hipYaw < 0);
      assert.deepEqual(jointsAt(sc.me, middle), j);
    }
  }
});

test('footsteps match the landing windows and the planted pivot shoe only scuffs', () => {
  for (const move of ['step in', 'step back', 'pivot 90', 'switch step']) {
    const sc = createScene({ guard: 'high' });
    // Isolate the boxer. The holder can now follow during the switch back.
    sc.coach.onMove = null;
    scheduleRep(sc, [{ type: 'move', actor: 'me', move, step: 0 }], 1);
    for (const m of sc.me.roots.slice(1)) {
      const sounds = sc.sounds.filter(s => s.name === 'step' && s.t > m.t0 && s.t <= m.t0 + m.dur + 1e-6);
      assert.equal(sounds.length, 2, move);
      const pivot = move === 'pivot 90';
      const first = move === 'step back' || m === sc.me.roots[2] ? 'r' : 'l';
      assert.equal(!!sounds[0].pivot, pivot);
      if (pivot) assert.ok(jointsAt(sc.me, sounds[0].t).rToe[1] > 3);
      else assert.ok(jointsAt(sc.me, sounds[0].t)[first + 'Toe'][1] < 0.501);
      assert.ok(Math.abs(sounds[1].t - m.t0 - m.dur) < 1e-6);
      assert.ok(!sounds[1].pivot);
    }
  }
  const sc = createScene();
  sc.me.moveRoot(1, 0.3, { x: 30 }, { quiet: true });
  assert.deepEqual(sc.sounds, []);
});

test('the holder takes one lead step with clearance and only one retreat after a hook', () => {
  for (const [punch, defence] of [['1', 'slip left'], ['2', 'catch'], ['3', 'block'], ['4', 'roll left']]) {
    const sc = createScene();
    scheduleRep(sc, [{ type: 'incoming', punch, defence, step: 0 }], 1, { reaction: 0.6 });
    const a = sc.coach.actions.find(a => a.tag === 'attack');
    const at = t => jointsAt(sc.coach, t).lToe;
    if (punch === '1' || punch === '2') {
      const start = at(a.t0);
      assert.ok(at(a.t0 + 0.35 * a.rise)[1] > 2);
      assert.ok(Math.abs(at(a.t0 + a.rise)[2] - start[2] - 14) < 0.01);
      assert.equal(at(a.t0 + a.rise)[1], 0.5);
      assert.ok(at(a.t1 - a.fall * 0.425)[1] > 2);
      assert.ok(Math.abs(at(a.t1)[2] - start[2]) < 0.01);
    } else {
      const steps = sc.coach.roots.slice(1);
      assert.equal(steps.length, 2);
      assert.equal(sc.sounds.filter(s => s.name === 'step').length, 4);
      assert.ok(steps[1].t0 > steps[0].t0 + steps[0].dur);
      for (const { t0, dur } of steps) for (const t of [t0, t0 + dur]) {
        const before = at(t - 1e-6), after = at(t + 1e-6);
        assert.ok(before.every((x, i) => Math.abs(after[i] - x) < 0.001));
      }
    }
  }
});

test('foot and switch feints lift the lead shoe and leave the rear foot in place', () => {
  for (const switched of [false, true]) for (const feint of ['foot', 'switch']) {
    const sc = createScene();
    if (switched) { sc.me.base = mirrorPose(sc.me.base); sc.switched = true; }
    scheduleRep(sc, [{ type: 'feint', feint, step: 0 }], 1, { keepSwitched: true });
    const a = sc.me.actions.find(a => a.tag === 'feint');
    const start = jointsAt(sc.me, a.t0), peak = jointsAt(sc.me, a.t0 + a.rise);
    const [front, rear] = switched ? ['rToe', 'lToe'] : ['lToe', 'rToe'];
    assert.ok(peak[front][1] > 2);
    assert.ok(Math.abs(peak[front][2] - start[front][2]) <= 8.01);
    assert.deepEqual(start[rear], peak[rear]);
    assert.deepEqual(jointsAt(sc.me, a.t1)[front], start[front]);
  }
});

test('angled exits step off with the near foot and never skate the supporting shoe', () => {
  for (const guard of guards) for (const switched of [false, true]) {
    for (const move of ['step off left', 'step off right', 'roll out left', 'roll out right', 'step around', 'l-step', 'l-step right']) {
      const { track, time } = footwork(move, guard, switched);
      const first = move.startsWith('l-step') ? (switched ? 'l' : 'r') : move.endsWith('right') ? 'r' : 'l';
      const label = [guard, move, switched].join(' ');
      let prev = jointsAt(track, time(0));
      const lifted = new Set();
      for (let i = 1; i <= 100; i++) {
        const j = jointsAt(track, time(i / 100));
        assert.equal(Math.min(j.lToe[1], j.rToe[1]), 0.5, label);
        for (const side of ['l', 'r']) {
          if (j[side + 'Toe'][1] > 1) lifted.add(side);
          if (j[side + 'Toe'][1] !== 0.5 || prev[side + 'Toe'][1] !== 0.5) continue;
          const a = forefoot(prev, side), b = forefoot(j, side);
          const slide = Math.hypot(a[0] - b[0], a[1] - b[1]);
          assert.ok(slide < 0.01, label + ' slide ' + slide);
        }
        prev = j;
      }
      assert.deepEqual([...lifted], [first, first === 'l' ? 'r' : 'l'], label);
    }
  }
});

test('the L-step retreats before turning and sounds each landing in order', () => {
  for (const move of ['l-step', 'l-step right']) {
    const sc = createScene({ guard: 'philly', myRoot: { x: 0, z: 0, rot: 0 } });
    sc.coach.onMove = null;
    scheduleRep(sc, [{ type: 'move', actor: 'me', move, step: 0 }], 1);
    const { t0, dur } = sc.me.roots[1];
    assert.deepEqual(sc.floor[0].corner, [0, -24]);
    const back = sc.me.rootAt(t0 + 0.19 * dur);
    assert.ok(back.z < -4 && back.x === 0 && back.rot === 0);
    const sounds = sc.sounds.filter(s => s.name === 'step');
    const sides = move === 'l-step' ? ['r', 'l', 'r'] : ['r', 'l'];
    assert.equal(sounds.length, sides.length);
    for (const [i, s] of sounds.entries()) {
      assert.ok(!s.pivot && (!i || s.t > sounds[i - 1].t));
      assert.ok(jointsAt(sc.me, s.t - 0.05)[sides[i] + 'Toe'][1] > 1);
      assert.ok(jointsAt(sc.me, s.t)[sides[i] + 'Toe'][1] < 0.501);
    }
    const t = t0 + dur * 0.62;
    const sample = jointsAt(sc.me, t);
    jointsAt(sc.me, t0 + dur + 1);
    assert.deepEqual(jointsAt(sc.me, t), sample);
  }
});

test('the holder regains range in steps and keeps the supporting boot planted', () => {
  for (const id of ['cu-flurry-90', 'sv-block-pivot-fast', 'ph-ropes', 'hg-shell-pivot']) {
    const lesson = lessons().find(l => l.id === id);
    for (const beats of lesson.alts) {
      const sc = createScene({ guard: lesson.guard });
      const end = scheduleRep(sc, beats, 0.5, { pace: lesson.pace, reaction: 0.6 });
      const moves = sc.coach.roots.slice(1);
      assert.ok(moves.length > 1);
      for (const [i, r] of moves.entries()) {
        assert.ok(Math.hypot(r.to.x - r.from.x, r.to.z - r.from.z) <= 46, id);
        assert.ok(r.t0 + r.dur <= (moves[i + 1]?.t0 ?? end) + 1e-6);
        const plan = sc.coach._stepPlan(r);
        for (const f of ['l', 'r']) {
          let planted;
          const [takeoff, landing] = plan.win[f + 'f'] || plan.win.other;
          assert.ok(sc.sounds.some(s => s.name === 'step' && Math.abs(s.t - r.t0 - landing * r.dur) < 1e-6));
          for (let frame = 0; frame <= 60; frame++) {
            const u = frame / 60;
            if (u > takeoff && u < landing) { planted = null; continue; }
            const j = jointsAt(sc.coach, r.t0 + u * r.dur);
            const ankle = j[f + 'Ank'], toe = j[f + 'Toe'];
            if (toe[1] > 0.5) { planted = null; continue; }
            const ball = [0, 2].map(k => ankle[k] + BONES.ballFraction * (toe[k] - ankle[k]));
            planted ??= ball;
            assert.ok(Math.hypot(ball[0] - planted[0], ball[1] - planted[1]) < 0.01, id);
          }
        }
      }
    }
  }
});
