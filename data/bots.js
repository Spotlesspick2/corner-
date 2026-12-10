// SPARRING BOTS: six ORIGINAL fictional amateur fighters. None is based on, named after or drawn
// like a real boxer. Styles are only "inspired by" schools of boxing.
// Phase 1–3: profiles and looks (used for previews). Phase 4 adds the fight brain, tiers and scouting reports.

export const BOTS = {
  ferrer: {
    id: 'ferrer', name: 'Leandro Ferrer', nickname: 'El Metrónomo', from: 'Cuban-school amateur programme',
    height: 180, reach: 186, stance: 'orthodox', guard: 'cuban',
    style: 'Counter-puncher: rhythm, hands low, lots of feints, pot-shots, pull counters, lateral exits.',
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
};

export const BOT_ORDER = ['ferrer', 'hlynenko', 'lindqvist', 'carrow', 'marchetti', 'delane'];
