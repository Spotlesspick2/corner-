// COURSE MAP. Home shows MODULES in this order. Each module has units; each unit has sections;
// each section lists lessons picked from the library by a `match` rule, so adding a drill to the data adds it here.
// match: { school, guard, units (any of), tags (any of), kind, level, base, ids } · an array of matches = OR.

export const SCHOOLS = {
  philly: { name: 'American · Philly shell', short: 'Philly shell', coach: 'eli' },
  highguard: { name: 'American · High guard', short: 'High guard', coach: 'askar' },
  counterjab: { name: 'Counter-jabs & simultaneous', short: 'Counter-jabs', coach: 'eli' },
  course: { name: 'My course combos', short: 'Course combos', coach: 'eli' },
  cuban: { name: 'Cuban school', short: 'Cuban', coach: 'ramon' },
  soviet: { name: 'Soviet · Uzbek · Kazakh', short: 'Soviet amateur', coach: 'askar' },
  peekaboo: { name: 'Peek-a-boo · inside', short: 'Peek-a-boo', coach: 'mack' },
  counters: { name: 'Counters table', short: 'Counters', coach: 'eli' },
  technique: { name: 'Technique · single skills', short: 'Technique', coach: 'askar' },
};

export const GUARDS = {
  high: 'High guard', philly: 'Philly shell', peekaboo: 'Peek-a-boo', long: 'Long guard', crossarm: 'Cross-arm', cuban: 'Cuban (hands low)',
};

export const LEVELS = { 1: 'Level 1', 2: 'Level 2', 3: 'Level 3', 4: 'Level 4' };

const lvlSections = (base) => [1, 2, 3, 4].map((l) => ({ title: `Level ${l}`, match: { ...base, level: l } }));
const bothGuards = (units, extra = {}) => [
  { title: 'High guard', match: { units, guard: 'high', ...extra } },
  { title: 'Philly shell', match: { units, guard: 'philly', ...extra } },
];

export const MODULES = [
  { id: 'today', title: 'Today', icon: 'today', coach: 'eli', view: 'today', blurb: 'A session built from your week: club nights, gym days and rest days.' },
  {
    id: 'technique', title: 'Perfect Form', icon: 'form', coach: 'askar', view: 'technique',
    blurb: 'Watch perfect form for any punch, defence, move or combo: slow motion, step by step, from any angle. Type any combo to see it done right.',
    units: [
      { id: 'punches', title: 'The six punches', sections: [{ title: 'Head', match: { units: ['tq-punches'] } }, { title: 'Body', match: { units: ['tq-body'] } }] },
      { id: 'def-philly', title: 'Defence · Philly shell', coach: 'eli', sections: [{ title: 'Shoulder roll, catch, pull, blocks', match: { units: ['tq-def-philly'] } }] },
      { id: 'def-high', title: 'Defence · High guard', sections: [{ title: 'Blocks, catches, parries', match: { units: ['tq-def-high'] } }] },
      { id: 'head', title: 'Head movement', coach: 'mack', sections: [{ title: 'Slips, rolls and pulls', match: { units: ['tq-head'] } }] },
      { id: 'feet', title: 'Footwork', coach: 'ramon', sections: [{ title: 'Steps, pivots and angles', match: { units: ['tq-feet'] } }] },
      { id: 'feints', title: 'Feints', coach: 'ramon', sections: [{ title: 'Feint, then hit', match: { units: ['tq-feints'] } }] },
      { id: 'guards', title: 'Guards & stance', sections: [{ title: 'Each guard with the 1-2', match: { units: ['tq-guards'] } }] },
      { id: 'combos', title: 'My course combos', coach: 'eli', sections: [1, 2, 3, 4].map((l) => ({ title: `Level ${l}`, match: { school: 'course', base: true, level: l } })) },
    ],
  },
  { id: 'programmes', title: 'Programmes', icon: 'programmes', coach: 'eli', phase: 3, blurb: 'Multi-week plans: Philly Shell Mastery, High Guard & Volume, Cuban Rhythm, The Counter-Puncher, Eyes Open & Calm, The Complete Boxer.' },
  {
    id: 'schools', title: 'Schools of Boxing', icon: 'schools', coach: 'eli', blurb: 'Philly, high guard, Cuban, Soviet amateur and peek-a-boo: how each one thinks, moves and trains.',
    units: [
      { id: 'philly', title: 'American · Philly shell', coach: 'eli', info: 'philly', sections: [
        { title: 'Signature drills', match: { school: 'philly', base: true } },
        { title: 'Counter-jabs from the shell', match: { school: 'counterjab', guard: 'philly' } },
        { title: 'Variations', match: { school: 'philly', base: false } },
      ] },
      { id: 'highguard', title: 'American · High guard', coach: 'askar', info: 'highguard', sections: [
        { title: 'Signature drills', match: { school: 'highguard', base: true } },
        { title: 'Counter-jabs and simultaneous exchanges', match: { school: 'counterjab', guard: 'high' } },
        { title: 'Variations', match: { school: 'highguard', base: false } },
      ] },
      { id: 'cuban', title: 'Cuban school', coach: 'ramon', info: 'cuban', sections: [{ title: 'Signature drills', match: { school: 'cuban' } }] },
      { id: 'soviet', title: 'Soviet · Uzbek · Kazakh', coach: 'askar', info: 'soviet', sections: [{ title: 'Signature drills', match: { school: 'soviet' } }] },
      { id: 'peekaboo', title: 'Peek-a-boo · inside', coach: 'mack', info: 'peekaboo', sections: [{ title: 'Signature drills', match: { school: 'peekaboo' } }] },
    ],
  },
  {
    id: 'guards', title: 'Guard Academies', icon: 'guards', coach: 'askar', blurb: 'High guard and Philly shell in depth, plus peek-a-boo, long guard and cross-arm.',
    units: ['high', 'philly', 'peekaboo', 'long', 'crossarm'].map((g) => ({
      id: g, title: GUARDS[g], coach: g === 'philly' ? 'eli' : g === 'peekaboo' ? 'mack' : 'askar', info: 'guard-' + g,
      sections: [
        { title: '1 · The guard', info: 'guard-' + g, match: { guard: g, units: ['basics', 'shoulder-roll'], base: true } },
        { title: '2 · Defence against every punch', match: { guard: g, units: ['vs-every'] } },
        { title: '3 · Pad drills, Levels 1–4', match: { guard: g, kind: 'pads', base: true, notUnits: ['vs-every'] } },
        { title: '4 · Defence into counter', match: { guard: g, beat: 'incoming', base: true, notUnits: ['vs-every'] } },
        { title: '5 · Ropes and pressure', match: { guard: g, units: ['ropes', 'pressure'] } },
        { title: '6 · Weaknesses and how to cover them', info: 'weak-' + g, match: { guard: g, units: ['weakness'] } },
      ],
    })),
  },
  {
    id: 'library', title: 'Drill Library', icon: 'library', coach: 'eli', view: 'library', blurb: 'Every pad drill and variation, Levels 1–4, with filters.',
    units: [
      { id: 'philly', title: 'American · Philly shell', sections: lvlSections({ school: 'philly' }) },
      { id: 'highguard', title: 'American · High guard', sections: lvlSections({ school: 'highguard' }) },
      { id: 'counterjab', title: 'Counter-jabs & simultaneous', sections: lvlSections({ school: 'counterjab' }) },
      { id: 'course', title: 'My course combos', sections: lvlSections({ school: 'course' }) },
      { id: 'technique', title: 'Technique · single skills', sections: lvlSections({ school: 'technique' }) },
      { id: 'counters', title: 'Counters table drills', sections: [
        { title: 'High guard', match: { school: 'counters', guard: 'high' } },
        { title: 'Philly shell', match: { school: 'counters', guard: 'philly' } },
        { title: 'Other guards', match: [{ school: 'counters', guard: 'peekaboo' }, { school: 'counters', guard: 'long' }, { school: 'counters', guard: 'crossarm' }] },
      ] },
      { id: 'cuban', title: 'Cuban school', sections: lvlSections({ school: 'cuban' }) },
      { id: 'soviet', title: 'Soviet · Uzbek · Kazakh', sections: lvlSections({ school: 'soviet' }) },
      { id: 'peekaboo', title: 'Peek-a-boo · inside', sections: lvlSections({ school: 'peekaboo' }) },
    ],
  },
  {
    id: 'counter', title: 'Counter-Punching', icon: 'counter', coach: 'eli', blurb: 'Twelve counter units, each for high guard and Philly shell.',
    units: [
      ['check-hook', 'Check hook'], ['pull-counter', 'Pull counter'], ['roll-fire', 'Roll and fire'], ['catch-shoot', 'Catch and shoot'],
      ['cross-counter', 'Cross-counter'], ['slip-jab', 'Slip-jab and counter-jabs'], ['slip-rip', 'Slip and rip'], ['lead-uppercut', 'Lead uppercut counter'],
      ['step-back', 'Step-back counter'], ['block-return', 'Block and return'], ['counter-counter', 'Counter-the-counter'], ['drawing', 'Drawing counters on purpose'],
    ].map(([id, title]) => ({ id, title, sections: bothGuards([id]) })),
  },
  { id: 'defence', title: 'Defence Lab', icon: 'defence', coach: 'askar', phase: 2, blurb: 'The coach only attacks: eyes open, slip line, rolling, block and return, pressure survival.' },
  { id: 'footwork', title: 'Footwork', icon: 'footwork', coach: 'ramon', phase: 2, blurb: 'Floor arrows and calls for a small-ring-sized space: pivots, L-steps, cutting off, escaping corners.' },
  { id: 'rounds', title: 'Shadow & Bag Rounds', icon: 'rounds', coach: 'eli', phase: 2, blurb: 'Themed rounds for shadowboxing, the heavy bag and the reflex bag.' },
  { id: 'bots', title: 'Sparring Bots', icon: 'bots', coach: 'mack', phase: 4, blurb: 'First-person ring sparring against six original fighters, with corner advice and scouting reports.' },
  { id: 'conditioning', title: 'Conditioning Camp', icon: 'conditioning', coach: 'ilyas', phase: 3, blurb: 'Soviet-school conditioning: speed and reaction, speed-strength, circuits, coordination, hills, recovery.' },
  { id: 'mind', title: 'Mind & Calm', icon: 'mind', coach: 'eli', phase: 3, blurb: 'Pre-spar breathing, between-round reset, journal and the eyes-open chart.' },
  {
    id: 'timer', title: 'Timer, Diary & Progress', icon: 'timer', coach: 'ilyas', blurb: 'Boxing timer, mastery, needs-work list and stats.',
    units: [
      { id: 'clock', title: 'Boxing timer', view: 'timer' },
      { id: 'progress', title: 'Progress & mastery', view: 'progress' },
      { id: 'needs', title: 'Needs work', sections: [{ title: 'Drills rated 1–3, due for review', match: { needsWork: true } }] },
      { id: 'favourites', title: 'Favourites', sections: [{ title: 'Your favourites', match: { fav: true } }] },
    ],
  },
];

// Home "Quick start" row. `go` is a route; `needs` hides it until that content exists.
export const QUICK_START = [
  { id: 'qs-pads', title: 'Pads · 3 rounds', sub: 'Free pads, your level', go: 'free?rounds=3' },
  { id: 'qs-philly', title: 'Philly counters', sub: 'Roll, pull, catch and fire', go: 'free?rounds=3&guard=philly&beat=incoming' },
  { id: 'qs-hg', title: 'High-guard block & return', sub: 'Block, answer, exit', go: 'free?rounds=3&guard=high&units=block-return' },
  { id: 'qs-cuban', title: 'Cuban rhythm', sub: 'Feints, angles, speed', go: 'free?rounds=3&school=cuban', needs: { school: 'cuban' } },
  { id: 'qs-bot', title: 'Spar a bot', sub: 'First-person ring', go: 'm/bots', needsModule: 'bots' },
  { id: 'qs-speed', title: 'Speed & Reaction', sub: 'Do it fresh', go: 'm/conditioning', needsModule: 'conditioning' },
  { id: 'qs-form', title: 'Perfect form', sub: 'Any combo, slow motion', go: 'm/technique' },
  { id: 'qs-timer', title: 'Timer', sub: 'Rounds and rest', go: 'timer' },
];

// Plain-words info panels for schools and guards
export const INFO = {
  philly: {
    title: 'The Philly shell',
    text: [
      'Built in Philadelphia, Detroit and Las Vegas gyms: lead shoulder high, lead arm across the belly, rear glove on the cheek. Defence and offence are the same movement: every roll loads a counter.',
      'Stance: slightly bladed, weight a touch back, relaxed. Rhythm: slow, calm, then sudden. Footwork: small steps, pivots off the ropes, pulls instead of big steps back.',
      'How it trains: shoulder-roll rhythm mitts, pull counters, catch-and-shoot, lots of jab-to-the-body and lead-right work, and ring IQ (where you are, where he wants you).',
      'How it beats other styles: it makes straight punchers miss by inches and pays them back with the right hand. Its danger is volume and body jabs, so cover those (see the Guard Academy).',
    ],
  },
  highguard: {
    title: 'American high guard',
    text: [
      'Gloves on the cheekbones, elbows tight, chin down. Block and return instantly; the defence is solid and simple and leaves both hands ready to fire.',
      'Stance: square enough to throw both hands, knees soft. Rhythm: steady, busy. Footwork: in-out-in, pivots under pressure, double-jab entries.',
      'How it trains: block-and-return mitts, double-jab entries, body-head combinations, shell-and-pivot under flurries.',
      'How it beats other styles: it absorbs pressure and answers every punch; against counter-punchers it walks through with volume.',
    ],
  },
  cuban: { title: 'Cuban school', text: ['Rhythm, feints, hand speed, angles and lateral movement: hit and do not get hit. Drills arrive in phase 2.'] },
  soviet: { title: 'Soviet · Uzbek · Kazakh amateur school', text: ['Straight punches in bunches, high guard, excellent feet, cutting the ring and scoring clean. Drills arrive in phase 2.'] },
  peekaboo: { title: 'Peek-a-boo · inside', text: ['Gloves high on the cheeks, bob and weave, slip-slip-counter, slip inside to hook and uppercut, body-head combinations. Drills arrive in phase 2.'] },
  'guard-high': { title: 'High guard: stance cues', text: ['Gloves on the cheekbones (not over the eyes), elbows tight on the ribs, chin down, eyes up through the eyebrows.', 'Catch and parry jabs with the rear glove. Block hooks with the glove to the ear and the elbow tight. Elbows cover the body. Forearms against uppercuts.', 'Works best at mid-range against punchers; you always have both hands ready to answer.'] },
  'guard-philly': { title: 'Philly shell: stance cues', text: ['Lead shoulder high covering the chin, lead arm across the stomach, rear glove on the cheek.', 'Catch jabs with the rear hand. Shoulder roll the cross and fire back the 2. Pull counter. Check hook as they rush in. Lead uppercut from the low hand. Jab to the body from the shell. Pivot off the ropes.', 'Works best against straight punchers at mid-range, and when you are relaxed.'] },
  'guard-peekaboo': { title: 'Peek-a-boo: stance cues', text: ['Gloves high on the cheeks, elbows in, crouched, head always moving. Drills arrive in phase 2.'] },
  'guard-long': { title: 'Long guard: stance cues', text: ['Lead hand extended to measure, paw and frame; rear hand on the chin. Drills arrive in phase 2.'] },
  'guard-crossarm': { title: 'Cross-arm: stance cues', text: ['Forearms stacked against straight punches; counter with rising uppercuts and hooks. Drills arrive in phase 2.'] },
  'weak-philly': { title: 'Weaknesses of the Philly shell', text: ['Jabs to the body under the lead arm: drop the lead elbow onto the punch and answer with the 2.', 'Volume: do not stay in the shell under a flurry; pivot off and reset.', 'Feints: he shows the 2 to make you roll, then hooks. Roll only the real punch; keep the rear glove high.', 'Lead hooks when the rear hand drops: the rear glove must come straight back to the cheek after every 2.'] },
  'weak-high': { title: 'Weaknesses of the high guard', text: ['Uppercuts through the middle: bring the forearms together and turn.', 'Body shots when the elbows lift: keep the elbows on the ribs.', 'Getting stuck behind the guard: block AND return, then move.'] },
};
