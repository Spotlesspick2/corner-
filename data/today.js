// TODAY and FIGHT CAMP. Editable data.
// Fight camp: a 12-week cycle in Soviet block periodisation (accumulation → transmutation → realisation).
// cond: the Conditioning Camp sessions this block leans on, best first (Today suggests the first that's safe).
export const BLOCKS = {
  learn: { name: 'Learn', soviet: 'Accumulation', weeks: '1–4', colour: '#4aa8ff',
    focus: 'Aerobic base, GPP circuits and technique volume. Week 4 is a deload: sets cut by a third.',
    cond: ['gpp', 'fartlek', 'core', 'coord', 'hills', 'game'], techExtra: 1 },
  build: { name: 'Build', soviet: 'Accumulation into transmutation', weeks: '5–8', colour: '#3ccf7a',
    focus: 'More speed-strength and special endurance. Week 8 is a deload: sets cut by a third.',
    cond: ['power', 'special', 'speed', 'gpp', 'hills', 'core'], techExtra: 0 },
  sharpen: { name: 'Sharpen', soviet: 'Transmutation', weeks: '9–11', colour: '#ffb02e',
    focus: 'Fight-specific fitness: the pre-competition circuit and harder intervals. Bag HIIT replaces the Saturday bike sprints.',
    cond: ['precomp', 'special', 'speed', 'coord', 'core'], techExtra: 0, bagHiit: true },
  fight: { name: 'Fight week', soviet: 'Realisation', weeks: '12', colour: '#e0353f',
    focus: 'Low volume, short sharp speed work, rest. Nothing hard in the last 4–5 days.',
    cond: ['speed', 'recovery'], techExtra: 0 },
};
export const BLOCK_ORDER = ['learn', 'learn', 'learn', 'learn', 'build', 'build', 'build', 'build', 'sharpen', 'sharpen', 'sharpen', 'fight'];

// what each kind of day is for (spec: club nights, gym days, the rest day)
export const DAYS = {
  club: { name: 'Club night', plan: 'A short technical session before you go, then mobility. Keep it sharp, not tiring: the club does the hard work.' },
  spar: { name: 'Sparring night', plan: 'Sharp, light technique before you go, mobility, and the pre-spar breathing just before you spar.' },
  gym: { name: 'Gym day', plan: 'A 15-minute pads or defence session after the gym.' },
  rest: { name: 'Rest day', plan: 'Light shadowboxing, footwork and your mobility routine. Nothing hard.' },
  free: { name: 'Free day', plan: 'A full boxing session: technique, pads, defence and rounds.' },
};
export const DAY_KINDS = [
  ['free', 'Free day'], ['club', 'Club night'], ['spar', 'Club + sparring'], ['gym:lower', 'Gym · lower body'], ['gym:upper', 'Gym · upper body'],
  ['gym:speed', 'Gym · speed'], ['gym:full', 'Gym · full body'], ['rest', 'Rest day'],
];
