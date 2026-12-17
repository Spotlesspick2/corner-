// Shared by the menu and the player. Manual speed controls are still available.
import { makeTimeline } from './timer.js';
import { PAD_PLAN } from '../content/library.js';

export const steadyPads = settings => settings.level <= 2 || settings.pace === 'slow';

export function padLesson(settings, lesson) {
  const steady = steadyPads(settings);
  const pace = !steady && lesson.pace === 'fast' ? 'fast' : settings.pace || 'medium';
  const next = steady ? 'REPEAT' : 'FAST';
  const w = PAD_PLAN;
  return makeTimeline([
    { type: 'prep', dur: 4 },
    { type: 'work', dur: w.medium, pace, label: pace.toUpperCase(), fb: 0.6 },
    { type: 'rest', dur: w.rest, next },
    { type: 'work', dur: w.fast, pace: steady ? pace : 'fast', label: next, fb: steady ? 0.6 : 1 },
    { type: 'rest', dur: w.rest, next: steady ? 'MIXED' : 'MIXED · under pressure' },
    { type: 'work', dur: w.mixed, pace: steady ? pace : 'medium', label: 'MIXED', fb: steady ? 0.6 : 1.2, mix: true },
  ], { warn: 10 });
}

export function padRounds(settings, options) {
  const steady = steadyPads(settings);
  const open = (options.auto || options.defence) && !options.rounds && !steady;
  const n = open ? 30 : options.rounds || 3;
  const work = options.work || settings.roundLen || 120;
  const rest = options.rest || settings.restLen || 60;
  const segs = [{ type: 'prep', dur: 5 }];
  for (let i = 1; i <= n; i++) {
    const pace = !steady && !open && i === n ? 'fast' : settings.pace || 'medium';
    segs.push({ type: 'work', dur: work, pace, label: open ? `ROUND ${i}` : `ROUND ${i}/${n}`, fb: 1, mix: true, free: true });
    if (i < n) segs.push({ type: 'rest', dur: rest, next: `ROUND ${i + 1}` });
  }
  return makeTimeline(segs, { warn: 10 });
}

export function repPace(settings, lesson, seg, elapsed, auto) {
  if (steadyPads(settings)) return seg.pace;
  if (lesson.continuous && elapsed > seg.dur / 2) return 'fast';
  if (!seg.mix && lesson.pace === 'fast') return 'fast';
  if (auto && seg.dur - elapsed < 30) return 'fast';
  return seg.pace;
}

// The session clock stops for pauses and calibration, but it jumps forward
// on Skip. Keep the unplayed tail of each segment out of the training log.
export function practiceTime(tl, elapsed, skipped) {
  const end = Math.max(0, Math.min(tl.total, elapsed));
  let seconds = 0, work = 0, rounds = 0;
  for (const [i, seg] of tl.segs.entries()) {
    const played = Math.max(0, Math.min(end - seg.t0, seg.dur - (skipped.get(i) || 0)));
    seconds += played;
    if (seg.type === 'work') {
      work += played;
      if (!skipped.has(i) && end >= seg.t1) rounds++;
    }
  }
  return { mins: seconds / 60, work, rounds, complete: end === tl.total && rounds === tl.rounds };
}
