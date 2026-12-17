// Scheduled work is proportional to the new events since the previous tick.
// A pause discards pending speech and seeks back to the first unplayed cue.
export function roundCursor(items) {
  let index = 0;
  return {
    seek(t) {
      index = 0;
      while (index < items.length && items[index].t <= t) index++;
    },
    advance(t, until, emit) {
      while (index < items.length && items[index].t <= until) {
        const item = items[index++];
        if (item.t >= t - 1) emit(item);
      }
    },
  };
}

// Availability is a proxy for coverage, never a claim of sensor accuracy.
// Both hands must be trackable. Never convert a long stall into observed time.
export function handsVisible(analyser, now) {
  if (!analyser?.ready || !analyser.visible(now)) return false;
  const arms = analyser.frames.at(-1)?.arms;
  return !!(arms?.l.ok && arms?.r.ok);
}

export function roundCounts(tl) {
  const work = tl.segs.filter(s => s.type === 'work');
  const counts = work.map(() => 0);
  const observed = work.map(() => 0);
  let current = 0;
  const reliable = i => observed[i] >= work[i].dur * 0.9;
  return {
    counts,
    observe(from, to, visible) {
      while (current < work.length && work[current].t1 <= from) current++;
      const seg = work[current];
      if (visible && seg && to > from && to - from <= 0.4) {
        observed[current] += Math.max(0, Math.min(to, seg.t1) - Math.max(from, seg.t0));
      }
    },
    canCompare(i) {
      return reliable(i) && (i === 0 || reliable(i - 1));
    },
    summary() {
      if (!work.length || !work.every((_, i) => reliable(i)) || !counts.some(Boolean)) return null;
      const total = counts.reduce((a, n) => a + n, 0);
      const seconds = work.reduce((a, seg) => a + seg.dur, 0);
      return { rounds: counts.slice(), ppm: Math.round(60 * total / seconds), total };
    },
  };
}
