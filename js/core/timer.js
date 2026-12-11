// Round timer maths: a timeline of segments plus the sound events on it. Pure functions, so the
// boxing timer, pad rounds and conditioning sessions share one tested clock.

// segs: [{ type: 'prep'|'work'|'rest', dur, ...meta }] → timeline with t0/t1 and round numbers
export function makeTimeline(segs, opts = {}) {
  let t = 0, round = 0;
  const out = segs.map((s) => {
    if (s.type === 'work') round += 1;
    const seg = { ...s, t0: t, t1: t + s.dur, round: s.type === 'work' ? round : round + (s.type === 'prep' ? 1 : 1) };
    t += s.dur;
    return seg;
  });
  return { segs: out, total: t, rounds: round, warn: opts.warn ?? 10, countIn: opts.countIn ?? 3 };
}

// Classic boxing timer
export function buildTimeline({ rounds = 3, work = 180, rest = 60, prep = 5, warn = 10 } = {}) {
  const segs = [];
  if (prep > 0) segs.push({ type: 'prep', dur: prep });
  for (let r = 1; r <= rounds; r++) {
    segs.push({ type: 'work', dur: work });
    if (r < rounds && rest > 0) segs.push({ type: 'rest', dur: rest });
  }
  return makeTimeline(segs, { warn });
}

export function stateAt(tl, t) {
  if (t >= tl.total) return { done: true, seg: null, index: tl.segs.length, remaining: 0, elapsed: tl.total, round: tl.rounds };
  let i = 0;
  while (i < tl.segs.length - 1 && t >= tl.segs[i].t1) i++;
  const seg = tl.segs[i];
  return { done: false, seg, index: i, remaining: seg.t1 - Math.max(t, seg.t0), elapsed: t, round: seg.round };
}

// Every sound/voice event on the timeline: bell to start and end work, clapper at the warning,
// countdown beeps into each work period.
export function events(tl) {
  const ev = [];
  tl.segs.forEach((s, i) => {
    if (s.type === 'work') {
      ev.push({ t: s.t0, name: 'bell', rings: 1, round: s.round, kind: 'start' });
      if (tl.warn && s.dur > tl.warn * 2) ev.push({ t: s.t1 - tl.warn, name: 'clapper', round: s.round, kind: 'warn' });
      if (s.dur >= 60) ev.push({ t: s.t1 - 30, name: 'call', text: 'thirty', round: s.round, kind: 'thirty' });
      if (s.dur >= 120) ev.push({ t: s.t0 + s.dur / 2, name: 'call', text: 'half', round: s.round, kind: 'half' });
      ev.push({ t: s.t1, name: 'bell', rings: 3, round: s.round, kind: 'end' });
    } else {
      const next = tl.segs[i + 1];
      if (next && next.type === 'work') {
        for (let k = tl.countIn; k >= 1; k--) if (s.dur > k) ev.push({ t: s.t1 - k, name: k === 1 ? 'countdown' : 'countdown', n: k, kind: 'count' });
        if (s.type === 'rest' && s.dur > 12) ev.push({ t: s.t1 - 10, name: 'call', text: 'tenRest', kind: 'tenRest' });
      }
    }
  });
  ev.sort((a, b) => a.t - b.t);
  return ev;
}

export function eventsBetween(evs, a, b) {
  return evs.filter((e) => e.t > a && e.t <= b);
}

export function totalMinutes(tl) { return tl.total / 60; }
