// Original, non-contact decision exercises. Alternatives carry their own feedback.
// The first answer is preferred for this particular situation. Shuffle in the UI.
export const SCENARIOS = [
  {
    id: 'range', topic: 'Range', focus: 'jab',
    prompt: 'Your jab falls short twice. Each time your head ends up ahead of your front knee. What should you fix first?',
    answers: [
      ['Reset your balance and check the distance.', 'You can recover behind your guard. If your target is out of range, reaching farther makes the return slower.'],
      ['Lean farther from the waist.', 'That adds reach at the expense of balance and makes it harder to defend on the return.'],
      ['Throw a longer combination from the same spot.', 'More punches will not fix a starting distance that is too long.'],
    ],
  },
  {
    id: 'return', topic: 'Guard recovery', focus: 'straight',
    prompt: 'The jab reaches its mark, but your lead hand drops as your cross starts. Which change closes the gap?',
    answers: [
      ['Bring the jab straight back to guard as the rear hand goes.', 'One glove is coming home as the other leaves. Practise slowly until the timing feels natural.'],
      ['Leave the jab extended through the cross.', 'An extended lead can measure range, but here it leaves both hands away from your cheeks.'],
      ['Turn harder through the cross.', 'More rotation does not bring your lead glove back to cover the opening.'],
    ],
  },
  {
    id: 'second', topic: 'Reading a pattern', focus: 'catch',
    prompt: 'In two exchanges the opponent jabbed twice. You just caught the first jab. What is the most useful next read?',
    answers: [
      ['Keep the rear glove close and watch for the second jab.', 'The pattern is a clue. Staying compact leaves you ready for a repeat or a change.'],
      ['Assume the exchange is over.', 'The earlier double jab is a reason to keep reading the lead shoulder.'],
      ['Reach out to grab the next jab.', 'Reaching for a punch that may never come opens the guard to a feint.'],
    ],
  },
  {
    id: 'line', topic: 'Ring position', focus: 'iq',
    prompt: 'A pressure boxer keeps following you in a straight line. Your back is nearing the ropes. What matters most?',
    answers: [
      ['Find a clear side exit while you still have space.', 'Looking for open space early gives you choices before the ropes limit your movement.'],
      ['Keep giving ground on the same line.', 'The ropes limit that route. Giving up the last space can trap you.'],
      ['Cross your feet to turn faster.', 'Crossing narrows your base just when you need balance to change direction.'],
    ],
  },
  {
    id: 'feint', topic: 'Feints', focus: 'catch',
    prompt: 'The opponent twitches a shoulder and waits. Your glove keeps sweeping far out in response. What are they learning?',
    answers: [
      ['A small cue can draw your hand away from guard.', 'A feint tests reactions. Keep the response small and watch whether the distance actually closes.'],
      ['The next punch must be a jab.', 'A shoulder cue can start several actions. You have evidence of your reaction, not their next choice.'],
      ['Your timing is always too slow.', 'You reacted before a punch arrived. The size of the reaction matters here.'],
    ],
  },
  {
    id: 'change', topic: 'Rhythm', focus: 'jab',
    prompt: 'You always jab on the same beat. A partner has begun catching it before you fully extend. Which adjustment tests that read?',
    answers: [
      ['Vary the pause before the jab while keeping the same shape.', 'Changing one timing variable helps you see whether the catch was based on rhythm.'],
      ['Pull the glove back first to add speed.', 'A wind-up gives an extra visual cue before the jab starts.'],
      ['Follow the same rhythm but tighten both shoulders.', 'Tension can slow the return and leaves the original timing cue intact.'],
    ],
  },
  {
    id: 'opposite', topic: 'Opposite stances', focus: 'iq',
    prompt: 'An orthodox boxer faces a southpaw. Their lead gloves keep meeting. What should the boxer notice before committing?',
    answers: [
      ['The lead foot positions and both rear-hand lines.', 'Opposite stances change the angles. An outside foot position can help, but distance and guard still matter.'],
      ['Only which lead foot is outside.', 'Foot position alone cannot tell you whether either rear hand is in range.'],
      ['Only the lead gloves touching.', 'Focusing on glove contact makes it easier to miss a change in angle or range.'],
    ],
  },
  {
    id: 'pressure', topic: 'Adapting to style', focus: 'iq',
    prompt: 'A mobile opponent keeps escaping to the same side while you follow. What is the best clue for the next exchange?',
    answers: [
      ['Notice the preferred exit and protect your balance as you cover that space.', 'Ring control uses likely routes. Stay ready to adapt if the opponent changes direction.'],
      ['Chase their current position faster.', 'Following the same line still leaves the preferred exit open.'],
      ['Assume the opponent will always turn that way.', 'Patterns can change. Committing before the movement can leave the other side open.'],
    ],
  },
  {
    id: 'bait', topic: 'Counter timing', focus: 'straight',
    prompt: 'A partner repeatedly shows a gap, then counters as soon as you commit. How could you check whether it is a trap?',
    answers: [
      ['Show a small feint from balance and watch their reaction.', 'A low-commitment test reveals whether the opening is linked to a prepared response.'],
      ['Commit to a longer sequence immediately.', 'A longer commitment gives you fewer chances to adapt to the counter.'],
      ['Ignore every opening for the rest of the round.', 'That avoids the decision without learning what triggers the response.'],
    ],
  },
  {
    id: 'shell', topic: 'Advanced defence', focus: 'catch',
    prompt: 'A beginner wants to copy a shoulder roll but regularly loses sight of the partner and turns away. What should come first?',
    answers: [
      ['Build balance, vision and a dependable basic guard with a coach.', 'The roll depends on reading the line and recovering position. A compact guard gives a clearer starting point.'],
      ['Lower the lead hand before learning the timing.', 'Copying the shape without timing can expose the lead side.'],
      ['Turn the shoulders farther away.', 'Turning away loses visual information and delays recovery.'],
    ],
  },
];
