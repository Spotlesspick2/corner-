// AGE: what changes with your age (Settings → age). Editable data.
// Conditioning: each band scales the sessions (sets, work time, rests), sets the weekly jump budget, the most hard
// sessions a week, the hours between speed sessions and the pulse you must be back under before the next set.
// Advice: the short notice shown when you open each section, like the health notice when a game loads.
// Sources: age-predicted max heart rate 208 − 0.7 × age (Tanaka, Monahan & Seals 2001, doi:10.1016/s0735-1097(00)01054-8);
// youth strength training is safe and useful with qualified supervision and sensible progression (Lloyd et al.
// 2014 International Consensus, doi:10.1136/bjsports-2013-092952); medical clearance depends on current activity,
// symptoms or known disease and the intensity planned (ACSM 2015, doi:10.1249/MSS.0000000000000664).

// sets / work / rest: multipliers. lowImpact: no jumping or tumbling (swapped below). warmExtra: seconds added
// to the warm-up jog. The bands match the pad and sparring settings for age (js/core/store.js ageSettings).
export const AGE_BANDS = [
  { max: 10, id: 'child', name: 'Child', range: 'under 11', group: 'kids', sets: 0.5, work: 0.7, rest: 1.5, jumps: 80, hardMax: 1, cnsGap: 48, warmExtra: 0,
    notes: ['Shorter sessions with longer rests, set for your age.', 'Use a light ball (1–2 kg) for any throws.'] },
  { max: 12, id: 'schoolboy', name: 'Schoolboy / girl', range: '11–12', group: 'kids', sets: 0.6, work: 0.8, rest: 1.4, jumps: 120, hardMax: 1, cnsGap: 48, warmExtra: 0,
    notes: ['Fewer sets and longer rests, set for your age.', 'Use a light ball (1–2 kg) for any throws.'] },
  { max: 14, id: 'junior', name: 'Junior', range: '13–14', group: 'teen', sets: 0.75, work: 0.85, rest: 1.25, jumps: 160, hardMax: 1, cnsGap: 48, warmExtra: 0,
    notes: ['Fewer sets and longer rests, set for your age.', 'A 2–3 kg ball for throws.'] },
  { max: 16, id: 'youth', name: 'Youth', range: '15–16', group: 'teen', sets: 0.85, work: 0.9, rest: 1.15, jumps: 200, hardMax: 2, cnsGap: 48, warmExtra: 0,
    notes: ['Slightly less volume and longer rests, set for your age.'] },
  { max: 34, id: 'senior', name: 'Senior', range: '17–34', group: 'adult', sets: 1, work: 1, rest: 1, jumps: 250, hardMax: 2, cnsGap: 48, warmExtra: 0, notes: [] },
  { max: 49, id: 'masters', name: 'Masters', range: '35–49', group: 'masters', sets: 0.85, work: 0.9, rest: 1.25, jumps: 180, hardMax: 2, cnsGap: 72, warmExtra: 60,
    notes: ['A longer warm-up, slightly less volume and longer rests, set for your age.', 'Speed sessions 72 hours apart: recovery takes longer.'] },
  { max: 64, id: 'veteran', name: 'Masters', range: '50–64', group: 'older', sets: 0.7, work: 0.8, rest: 1.5, jumps: 100, hardMax: 1, cnsGap: 72, warmExtra: 90, lowImpact: true,
    notes: ['Low-impact versions: no jumping or tumbling.', 'One hard session a week; speed sessions 72 hours apart.'] },
  { max: 120, id: 'over65', name: 'Masters', range: '65+', group: 'older', sets: 0.6, work: 0.7, rest: 1.6, jumps: 60, hardMax: 1, cnsGap: 96, warmExtra: 120, lowImpact: true,
    notes: ['Low-impact versions: no jumping or tumbling.', 'One hard session a week; build up slowly over weeks.'] },
];
export function ageBand(age) {
  const a = Math.round(+age);
  if (!a || a < 4 || a > 120) return null;
  return AGE_BANDS.find((b) => a <= b.max) || null;
}
// the pulse to be back under before the next set: about 61% of the age-predicted max (120 at 18), never above 120
export function pulseLimit(age) {
  const a = Math.round(+age);
  if (!a || a < 18) return 120;
  return Math.min(120, Math.round((0.61 * (208 - 0.7 * a)) / 5) * 5);
}
// low impact (50+): every jump and tumble swaps for a version with a foot always on the floor
export const LOW_IMPACT_SWAP = {
  squatJump: 'airSquat', pauseJump: 'airSquat', broadJump: 'airSquat', boxJump: 'stepUp', burpee: 'mountainClimber',
  skipping: 'jogSpot', ghostSkip: 'jogSpot', sprintSpot: 'jogSpot',
  forwardRoll: 'bearCrawl', backwardRoll: 'crabWalk', cartwheel: 'inchworm', handstand: 'pikeHold', plyoPush: 'pressUp',
};

// ---------- the notice for each section ----------
export const GROUPS = {
  kids: 'Under 13', teen: '13–16', adult: '17–34', masters: '35–49', older: '50 and over',
};
export const ADVICE_ALL = [
  'Warm up first. Stop straight away if you feel chest pain, dizziness, unusual breathlessness or a bad headache.',
  'Clear the space around you: arm’s length plus a step in every direction, nothing to trip on.',
];
export const ADVICE_GROUP = {
  kids: ['Train with a parent, guardian or qualified coach watching.', 'Short, fun sessions: good technique first, never to exhaustion.', 'Drink water and take a break whenever you need one.'],
  teen: ['Do hard training with a qualified coach. At home, keep to technique and light fitness.', 'Technique before speed or load; never train to failure.', 'Sleep and food matter more than extra sessions while you are growing.'],
  adult: ['Sessions are set at full senior level. Recover properly between hard days.'],
  masters: ['Give the warm-up more time: joints and tendons need it.', 'Recovery takes longer: keep hard days well apart.'],
  older: ['If you have a heart, lung, metabolic or kidney condition, or any symptoms, get a doctor’s OK before hard training.', 'Build up over weeks, and stop at any joint pain.'],
};
// per section, per group ('*' = everyone)
export const ADVICE_MODULE = {
  auto: { '*': ['Shadow punching at full speed: snap the punch back, don’t lock the elbow out.', 'Camera mode: prop the phone steady at chest height and keep the space clear.'] },
  library: { '*': ['Shadow punching at full speed: snap the punch back, don’t lock the elbow out.'] },
  technique: { '*': ['Learn slowly first; speed comes once the shape is right.'] },
  guards: { '*': ['Learn slowly first; speed comes once the shape is right.'] },
  defence: { '*': ['Move your feet and head, not just your waist: keep the back long.'], older: ['Slips and rolls small and controlled; skip deep rolls if your back or knees complain.'] },
  bots: {
    '*': ['Virtual sparring: no contact. Real sparring only at a club, with a coach, headguard, gumshield and proper gloves.'],
    kids: ['Real sparring only under a qualified coach, matched by age, weight and experience, light and technical.'],
    teen: ['Real sparring only under a qualified coach, matched by age, weight and experience.'],
    masters: ['Real sparring for masters: light and controlled. Competing needs a medical: ask your club.'],
    older: ['Keep real sparring very light and technical, and only with a doctor’s OK.'],
  },
  footwork: { '*': ['A non-slip floor: trainers, or bare feet on a clean floor. No rugs.'] },
  rounds: { '*': ['On a real bag: wrap your hands and wear bag gloves. Shadow at full speed: don’t lock the elbows.'] },
  conditioning: { '*': [] },
  gym: {
    '*': ['Learn every lift light first, with safety pins set or a spotter. Never grind the big lifts to failure.'],
    kids: ['Under 13: lifting only with a qualified coach, using light weights and bodyweight versions.'],
    teen: ['Lifting is safe and useful for teenagers when coached: technique first, never to failure, no max-strength block.'],
    masters: ['Give the warm-up and the ramp-up sets more time, and leave an extra rep in the tank.'],
    older: ['Get a doctor’s OK before heavy lifting, build up over weeks, and stop at any joint pain.'],
  },
  programmes: { '*': ['Follow the plan’s rest days: they are part of the training.'] },
  mind: { '*': ['Breathing drills: breathe gently. If you feel light-headed, go back to normal breathing.'] },
  today: { '*': ['Today’s plan is built from your week: rest days count as training.'] },
  timer: { '*': [] },
};
