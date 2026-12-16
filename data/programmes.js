// PROGRAMMES: multi-week plans. Pick one and the app tells you each session. Editable data.
// Every week has three sessions (A, B, C) and every session has the same seven parts, in this order:
//   1 warm-up · 2 two technique drills (demo first) · 3 three pad rounds · 4 two defence rounds
//   5 three shadow or bag rounds · 6 a short conditioning finisher · 7 cool-down
// A week: t (title), focus (the coaching point), tech (which drills: a library match), pads (extra drills for
// the pad rounds; the pad pool also keeps every earlier week's drills, so each week builds on the last),
// rounds (shadow / bag round themes, one per session in turn), def ([level, pace] for the Defence Lab rounds).
// Without def the defence rounds step up through the programme: simple → mixed → hard, slow → medium → fast.

export const PROGRAMMES = [
  {
    id: 'philly', n: 1, title: 'Philly Shell Mastery', coach: 'eli', guard: 'philly', weeks: 8,
    blurb: 'Eight weeks inside the shell: the shoulder roll, catch and shoot, the pull counter, check hooks, and boxing off the ropes.',
    all: { guard: 'philly', kind: 'pads', base: true },
    plan: [
      { t: 'The shell and the shoulder roll', focus: 'Lead shoulder high, chin tucked behind it, rear glove on the cheek. Roll the cross off the shoulder and fire back.', tech: { guard: 'philly', units: ['tq-def-philly', 'shoulder-roll'] }, pads: { guard: 'philly', units: ['basics'] }, rounds: ['jab', 'philly'], def: ['simple', 'slow'] },
      { t: 'Catch and shoot', focus: 'Catch the jab in the rear glove and shoot your own straight down the same line.', tech: { guard: 'philly', units: ['catch-shoot'] }, rounds: ['philly', 'jab'], def: ['simple', 'slow'] },
      { t: 'The pull counter', focus: 'Pull back just out of range, weight on the back foot, and come straight back with the right hand.', tech: { guard: 'philly', units: ['pull-counter', 'step-back'] }, rounds: ['philly', 'counter'], def: ['simple', 'medium'] },
      { t: 'Roll and fire', focus: 'Roll under the hook with your legs, come up throwing. Never roll without punching back.', tech: { guard: 'philly', units: ['roll-fire', 'rolling'] }, rounds: ['counter', 'philly'], def: ['mixed', 'medium'] },
      { t: 'Check hook and lead uppercut', focus: 'When he rushes in, turn him with the check hook and pivot out. The lead uppercut for when he ducks in.', tech: { guard: 'philly', units: ['check-hook', 'lead-uppercut'] }, rounds: ['hitmove', 'philly'], def: ['mixed', 'medium'] },
      { t: 'Block and return, counter-jabs', focus: 'Take it on the shoulder or the glove and answer in the same breath.', tech: { guard: 'philly', units: ['block-return', 'slip-jab'] }, rounds: ['counter', 'jab'], def: ['mixed', 'medium'] },
      { t: 'On the ropes and drawing leads', focus: 'Relaxed on the ropes: roll, catch, pull, then turn him and get off. Show him an opening and punish the lead.', tech: { guard: 'philly', units: ['ropes', 'drawing'] }, rounds: ['philly', 'surge'], def: ['hard', 'medium'] },
      { t: 'Put it all together', focus: 'Every defence answered with a counter. Patient, sharp, never two shots without moving.', tech: { guard: 'philly', base: true }, rounds: ['philly', 'counter', 'surge'], def: ['hard', 'fast'] },
    ],
  },
  {
    id: 'highguard', n: 2, title: 'High Guard & Volume', sub: 'Uzbek · Kazakh style', coach: 'askar', guard: 'high', weeks: 8,
    blurb: 'Eight weeks of the tight high guard and the Uzbek-Kazakh engine: block and return, straights in bunches, angles, pressure.',
    all: [{ school: 'highguard', base: true }, { school: 'soviet', base: true }],
    plan: [
      { t: 'The high guard: blocks and catches', focus: 'Gloves on the temples, elbows on the ribs. Let it land on the gloves and stay balanced.', tech: { guard: 'high', units: ['tq-def-high', 'basics'] }, rounds: ['jab', 'highguard'], def: ['simple', 'slow'] },
      { t: 'Block and return', focus: 'Block, return straight away: same hand or the other one, never later than half a second.', tech: { school: 'highguard', units: ['block-return'] }, rounds: ['highguard', 'jab'], def: ['simple', 'medium'] },
      { t: 'Straights in bunches', focus: 'Double and triple jabs, one-twos in threes. Stay long, stay square to the target, keep the hands coming.', tech: { school: 'soviet', units: ['volume'] }, rounds: ['volume', 'fast'], def: ['simple', 'medium'] },
      { t: 'Angles and cutting the ring', focus: 'Punch, step off the line, punch again from the new angle. Cut the ring, don’t follow.', tech: { school: 'soviet', units: ['angles'] }, rounds: ['hitmove', 'volume'], def: ['mixed', 'medium'] },
      { t: 'Pressure', focus: 'Walk him down behind the high guard, jab your way in, work the body when he covers up.', tech: [{ school: 'soviet', units: ['pressure', 'ropes'] }, { school: 'highguard', units: ['ropes'] }], rounds: ['body', 'volume'], def: ['mixed', 'medium'] },
      { t: 'Counter-jabs and exchanges', focus: 'Slip the jab and jab back, or punch with him on the line. Win the exchanges.', tech: { school: 'counterjab', guard: 'high' }, rounds: ['counter', 'jab'], def: ['mixed', 'medium'] },
      { t: 'Rolling under and back up', focus: 'Roll under the hook from the high guard, come up with hooks to the body and head.', tech: [{ school: 'highguard', units: ['rolling', 'catch-shoot', 'step-back'] }, { school: 'soviet', units: ['rolling', 'catch-shoot', 'check-hook'] }], rounds: ['counter', 'volume'], def: ['hard', 'medium'] },
      { t: 'Volume under fatigue', focus: 'The last thirty seconds of every round flat out. The engine wins the third round.', tech: [{ school: 'highguard', base: true }, { school: 'soviet', base: true }], rounds: ['surge', 'volume', 'fast'], def: ['hard', 'fast'] },
    ],
  },
  {
    id: 'cuban', n: 3, title: 'Cuban Rhythm & Footwork', coach: 'ramon', guard: 'high', weeks: 6,
    blurb: 'Six weeks of rhythm, feints and angles: bounce, feint, hit, and be gone before he answers.',
    all: { school: 'cuban', base: true },
    plan: [
      { t: 'Rhythm and bounce', focus: 'Light on the balls of the feet. Find his rhythm, then break it.', tech: { school: 'cuban', units: ['rhythm'] }, rounds: ['cuban', 'jab'], def: ['simple', 'slow'] },
      { t: 'Feints', focus: 'Sell the feint with the shoulders and the feet, then hit the hole it opens.', tech: { school: 'cuban', units: ['feints', 'drawing'] }, rounds: ['cuban', 'fast'], def: ['simple', 'medium'] },
      { t: 'Angles out', focus: 'Every combination ends with a step: pivot, L-step or step-off. Never stand where you punched from.', tech: { school: 'cuban', units: ['angles'] }, rounds: ['hitmove', 'cuban'], def: ['mixed', 'medium'] },
      { t: 'Slip and counter', focus: 'Small slips, eyes open, counter the moment you see the gap.', tech: { school: 'cuban', units: ['slip-counter', 'pull-counter', 'step-back'] }, rounds: ['counter', 'cuban'], def: ['mixed', 'medium'] },
      { t: 'Check hooks and rolling', focus: 'Turn him when he rushes, roll under and come up on the angle.', tech: { school: 'cuban', units: ['check-hook', 'rolling', 'catch-shoot'] }, rounds: ['hitmove', 'fast'], def: ['hard', 'medium'] },
      { t: 'Hit and don’t get hit', focus: 'Rhythm, feint, hit, angle. Counter his counter and be gone.', tech: { school: 'cuban', base: true }, rounds: ['cuban', 'hitmove', 'surge'], def: ['hard', 'fast'] },
    ],
  },
  {
    id: 'counter', n: 4, title: 'The Counter-Puncher', coach: 'eli', guard: 'pick', weeks: 6,
    blurb: 'Six weeks of making him miss and making him pay: slip, roll, catch, block and pull counters, then countering the counter.',
    all: { school: 'counters' },
    plan: [
      { t: 'Slip and counter', focus: 'Slip just enough, eyes on his chest, and counter before his hand gets home.', tech: { units: ['slip-counter', 'slip-jab', 'cross-counter'] }, rounds: ['counter', 'jab'], def: ['simple', 'slow'] },
      { t: 'Roll and counter', focus: 'Bend the knees, not the waist. Roll under and come up firing.', tech: { units: ['rolling', 'roll-fire'] }, rounds: ['counter', 'body'], def: ['simple', 'medium'] },
      { t: 'Catch, parry and shoot', focus: 'Catch it or parry it and fire straight back down the same line.', tech: { units: ['catch-shoot'] }, rounds: ['counter', 'fast'], def: ['mixed', 'medium'] },
      { t: 'Block and return', focus: 'Take it on the guard and answer in the same beat.', tech: { units: ['block-return'] }, rounds: ['highguard', 'counter'], def: ['mixed', 'medium'] },
      { t: 'Pull and step-back counters', focus: 'Make him fall short, then punish the reach.', tech: { units: ['pull-counter', 'step-back'] }, rounds: ['counter', 'hitmove'], def: ['hard', 'medium'] },
      { t: 'Counter the counter and draw the lead', focus: 'Show him something, make him commit, then counter his counter.', tech: { units: ['counter-counter', 'drawing', 'check-hook'] }, rounds: ['counter', 'surge'], def: ['hard', 'fast'] },
    ],
  },
  {
    id: 'eyes', n: 5, title: 'Eyes Open & Calm Under Fire', coach: 'eli', guard: 'pick', weeks: 4, calm: true,
    blurb: 'Four weeks to stop freezing and closing your eyes: calm breathing first, then punches coming at you slowly, then faster, eyes open the whole time.',
    all: { units: ['vs-every'] },
    plan: [
      { t: 'See the jab', focus: 'Watch his chest, not his gloves. Breathe out as it comes. Eyes stay open.', tech: { units: ['vs-every'], level: 1 }, pads: { units: ['catch-shoot', 'slip-jab'] }, rounds: ['reflex-eyes', 'jab'], def: ['simple', 'slow'] },
      { t: 'See the one-two', focus: 'Catch or slip the jab, see the cross coming behind it. Calm, small moves.', tech: { units: ['catch-shoot', 'slip-jab', 'vs-every'] }, rounds: ['reflex-eyes', 'counter'], def: ['simple', 'medium'] },
      { t: 'Under pressure', focus: 'Combinations come; stay behind your guard, keep looking, answer back.', tech: { units: ['block-return', 'rolling'] }, rounds: ['reflex-slip', 'counter'], def: ['mixed', 'medium'] },
      { t: 'Calm under fire', focus: 'Faster and longer combinations. Breathe, see it, defend, fire back. You’ve got time.', tech: { units: ['vs-every', 'slip-counter', 'catch-shoot'] }, rounds: ['reflex-slip', 'reflex-eyes', 'counter'], def: ['mixed', 'fast'] },
    ],
  },
  {
    id: 'complete', n: 6, title: 'The Complete Boxer', coach: 'eli', guard: 'pick', weeks: 12,
    blurb: 'Twelve weeks rotating every school: the basics, the Philly shell, the high guard, Uzbek-Kazakh volume, Cuban rhythm, inside work and every kind of counter.',
    all: { kind: 'pads', base: true },
    plan: [
      { t: 'The basics, sharp', focus: 'Every punch back to the face, feet under you, chin down.', tech: { school: 'course', units: ['basics'] }, rounds: ['jab', 'power'], guard: 'high' },
      { t: 'Philly shell', focus: 'Shoulder roll, catch and shoot, pull counter.', tech: { school: 'philly', base: true }, rounds: ['philly', 'counter'], guard: 'philly' },
      { t: 'High guard: block and return', focus: 'Take it on the gloves, answer straight away.', tech: { school: 'highguard', base: true }, rounds: ['highguard', 'jab'], guard: 'high' },
      { t: 'Uzbek · Kazakh volume', focus: 'Straights in bunches, cut the ring, never stop working.', tech: { school: 'soviet', units: ['volume', 'angles'] }, rounds: ['volume', 'surge'], guard: 'high' },
      { t: 'Cuban rhythm', focus: 'Bounce, feint, angle out.', tech: { school: 'cuban', units: ['rhythm', 'feints', 'angles'] }, rounds: ['cuban', 'hitmove'], guard: 'high' },
      { t: 'Inside work', focus: 'Head off the centre line, short hooks and uppercuts, rip the body.', tech: { school: 'peekaboo', base: true }, rounds: ['body', 'power'], guard: 'peekaboo' },
      { t: 'Slip and roll counters', focus: 'Make him miss, make him pay.', tech: { units: ['slip-counter', 'rolling', 'roll-fire', 'slip-rip'] }, rounds: ['counter', 'fast'] },
      { t: 'Catch, block and return', focus: 'Defence and attack in the same beat.', tech: { units: ['catch-shoot', 'block-return'] }, rounds: ['counter', 'highguard'] },
      { t: 'Counter-jabs and exchanges', focus: 'Win the jab war, win the exchanges.', tech: { school: 'counterjab' }, rounds: ['jab', 'counter'] },
      { t: 'Pressure and the ropes', focus: 'Cut the ring, trap him, work the body. Off the ropes when it’s you.', tech: { units: ['pressure', 'ropes'] }, rounds: ['volume', 'body'] },
      { t: 'Hit and move', focus: 'Every combination ends with a step. Angles, pivots, gone.', tech: { units: ['angles', 'step-back', 'check-hook'] }, rounds: ['hitmove', 'cuban'] },
      { t: 'Everything together', focus: 'Pick your best tools from every school and use them all.', tech: { base: true, kind: 'pads' }, rounds: ['surge', 'counter', 'fast'] },
    ],
  },
];

// The short conditioning finisher (part 6): Conditioning Camp exercises, so No equipment and your age apply.
// Session A, B and C each get a different one.
export const FINISHERS = [
  { id: 'output', title: 'Finisher: max output', load: 'easy', blocks: [{ type: 'timed', ex: 'maxOutput', sets: 6, work: 20, rest: 10 }] },
  { id: 'press', title: 'Finisher: core and neck', load: 'easy', blocks: [
    { type: 'circuit', stations: ['vUp', 'russianTwist', 'plank', 'sidePlank'], rounds: 2, work: 20, rest: 10, roundRest: 30 },
    { type: 'holds', list: [['neckFront', 15], ['neckBack', 15], ['neckSide', 15, 'l'], ['neckSide', 15, 'r']], rest: 8 },
  ] },
  { id: 'legs', title: 'Finisher: legs and lungs', load: 'easy', blocks: [{ type: 'circuit', stations: ['squatJump', 'pressUp', 'mountainClimber', 'burpee'], rounds: 2, work: 20, rest: 10, roundRest: 30 }] },
];

export const PARTS = [
  { id: 'warm', title: 'Warm-up', icon: 'conditioning' },
  { id: 'tech', title: 'Technique: 2 drills, demo first', icon: 'form' },
  { id: 'pads', title: 'Pads: 3 rounds', icon: 'rounds' },
  { id: 'def', title: 'Defence: 2 rounds', icon: 'defence' },
  { id: 'rounds', title: 'Shadow or bag: 3 rounds', icon: 'rounds' },
  { id: 'fin', title: 'Conditioning finisher', icon: 'conditioning' },
  { id: 'cool', title: 'Cool-down', icon: 'conditioning' },
];
export const SESSION_LETTERS = ['A', 'B', 'C'];
