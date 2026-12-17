// A short guided route through existing Level 1 demonstrations. Checks test
// understanding only. Direction names describe the boxer's own stance.
export function foundations(southpaw) {
  const lead = southpaw ? 'right' : 'left', rear = southpaw ? 'left' : 'right';
  return [
    {
      id: 'guard', lesson: 'tq-g-high', title: 'Build a high guard',
      cue: `Put your ${lead} foot forward and your ${rear} foot back, with some width between them. Keep your knees soft. Bring both gloves to your cheeks, elbows close to your ribs and chin slightly down.`,
      check: 'Your gloves hide the other boxer’s shoulders. What changes?',
      options: ['Open a line of sight while keeping the cheeks covered', 'Lift the chin to see over the gloves'],
      answer: 0,
      why: 'You need to see the next movement. Adjust the gloves a little and keep the chin tucked. In the demo, watch how the boxer returns to this position after each punch.',
    },
    {
      id: 'step', lesson: 'tq-in-out', title: 'Move without losing balance',
      cue: `To move forward, take a small step with your ${lead} foot. Let the ${rear} foot follow just far enough to restore your stance. Keep your hands up throughout.`,
      check: 'Which foot moves first when you step straight back?',
      options: [`The lead foot (${lead})`, `The rear foot (${rear})`],
      answer: 1,
      why: 'The foot nearest the direction of travel goes first. If the feet meet or cross, shorten the step and reset before punching.',
    },
    {
      id: 'jab', lesson: 'tq-1', focus: 'jab', title: 'Jab and recover',
      cue: `Send your ${lead} glove straight out with a small turn of the lead shoulder. Keep your ${rear} glove by your cheek. Exhale gently, keep your elbow soft and bring the jab straight home.`,
      check: 'You have to lean forward to reach. What should you do in this drill?',
      options: ['Stretch the elbow to gain distance', 'Shorten the reach and reset the stance'],
      answer: 1,
      why: 'Reaching can pull you off balance and delay the return. In shadow practice, imagine the target a little closer and finish ready to defend.',
    },
    {
      id: 'pair', lesson: 'co-12', focus: 'straight', title: 'Connect the one-two',
      cue: `As the ${lead} jab comes home, turn the rear hip and shoulder together. Let the rear heel turn freely. Send the ${rear} straight down the line, then return to guard.`,
      check: 'Where should the jab hand be as the rear straight reaches its target?',
      options: ['Back by the cheek', 'Still out in front for balance'],
      answer: 0,
      why: 'Recovering the lead hand covers the opening as you turn. If you tip forward or the knee twists, stop and reset. Separate the two punches while learning.',
    },
    {
      id: 'catch', lesson: 'tq-catch-1h', focus: 'catch', title: 'Catch a jab',
      cue: `Imagine a jab coming straight at your guard. Receive it with a small movement of your ${rear} glove in front of your cheek. Keep the elbow close and your eyes forward.`,
      check: 'The other boxer feints and stays out of range. What is the balanced response?',
      options: ['Reach forward to find the glove', 'Keep the guard and watch for the next action'],
      answer: 1,
      why: 'Reaching gives up your cover. Let a real jab come to you. After the catch, recover your guard before choosing a reply or a step out.',
    },
  ];
}
