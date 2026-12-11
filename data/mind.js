// MIND & CALM · for freezing and closing the eyes under fire. Editable content: the guided routines, the cue
// words, the between-round instructions and the journal's choices. The engine (js/ui/mind.js) only plays them.
//
// Why these pieces: slow breathing with a long exhale lowers arousal before a bout; a rehearsed picture of the
// first exchanges and one cue word give the mind something to do instead of freezing; one breath and two
// instructions is how a good corner uses a minute. Kept short, so it gets done every time.

// Pre-sparring routine, about 3 minutes. Step kinds:
//   say:  one line, then quiet for the rest of t seconds
//   box:  box breathing, `cycles` x (in, hold, out, hold), `sec` seconds each side
//   see:  a guided picture, its lines spread evenly over t seconds
//   word: the cue word for today, chosen before you start
export const PRE_SPAR = {
  id: 'pre', title: 'Pre-sparring routine', mins: 3,
  blurb: 'Box breathing, shoulders down, the first exchanges pictured calmly, one cue word. Do it in the changing room or ringside.',
  steps: [
    { kind: 'say', t: 9, text: 'Three minutes. Stand tall, hands loose by your sides. Breathe through your nose.' },
    { kind: 'box', cycles: 5, sec: 4 },
    { kind: 'say', t: 14, text: 'Drop your shoulders. Let your jaw go loose. Soft hands, soft knees.' },
    { kind: 'see', t: 52, lines: [
      'Picture the first round. He comes forward and jabs. You see it early, eyes on his chest.',
      'You slip outside it, and your two comes straight back down the middle.',
      'He throws the hook. You roll under it, eyes open the whole way, and come up with your own.',
      'He gets close. You stay calm, frame him off, turn him, and you are gone.',
    ] },
    { kind: 'word', t: 14 },
    { kind: 'say', t: 9, text: 'Gloves up. Chin down. Eyes open. You are ready.' },
  ],
};

export const BOX_CALLS = { in: 'Breathe in.', hold: 'Hold.', out: 'Breathe out.', hold2: 'Hold.' };

// one word to bring back when it gets hot
export const CUE_WORDS = ['Calm', 'Eyes', 'Loose', 'See it', 'Breathe', 'Sharp', 'Smooth', 'Patient'];
export const wordLine = (w) => `Your word today: ${w}. Say it once in your head. When it gets hot, bring it back.`;

// Between rounds: a one-minute reset, built the way a good corner uses the minute
export const RESET = {
  id: 'reset', title: 'Between-round reset', secs: 60,
  blurb: 'One long slow breath, then two instructions, nothing more. Start it the moment the bell goes.',
  open: 'Sit down. One long slow breath.',
  breathIn: 'In through the nose.',
  breathOut: 'And all the way out.',
  two: 'Two things.',
  settle: 'Long breath out. Shoulders down.',
  ten: 'Ten seconds. Get ready.',
  go: 'Hands up. Eyes open.',
};
// the instructions to pick from (short, positive, something to DO)
export const RESET_TIPS = [
  'Eyes on his chest. Keep them open.',
  'Jab first, then move.',
  'Hands back to your face after every punch.',
  'Breathe out on every punch.',
  'Slip and come back with the two.',
  'Turn him. Do not back up in a straight line.',
  'Feet under you. Do not reach.',
  'Double the jab, then go to the body.',
  'Stay loose, drop your shoulders.',
  'Get off first, then get out.',
];

// journal choices
export const EYES = [['never', 'Never'], ['sometimes', 'Sometimes'], ['often', 'Often']];
