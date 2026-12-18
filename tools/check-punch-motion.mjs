// Headless pose audit. Times are relative to the pad mark. Joint positions
// use cm. Compare revisions with the same copy of this tool in each tree.
import { lessons } from '../js/content/library.js';
import { createScene, jointsAt, mirrorPose, scheduleRep } from '../js/engine/choreo.js';
import { boneFrames } from '../js/engine/human.js';
import { mittNormal, v } from '../js/engine/rig.js';

function degrees(cos) {
  return Math.acos(Math.min(1, Math.max(-1, cos))) * 180 / Math.PI;
}

function rotation(a, b) {
  const trace = v.dot(a.X, b.X) + v.dot(a.Y, b.Y) + v.dot(a.Z, b.Z);
  return degrees((trace - 1) / 2);
}

function frames(track, t) {
  return boneFrames(jointsAt(track, t), track.poseAt(t).pose);
}

function stationary() {
  let largest = 0, cases = 0, bent = 0, extended = 0, maxElbow = 0;
  const peaks = {};
  for (const guard of ['high', 'philly', 'long', 'peekaboo', 'cuban']) {
    for (const switched of [false, true]) for (const digit of '123456') for (const suffix of ['', 'b']) {
      const punch = digit + suffix, sc = createScene({ guard });
      if (switched) {
        sc.me.base = mirrorPose(sc.me.base);
        sc.switched = true;
      }
      scheduleRep(sc, [{ step: 0, type: 'hit', punch }], 1, { keepSwitched: true });
      const action = sc.me.actions.find(a => a.tag === 'punch');
      const t = action.t0 + action.rise, side = action.strike[0];
      let prev = frames(sc.me, t - 0.201), peak = 0, when = 0, elbow = 0;
      for (let ms = -200; ms <= 300; ms++) {
        const at = t + ms / 1000, current = frames(sc.me, at);
        for (const hand of ['lHand', 'rHand']) {
          const angle = rotation(prev[hand], current[hand]);
          largest = Math.max(largest, angle);
          if (hand[0] === side && angle > peak) { peak = angle; when = ms; }
        }
        prev = current;
        if (digit >= '3' && ms >= 0 && ms <= 50 && ms % 5 === 0) {
          const j = jointsAt(sc.me, at), e = j[side + 'El'];
          const axis = key => v.norm(v.sub(j[side + key], e));
          elbow = Math.max(elbow, degrees(v.dot(axis('Sh'), axis('Hand'))));
        }
      }
      if (guard === 'high' && !switched && !suffix) peaks[punch] = when;
      if (digit >= '3') {
        bent++;
        maxElbow = Math.max(maxElbow, elbow);
        if (elbow > 155) extended++;
      }
      cases++;
    }
  }
  console.log('Single shots', cases, 'maximum degrees per ms', largest.toFixed(3));
  console.log('High guard head shots · peak rotation offset (ms)', peaks);
  console.log('Bent-arm shots', bent, 'over 155°', extended, 'maximum angle', maxElbow.toFixed(1));
}

function course() {
  const turns = [], gaps = [];
  for (const lesson of lessons()) for (const beats of lesson.alts) {
    const sc = createScene({ guard: lesson.guard });
    scheduleRep(sc, beats, 0.5, { pace: lesson.pace, reaction: 0.6 });
    for (const m of sc.marks) {
      if (m.kind !== 'hit' || !m.coachHand) continue;
      // Windows around consecutive hits may overlap. Each hit gets
      // exactly 28 intervals for both hands, including recovery.
      let prev = frames(sc.me, m.t - 12 / 60);
      for (let k = -11; k <= 16; k++) {
        const current = frames(sc.me, m.t + k / 60);
        for (const hand of ['lHand', 'rHand']) turns.push(rotation(prev[hand], current[hand]));
        prev = current;
      }
      if (m.punch === '3') {
        const mitt = m.coachHand[0], glove = m.switched ? 'rHand' : 'lHand';
        const n = mittNormal(m.orient, mitt, jointsAt(sc.coach, m.t), sc.coach.rootAt(m.t).rot);
        const gap = t => v.dot(n, v.sub(jointsAt(sc.me, t)[glove], jointsAt(sc.coach, t)[mitt + 'Hand']));
        gaps.push(gap(m.t + 0.03) - gap(m.t));
      }
    }
  }
  turns.sort((a, b) => a - b);
  gaps.sort((a, b) => a - b);
  console.log('Hand turns at 60 Hz', turns.length, 'p95 and max (degrees)',
    turns[Math.floor(0.95 * (turns.length - 1))].toFixed(2), turns.at(-1).toFixed(2));
  console.log('Lead hooks', gaps.length, 'median separation increase at 30 ms (cm)',
    ((gaps[Math.floor(gaps.length / 2)] + gaps[Math.floor((gaps.length - 1) / 2)]) / 2).toFixed(2));
}

stationary();
course();
