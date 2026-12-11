// The CORNER coaching team. All five are ORIGINAL characters: their styles are inspired by
// well-known schools of boxing, but none is based on, named after or drawn like a real person.

export const COACHES = {
  eli: {
    id: 'eli', name: 'Coach Eli', nickname: 'Velvet', role: 'Head coach · American Philly shell',
    school: 'philly',
    bio: 'Learned the game in back-street gyms where the shoulder roll is taught before the jab. Calm, sharp and rhythmic. Eli coaches ring IQ: make him miss by an inch, make him pay with a counter. Lead coach of CORNER.',
    personality: 'Calm, rhythmic, sharp. Talks low and in time with the pads.',
    // old-school American pad-man: low, quick, calls in time with the pads
    voice: { pitch: 0.82, rate: 1.06, lang: 'en-US', punchy: true },
    patter: ['Good!', 'There it is!', "That's it, that's it.", 'Pop it!', 'Hands back home.', 'Sharp!', 'Ooh, nice.', 'Sit down on it.', 'Turn it over!', 'Again!', 'Chin down.', 'Snap it back.', 'Easy now.', 'Beautiful.', 'Roll with it.', 'Yeah, yeah!', 'Smooth.', "Now we're working.", 'Touch and go.', 'Relax them shoulders.'],
    style: { skin: '#8d5a3b', hair: '#161616', hairStyle: 'buzz', beard: true, top: '#161618', trim: '#c9a45c', shorts: '#141416', shoes: '#18181a', mitts: true, mittColor: '#161618', build: 1.02 },
    colors: ['#6b1d2a', '#d4a84b'],
    catchphrases: ['Easy… easy… now.', 'Make him miss, make him pay.', 'Roll it, fire it.', 'Ring IQ beats muscle.', 'Smooth is fast.', "Don't chase him. Collect him."],
  },
  askar: {
    id: 'askar', name: 'Coach Askar', nickname: 'The Wall', role: 'High guard & Olympic amateur specialist',
    school: 'soviet',
    bio: 'Came up through a Central-Asian amateur system famous for discipline: high guard, straight punches in bunches, ring cutting and thousands of perfect reps. Few words, all of them precise.',
    personality: 'Disciplined, exact, economical. Counts everything.',
    voice: { pitch: 0.8, rate: 0.95, lang: 'en-GB' },
    patter: ['Good.', 'Again.', 'Correct.', 'Guard.', 'Clean.', 'Yes.', 'Hands back.', 'Straight.'],
    style: { skin: '#d9b08c', hair: '#141414', hairStyle: 'buzz', top: '#1f3a68', trim: '#48b6e8', shorts: '#13213d', shoes: '#f2f2f2', mitts: true, mittColor: '#0f1b33', build: 1.05 },
    colors: ['#1f3a68', '#48b6e8'],
    catchphrases: ['Block. Answer.', 'Straight punches, in bunches.', "Cut him off. Don't follow him.", 'Judges count clean punches. Give them numbers.', 'Guard is a habit, not a decision.'],
  },
  ramon: {
    id: 'ramon', name: 'Coach Ramón', nickname: 'Ritmo', role: 'Cuban-school specialist',
    school: 'cuban',
    bio: 'Raised on the Cuban method: rhythm first, feints everywhere, fast hands and angles. Hit and don\'t get hit. Ramón makes the pads feel like music and hates standing still.',
    personality: 'Playful, musical, demanding about rhythm and feet.',
    voice: { pitch: 1.08, rate: 1.1, lang: 'en-US', punchy: true },
    patter: ['Eso!', 'Rhythm!', 'Good, good!', 'Move, move!', 'Feet!', 'Beautiful!', 'Again, quick!', 'Vamos!', 'Angle out!'],
    style: { skin: '#b07a52', hair: '#1d140e', hairStyle: 'curly', top: '#c8102e', trim: '#f4f1ea', shorts: '#0d2d6c', shoes: '#ffffff', mitts: true, mittColor: '#7a0b12', build: 0.96 },
    colors: ['#c8102e', '#0d2d6c'],
    catchphrases: ['Rhythm first, punch second.', "Hit and don't get hit.", 'Feint, feint… now!', 'Never stay in front.', 'Your feet are your defence.'],
  },
  mack: {
    id: 'mack', name: 'Coach Mack', nickname: 'Bulldog', role: 'Pressure, inside fighting & peek-a-boo',
    school: 'peekaboo',
    bio: 'An old-school pressure coach. Head off the centre line, gloves on the cheeks, slip in and dig to the body. Mack teaches you to be comfortable where most boxers panic: inside and on the ropes.',
    personality: 'Gruff, loud, encouraging. Lives inside the pocket.',
    voice: { pitch: 0.7, rate: 1.04, lang: 'en-US', punchy: true },
    patter: ['Dig!', 'Good!', 'Head off the line!', 'Stay in there!', 'Rip it!', 'Again!', 'Gloves on the cheeks!', 'Stay small!'],
    style: { skin: '#f0c8a0', hair: '#5a4632', hairStyle: 'bald', beard: true, top: '#1e5b3a', trim: '#111111', shorts: '#111111', shoes: '#d8d8d8', mitts: true, mittColor: '#111111', build: 1.12 },
    colors: ['#1e5b3a', '#111111'],
    catchphrases: ['Head off the line!', 'Dig to the body, the head will come.', 'Small target, big intentions.', 'Slip, slip, make him pay rent inside.'],
  },
  ilyas: {
    id: 'ilyas', name: 'Coach Ilyas', nickname: 'Stopwatch', role: 'Soviet-school conditioning',
    school: 'soviet',
    bio: 'A conditioning coach from the Central-Asian amateur tradition: general fitness first, then boxing fitness. Obsessed with speed, reactions and coordination. He stops a set the moment quality drops and makes you rest fully between speed reps.',
    personality: 'Strict, precise, never raises his voice. Quality over quantity.',
    voice: { pitch: 0.84, rate: 0.92, lang: 'en-GB' },
    patter: ['Good.', 'Again.', 'Quality.', 'Faster.', 'Breathe.', 'Yes.'],
    style: { skin: '#e2bb94', hair: '#8a8a8a', hairStyle: 'short', top: '#b3001b', trim: '#ffffff', shorts: '#b3001b', longPants: true, sleeves: true, shoes: '#f5f5f5', build: 1.0 },
    colors: ['#b3001b', '#ffffff'],
    catchphrases: ['Again. Faster.', 'Quality, not quantity.', 'Full rest. Next rep is your fastest.', 'Stop. Speed dropped. Set over.', 'The nervous system only learns perfect reps.'],
  },
};

// The demo boxer (you) and the plain conditioning demonstrator.
export const ME_STYLE = { skin: '#c99a74', hair: '#3a2a1a', hairStyle: 'short', top: '#2f3542', trim: '#9aa3b5', shorts: '#111318', shoes: '#ffffff', gloves: '#c41e2a' };
export const ATHLETE_STYLE = { skin: '#c9a27e', hair: '#c9a27e', hairStyle: 'bald', faceless: true, top: '#e8e8e8', trim: '#b3001b', shorts: '#222', shoes: '#fff', build: 0.98 };

// Which coach leads each module by default (can be swapped in Settings).
export const MODULE_COACH = {
  today: 'eli', programmes: 'eli', schools: 'eli', guards: 'eli', library: 'eli', counters: 'eli',
  defence: 'askar', footwork: 'ramon', rounds: 'eli', sparring: 'eli', conditioning: 'ilyas', mind: 'eli', timer: 'eli',
};

export const SCHOOL_COACH = { philly: 'eli', highguard: 'askar', counterjab: 'eli', cuban: 'ramon', soviet: 'askar', peekaboo: 'mack', course: 'eli' };

// DEFENCE LAB sparring partner: an ORIGINAL character (not a coach, no mitts): gloves, headguard, sparring kit.
export const PARTNER = {
  id: 'partner', name: 'Sparring partner',
  style: { skin: '#a8754f', hair: '#1a1410', hairStyle: 'buzz', headgear: '#1c1c1f', top: '#2a2d33', trim: '#b3121f', shorts: '#16181c', shoes: '#1a1a1c', gloves: '#b3121f', gloveModel: 'pillow', build: 1.0 },
};
