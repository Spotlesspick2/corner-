// Constant coach cues: short reminders spoken every 15–40 s, matched to the drill, school,
// guard, ring position and moment. Edit freely: the cue engine reads these pools.

export const CUES = {
  general: [
    'Hands back to your face after every punch.',
    'Chin down.',
    'Elbows tucked.',
    'Breathe out on every punch.',
    'Eyes open, watch his chest.',
    'Stay loose, drop your shoulders.',
    'Knees soft.',
    "Don't cross your feet.",
    'Turn the hip on the cross.',
    'Exit after the combo.',
    'Clean beats busy.',
    'Snap it back faster than you threw it.',
    'Weight centred. Ready to go either way.',
  ],
  high: [
    'Gloves on your cheekbones, not over your eyes.',
    'Elbows in, cover the body.',
    'Block and fire straight back.',
    'Catch the jab with the rear glove, keep it close.',
    'Glove glued to the head when the hook comes.',
  ],
  philly: [
    'Lead shoulder high, chin behind it.',
    'Rear hand on your cheek to catch the jab.',
    'Roll AND fire back.',
    'Stay relaxed, make him miss by inches.',
    'Weight on the back foot, ready to pull.',
    "Lead arm across the belly. Don't let it drift.",
  ],
  peekaboo: [
    'Head off the centre line.',
    'Gloves high on the cheeks.',
    'Slip, then get inside.',
    'Dig to the body, then come upstairs.',
  ],
  long: [
    'Lead hand out, measure him.',
    'Paw and frame, take his view away.',
    'Rear hand on the chin.',
  ],
  cuban: [
    'Keep the rhythm.',
    'Feint before you punch.',
    'Hit and move, never stay in front.',
    'Bounce, small and light.',
    'Change the tempo on him.',
  ],
  soviet: [
    'Straight punches, in bunches.',
    'Block and answer.',
    "Cut him off, don't follow him.",
    'Double the jab, own the range.',
    'Score and get out.',
  ],
  calm: [
    'Breathe.',
    "Relax, you've seen this.",
    'Make him miss, make him pay.',
    'Eyes on his chest. Keep them open.',
    'Long breath out. Shoulders down.',
  ],
  conditioning: [
    'Fast feet, quiet landing.',
    'Every rep at top speed or we stop.',
    'Brace your core.',
    "Hands up when you're tired, that's when you get caught.",
    'Breathe through the nose when you can.',
  ],
  ropes: [
    "You're on the ropes, pivot out!",
    "Don't stay on the ropes. Angle off.",
    'Shell up, then turn him.',
  ],
  center: [
    'Take the centre. Make him move.',
    'Step across, cut the ring.',
  ],
  defence: [
    'Small movements. Make him miss by inches.',
    'Eyes open through the punch.',
    'Defend, then answer. Always answer.',
  ],
  footwork: [
    'Small steps. Never cross your feet.',
    'Push off the back foot.',
    'Land on the balls of your feet.',
    'Two steps, then come back.',
  ],
  bag: [
    'Turn the punches over on the bag.',
    'Move after every combo, don\'t lean on the bag.',
    'Punch through, not at.',
  ],
  encourage: [
    'Good. Stay sharp.',
    'Lovely. Keep that.',
    "That's it. Again.",
    'Sharp hands. Keep working.',
  ],
};

// camera tracking, hands-free (the phone is across the room, its screen on the TV)
export const CAM_TALK = {
  walk: 'Walk to your spot and show me your guard.',
  got: 'Got you.',
  time: 'Time. Gloves up over your head again when you are ready.',
  back: 'Back to work.',
};

// Camera tracking: after a combination the coach calls the one thing to fix, like a real pad man.
export const FIX_CALLS = {
  missed: 'Throw what I call. Every number.',
  hand: 'Other hand. Odd numbers lead, even numbers rear.',
  kind: 'Listen to the number. Three is a hook, five is an uppercut.',
  short: 'Reach. Turn the hip and the back foot.',
  wide: 'Tighter hook. Elbow bent, turn the body.',
  back: 'Bring it straight back to your face.',
  late: 'Punch on the call, not after it.',
  guard: 'Hands up between punches.',
  chin: 'Chin down.',
  hit: 'Move your head, or cover up.',
};
// what matters most when a combination had more than one fault
export const FIX_ORDER = ['missed', 'hand', 'hit', 'guard', 'kind', 'short', 'wide', 'back', 'chin', 'late'];
// the fault in one tracked punch (r from MoveAnalyser.takePunch), or null when it was clean
export function punchFault(r) {
  if (!r || !r.thrown) return 'missed';
  if (!r.handOk) return 'hand';
  if (!r.kindOk) return 'kind';
  const p = r.p || {};
  if (p.kind === 'straight' && p.ext < 0.8) return 'short';
  if (p.kind === 'hook' && p.elbow > 125) return 'wide';
  if (p.back > 0.55) return 'back';
  if (r.dt > 0.3) return 'late';
  return null;
}

// Shadow & Bag rounds with camera tracking: your output this round against the last one.
export const OUTPUT_CALLS = {
  first: 'Good round. Now match that output.',
  up: 'More punches than last round. Good.',
  same: 'Same output as last round. Hold it there.',
  down: 'Your output dropped. Keep your hands busy.',
};
// how this round's punch count compares with the last one (a 10 per cent band counts as the same)
export function outputTrend(prev, now) {
  if (prev == null) return 'first';
  if (now > prev * 1.1) return 'up';
  if (now < prev * 0.9) return 'down';
  return 'same';
}

export const TIME_CALLS = {
  half: 'Halfway. Keep the shape.',
  thirty: '30 seconds, finish strong!',
  ten: 'Ten seconds! Let your hands go!',
  last: 'Last round. Everything you\'ve got, with good shape.',
};

export const CORNER_SHOUTS = {
  handsUp: 'Hands up!',
  moveHead: 'Move your head!',
  ropes: "You're on the ropes, pivot out!",
  hisRopes: "He's on the ropes, let your hands go!",
  corner: "You're in the corner, get out now! Roll and turn!",
  centre: 'Take the centre back!',
  jab: 'Jab! Keep him honest!',
  body: 'Go to the body!',
  breathe: 'Breathe! Eyes open!',
  cutOff: "Cut him off, don't follow!",
};
