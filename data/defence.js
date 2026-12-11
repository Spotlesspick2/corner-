// DEFENCE LAB: what the sparring partner throws, and how my on-screen guard takes it in Automatic mode.
// In Automatic mode you defend however you like in the room; the on-screen guard only shows a clean
// hand defence (no head movement, so the view stays still while you slip and roll for real).

export const DEF_LEVELS = {
  simple: { name: 'Simple: single shots and the 1-2', combos: ['1', '1', '2', '1-1', '1-2', '1-2', '1b', '3', '2b', '1-1-2'] },
  mixed: { name: 'Mixed: head and body combinations', combos: ['1-2', '1-1-2', '1-2-3', '2-3', '3-2', '1b-2', '1-2b', '3b-3', '2b-3', '1-2-3b', '5-2', '1-1', '2', '1-3', '4b-3', '6-3'] },
  hard: { name: 'Hard: long combinations, levels changing', combos: ['1-2-3-2', '1-2-3b-3', '1-1-2-3', '2-3-2', '3b-3-2', '1-2b-3', '6-3-2', '1-6-3', '3-3', '1-2-1-2', '2b-3b-3', '1b-1-2-3', '1-2-3', '2-3', '1-2b'] },
};

export const DEF_PACES = {
  slow: { name: 'Slow (0.8 s to react)', reaction: 0.8, gap: [2.6, 3.4] },
  medium: { name: 'Medium (0.6 s)', reaction: 0.6, gap: [2.0, 3.0] },
  fast: { name: 'Fast (0.45 s)', reaction: 0.45, gap: [1.8, 2.6] },
};

// hand defences per guard and punch (every one is in ALLOWED_DEFENCE)
const HAND = {
  high: { 1: ['catch', 'parry', 'catch'], 2: ['block'], 3: ['block'], 4: ['block'], 5: ['forearm'], 6: ['forearm'], body: ['elbow'] },
  philly: { 1: ['catch', 'catch', 'parry'], 2: ['shoulder roll'], 3: ['block', 'catch'], 4: ['shoulder roll', 'block'], 5: ['forearm'], 6: ['forearm', 'catch'], body: ['elbow'] },
};
export function handDefence(guard, punch, pick) {
  const t = HAND[guard] || HAND.high;
  const list = punch.endsWith('b') ? t.body : t[punch[0]];
  return pick(list);
}
export function defenceSeq(combo, guard, pick) {
  const ps = combo.split('-');
  return `C: ${combo} → ${ps.map((p) => handDefence(guard, p, pick)).join(', ')}`;
}
