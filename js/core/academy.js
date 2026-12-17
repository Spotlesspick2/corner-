import { SCENARIOS } from '../../data/iq.js';
import { todayStr } from './store.js';
import { freshSeed, makeRng } from './rng.js';

// Review missed reads, include new situations, then revisit older correct reads.
export function studySet(history = {}, seed = freshSeed()) {
  const rng = makeRng(seed);
  const cards = rng.shuffle(SCENARIOS);
  const missed = cards.filter(c => history[c.id]?.correct === false);
  const fresh = cards.filter(c => !history[c.id]);
  const known = cards.filter(c => history[c.id]?.correct === true)
    .sort((a,b) => history[a.id].at - history[b.id].at);
  return [...missed.slice(0, 2), ...fresh, ...missed.slice(2), ...known].slice(0, 3)
    .map(card => ({ ...card, order: rng.shuffle([0, 1, 2]) }));
}

export function answer(history, card, index, at = Date.now()) {
  if (!SCENARIOS.some(c => c.id === card.id) || !Number.isInteger(index) || !card.answers[index]) throw new Error('Invalid choice');
  const previous = history[card.id];
  return { ...history, [card.id]: {
    correct: index === 0, at, attempts: (previous?.attempts || 0) + 1,
  } };
}

export function passport(progress, now = new Date()) {
  const history = progress.iq || {};
  const seen = SCENARIOS.filter(c => history[c.id]);
  const review = seen.filter(c => history[c.id].correct === false);
  const sessions = progress.log.filter(x => x.kind !== 'programme');
  const dates = new Set(sessions.map(x => x.date));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + i - 6);
    return { date: todayStr(d), label: d.toLocaleDateString('en-GB', { weekday: 'short' }), trained: dates.has(todayStr(d)) };
  });
  const week = sessions.filter(x => days.some(d => d.date === x.date));
  return {
    seen: seen.length, review, days,
    activeDays: days.filter(d => d.trained).length,
    minutes: Math.round(week.reduce((n, x) => n + (Number.isFinite(x.mins) ? x.mins : 0), 0)),
    rounds: week.reduce((n, x) => n + (Number.isFinite(x.rounds) ? x.rounds : 0), 0),
    recent: sessions.slice(-5).reverse(),
  };
}

// In this recognition exercise both boxers have the same stance. The signal
// describes an imagined motion. The user's input is only a choice on screen.
export const READS = [
  { id: 'jab', catch: true, cue: 'The lead glove extends straight towards your guard.', why: 'The jab is closing the gap. A small catch with the rear glove keeps the lead hand free.' },
  { id: 'feint', catch: false, cue: 'The lead glove starts forward and stops short.', why: 'This feint stops out of range. Stay balanced and watch for the next action.' },
  { id: 'shoulder', catch: false, cue: 'The shoulder turns. The glove stays home.', why: 'A shoulder twitch alone gives too little information. Reaching for it could open your guard.' },
  { id: 'step', catch: true, cue: 'A short step brings the extending lead glove into range.', why: 'The boxer has closed the distance behind a jab. Keep the rear elbow close as you receive it.' },
  { id: 'short', catch: false, cue: 'The jab extends but falls well short of you.', why: 'The jab is real, but distance already protects you. Keep watching without reaching out.' },
  { id: 'repeat', catch: true, cue: 'After a pause the lead glove extends to your guard again.', why: 'The jab can repeat on a different beat. Recover your guard between catches.' },
];

export function readSet(seed = freshSeed()) {
  return makeRng(seed).shuffle(READS);
}

export function judgeRead(read, choice, revealed) {
  if (!revealed) return { correct: false, early: true, reason: 'Wait for the movement before choosing. Keep both gloves close while you read it.' };
  return { correct: choice === (read.catch ? 'catch' : 'hold'), early: false, reason: read.why };
}
