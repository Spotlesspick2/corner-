// Deliberately closed set. Random library drills, footwork cues and finish surges
// are inappropriate when someone has room to extend an arm but can't travel.
import { buildTimeline, events } from './timer.js';
import { makeRng, freshSeed } from './rng.js';

export const STATIONS = [
  {
    id: 'jab', title: 'Jab and recover', coach: 'eli',
    purpose: 'Find your range without leaning. A quick return protects the opening on your lead side.',
    practice: 'Start with soft knees and your chin tucked. Extend the lead hand gently. Keep the rear glove by your cheek and bring the jab back on the same line.',
    check: 'If your head drifts past the front knee, shorten the reach. Reset your balance before the next call.',
    choices: ['jab', 'double'], reminders: ['Hands back to your face after every punch.', 'Stay loose, drop your shoulders.'],
  },
  {
    id: 'straight', title: 'Connect the one-two', coach: 'askar',
    purpose: 'Let the jab set the line for the rear straight. Practise only when a single jab feels balanced.',
    practice: 'Recover the jab as your rear hip and shoulder turn together. Let the rear heel turn freely in place. Exhale and recover both hands.',
    check: 'If the rear knee twists or your stance tips forward, stop. Rehearse the jab alone with less reach.',
    choices: ['jab', 'pair', 'double'], reminders: ['Turn the hip on the cross.', 'Breathe out on every punch.'],
  },
  {
    id: 'catch', title: 'Catch and reply', coach: 'mack',
    purpose: 'Practise a compact defence against an imagined straight jab. Wait for your balance before replying.',
    practice: 'Imagine the jab meeting your rear glove just in front of your cheek. Keep the elbow close and eyes up. When you hear one, answer with a light jab.',
    check: 'If you reach out to meet the jab, bring the rear hand closer to your face. Keep the lead hand ready.',
    choices: ['catch', 'reply'], reminders: ['Catch the jab with the rear glove, keep it close.', 'Elbows tucked.'],
  },
];

const ACTIONS = {
  jab: ['one', 'Jab'],
  double: ['one, one', 'Double jab'],
  pair: ['one, two', 'Jab · cross'],
  catch: ['catch', 'Rear glove'],
  reply: ['catch, one', 'Catch · jab'],
};

export function stationaryPlan(id, { work, rounds, pace } = {}, seed = freshSeed()) {
  const station = STATIONS.find(s => s.id === id) || STATIONS[0];
  const tl = buildTimeline({
    rounds: [1, 2, 3].includes(rounds) ? rounds : 1,
    work: [30, 60, 90].includes(work) ? work : 30,
    rest: 60, prep: 10,
  });
  const rng = makeRng(seed);
  const calls = [];
  const gap = pace === 'steady' ? 5 : 7;
  for (const seg of tl.segs) {
    if (seg.type !== 'work') continue;
    let last, reminder = 0;
    for (let t = seg.t0 + 4, i = 0; t <= seg.t1 - 4; t += gap, i++) {
      if (i % 4 === 3) {
        calls.push({ t, text: station.reminders[reminder++ % station.reminders.length], kind: 'line' });
        continue;
      }
      const action = i ? rng.pick(station.choices.filter(key => key !== last)) : station.choices[0];
      last = action;
      const [text, drill] = ACTIONS[action];
      calls.push({ t, text, drill, kind: 'combo' });
    }
  }
  return {
    stationary: true, theme: { id: 'stationary-' + station.id, title: station.title, coach: station.coach },
    tl, calls, ev: events(tl).filter(e => e.name !== 'call'),
  };
}

// A saved link or Back must not start a travelling session while the preference is active.
export function needsSpace([page, section, unit]) {
  if (page === 'm') return !(section === 'mind' || (section === 'timer' && ['clock', 'progress', 'diary'].includes(unit)));
  return ['today', 'play', 'learn', 'demo', 'form', 'auto', 'defence', 'free', 'spar', 'drill'].includes(page);
}
