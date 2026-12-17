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
  const dates = new Set(progress.log.map(x => x.date));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + i - 6);
    return { date: todayStr(d), label: d.toLocaleDateString('en-GB', { weekday: 'short' }), trained: dates.has(todayStr(d)) };
  });
  const sessions = progress.log.filter(x => x.kind !== 'programme');
  const week = sessions.filter(x => days.some(d => d.date === x.date));
  return {
    seen: seen.length, review, days,
    activeDays: days.filter(d => d.trained).length,
    minutes: Math.round(week.reduce((n, x) => n + (Number.isFinite(x.mins) ? x.mins : 0), 0)),
    rounds: week.reduce((n, x) => n + (Number.isFinite(x.rounds) ? x.rounds : 0), 0),
    recent: sessions.slice(-5).reverse(),
  };
}
