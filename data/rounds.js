// SHADOW & BAG ROUNDS · themed rounds the coach calls for shadowboxing, the heavy bag and the reflex bag.
// Each theme draws its combinations from the drill library (pool: the same filters as the course map), so a
// drill added to the library shows up in its rounds. `lines` are the theme's own calls between combinations;
// `gap` is the breathing room between calls in seconds (the bag gets a little less than shadow).
// The last 30 seconds of every round are always a surge: shorter gaps, fight speed.

export const EQUIPMENT = {
  shadow: { name: 'Shadowboxing', gapMul: 1, note: 'Move your feet between every combination. Defend after every one.' },
  bag: { name: 'Heavy bag', gapMul: 0.8, note: 'Turn every punch over. Move the bag, then move off it.' },
};

export const THEMES = [
  { id: 'jab', title: 'Jab round', coach: 'askar', blurb: 'The jab and everything it sets up: doubles, body jabs, jab in and out.',
    pool: { tags: ['jab', 'double jab', 'jab to the body', 'body jab', 'counter-jab'] }, gap: [2.2, 3.4],
    lines: ['Jab first, then move.', 'Double the jab.', 'Jab to the body, jab to the head.', 'Snap it back to your face.'] },
  { id: 'body', title: 'Body round', coach: 'mack', blurb: 'Bend the knees, not the waist: body shots and back upstairs.',
    pool: { tags: ['body', 'jab to the body', 'lead hook to the body', 'rear hook to the body', 'cross to the body', 'body-head'] }, gap: [2.2, 3.4],
    lines: ['Bend the knees, not the waist.', 'Downstairs, then upstairs.', 'Dig it to the ribs.', 'Get back up behind your guard.'] },
  { id: 'philly', title: 'Philly counter round', coach: 'eli', blurb: 'Shoulder roll, pull counters, catch and shoot, check hooks.',
    pool: { school: 'philly' }, gap: [2.4, 3.6],
    lines: ['Roll it off the shoulder, fire back.', 'Pull, and the two comes back.', 'Catch it, shoot it.', 'Lead hand low, chin behind the shoulder.'] },
  { id: 'highguard', title: 'Block-and-return round', coach: 'askar', blurb: 'High guard: take it on the gloves, answer straight away.',
    pool: { units: ['block-return'] }, gap: [2.2, 3.2],
    lines: ['Block, and answer straight away.', 'Gloves to your forehead, elbows in.', 'Never block twice without answering.', 'Hands back to your face after every punch.'] },
  { id: 'cuban', title: 'Cuban rhythm round', coach: 'ramon', blurb: 'Bounce, feint, angle out. Hit and don’t get hit.',
    pool: { school: 'cuban' }, gap: [2.4, 3.6],
    lines: ['Bounce. Stay on the rhythm.', 'Feint, then hit.', 'Hit and angle out.', 'Hands fast, feet faster.'] },
  { id: 'volume', title: 'Uzbek · Kazakh volume round', coach: 'askar', blurb: 'Straights in bunches, cut the ring, never stop working.',
    pool: [{ school: 'soviet' }, { tags: ['volume', 'bunches', 'straights'] }], gap: [1.6, 2.6],
    lines: ['Straights in bunches.', 'Keep the hands busy.', 'Cut him off. Step across.', 'Work, work, work.'] },
  { id: 'counter', title: 'Counter-punching round', coach: 'eli', blurb: 'Defend first, then punish: slips, rolls and pulls with counters.',
    pool: { units: ['slip-counter', 'roll-fire', 'pull-counter', 'check-hook', 'cross-counter', 'catch-shoot'] }, gap: [2.6, 3.8],
    lines: ['See it, then punish it.', 'Make him miss, make him pay.', 'Counter while his hand is still out.', 'Eyes on his chest. Keep them open.'] },
  { id: 'hitmove', title: 'Hit-and-move round', coach: 'ramon', blurb: 'Every combination ends with a step: pivots, L-steps, step-offs.',
    pool: { tags: ['pivot', 'angle', 'l-step', 'side-step', 'step off', 'exit', 'pivot left'] }, gap: [2.2, 3.2],
    lines: ['Hit and move.', 'Never stand still after you punch.', 'Pivot out, reset your feet.', 'Get off first, then get out.'] },
  { id: 'power', title: 'Power round', coach: 'mack', blurb: 'Fewer punches, all of them sat down on: hips, feet, full turn.',
    pool: { tags: ['hook', 'rear hook', 'lead hook', 'cross', 'uppercut', 'rear uppercut'] }, gap: [3.0, 4.2],
    lines: ['Sit down on it.', 'Turn the hip on the cross.', 'Plant, turn, and land it.', 'Full power, then back to your guard.'] },
  { id: 'fast', title: 'Fast-hands round', coach: 'ramon', blurb: 'Speed over power: snap everything, quick hands back.',
    pool: { tags: ['jab', 'double jab', 'straights', 'bunches', 'rhythm'] }, gap: [1.4, 2.2],
    lines: ['Snap it. Speed, not power.', 'Faster hands.', 'Quick out, quicker back.', 'Breathe out on every punch.'] },
  { id: 'surge', title: 'Last-30-seconds surge round', coach: 'askar', blurb: 'Steady boxing, then the last thirty seconds of every round flat out.',
    pool: { kind: 'pads' }, gap: [2.6, 3.8], surge: 30,
    lines: ['Steady. Save some for the end.', 'Keep it clean.', 'Breathe, stay loose.', 'Think about the last thirty.'] },
];

// The reflex bag: rounds of timing and eyes, not combinations
export const REFLEX = [
  { id: 'reflex-eyes', title: 'Reflex bag: eyes open', coach: 'askar', blurb: 'Jab it and watch it come back every time. Count the rebounds. No blinking.', gap: [3.0, 4.5],
    lines: ['Jab, and watch it come back.', 'Count the rebounds out loud.', 'Eyes open when it comes back. No blinking.', 'Double jab, eyes on it.', 'Jab, two, and watch it.', 'Keep your chin down, eyes up.'] },
  { id: 'reflex-slip', title: 'Reflex bag: slip and return', coach: 'ramon', blurb: 'Hit it, slip it as it comes back, return fire.', gap: [2.6, 3.8],
    lines: ['Jab, slip right, return the two.', 'Two, slip left, hook.', 'Jab, slip, jab.', 'One, two, slip, slip, two.', 'Hit it, then make it miss.', 'Small slips. Just off the line.'] },
];

export const SURGE_CALLS = ['Fast now. Fight speed.', 'Everything you have got!', 'Let your hands go!'];

export const allRoundThemes = () => [...THEMES, ...REFLEX];
