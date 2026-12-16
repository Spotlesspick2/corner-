// Collects every line CORNER can speak, so the coach voices can be rendered ahead of time.
// Writes tools/voice/corpus.json: { tokens: [...combo words], lines: [...sentences], long: [...] }.
import { writeFileSync } from 'node:fs';
import { lessons } from '../../js/content/library.js';
import { createScene, scheduleRep } from '../../js/engine/choreo.js';
import { formSteps, stepSpeech } from '../../js/content/form.js';
import * as L from '../../js/content/library.js';
import { CUES, TIME_CALLS, CORNER_SHOUTS, CAM_TALK, FIX_CALLS, OUTPUT_CALLS } from '../../data/cues.js';
import { FRAMING } from '../../js/track/framing.js';
import { COACHES } from '../../data/coaches.js';
import { mirrorText, DEF_CALL, MOVE_CALL, FEINT_CALL, speakCombo } from '../../js/core/notation.js';
import { BOTS, BRAINS, TIERS, SPAR_SHOUTS, ROUND_TALK } from '../../data/bots.js';
import { adviceLines } from '../../js/engine/spar.js';
import { THEMES as RTHEMES, REFLEX as RREFLEX, SURGE_CALLS } from '../../data/rounds.js';
import { FOOTWORK } from '../../data/footwork.js';
import { parseSeq, flipTok, sayTok, tokKind } from '../../js/core/feet.js';
import { PRE_SPAR, BOX_CALLS, CUE_WORDS, wordLine, RESET, RESET_TIPS } from '../../data/mind.js';
import { SESSIONS, EXERCISES, CAMP_TALK, homeSession } from '../../data/conditioning.js';
import { buildPlan, campSession, ageSession } from '../../js/core/camp.js';
import { warmSession, coolSession, finSession } from '../../js/core/programmes.js';
import { FINISHERS } from '../../data/programmes.js';
import { deloaded } from '../../js/core/today.js';
import { GYM_EX, GYM_TALK } from '../../data/gym.js';

const tokens = new Set(), calls = new Set(), lines = new Set(), long = new Set(), combos = new Set();
const add = (t, set = lines) => { t = String(t || '').trim(); if (t) set.add(t); };
const both = (t, set) => { add(t, set); add(mirrorText(t), set); };
const NUM = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };
for (const l of lessons()) {
  for (const beats of l.alts) {
    const sc = createScene({ guard: l.guard });
    scheduleRep(sc, beats, 0.5, { pace: l.pace, reaction: 0.6, arrows: true });
    for (const s of sc.speech) {
      if (s.kind === 'combo') { for (const w of s.text.split(/,\s*/)) both(w, tokens); both(s.text, combos); }
      else if (s.kind === 'call') both(s.text, calls);
      else both(s.text);
    }
    for (const st of formSteps(sc.marks, l.guard, { stanceT: 0.5 })) both(stepSpeech(st, 2), long);
  }
  add(`${l.name}. Slow motion.`); add(`${l.name}. Watch it at full speed, then in slow motion.`);
  add(`${l.name}. Perfect form. Full speed first, then step by step.`);
  add(`${l.name}. Hands up.`);
  try {
    const sc = L.keyPoints ? L.keyPoints(l) : null;
    if (sc) for (const x of [...(sc.key || []), `Common mistake: ${sc.mistake}`, `The cue: ${sc.cue}`, `Why it works: ${sc.why}`]) both(x, long);
  } catch (e) { /* */ }
}
for (const m of [DEF_CALL, MOVE_CALL, FEINT_CALL]) for (const v of Object.values(m)) both(v.toLowerCase(), calls);
for (const pool of Object.values(CUES)) for (const c of pool) both(c);
for (const t of Object.values(TIME_CALLS)) add(t);
for (const t of Object.values(CORNER_SHOUTS)) add(t);
for (const t of Object.values(CAM_TALK)) add(t);
for (const t of Object.values(FRAMING)) if (t) add(t);
for (const t of Object.values(FIX_CALLS)) add(t);
for (const t of Object.values(OUTPUT_CALLS)) add(t);
// Mind & Calm: the guided routines
for (const st of PRE_SPAR.steps) { if (st.text) add(st.text); for (const x of st.lines || []) add(x); }
for (const t of Object.values(BOX_CALLS)) add(t);
for (const w of CUE_WORDS) add(wordLine(w));
for (const [k, t] of Object.entries(RESET)) if (!['id', 'title', 'secs', 'blurb'].includes(k)) add(t);
for (const t of RESET_TIPS) add(t);
// Shadow & Bag Rounds: each theme's own calls and the surge
for (const th of [...RTHEMES, ...RREFLEX]) for (const t of th.lines) both(t);
for (const t of SURGE_CALLS) add(t);
// Footwork: every move and punch call, both ways round, and the drill names for mixed rounds
for (const d of FOOTWORK) {
  add(d.title);
  for (const tok of parseSeq(d.seq)) for (const k of [tok, flipTok(tok)]) {
    const t = sayTok(k);
    if (tokKind(k) === 'punch') { for (const w of t.split(/,\s*/)) add(w, tokens); add(t, combos); } else add(t, calls);
  }
}
for (const k of ['step in', 'step back', 'side-step left', 'side-step right', 'pivot left', 'pivot right']) add(k, calls);
for (const t of ['Back to the middle.', 'Time! Good feet. Drink some water.', 'Time. Walk back to the middle.']) add(t);
for (const c of Object.values(COACHES)) for (const p of c.patter || []) add(p);
for (const t of ['Your turn. Hands up.', 'Get set.', 'Box!', 'Time! Good work.', 'Fast now. Fight speed.', 'Mixed. Anything can come. Stay calm, eyes open.',
  'How automatic was it? Rate it from one to five.', 'Key points.', 'Rest.', 'One long slow breath. Drop the shoulders.', 'Ten seconds. Get ready.',
  'Slow motion. Watch the feet, the hips and the hands, and how they come back to guard.', 'Time! Workout done. Drink some water.', 'Time. Rest. Long slow breath.',
  'Hands up. Chin down. Make him miss, make him pay.', 'Last round. ' + TIME_CALLS.last]) add(t);
for (let r = 1; r <= 12; r++) { add(`Round ${r}.`); add(`${r} rounds. Get ready.`); }
// combinations from the Defence Lab, Auto Coach and sparring are called the same way
for (const c of ['1', '1-1', '1-2', '1-1-2', '1-2-3', '1-2-3-2', '2-3', '3-2', '2-3-2', '1b-2', '1-2b', '3b-3', '2b-3', '1-2-3b', '5-2', '6-3', '1-6-3', '3-3', '1-2-1-2'])
  both(c.split('-').map((p) => (p.endsWith('b') ? `${NUM[p[0]]} body` : NUM[p[0]])).join(', '), combos);
// sparring: the corner's shouts, round talk, rest advice, the intro and every combination the bots throw
for (const t of Object.values(SPAR_SHOUTS)) add(t);
for (const pool of Object.values(ROUND_TALK)) for (const t of pool) add(t);
for (const t of adviceLines()) add(t);
for (const b of Object.values(BOTS)) for (const tr of TIERS) add(`${b.name}. ${tr.name} level. Touch gloves. Hands up, eyes open.`);
for (const t of ['Sit down. One long slow breath. Drop the shoulders.', 'Time! Touch gloves. Good work.', 'Time! Touch gloves.']) add(t);
for (const B of Object.values(BRAINS)) {
  const cs = [...Object.values(B.attacks).flat(), ...Object.values(B.counters).flat()];
  for (const c of cs) add(speakCombo(c.split('-')), combos);
}
// Conditioning Camp: every line of every session, with and without equipment, over several random draws
// every session with and without kit, at every age band (age changes sets, times and swaps)
for (const s0 of SESSIONS) for (const home of [false, true]) for (const age of [0, 9, 12, 14, 16, 40, 55, 70]) for (let seed = 1; seed <= 8; seed++) {
  const s = campSession(s0.id, home, age);
  for (const c of buildPlan(s, { pulse: true, home, seed, rnd: Math.random }).calls) add(c.text, c.kind === 'signal' ? calls : lines);
}
// Today: deload weeks (sets cut by a third) and sessions run without their own warm-up and cool-down
for (const s0 of SESSIONS) for (const home of [false, true]) for (const age of [0, 12, 16, 40, 55]) for (let seed = 1; seed <= 3; seed++) {
  for (const base of [deloaded(s0), { ...s0, warm: 'none', cool: 'none' }]) {
    let s = home ? homeSession(base) : base;
    if (age) s = ageSession(s, age);
    for (const c of buildPlan(s, { pulse: true, seed, rnd: Math.random }).calls) add(c.text, c.kind === 'signal' ? calls : lines);
  }
}
// Programmes: the warm-up, finisher and cool-down parts, short and full, with and without kit, at every age band
for (const short of [false, true]) for (const base of [warmSession(short), coolSession(short), ...FINISHERS.map((f) => finSession(f, short))]) for (const home of [false, true]) for (const age of [0, 9, 12, 14, 16, 40, 55, 70]) for (let seed = 1; seed <= 3; seed++) {
  let s = home ? homeSession(base) : base;
  if (age) s = ageSession(s, age);
  for (const c of buildPlan(s, { pulse: true, seed, rnd: Math.random }).calls) add(c.text, c.kind === 'signal' ? calls : lines);
}
for (const e of Object.values(EXERCISES)) { for (const c of e.cues) add(c); add(`Next up: ${e.name}.`); }
for (const v of Object.values(CAMP_TALK)) for (const x of typeof v === 'string' ? [v] : Object.values(v)) add(x);
// the Gym: rest calls and the next exercise
for (const v of Object.values(GYM_TALK)) for (const x of typeof v === 'string' ? [v] : Object.values(v)) add(x);
for (const e of Object.values(GYM_EX)) add(`Next up: ${e.name}.`);
const out = { tokens: [...tokens].sort(), calls: [...calls].sort(), combos: [...combos].sort(), lines: [...lines].sort(), long: [...long].sort() };
writeFileSync(new URL('./corpus.json', import.meta.url), JSON.stringify(out, null, 1));
const words = (a) => a.reduce((n, t) => n + t.split(/\s+/).length, 0);
console.log('combos', out.combos.length, 'tokens', out.tokens.length, 'lines', out.lines.length, words(out.lines), 'words; long', out.long.length, words(out.long), 'words');
console.log(out.tokens.join(' | '));
console.log(out.calls.join(' | '));
