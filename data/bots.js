// SPARRING BOTS: seven ORIGINAL fictional amateur fighters. None is based on, named after or drawn
// like a real boxer. Styles are only "inspired by" schools of boxing.
// Each bot has a fight brain (what he throws at each range, how he defends, how he counters, how he moves),
// tells and habits, and 3-4 real mistakes with the textbook counter for each guard. Punches are written from
// HIS point of view (1 = his jab), so for the southpaw the 1 is his right hand and the 2 his straight left.
// Drill notation (seq) is the pad version of the counter, orthodox vs orthodox, as on every pad drill.

export const BOTS = {
  ferrer: {
    id: 'ferrer', name: 'Leandro Ferrer', nickname: 'El Metrónomo', from: 'Cuban-school amateur programme',
    height: 180, reach: 186, stance: 'orthodox', guard: 'cuban',
    style: 'Counter-puncher: rhythm, hands low, lots of feints, pot-shots, pull counters, lateral exits; can switch stance.',
    backstory: 'Learned to box to a drum in an open-air gym. Never stands still, never stays in front of you, and makes you pay for every lead with a pull counter.',
    look: { skin: '#9a6440', hair: '#1a120c', hairStyle: 'short', headgear: '#c8102e', top: '#c8102e', trim: '#0d2d6c', shorts: '#0d2d6c', shoes: '#f4f4f4', gloves: '#c8102e', build: 0.95 },
  },
  hlynenko: {
    id: 'hlynenko', name: 'Taras Hlynenko', nickname: 'The Drum', from: 'Eastern European amateur system',
    height: 178, reach: 180, stance: 'orthodox', guard: 'high',
    style: 'Volume boxer: high guard, constant double jabs, 3–4 punch bursts, excellent feet.',
    backstory: 'Ten years of national-team camps. Jabs while moving forward, jabs while moving back, and throws in bunches the moment you stop.',
    look: { skin: '#e6c09a', hair: '#7a5a3a', hairStyle: 'buzz', headgear: '#1f4fb4', top: '#1f4fb4', trim: '#ffd400', shorts: '#1f4fb4', shoes: '#ffffff', gloves: '#1f4fb4', build: 1.0 },
  },
  lindqvist: {
    id: 'lindqvist', name: 'Oskar Lindqvist', nickname: 'The Ruler', from: 'Northern European club boxing',
    height: 193, reach: 199, stance: 'orthodox', guard: 'long',
    style: 'Tall out-boxer: long jab, long guard, moves back and to the side, 1-2 then exits, clinches when crowded.',
    backstory: 'A former basketball player who found boxing late. Measures you with a long lead hand and is gone before you can answer.',
    look: { skin: '#f0cfb0', hair: '#d8b878', hairStyle: 'short', headgear: '#202226', top: '#f2f2f2', trim: '#1b4e9b', shorts: '#1b4e9b', shoes: '#f2f2f2', gloves: '#202226', build: 0.93 },
  },
  carrow: {
    id: 'carrow', name: 'Rafe Carrow', nickname: 'The Needle', from: 'English club boxing',
    height: 176, reach: 181, stance: 'southpaw', guard: 'long',
    style: 'Southpaw sniper: straight-left counters, fights for outside foot position, check hooks.',
    backstory: 'A patient southpaw from a small club gym. Wins the battle of the lead feet, waits for your jab and lands the straight left over it.',
    look: { skin: '#5e3a24', hair: '#0e0e0e', hairStyle: 'short', headgear: '#111111', top: '#111111', trim: '#d4a84b', shorts: '#111111', shoes: '#111111', gloves: '#d0d0d0', build: 0.98 },
  },
  marchetti: {
    id: 'marchetti', name: 'Dino Marchetti', nickname: 'Furnace', from: 'Southern European pressure gym',
    height: 170, reach: 171, stance: 'orthodox', guard: 'peekaboo',
    style: 'Pressure fighter: peek-a-boo guard, walks forward, body shots, hooks inside, cuts off the ring.',
    backstory: 'Short, strong and relentless. Slips in behind his gloves, digs to the body and walks you onto the ropes every round.',
    look: { skin: '#d6a27a', hair: '#1c1410', hairStyle: 'short', headgear: '#1e7a46', top: '#1e7a46', trim: '#ffffff', shorts: '#ffffff', shoes: '#1e7a46', gloves: '#1e7a46', build: 1.12 },
  },
  delane: {
    id: 'delane', name: 'Marcus Delane', nickname: 'Silk', from: 'American amateur circuit',
    height: 175, reach: 182, stance: 'orthodox', guard: 'philly',
    style: 'Philly-shell counter-puncher: shoulder rolls, pull counters, lead right hands, slow tempo then sudden bursts.',
    backstory: 'Grew up in a family boxing gym. Looks relaxed, almost lazy, rolls everything off the shoulder, then explodes with three punches when you reset.',
    look: { skin: '#6f4329', hair: '#121212', hairStyle: 'short', headgear: '#8a1c2b', top: '#8a1c2b', trim: '#e6e6e6', shorts: '#e6e6e6', shoes: '#e6e6e6', gloves: '#8a1c2b', build: 1.0 },
  },
  brereton: {
    id: 'brereton', name: 'Callum Brereton', nickname: 'Two-Way', from: 'English national-squad programme',
    height: 181, reach: 185, stance: 'orthodox', guard: 'high',
    style: 'Boxer-puncher: stiff jab, heavy right hand, body-head combinations; boxes on the outside or stands and trades. At the top levels he switches stance mid-round.',
    backstory: 'A strong, patient boxer from a big city club. Touches you with the jab, picks his moment, then lands the right hand with full weight and follows it to the body.',
    look: { skin: '#c99a76', hair: '#3a2a1c', hairStyle: 'short', headgear: '#5b2a86', top: '#5b2a86', trim: '#f2c14e', shorts: '#1d1d22', shoes: '#1d1d22', gloves: '#5b2a86', build: 1.05 },
  },
};

export const BOT_ORDER = ['ferrer', 'hlynenko', 'lindqvist', 'carrow', 'marchetti', 'delane', 'brereton'];

// ---------- STYLES (filters) ----------
// the one-line game plan against each style (corner advice and scouting reports)
export const STYLE_TIPS = {
  pressure: 'Jab and turn him. Never stay in front of a pressure fighter.',
  outboxer: 'Cut the ring off and get inside his jab, then work the body.',
  counter: 'Feint to make him commit, then counter his counter.',
  volume: 'Defend his burst, then fire back the moment it ends.',
  southpaw: 'Keep your lead foot outside his and throw the right hand.',
  'boxer-puncher': 'Beat him to the punch with the jab and keep moving off his right hand.',
};
export const STYLE_TAGS = {
  outboxer: 'Out-boxer', pressure: 'Pressure', 'boxer-puncher': 'Boxer-puncher', counter: 'Counter-puncher', volume: 'Volume', southpaw: 'Southpaw',
};

// ---------- TIERS ----------
// reaction: seconds from the first sign of his punch to impact. gap: seconds between his actions.
// defence: chance he defends one of your punches. counter: chance he answers after defending.
// mistake: chance a known mistake shows when its moment comes. ringIQ: cutting off, using the ropes.
// land: (Automatic mode only) chance one of his punches gets through on your on-screen boxer.
// foot: how long his steps take (x the normal ~0.4 s step). rateMul: x his style's punch rate.
export const TIERS = [
  { id: 'beginner', name: 'Beginner', blurb: 'First spars. Single shots and 1-2s, slow hands, clear tells, lots of mistakes.', reaction: 0.8, gap: [2.6, 3.6], maxCombo: 2, defence: 0.28, counter: 0.1, feint: 0, mistake: 0.7, ringIQ: 0.1, land: 0.12, foot: 1.15, rateMul: 0.5 },
  { id: 'club', name: 'Club', blurb: 'A decent club boxer. Three-punch combinations, some defence, still makes his mistakes often.', reaction: 0.66, gap: [2.0, 3.0], maxCombo: 3, defence: 0.46, counter: 0.25, feint: 0.1, mistake: 0.5, ringIQ: 0.3, land: 0.16, foot: 1.05, rateMul: 0.7 },
  { id: 'national', name: 'National', blurb: 'National-championship level. Sharp, fit, uses feints and the ring, mistakes only now and then.', reaction: 0.55, gap: [1.5, 2.4], maxCombo: 4, defence: 0.58, counter: 0.4, feint: 0.2, mistake: 0.35, ringIQ: 0.55, land: 0.2, foot: 0.95, rateMul: 0.88 },
  { id: 'olympic', name: 'Olympic', blurb: 'International amateur level. Fast hands, sets traps, punishes you every time you stand still.', reaction: 0.47, gap: [1.2, 2.0], maxCombo: 4, defence: 0.68, counter: 0.55, feint: 0.3, mistake: 0.22, ringIQ: 0.75, land: 0.24, foot: 0.85, rateMul: 1 },
  { id: 'champion', name: 'Champion', blurb: 'The champion version of his style: hides his tells, never wastes a step, and his mistakes are rare and small.', reaction: 0.42, gap: [1.0, 1.8], maxCombo: 5, defence: 0.76, counter: 0.68, feint: 0.35, mistake: 0.12, ringIQ: 0.9, land: 0.28, foot: 0.8, rateMul: 1.08 },
];
export const DEFAULT_TIER = 'national';
export function tierOf(id) { return TIERS.find((t) => t.id === id) || TIERS.find((t) => t.id === DEFAULT_TIER); }

// ---------- SESSIONS ----------
// plan: his round-by-round game plan (aggression x). Competition: feel-out, pressure, all-out push.
export const SPAR_SESSIONS = {
  technical: { id: 'technical', name: 'Technical spar', rounds: 3, work: 120, rest: 60, plan: [0.8, 0.8, 0.85], blurb: '3 × 2 min at a steady pace. The corner calls every opening.' },
  hard: { id: 'hard', name: 'Hard spar', rounds: 4, work: 180, rest: 60, plan: [1, 1.05, 1.15, 1.25], blurb: '4 × 3 min at full pace.' },
  competition: { id: 'competition', name: 'Competition', rounds: 3, work: 180, rest: 60, plan: [0.75, 1.05, 1.35], blurb: '3 × 3 min with a game plan: he feels you out, then pushes, then goes all out.' },
};
export const ROUND_TALK = {
  technical: ['Technical round. Find your range, work the jab, defend and answer.', 'Same again. Make him miss, make him pay.', 'Last one. Stay sharp, eyes open, finish clean.'],
  hard: ['Round one. Hands up, jab, find your range.', 'Round two. He will push more. Keep moving, keep answering.', 'Round three. Stay calm, breathe, keep your shape.', 'Last round. Dig in, finish strong.'],
  competition: ['Round one. Feel him out. Find your range and win it with the jab.', 'Round two. He will come at you more. Hands up, keep moving, make him miss.', 'Last round. He is going to throw everything. Stay calm, eyes open, finish strong.'],
};

// ---------- FIGHT BRAINS ----------
// range: where he likes to be (cm between the two of you: inside ~100, mid ~140, outside ~180)
// mix: his punch mix, { jab: share of all punches that are jabs, body: share that go to the body }. Elite amateurs
// average ~37% lead straights and ~12% to the body (Martusciello 2025); elite pro jabbers 52-65% jabs, a pressure
// fighter far fewer jabs and around half his power shots downstairs (CompuBox, Boxing Science). The engine steers
// his combinations toward it as the round goes (spar.js pickByMix / shapeByMix).
// rate: punches a minute at Olympic level. Elite amateurs average ~20-26 a minute (notational studies of
// international and national bouts: ~20/min, ~77 a 3-min round; sparring ~19/min), volume and pressure men
// well above, counter-punchers below.
// lead: how often he starts the exchange (the rest of the time he waits for you and counters)
// attacks: what he throws at each range. counters: what he throws back after he defends your
// straight shots, hooks or body shots. defence: how he defends (weights). move: how he moves (weights).
// mistakes: trigger = the moment it shows: jab, cross, hook, body, after3 (after 3+ punches), afterCombo,
// pull (when he pulls from your jab), circle, entry (walking in), clinch, feint (his), myFeint (yours), stepIn (when you step in), ropes.
export const BRAINS = {
  ferrer: {
    tags: ['counter', 'outboxer'], range: 172, rhythm: 'cuban', rate: 20, mix: { jab: 0.38, body: 0.08 }, lead: 0.35, tempo: 0.9, feintMul: 1.8, switchy: 0.6,
    attacks: { outside: ['1', '1', '1b', '1-1', '1-2'], mid: ['1-2', '2', '3', '1b-2', '3-2', '1-2-3'], inside: ['3-2', '5-2', '2-3'] },
    favourites: ['2 (the pull counter)', '1-2', 'the lead hook off a feint'],
    counters: { straight: ['2', '3-2'], hook: ['2'], body: ['3', '2-3'] },
    defence: { pull: 4, slip: 3, step: 2, parry: 1, block: 1, roll: 0.5 },
    move: { circleL: 4, circleR: 1, out: 2, in: 1, still: 1 },
    tells: ['Bounces twice on his toes and attacks on the third beat.', 'Taps his lead glove down just before the pull counter.'],
    habits: ['Exits to his left after almost every attack.', 'Throws single shots and doubles, rarely more.', 'Feints far more than he punches.'],
    mistakes: [
      { id: 'low-lead', trigger: 'jab', name: 'Jabs from a low lead hand', detail: 'His lead hand rests by his hip, so his jab comes up slowly and his chin is open on that side.',
        call: 'His lead hand is low! Slip inside, right hand over!', def: { high: 'slip left', philly: 'pull' }, mine: '2-3',
        seq: { high: 'C: 1 → slip left → 2-3', philly: 'C: 1 → pull → 2-3' },
        how: { high: 'Slip inside the slow jab and throw the right hand over it, then the hook.', philly: 'Pull off it and spring straight back with the right hand over his low lead.', other: 'Peek-a-boo: slip in and fire the right. Long guard: parry and right hand.' } },
      { id: 'circle-left', trigger: 'circle', dir: 'L', name: 'Always exits to his left', detail: 'After every attack he steps out to his left, the same way every time, so you can meet him there.',
        call: 'He always goes to your right! Step right, cut him off, right hand!', mine: '2-3', move: 'step right',
        seq: { high: '1-2 → step right → 2-3', philly: '1-2 → step right → 2-3' },
        how: { high: 'Step right as he moves and throw the 2-3 where he is going, not where he was.', philly: 'Same: a small step right and the right hand meets him.', other: 'Every guard: cut the ring, never follow.' } },
      { id: 'pull-straight', trigger: 'pull', name: 'Pulls straight back in a line', detail: 'When you jab he leans straight back instead of to the side, so a second, longer jab still reaches him.',
        call: 'He pulls straight back! Double up the jab, step in!', mine: '1-2', stepIn: true,
        seq: { high: '1 → step in 1-2', philly: '1 → step in 1-2' },
        how: { high: 'Jab, then step in with a second jab and the right hand while he is still leaning back.', philly: 'Same: the double jab follows him, the right hand finishes.', other: 'Every guard: follow straight lines with straight punches.' } },
      { id: 'feint-chin', trigger: 'feint', name: 'Lifts his chin when he feints', detail: 'His shoulder feints are big, and his chin comes up with them. Jab straight through the feint.',
        call: 'He is feinting with his chin up! Jab through it!', mine: '1-2',
        seq: { high: '1-2 → step back', philly: '1-2 → step back' },
        how: { high: 'Ignore the feint and throw the 1-2 straight through it.', philly: 'Same, then roll out.', other: 'Every guard: punch on his feint, not after it.' } },
    ],
  },
  hlynenko: {
    tags: ['volume', 'pressure'], range: 138, rhythm: 'volume', rate: 36, mix: { jab: 0.48, body: 0.1 }, lead: 0.65, tempo: 1.25, feintMul: 0.8,
    attacks: { outside: ['1-1', '1-1-2', '1'], mid: ['1-1-2', '1-2-3', '1-2-3-2', '1-2', '2-3-2', '1-1-2-3', '1b-2-3'], inside: ['3-2-3', '3b-3-2', '2-3', '5-2-3'] },
    favourites: ['1-1-2', '1-2-3-2', '3b-3'],
    counters: { straight: ['1-2', '2-3', '1-1-2', '1'], hook: ['3-2', '1-2'], body: ['2-3', '1-2'] },
    defence: { block: 4, catch: 3, step: 2, parry: 1, slip: 1, pull: 1 },
    move: { in: 2, cut: 2, circleL: 1, circleR: 1, still: 1, out: 1 },
    tells: ['Sinks his stance a fraction before his bursts.', 'Taps the jab glove out twice before the double jab.'],
    habits: ['Almost always starts with the double jab.', 'Throws in bunches of three or four the moment you stop moving.', 'Steps back out at an angle after the burst.'],
    mistakes: [
      { id: 'still-after', trigger: 'afterCombo', name: 'Stands in front of you after his bursts', detail: 'After his three- and four-punch bursts he stays square in front of you with his hands a little low.',
        call: 'He stands there after his punches! Fire back, two three two!', mine: '2-3-2',
        seq: { high: 'C: 1-2-3 → catch, block, block → 2-3-2', philly: 'C: 1-2-3 → catch, shoulder roll, block → 2-3-2' },
        how: { high: 'Take the burst on the high guard, then fire 2-3-2 straight back while he is square.', philly: 'Catch, roll and block, then the same 2-3-2.', other: 'Every guard: the last punch of his combo is your cue to start yours.' } },
      { id: 'jab-drop', trigger: 'jab', name: 'Drops his right hand when he jabs', detail: 'When he doubles the jab his right glove slides down to his chest, so your lead hook lands over it.',
        call: 'He drops his right when he jabs! Slip and hook!', def: { high: 'slip right', philly: 'catch' }, mine: '3-2',
        seq: { high: 'C: 1 → slip right → 3-2', philly: 'C: 1 → catch → 3-2' },
        how: { high: 'Slip outside the jab and throw the lead hook over it, then the right hand.', philly: 'Catch it on the rear glove and hook straight back over the top.', other: 'Peek-a-boo: slip right and hook. Long guard: parry and hook.' } },
      { id: 'square-press', trigger: 'after3', name: 'Squares up when he walks you down', detail: 'When he presses he brings his feet level and faces you square: the straight right goes down the middle.',
        call: 'He is square! Right hand down the middle!', mine: '2',
        seq: { high: 'C: 1-2 → catch, block → 2', philly: 'C: 1-2 → catch, shoulder roll → 2' },
        how: { high: 'Block, then the straight right through the middle of his guard.', philly: 'Roll the 2 and fire your own straight back.', other: 'Every guard: square stance means the centre line is open.' } },
    ],
  },
  lindqvist: {
    tags: ['outboxer'], range: 186, rhythm: 'outboxer', rate: 18, mix: { jab: 0.55, body: 0.06 }, lead: 0.5, tempo: 0.9, feintMul: 0.8, clinch: true,
    attacks: { outside: ['1', '1', '1-1', '1-2', '1b'], mid: ['1-2', '1-1-2', '1-2-3', '2'], inside: ['5-2', '3', '6-3'] },
    favourites: ['1', '1-1', '1-2 then out to the side'],
    counters: { straight: ['1', '1-2'], hook: ['2'], body: ['1-2'] },
    defence: { step: 4, pull: 3, parry: 2, catch: 2, block: 1, slip: 0.5 },
    move: { out: 3, circleL: 1.5, circleR: 1.5, still: 1, in: 0.5 },
    tells: ['His lead hand creeps forward to measure you just before the 1-2.', 'Widens his feet before the right hand.'],
    habits: ['Throws the 1-2, then steps out to the side.', 'Clinches as soon as you get inside.', 'Keeps his long lead hand in your face.'],
    mistakes: [
      { id: 'jab-reach', trigger: 'jab', name: 'Reaches with his jab', detail: 'Against shorter men he over-extends the jab and his head comes forward over his lead foot: the cross-counter is there.',
        call: 'He is reaching with the jab! Slip inside, right hand!', def: { high: 'slip left', philly: 'catch' }, mine: '2',
        seq: { high: 'C: 1 → slip left → 2', philly: 'C: 1 → catch → 2' },
        how: { high: 'Slip inside the jab and throw the right hand over it: the cross-counter.', philly: 'Catch and shoot: rear palm catches, the same hand fires the 2.', other: 'Peek-a-boo: slip in and right hand. Long guard: parry and 2.' } },
      { id: 'straight-back', trigger: 'afterCombo', name: 'Steps straight back after his 1-2', detail: 'He exits in a straight line, so if you follow with a step-in jab he is still in range.',
        call: 'He goes straight back! Step in, jab and right hand!', mine: '1-2', stepIn: true,
        seq: { high: 'C: 1-2 → catch, block → step in 1-2', philly: 'C: 1-2 → catch, shoulder roll → step in 1-2' },
        how: { high: 'Defend the 1-2, then step straight in with your own 1-2 as he goes back.', philly: 'Roll the 2 and follow him with the 1-2.', other: 'Every guard: straight back is the one exit you can follow.' } },
      { id: 'reach-clinch', trigger: 'clinch', name: 'Opens his body when he reaches to hold', detail: 'When you get inside he reaches for the clinch with both arms high, so his ribs are open for a short hook.',
        call: 'He is reaching to hold! Dig to the body!', mine: '3b-3',
        seq: { high: 'step in 3b-3', philly: 'step in 3b-3' },
        how: { high: 'Get your head on his chest, short left hook to the ribs, then up to the head.', philly: 'Same: short hooks before he can tie you up.', other: 'Every guard: work inside before he grabs.' } },
      { id: 'circle-right', trigger: 'circle', dir: 'R', name: 'Always circles to his right', detail: 'He moves to his right almost every time, which walks him straight into your right hand.',
        call: 'He is circling into your right hand! Step left, right hand!', mine: '2-3', move: 'step left',
        seq: { high: 'step left → 2-3', philly: 'step left → 2-3' },
        how: { high: 'Small step left with him and let the right hand go as he arrives.', philly: 'Same, then roll out.', other: 'Every guard: meet him where he is going.' } },
    ],
  },
  carrow: {
    tags: ['counter', 'southpaw'], range: 165, rhythm: 'counter', rate: 18, mix: { jab: 0.4, body: 0.12 }, lead: 0.4, tempo: 0.85, feintMul: 1.2,
    attacks: { outside: ['1', '2', '1-2'], mid: ['2', '1-2', '2-3', '1b-2', '3'], inside: ['3', '3-2', '6-3'] },
    favourites: ['the straight left over your jab', '1-2', 'the check hook'],
    counters: { straight: ['2', '3', '1-2', '2b'], hook: ['3', '1-2'], body: ['2', '2b'] },
    defence: { pull: 3, step: 2, parry: 2, slip: 2, block: 1, catch: 1 },
    move: { circleL: 2, circleR: 2, out: 2, still: 2, in: 1 },
    tells: ['Stamps his lead foot outside yours before the straight left.', 'Drops his right jab hand to bait your jab.'],
    habits: ['Waits for your jab and throws the straight left over it.', 'Check hooks and turns you whenever you step in.', 'Always fights for the outside foot.'],
    mistakes: [
      { id: 'left-lean', trigger: 'cross', name: 'Leans over his front foot on the straight left', detail: 'He throws the straight left with his head over his lead knee, so after you slip it he is right there for your hook.',
        call: 'He leans on the left hand! Slip it and hook!', def: { high: 'slip left', philly: 'shoulder roll' }, mine: '3-2',
        seq: { high: 'C: 2 → slip left → 3-2', philly: 'C: 2 → shoulder roll → 2-3' },
        how: { high: 'Slip to the outside of the straight left and come back with the hook, then the right hand.', philly: 'Roll it off the shoulder and fire straight back.', other: 'Every guard: his head is over his front foot, so short hooks land.' } },
      { id: 'check-same', trigger: 'stepIn', name: 'Check hooks every time you step in', detail: 'He throws the check hook and pivots the same way every time you come forward. Feint the step, let it miss, then the right hand as he turns.',
        call: 'He check hooks every time you come in! Feint, pull, right hand!', def: { high: 'pull', philly: 'pull' }, mine: '2',
        seq: { high: 'hand feint 1 → C: 3 → pull → 2', philly: 'hand feint 1 → C: 3 → pull → 2' },
        how: { high: 'Feint the step-in jab, pull from the check hook, then the right hand as he turns.', philly: 'Same: feint, pull, and the right hand.', other: 'Every guard: make him throw it at nothing.' } },
      { id: 'jab-low', trigger: 'jab', name: 'His jab hand comes back low', detail: 'After he jabs, his right hand comes back to his chest instead of his chin, so your lead hook goes over it.',
        call: 'His jab hand comes back low! Left hook over it!', def: { high: 'slip right', philly: 'catch' }, mine: '3',
        seq: { high: 'C: 1 → slip right → 3-2', philly: 'C: 1 → catch → 2-3' },
        how: { high: 'Slip the jab and hook over the low hand as it comes back.', philly: 'Catch it and throw the hook straight back.', other: 'Every guard: hit the side his hand just left.' } },
    ],
  },
  marchetti: {
    tags: ['pressure'], range: 112, rhythm: 'pressure', rate: 32, mix: { jab: 0.22, body: 0.28 }, lead: 0.75, tempo: 1.15, feintMul: 0.6,
    attacks: { outside: ['1', '1-2'], mid: ['1-2-3', '2-3', '3b-3', '1-2-3b', '5-2'], inside: ['3b-3', '3-2-3', '4b-3', '6-3-2', '3-3', '2b-3', '5-6-3'] },
    favourites: ['3b-3', '6-3', '1-2-3b'],
    counters: { straight: ['3-2'], hook: ['3', '6-3'], body: ['3b-3'] },
    defence: { slip: 3, roll: 3, block: 2, shell: 1 },
    move: { pressure: 4, cut: 3, in: 2, still: 0.5 },
    tells: ['Bobs twice, then lunges in behind the jab.', 'Drops his level just before the body hook.'],
    habits: ['Walks you down to the ropes every round.', 'Digs the left hook to the body, then up to the head.', 'Almost never takes a step back.'],
    mistakes: [
      { id: 'head-centre', trigger: 'entry', name: 'Walks in with his head on the centre line', detail: 'Between his bobs he steps in with his head straight in front of you: a jab and a pivot catch him on the way in.',
        call: 'He is walking straight in! Jab him on the way, then turn!', mine: '1-2', exit: 'pivot left',
        seq: { high: '1-2 → pivot left', philly: '1-2 → pivot left' },
        how: { high: 'Jab as he steps in, right hand, then pivot off so he walks past you.', philly: 'Same: 1-2 and pivot.', other: 'Every guard: never let a pressure fighter walk in for free.' } },
      { id: 'elbow-hook', trigger: 'hook', name: 'Lifts his elbow and swings wide on the hook', detail: 'His lead elbow rises a beat before the hook and the punch goes wide: see the elbow, and the straight right gets there first.',
        call: 'He loads the hook! Straight right inside it!', def: { high: 'block', philly: 'block' }, mine: '2-3',
        seq: { high: 'C: 3 → block → 2-3', philly: 'C: 3 → block → 2' },
        how: { high: 'Rear glove glued to your head, then the straight right inside his wide hook.', philly: 'Block high and fire the straight right down the middle.', other: 'Every guard: straight beats wide.' } },
      { id: 'stops-after-body', trigger: 'body', name: 'Stays low after his body shots', detail: 'After his body work he stays low and in front of you for a moment without punching: the uppercut is there.',
        call: 'He stays low after the body shots! Uppercut!', def: { high: 'elbow', philly: 'elbow' }, mine: '6-3',
        seq: { high: 'C: 3b → elbow → 6-3', philly: 'C: 3b → elbow → 6-3' },
        how: { high: 'Elbow takes the body hook, then the rear uppercut and lead hook while his head is low.', philly: 'Same: elbow, uppercut, hook.', other: 'Every guard: a low head is an uppercut target.' } },
    ],
  },
  delane: {
    tags: ['counter'], range: 150, rhythm: 'philly', rate: 16, mix: { jab: 0.3, body: 0.14 }, lead: 0.3, tempo: 0.8, feintMul: 1, bursts: true,
    attacks: { outside: ['1b', '1', '2'], mid: ['2', '1b-2', '2-3', '3-2', '1-2-3', '2-3-2'], inside: ['3', '6-3', '2b-3'] },
    favourites: ['the lead right hand', 'the jab to the body', '2-3'],
    counters: { straight: ['2', '2-3'], hook: ['3'], body: ['3'] },
    defence: { shoulder: 4, pull: 3, catch: 2, block: 1, roll: 1 },
    move: { still: 3, out: 1, circleL: 1, circleR: 0.5, in: 1 },
    tells: ['Taps his lead glove on his stomach before the lead right.', 'Goes very still for a second before his bursts.'],
    habits: ['Rolls your right hand off his shoulder and fires his own straight back.', 'Lets you lead, then counters.', 'Slow tempo, then sudden three-punch bursts.'],
    mistakes: [
      { id: 'lean-back', trigger: 'pull', name: 'Leans back too far on his pull', detail: 'When you jab he leans back over his rear foot so far that his body is open: jab to the body, then the right hand as he comes forward.',
        call: 'He is leaning way back! Jab the body, right hand!', mine: '1b-2',
        seq: { high: '1 → 1b-2', philly: '1 → 1b-2' },
        how: { high: 'Jab to make him pull, then jab the body and right hand as he comes back.', philly: 'Same pattern from the shell.', other: 'Every guard: if the head goes back, the body stays.' } },
      { id: 'bites-feint', trigger: 'myFeint', name: 'Throws his counter at every feint', detail: 'He wants to counter so badly that a feint brings his right hand: let it miss and counter the counter.',
        call: 'He bites on feints! Feint, make him miss, counter!', def: { high: 'block', philly: 'shoulder roll' }, mine: '3-2',
        seq: { high: 'hand feint 1 → C: 2 → block → 3-2', philly: 'hand feint 1 → C: 2 → shoulder roll → 2' },
        how: { high: 'Feint the jab, block his right hand, hook and right hand straight back.', philly: 'Feint, roll his right off the shoulder, and fire your own right.', other: 'Every guard: feint to draw the counter, then counter it.' } },
      { id: 'dip-right', trigger: 'cross', name: 'Dips his shoulder before the lead right', detail: 'His lead right hand comes with a small dip of the right shoulder first: see the dip, block or roll it, and come back with the hook.',
        call: 'He dips before the right hand! Block it, hook back!', def: { high: 'block', philly: 'shoulder roll' }, mine: '3-2', tell: true,
        seq: { high: 'C: 2 → block → 3-2', philly: 'C: 2 → shoulder roll → 2' },
        how: { high: 'Lead glove takes the right hand, then hook and right hand.', philly: 'Shoulder roll and your own right hand over the top.', other: 'Every guard: read the dip, not the punch.' } },
      { id: 'ropes', trigger: 'ropes', name: 'Backs onto the ropes to counter', detail: 'He likes the ropes to counter from, but there he cannot pull straight back: feint, then go to the body and head.',
        call: 'He is on the ropes, he cannot pull back! Feint, then body and head!', mine: '1b-2-3',
        seq: { high: 'hand feint 1 → 1b-2-3', philly: 'hand feint 1 → 1b-2-3' },
        how: { high: 'Feint, jab to the body, right hand and hook while his back is on the ropes.', philly: 'Same, then pivot off the ropes yourself.', other: 'Every guard: on the ropes he has to block, so change levels.' } },
    ],
  },
  brereton: {
    tags: ['boxer-puncher'], range: 148, rhythm: 'standard', rate: 25, mix: { jab: 0.4, body: 0.15 }, lead: 0.55, tempo: 1, feintMul: 1.3, switchy: 1,
    attacks: { outside: ['1', '1-1', '1-2', '1b'], mid: ['1-2', '1-2-3', '1-1-2', '2-3-2', '1b-2', '1-2-3b', '1-6-3'], inside: ['3b-3', '6-3', '3-2', '2b-3-2'] },
    favourites: ['1-2', '1-2-3b', 'the right hand to the body, hook to the head'],
    counters: { straight: ['2-3'], hook: ['3-2'], body: ['3-2'] },
    defence: { block: 3, catch: 2, slip: 2, roll: 1, pull: 1, step: 1 },
    move: { in: 1.5, circleL: 1, circleR: 1, cut: 1.5, still: 1, out: 1 },
    tells: ['Plants his rear foot and pauses half a beat before the big right hand.', 'Touches you with the jab twice before he commits.'],
    habits: ['Jab, jab, then the right hand with full weight.', 'Follows the right hand with a hook to the body.', 'Takes the centre and makes you move.'],
    mistakes: [
      { id: 'load-right', trigger: 'cross', name: 'Loads up on the right hand', detail: 'Before his big right he dips and draws his right shoulder back: step back off it, then a jab and right hand beat him.',
        call: 'He is loading the right! Step back, then one two!', def: { high: 'step back', philly: 'shoulder roll' }, mine: '1-2', tell: true,
        seq: { high: 'C: 2 → step back → 1-2', philly: 'C: 2 → shoulder roll → 2' },
        how: { high: 'Step back out of the loaded right, then come straight back with the 1-2.', philly: 'Roll it off the shoulder and fire the right hand back.', other: 'Every guard: a loaded punch is a slow punch.' } },
      { id: 'square-after', trigger: 'after3', name: 'Squares up after his three-punch combinations', detail: 'After the 1-2-3 his feet end level and his chin is in the middle: the straight right lands.',
        call: 'He is square after the hook! Right hand down the middle!', mine: '2-3',
        seq: { high: 'C: 1-2-3 → catch, block, block → 2-3', philly: 'C: 1-2-3 → catch, shoulder roll, block → 2-3' },
        how: { high: 'Take the three on the guard, then the right hand down the middle and the hook.', philly: 'Catch, roll, block, then the same 2-3.', other: 'Every guard: square feet, open centre line.' } },
      { id: 'hook-lean', trigger: 'hook', name: 'Leans forward on his lead hook', detail: 'He throws the lead hook with his weight over his front foot, so his head comes down into the uppercut.',
        call: 'He leans on the hook! Roll under, uppercut!', def: { high: 'roll', philly: 'block' }, mine: '6-3',
        seq: { high: 'C: 3 → roll → 6-3', philly: 'C: 3 → block → 6-3' },
        how: { high: 'Roll under the hook and come up with the rear uppercut, then the hook.', philly: 'Block it high and drive the rear uppercut into his low head.', other: 'Every guard: a leaning head drops onto uppercuts.' } },
    ],
  },
};

// Every line the corner can shout during a spar (pre-rendered for the coach voices)
export const SPAR_SHOUTS = {
  handsUp: 'Hands up!', moveHead: 'Move your head!', ropes: "You're on the ropes, pivot out!", corner: "You're in the corner, pivot out!",
  hisRopes: "He's on the ropes, let your hands go!", centre: 'Take the centre back!', jab: 'Jab! Keep him honest!', body: 'Go to the body!',
  breathe: 'Breathe! Eyes open!', cutOff: "Cut him off, don't follow!", turn: 'Turn with him!', feints: "Don't bite on the feints!",
  answer: 'Answer him! Punch back!', stillAfter: "Don't stand in front of him after you punch!", good: 'Good! Again!', relax: 'Relax your shoulders.',
  clinch: 'Clinch! Hands free, step out and turn!', makeLead: 'Make him lead. Counter.', stayLong: 'Stay long, use the jab.', inside: 'Get inside and work.',
  dontBite: "He's drawing you. Don't bite!", switchSouth: "He's gone southpaw! Outside foot!", switchOrth: 'Back to orthodox!',
  doubleJab: 'Double jab, then go!', exhale: 'Exhale on your punches.', chin: 'Chin down!', feintGo: 'Feint, then go.', breakOut: 'Break! Step out and reset.',
};

// The punches you can let him throw in sparring (Any = his natural game).
export const SPAR_PUNCHES = [
  ['1', 'Jab'], ['2', 'Cross'], ['3', 'Lead hook'], ['4', 'Rear hook'], ['5', 'Lead uppercut'], ['6', 'Rear uppercut'],
  ['1b', 'Jab to the body'], ['2b', 'Cross to the body'], ['3b', 'Lead hook to the body'], ['4b', 'Rear hook to the body'], ['5b', 'Lead uppercut to the body'], ['6b', 'Rear uppercut to the body'],
];
