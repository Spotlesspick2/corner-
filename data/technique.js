// TECHNIQUE NOTES: the coaching detail for every punch, defence, move and feint.
// The full breakdown of any drill is built from its own script first, then these notes for each element it uses.
// Orthodox; the app mirrors words for southpaw.

export const PUNCH_TECH = {
  '1': { name: 'Jab', feet: 'Small push off the rear foot; the lead foot slides 5–10 cm if you need range.', hips: 'Almost none: a slight turn of the lead shoulder forward.', hands: 'Turn the fist over at the end, shoulder up to the chin, snap it back on the same line.', head: 'Just off the centre line, behind the lead shoulder.', breathing: 'Short sharp exhale.', mistake: 'Dropping the rear hand or pawing without turning the fist over.' },
  '2': { name: 'Cross', feet: 'Pivot on the ball of the rear foot, heel out; weight shifts toward the lead leg.', hips: 'Full turn of the rear hip forward: the power comes from the floor up.', hands: 'Straight down the middle, fist turns over, lead glove back to the cheek.', head: 'Moves just over the lead knee, never past it.', breathing: 'Exhale hard.', mistake: 'Leaning past the lead knee or dropping the lead hand as the 2 goes.' },
  '3': { name: 'Lead hook', feet: 'Pivot the lead foot, heel turning out.', hips: 'Turn the lead hip in; the arm is just a hook on the end of the hip turn.', hands: 'Elbow at shoulder height, forearm parallel to the floor, short range; rear glove stays on the cheek.', head: 'Stays inside your stance, slightly lower.', breathing: 'Exhale on impact.', mistake: 'Winding up or swinging wide so it loops.' },
  '4': { name: 'Rear hook', feet: 'Pivot on the rear foot like a cross.', hips: 'Rear hip drives through.', hands: 'Elbow up, short arc, lead glove home to the cheek.', head: 'Over the lead knee.', breathing: 'Exhale.', mistake: 'Throwing it from too far so it becomes a swing.' },
  '5': { name: 'Lead uppercut', feet: 'Sit slightly onto the lead leg, then drive up.', hips: 'Lead hip rises and turns.', hands: 'Palm toward you, short — no dropping the hand to wind up.', head: 'Off the centre line.', breathing: 'Exhale.', mistake: 'Dropping the hand to load it, which telegraphs it.' },
  '6': { name: 'Rear uppercut', feet: 'Rear foot pivots and drives up.', hips: 'Rear hip drives up and forward.', hands: 'Palm toward you, elbow close to the body, lead glove on the cheek.', head: 'Slightly forward and off the line.', breathing: 'Exhale.', mistake: 'Throwing it from range where it cannot land.' },
  body: { feet: 'Bend the knees to change level; feet stay planted.', hips: 'Turn the hips at the lower level.', hands: 'The other glove stays high.', head: 'Head goes down and off the line, never straight down the middle.', breathing: 'Exhale harder on body shots.', mistake: 'Bending at the waist or looking at the floor.' },
};

export const DEF_TECH = {
  'slip right': { name: 'Slip right', how: 'Turn the shoulders and bend slightly at the knees so the head moves a few centimetres right, outside his jab.', head: 'Just outside his glove — make him miss by inches.', feet: 'Weight shifts slightly onto the rear leg.', mistake: 'Leaning from the waist or slipping too far.' },
  'slip left': { name: 'Slip left', how: 'Turn the shoulders right so the head moves left, outside his right hand (inside his jab).', head: 'Over the lead knee.', feet: 'Weight onto the lead leg.', mistake: 'Moving the head before he commits.' },
  roll: { name: 'Roll', how: 'Bend the knees and move the head in a U under the punch, coming up on the other side.', head: 'Eyes on his chest the whole way.', feet: 'Feet planted; the legs do the work.', mistake: 'Ducking forward at the waist.' },
  'roll left': { name: 'Roll', how: 'U-shape under the hook, finishing on your left.', head: 'Eyes up.', feet: 'Knees bend.', mistake: 'Ducking forward.' },
  'roll right': { name: 'Roll', how: 'U-shape under the hook, finishing on your right.', head: 'Eyes up.', feet: 'Knees bend.', mistake: 'Ducking forward.' },
  'roll out left': { name: 'Roll out left', how: 'Roll under the punch and let the roll carry your feet: the lead foot steps out to the left as you come up, so you rise on his flank, not in front of him.', head: 'Comes up outside his right shoulder, eyes on him.', feet: 'Lead foot steps out left about a foot, the back foot follows; turn your toes back in to face him.', mistake: 'Rolling with the head only and coming up in the same spot.' },
  'roll out right': { name: 'Roll out right', how: 'Roll under the punch and step out to the right as you come up, onto the outside of his lead hand.', head: 'Comes up outside his lead shoulder, eyes on him.', feet: 'Back foot steps out right, the lead foot follows; turn back in to face him.', mistake: 'Standing up straight in front of him after the roll.' },
  pull: { name: 'Pull', how: 'Shift weight onto the back foot so the head moves back just out of range, then spring forward.', head: 'Over the back knee, chin down.', feet: 'Feet do not move.', mistake: 'Leaning back with the chin up.' },
  catch: { name: 'Catch', how: 'Rear palm absorbs the punch close to your face.', head: 'Stays still behind the glove.', feet: 'Planted.', mistake: 'Reaching out to meet the punch.' },
  parry: { name: 'Parry', how: 'Small tap across with the rear glove to send his punch off line.', head: 'Slight move off the line.', feet: 'Planted.', mistake: 'Parrying wide and opening your face.' },
  block: { name: 'Block', how: 'Glove glued to the head, elbow tight: the glove and forearm take the punch.', head: 'Chin down, eyes open.', feet: 'Planted, knees soft.', mistake: 'Lifting the elbow or reaching.' },
  'shoulder roll': { name: 'Shoulder roll', how: 'Turn the lead shoulder up into the punch with the chin behind it, weight onto the back foot.', head: 'Behind the lead shoulder, eyes on him.', feet: 'Weight rocks back, then forward for the counter.', mistake: 'Turning the eyes away or bending at the waist.' },
  elbow: { name: 'Elbow block', how: 'Drop the elbow onto the side being hit; the glove stays near the cheek.', head: 'Chin down.', feet: 'Sink slightly.', mistake: 'Dropping the whole arm.' },
  forearm: { name: 'Forearm block', how: 'Forearms close in front of the chin against uppercuts.', head: 'Chin down behind the forearms.', feet: 'Planted.', mistake: 'Leaning back.' },
  shell: { name: 'Shell', how: 'Gloves on the forehead, elbows together, knees bent: absorb and look for the exit.', head: 'Chin down, eyes open.', feet: 'Wide and low.', mistake: 'Closing the eyes or staying shelled too long.' },
  dip: { name: 'Dip', how: 'Bend the knees to drop under his punch.', head: 'Below his glove, off the line.', feet: 'Planted.', mistake: 'Bending at the waist.' },
  'lean right': { name: 'Lean', how: 'Lean slightly back and right behind the shoulder.', head: 'Just out of reach.', feet: 'Weight on the back foot.', mistake: 'Leaning too far to come back.' },
  'lean left': { name: 'Lean', how: 'Lean slightly left.', head: 'Just out of reach.', feet: 'Weight shifts.', mistake: 'Too far.' },
};

export const MOVE_TECH = {
  'step back': 'Rear foot moves first, lead foot follows the same distance. Stay in your stance.',
  'step in': 'Push off the rear foot, lead foot moves first, rear foot follows.',
  'pivot left': 'Turn left on the ball of the lead foot: the rear foot swings out round to the right, and you end up outside his lead foot, facing his side.',
  'pivot right': 'Turn right on the ball of the lead foot: the rear foot swings round behind you to the left. The check hook\'s turn, and the way out when your right side is trapped.',
  'pivot 90': 'A full 90° turn to the left on the lead foot: he ends up facing empty space.',
  'pivot 90 right': 'A full 90° turn to the right on the lead foot, carrying on the turn of your hook: the rear foot swings round behind you to the left.',
  'check pivot': 'The check hook\'s turn: plant the lead foot and turn right on its ball as the hook goes out, the rear foot swinging round behind you to the left. You leave his line to your left and he carries on past.',
  'l-step': 'Rear foot steps back, then the lead foot steps to the side: an L shape that takes you off his line.',
  'l-step right': 'The L-step to the right side.',
  'side-step left': 'Lead foot steps left first, rear foot follows. Never cross the feet.',
  'side-step right': 'Rear foot steps right first, lead foot follows.',
  'step off left': 'Step forward-left at 45° and turn to face him.',
  'step off right': 'Step forward-right at 45° and turn to face him.',
  'switch step': 'Small hop or step that changes your stance; finish balanced and ready to punch.',
  'bounce in': 'Rhythm bounce forward into range.',
  'bounce out': 'Rhythm bounce back out of range.',
  'step across left': 'Step across to cut off his escape and put him back in front of you.',
  'step across right': 'Step across to cut off his escape.',
  'step left': 'Small step left, then reset the stance.',
  'step right': 'Small step right, then reset the stance.',
  'step around': 'Step around his lead foot to take the angle.',
};

export const FEINT_TECH = {
  '1': 'A short, sharp jab feint: half the distance, full intent in the shoulder.',
  '2': 'Show the right hand with the shoulder and hip, then throw something else.',
  '3': 'Dip the lead shoulder as if the hook is coming.',
  '1b': 'Show a level change to the body.',
  '2b': 'Show the right hand to the body.',
  shoulder: 'Twitch the shoulder: he reacts to the shoulder before the hand.',
  hand: 'A small jab feint with the hand only.',
  foot: 'Stamp the lead foot as if stepping in.',
  level: 'Drop your level as if going to the body.',
  head: 'Move the head as if slipping, to make him commit.',
  draw: 'Show him an opening on purpose to draw the punch you want.',
  switch: 'Fake a stance switch.',
};
