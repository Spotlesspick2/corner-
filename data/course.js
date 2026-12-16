// COURSE MAP. Home shows MODULES in this order. Each module has units; each unit has sections;
// each section lists lessons picked from the library by a `match` rule, so adding a drill to the data adds it here.
// match: { school, guard, units (any of), tags (any of), kind, level, base, ids } · an array of matches = OR.

export const SCHOOLS = {
  philly: { name: 'American · Philly shell', short: 'Philly shell', coach: 'eli' },
  highguard: { name: 'American · High guard', short: 'High guard', coach: 'askar' },
  counterjab: { name: 'Counter-jabs & simultaneous', short: 'Counter-jabs', coach: 'eli' },
  course: { name: 'Combos', short: 'Combos', coach: 'eli' },
  cuban: { name: 'Cuban school', short: 'Cuban', coach: 'ramon' },
  soviet: { name: 'Soviet · Uzbek · Kazakh', short: 'Soviet · Kazakh', coach: 'askar' },
  peekaboo: { name: 'Inside work · peek-a-boo', short: 'Inside work', coach: 'mack' },
  counters: { name: 'Counters', short: 'Counters', coach: 'eli' },
  technique: { name: 'Technique · single skills', short: 'Technique', coach: 'askar' },
};

// Auto Coach and the Drill Library share these style folders. `pool` picks the drills the coach mixes.
export const STYLES = [
  { id: 'highguard', title: 'High guard', coach: 'askar', blurb: 'Block and return, double jabs, body-head, angles.', pool: [{ school: 'highguard' }, { school: 'course', guard: 'high' }, { school: 'counterjab', guard: 'high' }] },
  { id: 'philly', title: 'Philly shell', coach: 'eli', blurb: 'Shoulder roll, pull counters, catch and shoot, check hooks.', pool: [{ school: 'philly' }, { school: 'course', guard: 'philly' }, { school: 'counterjab', guard: 'philly' }, { school: 'counters', guard: 'philly' }] },
  { id: 'soviet', title: 'Soviet · Kazakh', coach: 'askar', blurb: 'Straights in bunches, cut the ring, block and answer.', pool: [{ school: 'soviet' }] },
  { id: 'cuban', title: 'Cuban', coach: 'ramon', blurb: 'Rhythm, feints, hand speed and angles.', pool: [{ school: 'cuban' }] },
  { id: 'inside', title: 'Inside work', coach: 'mack', blurb: 'Slips, rolls, hooks and uppercuts on the inside.', pool: [{ school: 'peekaboo' }] },
  { id: 'counters', title: 'Counters', coach: 'eli', blurb: 'Every type of counter, from both guards.', pool: [{ school: 'counters', guard: 'high' }, { school: 'counters', guard: 'philly' }, { school: 'counterjab' }, { units: ['check-hook', 'pull-counter', 'roll-fire', 'catch-shoot', 'cross-counter', 'slip-counter', 'slip-rip', 'rolling', 'block-return', 'step-back'] }] },
  { id: 'any', title: 'Any combination', coach: 'eli', blurb: 'Anything from every style. Stay ready.', pool: [{ kind: 'pads' }] },
];

export const GUARDS = {
  high: 'High guard', philly: 'Philly shell', peekaboo: 'Peek-a-boo', long: 'Long guard', cuban: 'Cuban (hands low)',
};

export const LEVELS = { 1: 'Level 1', 2: 'Level 2', 3: 'Level 3', 4: 'Level 4' };

const lvlSections = (base) => [1, 2, 3, 4].map((l) => ({ title: `Level ${l}`, match: { ...base, level: l } }));

export const MODULES = [
  { id: 'today', title: 'Today', icon: 'today', coach: 'eli', view: 'today', blurb: 'A session built from your week, your programme and your fight camp: club nights, gym days and rest days.' },
  { id: 'auto', title: 'Auto Coach', icon: 'rounds', coach: 'eli', view: 'auto', blurb: 'Pick a style and the coach runs the pads: random drills from that style, 3-minute rounds, 1-minute rest you can skip.' },
  {
    id: 'library', title: 'Drill Library', icon: 'library', coach: 'eli', view: 'library', blurb: 'Every pad drill, easiest first: start with the basics, then by style: Philly shell, high guard, Soviet-Kazakh, Cuban, inside work and counters.',
    units: [
      // beginners start here: the jab, then the 1-2, building up one punch at a time, then the first defences
      { id: 'basics', title: 'Start here: the basics', coach: 'askar', sections: [
        { title: '1 · Punches: the jab first, then build up', match: { school: 'course', units: ['basics'], base: true } },
        { title: '2 · First defences', match: { units: ['tq-def-high', 'tq-head', 'tq-def-philly'], level: 1 } },
        { title: '3 · Defend and fire back', match: { school: 'course', level: 2, base: true } },
      ] },
      { id: 'philly', title: 'Philly shell', coach: 'eli', info: 'philly', sections: [
        { title: 'Signature drills', match: { school: 'philly', base: true } },
        { title: 'Combos, counters and counter-jabs from the shell', match: [{ school: 'course', guard: 'philly' }, { school: 'counterjab', guard: 'philly' }] },
        { title: 'Variations', match: { school: 'philly', base: false } },
      ] },
      { id: 'highguard', title: 'High guard', coach: 'askar', info: 'highguard', sections: [
        { title: 'Signature drills', match: { school: 'highguard', base: true } },
        { title: 'Combos', match: { school: 'course', guard: 'high', base: true } },
        { title: 'Counter-jabs and exchanges', match: { school: 'counterjab', guard: 'high' } },
        { title: 'Variations', match: [{ school: 'highguard', base: false }, { school: 'course', guard: 'high', base: false }] },
      ] },
      { id: 'soviet', title: 'Soviet · Uzbek · Kazakh', coach: 'askar', info: 'soviet', sections: [
        { title: 'Drills', match: { school: 'soviet', base: true } },
        { title: 'Variations', match: { school: 'soviet', base: false } },
      ] },
      { id: 'cuban', title: 'Cuban', coach: 'ramon', info: 'cuban', sections: [
        { title: 'Drills', match: { school: 'cuban', base: true } },
        { title: 'Variations', match: { school: 'cuban', base: false } },
      ] },
      { id: 'inside', title: 'Inside work', coach: 'mack', info: 'peekaboo', sections: [
        { title: 'Drills', match: { school: 'peekaboo', base: true } },
        { title: 'Variations', match: { school: 'peekaboo', base: false } },
      ] },
      { id: 'counters', title: 'Counters', coach: 'eli', sections: [
        { title: 'Slip and counter', match: { units: ['slip-counter', 'slip-rip', 'cross-counter', 'slip-jab'] } },
        { title: 'Roll and counter', match: { units: ['rolling', 'roll-fire'] } },
        { title: 'Catch, parry and shoot', match: { units: ['catch-shoot'] } },
        { title: 'Block and return', match: { units: ['block-return'] } },
        { title: 'Pull and step-back counters', match: { units: ['pull-counter', 'step-back'] } },
        { title: 'Check hooks and uppercut counters', match: { units: ['check-hook', 'lead-uppercut'] } },
        { title: 'Counter-jabs and punching at the same time', match: { school: 'counterjab' } },
        { title: 'Counter the counter, and drawing counters', match: { units: ['counter-counter', 'drawing'] } },
        { title: 'Every punch, every guard', match: { school: 'counters' } },
      ] },
    ],
  },
  { id: 'defence', title: 'Defence Lab', icon: 'defence', coach: 'mack', view: 'defence', blurb: 'A gloved sparring partner throws real combinations, head and body, with a gap between each. Defend however you like.' },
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
  {
    id: 'guards', title: 'Guard Academies', icon: 'guards', coach: 'askar', blurb: 'High guard and Philly shell in depth, plus peek-a-boo and the long guard.',
    units: ['high', 'philly', 'peekaboo', 'long'].map((g) => ({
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
  { id: 'bots', title: 'Sparring Bots', icon: 'bots', coach: 'mack', view: 'spar', blurb: 'First-person ring sparring against seven original fighters: five levels, a corner in your ear, scouting reports and a full report after every spar.' },
  { id: 'footwork', title: 'Footwork', icon: 'footwork', coach: 'ramon', view: 'footwork', blurb: 'Floor arrows and calls for a small-ring-sized space: pivots, L-steps, cutting off, escaping corners.' },
  { id: 'rounds', title: 'Shadow & Bag Rounds', icon: 'rounds', coach: 'eli', view: 'rounds', blurb: 'Themed rounds for shadowboxing, the heavy bag and the reflex bag.' },
  { id: 'conditioning', title: 'Conditioning Camp', icon: 'conditioning', coach: 'ilyas', view: 'camp', blurb: 'Soviet-school conditioning: speed and reaction, speed-strength, circuits, coordination, hills, recovery. No-equipment home versions, matched to your age.' },
  { id: 'gym', title: 'The Gym', icon: 'gym', coach: 'ilyas', view: 'gym', blurb: 'Four research-based gym workouts for boxers: heavy and fast legs, upper body and neck, rotational power, and an elastic, isometric and mobility day. Log every lift and track your progress.' },
  { id: 'programmes', title: 'Programmes', icon: 'programmes', coach: 'eli', view: 'programmes', blurb: 'Multi-week plans: Philly Shell Mastery, High Guard & Volume, Cuban Rhythm, The Counter-Puncher, Eyes Open & Calm, The Complete Boxer.' },
  { id: 'mind', title: 'Mind & Calm', icon: 'mind', coach: 'eli', view: 'mind', blurb: 'Pre-spar breathing, between-round reset, journal and the eyes-open chart.' },
  {
    id: 'timer', title: 'Timer, Diary & Progress', icon: 'timer', coach: 'ilyas', blurb: 'Boxing timer, training diary, build your own session, mastery, needs-work list and stats.',
    units: [
      { id: 'clock', title: 'Boxing timer', view: 'timer' },
      { id: 'progress', title: 'Progress & mastery', view: 'progress' },
      { id: 'diary', title: 'Training diary', view: 'diary' },
      { id: 'builder', title: 'Build a session', view: 'builder' },
      { id: 'needs', title: 'Needs work', sections: [{ title: 'Drills rated 1–3, due for review', match: { needsWork: true } }] },
      { id: 'favourites', title: 'Favourites', sections: [{ title: 'Your favourites', match: { fav: true } }] },
    ],
  },
];

// Home "Quick start" row. `go` is a route; `needs` hides it until that content exists.
export const QUICK_START = [
  { id: 'qs-auto', title: 'Auto Coach', sub: 'High guard, Philly or any', go: 'm/auto' },
  { id: 'qs-def', title: 'Defence Lab', sub: 'He throws, you defend', go: 'm/defence' },
  { id: 'qs-pads', title: 'Pads · 3 rounds', sub: 'Free pads, your level', go: 'free?rounds=3' },
  { id: 'qs-philly', title: 'Philly counters', sub: 'Roll, pull, catch and fire', go: 'free?rounds=3&guard=philly&beat=incoming' },
  { id: 'qs-hg', title: 'High-guard block & return', sub: 'Block, answer, exit', go: 'free?rounds=3&guard=high&units=block-return' },
  { id: 'qs-bot', title: 'Spar a bot', sub: 'First-person ring', go: 'm/bots', needsModule: 'bots' },
  { id: 'qs-speed', title: 'Speed & Reaction', sub: 'Do it fresh', go: 'm/conditioning', needsModule: 'conditioning' },
  { id: 'qs-gym', title: 'The Gym', sub: 'Lift and log it', go: 'm/gym', needsModule: 'gym' },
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
  cuban: { title: 'Cuban school', text: ['Rhythm first: relaxed bounce, feints everywhere, fast hands, and you never stay in front. Hit and do not get hit.', 'Guard: a normal high guard, a touch looser so the hands are fast. Feet: in-out bounce, side-steps, pivots and quarter turns after every combination.', 'How it trains: rhythm breaks, feint ladders, speed flurries, angle work (hit and turn, side-step and fire, step around) and counters on the way out.'] },
  soviet: { title: 'Soviet · Uzbek · Kazakh amateur school', text: ['Straight punches in bunches from a tight high guard, excellent feet, cutting the ring and scoring clean. Built for the judges: give them numbers.', 'Guard: high and disciplined, elbows on the ribs. Feet: always balanced, L-steps and pivots out, step across to cut the ring.', 'How it trains: bunches and out, block-and-answer series, jab marathons, edge-of-range battles and ring cutting.'] },
  peekaboo: { title: 'Inside work · peek-a-boo', text: ['Gloves high on the cheeks, elbows in, knees bent and the head always moving. Get past his jab, then work.', 'On the inside: short hooks and uppercuts in bunches, body then head, head off the centre line, then pivot out before he holds.', 'How it trains: slip-slip-hook, weave and return, slip in to the body, elbow-and-roll, and walking a mover down.'] },
  'guard-high': { title: 'High guard: stance cues', text: ['Gloves on the cheekbones (not over the eyes), elbows tight on the ribs, chin down, eyes up through the eyebrows.', 'Catch and parry jabs with the rear glove. Block hooks with the glove to the ear and the elbow tight. Elbows cover the body. Forearms against uppercuts.', 'Works best at mid-range against punchers; you always have both hands ready to answer.'] },
  'guard-philly': { title: 'Philly shell: stance cues', text: ['Lead shoulder high covering the chin, lead arm across the stomach, rear glove on the cheek.', 'Catch jabs with the rear hand. Shoulder roll the cross and fire back the 2. Pull counter. Check hook as they rush in. Lead uppercut from the low hand. Jab to the body from the shell. Pivot off the ropes.', 'Works best against straight punchers at mid-range, and when you are relaxed.'] },
  'guard-peekaboo': { title: 'Peek-a-boo: stance cues', text: ['Gloves high on the cheeks, elbows in, crouched, head always moving. Drills arrive in phase 2.'] },
  'guard-long': { title: 'Long guard: stance cues', text: ['Lead hand extended to measure, paw and frame; rear hand on the chin. Drills arrive in phase 2.'] },
  'weak-philly': { title: 'Weaknesses of the Philly shell', text: ['Jabs to the body under the lead arm: drop the lead elbow onto the punch and answer with the 2.', 'Volume: do not stay in the shell under a flurry; pivot off and reset.', 'Feints: he shows the 2 to make you roll, then hooks. Roll only the real punch; keep the rear glove high.', 'Lead hooks when the rear hand drops: the rear glove must come straight back to the cheek after every 2.'] },
  'weak-high': { title: 'Weaknesses of the high guard', text: ['Uppercuts through the middle: bring the forearms together and turn.', 'Body shots when the elbows lift: keep the elbows on the ribs.', 'Getting stuck behind the guard: block AND return, then move.'] },
};
