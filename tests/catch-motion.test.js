import test from 'node:test';
import assert from 'node:assert/strict';
import { lessons } from '../js/content/library.js';
import { createScene, scheduleRep, mirrorPose, jointsAt } from '../js/engine/choreo.js';
import { mittFacing, mittNormal, v } from '../js/engine/rig.js';
import { faceMotion } from '../js/engine/human.js';

function facing(coach, t, side) {
  const { fx, root } = coach.poseAt(t);
  return mittFacing(fx, side, jointsAt(coach, t), root.rot);
}

test('mitt turns are continuous through every course cue and keep the authored catch angle', () => {
  let transitions = 0, hits = 0;
  for (const l of lessons()) for (const beats of l.alts) {
    const sc = createScene({ guard: l.guard });
    scheduleRep(sc, beats, 0.5, { reaction: 0.6, pace: l.pace });
    for (const f of sc.coach.fx) if (f.key.endsWith('Mitt')) {
      for (const t of [f.t0, f.t1]) {
        const side = f.key[0];
        const a = facing(sc.coach, t - 1e-6, side), b = facing(sc.coach, t + 1e-6, side);
        assert.ok(v.dot(a, b) > Math.cos(0.01 * Math.PI / 180), l.id + ' at ' + t);
        transitions++;
      }
    }
    for (const m of sc.marks) if (m.kind === 'hit') {
      const s = m.coachHand[0], j = jointsAt(sc.coach, m.t);
      const expected = mittNormal(m.orient, s, j, sc.coach.rootAt(m.t).rot);
      assert.ok(v.dot(facing(sc.coach, m.t, s), expected) > 0.999999, l.id);
      hits++;
    }
  }
  assert.ok(transitions > 3500 && hits > 1000);
});

test('each kind of mitt faces the same punch after a reflection and a backwards seek', () => {
  const { coach } = createScene();
  const reflect = ([x, y, z]) => [-x, y, z];
  for (const side of ['l', 'r']) for (let code = 0; code <= 5; code++) {
    const t0 = code + 1;
    coach.addMitt(side, code, t0, 0.2, t0 + 0.4);
    const first = facing(coach, t0 + 0.1, side);
    for (const dt of [0.65, 0.55, 0.4, 0.1, 0]) {
      const t = t0 + dt, j = jointsAt(coach, t), { fx, root } = coach.poseAt(t);
      const mirror = { lSh: reflect(j.lSh), rSh: reflect(j.rSh) };
      const n = mittFacing(fx, side, mirror, -root.rot, true);
      assert.ok(v.dot(n, reflect(facing(coach, t, side))) > 0.999999);
    }
    assert.deepEqual(facing(coach, t0 + 0.1, side), first);
  }
});

test('a high guard travels with the jaw during rolls and uppercuts', () => {
  for (const switched of [false, true]) for (const punch of ['3', '4', '5', '6', '5b', '6b']) {
    const sc = createScene({ guard: 'high' });
    if (switched) {
      sc.me.base = mirrorPose(sc.me.base);
      sc.switched = true;
    }
    const roll = punch === '3' || punch === '4';
    const beat = roll ? { type: 'incoming', defence: punch === '3' ? 'roll left' : 'roll right' } : { type: 'hit' };
    scheduleRep(sc, [{ ...beat, punch, step: 0 }], 1, { reaction: 0.6, keepSwitched: true });
    const a = sc.me.actions.find(a => a.tag === (roll ? 'defence' : 'punch'));
    for (let i = 0; i <= 40; i++) {
      const j = jointsAt(sc.me, a.t0 + a.rise * i / 40);
      for (const s of ['l', 'r']) if (s + 'h' !== a.strike) {
        const offset = j.head[1] - j[s + 'Hand'][1];
        assert.ok(offset >= 6 && offset <= 14, punch + ' ' + s + ' ' + offset);
      }
    }
  }
});

test('a roll or a catch keeps eyes open without triggering an extra exhale', () => {
  const t = 2.92;
  for (const [tag, rise, u] of [['defence', 0.32, 0.65], ['meet', 0.07, 1]]) {
    const actions = [{ tag, rise, t0: t - u * rise }];
    const idle = faceMotion(t, 0), active = faceMotion(t, 0, actions);
    assert.equal(active.blink, 0);
    assert.equal(active.gaze, 0);
    assert.equal(active.exhale, idle.exhale);
    assert.deepEqual(faceMotion(t + 0.25, 0, actions), faceMotion(t + 0.25, 0));
  }
});

test('the holder leaves room for a bent elbow through a hook or uppercut catch', () => {
  for (const guard of ['high', 'philly', 'long', 'peekaboo', 'cuban']) {
    for (const switched of [false, true]) for (const digit of '3456') for (const level of ['', 'b']) {
      const sc = createScene({ guard }), punch = digit + level;
      if (switched) {
        sc.me.base = mirrorPose(sc.me.base);
        sc.switched = true;
      }
      scheduleRep(sc, [{ type: 'hit', punch, step: 0 }], 1, { keepSwitched: true });
      const m = sc.marks.find(m => m.kind === 'hit');
      const s = sc.me.actions.find(a => a.tag === 'punch').strike[0];
      for (let ms = 0; ms <= 50; ms += 5) {
        const j = jointsAt(sc.me, m.t + ms / 1000), elbow = j[s + 'El'];
        const u = v.norm(v.sub(j[s + 'Sh'], elbow)), f = v.norm(v.sub(j[s + 'Hand'], elbow));
        assert.ok(v.dot(u, f) > Math.cos(135 * Math.PI / 180), guard + ' ' + punch + ' ' + ms);
      }
      const n = facing(sc.coach, m.t, m.coachHand[0]);
      const relative = t => v.sub(jointsAt(sc.me, t)[s + 'Hand'], jointsAt(sc.coach, t)[m.coachHand[0] + 'Hand']);
      const gap = v.dot(n, v.sub(relative(m.t + 0.03), relative(m.t)));
      assert.ok(gap > 0 && gap < 4, guard + ' ' + punch + ' ' + gap);
    }
  }
});

test('a second target can appear during a fast catch without pulling the first mitt back', () => {
  const l = lessons().find(x => x.id === 'ph-pull-6');
  const build = beats => {
    const sc = createScene({ guard: l.guard });
    scheduleRep(sc, beats, 0.5, { pace: 'fast', reaction: 0.6 });
    return sc;
  };
  const beats = l.alts[0], sc = build(beats), single = build(beats.slice(0, -1));
  const m = sc.marks.find(m => m.kind === 'hit');
  const wrist = m.coachHand[0] + 'Hand';
  for (let ms = -40; ms <= 30; ms += 5) {
    const t = m.t + ms / 1000;
    const one = jointsAt(single.coach, t), two = jointsAt(sc.coach, t);
    assert.ok(v.len(v.sub(one[wrist], two[wrist])) < 0.01);
  }
});
