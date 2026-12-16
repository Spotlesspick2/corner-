// The CORNER coaching team. All five are ORIGINAL characters: their styles are inspired by
// well-known schools of boxing, but none is based on, named after or drawn like a real person.

export const COACHES = {
  eli: {
    id: 'eli', name: 'Coach Eli', nickname: 'Velvet', role: 'Head coach · American Philly shell',
    school: 'philly',
    bio: 'Learned the game in back-street gyms where the shoulder roll is taught before the jab. Calm, sharp and rhythmic. Eli coaches ring IQ: make him miss by an inch, make him pay with a counter. Lead coach of CORNER.',
    personality: 'Calm, rhythmic, sharp. Talks low and in time with the pads.',
    // old-school Philly pad man: low, gritty, calls in time with the pads
    voice: { pitch: 0.82, rate: 1.06, lang: 'en-US', punchy: true },
    patter: ['Good!', "That's it, that's it!", 'There it go!', 'Pop it!', 'Hands back home.', 'Sit down on it!', 'Turn it over!', 'Again!', 'Chin down.', 'Snap it back!', 'Easy, easy.', "Now we're cooking!", 'Touch and go.', 'Relax them shoulders.', 'Ooh, I like that.', 'Stay in the pocket.', 'Roll it, fire it!', 'Smooth, champ.', "Don't load up, just let it go.", "Hit and don't get hit.", 'Yeah, yeah!', 'Make him miss, make him pay.', 'Beautiful.', 'Breathe, breathe.'],
    style: { skin: '#8d5a3b', hair: '#161616', hairStyle: 'buzz', beard: true, top: '#161618', trim: '#c9a45c', shorts: '#141416', sleeves: true, longPants: true, trainers: true, shoes: '#18181a', mitts: true, mittColor: '#161618', build: 1.02 },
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
    style: { skin: '#d9b08c', hair: '#141414', hairStyle: 'buzz', top: '#1f3a68', trim: '#48b6e8', shorts: '#13213d', sleeves: true, trainers: true, shoes: '#f2f2f2', mitts: true, mittColor: '#0f1b33', build: 1.05 },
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
    style: { skin: '#b07a52', hair: '#1d140e', hairStyle: 'curly', top: '#c8102e', trim: '#f4f1ea', shorts: '#0d2d6c', sleeves: true, longPants: true, trackStripe: true, trainers: true, shoes: '#ffffff', mitts: true, mittColor: '#7a0b12', build: 0.96 },
    colors: ['#c8102e', '#0d2d6c'],
    catchphrases: ['Rhythm first, punch second.', "Hit and don't get hit.", 'Feint, feint… now!', 'Never stay in front.', 'Your feet are your defence.'],
  },
  mack: {
    id: 'mack', name: 'Coach Mack', nickname: 'Bulldog', role: 'Pressure, inside fighting & peek-a-boo',
    school: 'peekaboo',
    bio: 'An old-school pressure coach. Head off the centre line, gloves on the cheeks, slip in and dig to the body. Mack teaches you to be comfortable where most boxers panic: inside and on the ropes.',
    personality: 'Gruff, loud, encouraging. Lives inside the pocket.',
    voice: { pitch: 0.7, rate: 1.04, lang: 'en-US', punchy: true },
    patter: ['Dig!', "Let's go!", 'Head off the line!', 'Stay in there!', 'Rip it!', 'Again!', 'Gloves on the cheeks!', 'Stay small!', "That's what I'm talking about!", 'Work, work, work!', "Don't stand there!", 'Get off first!', 'Bang the body!', 'Turn your hip over!', 'Get in and get out!', 'You good, keep going!'],
    style: { skin: '#f0c8a0', hair: '#5a4632', hairStyle: 'bald', beard: true, top: '#1e5b3a', trim: '#111111', shorts: '#111111', sleeves: true, trainers: true, shoes: '#d8d8d8', mitts: true, mittColor: '#111111', build: 1.12 },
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
    style: { skin: '#e2bb94', hair: '#8a8a8a', hairStyle: 'short', top: '#b3001b', trim: '#ffffff', shorts: '#b3001b', longPants: true, sleeves: true, trackStripe: true, trainers: true, shoes: '#f5f5f5', build: 1.0 },
    colors: ['#b3001b', '#ffffff'],
    catchphrases: ['Again. Faster.', 'Quality, not quantity.', 'Full rest. Next rep is your fastest.', 'Stop. Speed dropped. Set over.', 'The nervous system only learns perfect reps.'],
  },
};

// The demo boxer (you) and the plain conditioning demonstrator.
export const ME_STYLE = { skin: '#c99a74', hair: '#3a2a1a', hairStyle: 'short', top: '#2f3542', trim: '#9aa3b5', shorts: '#111318', shoes: '#ffffff', gloves: '#c41e2a' };
// Your own boxer (Settings › My boxer): any colour for the kit, skin and hair; the coaches and bots never change.
export const KIT_PARTS = [['top', 'Vest'], ['trim', 'Trim and stripes'], ['shorts', 'Shorts'], ['shoes', 'Boots'], ['skin', 'Skin'], ['hair', 'Hair']];
const HEX = /^#[0-9a-f]{6}$/i;
// the face and build come from this, so a new vest colour never gives you a new face
const ME_SEED = JSON.stringify([ME_STYLE.skin, ME_STYLE.hair, ME_STYLE.hairStyle, ME_STYLE.top, ME_STYLE.build, '']);
export function myStyle(s = {}) {
  const kit = s.kit || {}, out = { ...ME_STYLE, seed: ME_SEED };
  for (const [k] of KIT_PARTS) if (HEX.test(kit[k] || '')) out[k] = kit[k].toLowerCase();
  out.gloves = HEX.test(s.gloveColor || '') ? s.gloveColor : ME_STYLE.gloves;
  out.gloveModel = s.gloveModel || 'pro';
  return out;
}
export const NAME_MAX = 16;
export const cleanName = (v) => String(v || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
// your name on the scorecards, or "You"
export const myName = (s = {}) => cleanName(s.profile && s.profile.name) || 'You';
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
