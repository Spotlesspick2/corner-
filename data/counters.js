// COUNTERS TABLE: what a real coach teaches you to do against each punch, guard by guard.
// Orthodox vs orthodox, from my point of view (southpaw mirrors at render time).
// Each entry: [defence, [my counters, best first], note]. The first row is the textbook answer.
// Body punches are written 1b..4b.

export const GUARD_DEFENCES = {
  high: ['block', 'catch', 'parry', 'elbow', 'forearm', 'slip left', 'slip right', 'roll', 'roll left', 'roll right', 'pull', 'dip', 'shell', 'step back', 'pivot left', 'pivot right', 'l-step', 'side-step left', 'side-step right', 'roll out left', 'roll out right'],
  philly: ['shoulder roll', 'catch', 'pull', 'elbow', 'forearm', 'block', 'parry', 'roll', 'roll left', 'roll right', 'slip left', 'slip right', 'dip', 'lean right', 'shell', 'step back', 'pivot left', 'pivot right', 'l-step', 'roll out left', 'roll out right'],
  peekaboo: ['slip left', 'slip right', 'roll', 'roll left', 'roll right', 'block', 'catch', 'parry', 'elbow', 'forearm', 'dip', 'shell', 'pivot left', 'pivot right', 'step off left', 'step off right', 'roll out left', 'roll out right'],
  long: ['parry', 'catch', 'pull', 'step back', 'slip left', 'slip right', 'block', 'elbow', 'forearm', 'pivot left', 'pivot right', 'side-step left', 'side-step right', 'l-step', 'step off left', 'step off right', 'shell'],
  crossarm: ['block', 'shoulder roll', 'elbow', 'forearm', 'roll', 'roll left', 'roll right', 'pull', 'shell', 'catch', 'parry', 'step back', 'pivot left', 'roll out left', 'roll out right'],
  cuban: ['slip left', 'slip right', 'pull', 'step back', 'catch', 'parry', 'block', 'elbow', 'forearm', 'roll', 'roll left', 'roll right', 'pivot left', 'pivot right', 'l-step', 'l-step right', 'side-step left', 'side-step right', 'step off left', 'step off right', 'dip', 'roll out left', 'roll out right'],
  soviet: ['step back', 'catch', 'parry', 'block', 'elbow', 'forearm', 'pull', 'slip left', 'slip right', 'roll', 'shell', 'pivot left', 'pivot right', 'side-step left', 'side-step right', 'l-step', 'roll out left', 'roll out right'],
};

export const COUNTERS = {
  high: {
    '1': [['catch', ['1-2', '1-1-2'], 'Catch on the rear glove, answer before his jab is home.'],
      ['parry', ['2', '2-3'], 'Parry across; his lead hand is pushed off line and the 2 is open.'],
      ['slip right', ['2-3', '3-2'], 'Slip outside the jab; the hook goes over his retracting arm.'],
      ['slip left', ['2', '2-3'], 'Slip inside and throw the 2 over his jab: the cross-counter.']],
    '2': [['block', ['2-3', '2-3-2'], 'Lead glove takes it, rear hand fires straight back.'],
      ['slip left', ['3-2', '2-3'], 'Slip outside his right hand; you are loaded for the hook.'],
      ['pull', ['2', '2-3'], 'Pull out of range and spring back with the 2.']],
    '3': [['block', ['3-2', '3-2-3'], 'Rear glove glued to the head; hook straight back while his elbow is up.'],
      ['roll', ['3-2', '2-3'], 'Roll under to your left and come up with the hook.'],
      ['pull', ['2'], 'Pull from the hook and return the straight right.']],
    '4': [['block', ['3-2', '3-2-3'], 'Lead glove to the ear; his right side is open for your hook.'],
      ['roll', ['2-3', '2-3-2'], 'Roll under to your right; the 2 comes back down the middle.']],
    '5': [['forearm', ['2-3', '2'], 'Forearms in front of the chin; his lead side drops so the 2 goes straight in.']],
    '6': [['forearm', ['3-2', '3'], 'Stack the forearms; his right side has dropped so your hook lands.']],
    '1b': [['elbow', ['1-2', '3'], 'Drop the elbow; his head is low and in front of you.'],
      ['parry', ['1-2', '2'], 'Parry down with the rear glove and answer upstairs.']],
    '2b': [['elbow', ['3-2', '3'], 'Lead elbow takes it; your hook goes over the top as he comes up.']],
    '3b': [['elbow', ['2-3', '2'], 'Rear elbow on the liver; the 2 straight back.']],
    '4b': [['elbow', ['3-2', '3'], 'Lead elbow takes it; your lead hook is right there.']],
  },
  philly: {
    '1': [['catch', ['2', '2-3'], 'Catch and shoot: rear palm catches, the same hand fires the 2.'],
      ['pull', ['2', '2-3'], 'Pull counter: weight onto the back foot, spring back with the 2.'],
      ['shoulder roll', ['2', '2-3-2'], 'Lead shoulder up; the jab glances off and the 2 comes back.'],
      ['dip', ['1b', '1b-2'], 'Dip under the jab and jab to the body.']],
    '2': [['shoulder roll', ['2', '2-3-2', '2-3'], 'Roll and fire: the roll loads your right hip.'],
      ['pull', ['2', '2-3'], 'Pull counter over his right hand.'],
      ['block', ['2-3'], 'Lead glove up if the shoulder is late.']],
    '3': [['catch', ['2-3', '3', '3-2'], 'Rear glove high and glued to the head; fire straight back.'],
      ['roll', ['3-2', '2-3'], 'Roll under to your left and fire as you rise.'],
      ['pull', ['2'], 'Pull from the hook and fire the 2.']],
    '4': [['shoulder roll', ['2', '2-3'], 'His rear hook meets the lead shoulder; fire the 2 down the middle.'],
      ['roll', ['2-3'], 'Roll under to your right.']],
    '5': [['catch', ['2-3', '2'], 'Rear glove catches the lead uppercut; his lead side has dropped.']],
    '6': [['forearm', ['3-2', '3'], 'Lead forearm across the body takes the rear uppercut; hook over the top.']],
    '1b': [['elbow', ['2', '1-2'], 'Lead elbow down on the jab to the body; 2 over the top.']],
    '2b': [['elbow', ['3-2', '3'], 'Lead arm across the belly takes it; hook him as he comes up.']],
    '3b': [['elbow', ['2-3', '2'], 'Rear elbow on the liver; the 2 straight back.']],
    '4b': [['elbow', ['3-2', '3'], 'Lead elbow takes it; lead hook back.']],
  },
  peekaboo: {
    '1': [['slip right', ['3b-3', '2-3'], 'Slip outside and rip the lead hook.'],
      ['slip left', ['2-3', '4b-3'], 'Slip inside and come back with the right hand.'],
      ['catch', ['1-2'], 'Catch it if he is too quick to slip.']],
    '2': [['slip left', ['3-2', '3b-3'], 'Slip outside the right hand; the lead hook is loaded.'],
      ['roll', ['3-2', '3-4'], 'Roll under to your left.']],
    '3': [['roll', ['3-2', '3-4'], 'Roll under the hook and come up firing.'],
      ['block', ['3-2'], 'Gloves on the forehead, elbows tight.']],
    '4': [['roll', ['2-3', '4-3'], 'Roll under to your right and fire.'],
      ['block', ['3-2'], 'Lead glove to the ear.']],
    '5': [['forearm', ['3-2'], 'Forearms tight; hook back.']],
    '6': [['forearm', ['3-2'], 'Forearms tight; hook back.']],
    '1b': [['elbow', ['3-2'], 'Elbows in; hook upstairs.']],
    '2b': [['elbow', ['3-2'], 'Elbows in; hook upstairs.']],
    '3b': [['elbow', ['2-3'], 'Elbows in; the 2 back.']],
    '4b': [['elbow', ['3-2'], 'Elbows in; hook back.']],
  },
  long: {
    '1': [['parry', ['1-2', '2'], 'Parry and jab back from range.'],
      ['step back', ['1', '1-2'], 'Step back so it falls short, then jab as he lands.']],
    '2': [['pull', ['2', '1-2'], 'Pull out of range and counter.'],
      ['step back', ['1-2'], 'Step out and jab him in.']],
    '3': [['step back', ['1-2'], 'The hook is out of range; jab him as he comes.'],
      ['block', ['2'], 'Block if caught at range.']],
    '4': [['step back', ['1-2'], 'Out of range; jab him in.'], ['block', ['3-2'], 'Lead glove to the ear.']],
    '5': [['forearm', ['2'], 'Forearm block then straight right.']],
    '6': [['forearm', ['3'], 'Forearm block then hook.']],
    '1b': [['parry', ['1-2'], 'Parry down with the rear hand.']],
    '2b': [['elbow', ['3'], 'Elbow and hook.']],
    '3b': [['elbow', ['2'], 'Elbow and 2.']],
    '4b': [['elbow', ['3'], 'Elbow and hook.']],
  },
  crossarm: {
    '1': [['block', ['2', '6'], 'Rear glove takes it; return the 2 or the uppercut.']],
    '2': [['shoulder roll', ['2', '6-3'], 'Lead shoulder high; return the 2 or come up the middle.']],
    '3': [['block', ['3', '6-3'], 'Rear glove takes the hook; return the hook.'], ['roll', ['3-2'], 'Roll under and fire.']],
    '4': [['block', ['6-3', '2'], 'Lead arm takes it; uppercut through the middle.']],
    '5': [['forearm', ['6-3'], 'Forearms close the middle.']],
    '6': [['forearm', ['3-2'], 'Forearms close the middle.']],
    '1b': [['elbow', ['2'], 'Forearm across the body takes it.']],
    '2b': [['elbow', ['3'], 'Forearm across the body takes it.']],
    '3b': [['elbow', ['2'], 'Rear elbow on the liver.']],
    '4b': [['elbow', ['3'], 'Lead forearm takes it.']],
  },
  cuban: {
    '1': [['slip right', ['2-3', '3b-3'], 'Slip outside and rip back.'],
      ['pull', ['2', '1-2'], 'Pull and counter from range.'],
      ['step back', ['1-2'], 'Step out and step back in behind the jab.']],
    '2': [['slip left', ['3-2', '3b-3-2'], 'Slip outside the right hand; hook to body and head.'],
      ['pull', ['2'], 'Pull and fire.'],
      ['pivot left', ['2-3'], 'Turn him off the right hand.']],
    '3': [['roll', ['3-2', '2-3'], 'Roll under the hook and fire.'],
      ['pull', ['2'], 'Pull and fire the 2.'], ['block', ['3-2'], 'Block if he is close.']],
    '4': [['roll', ['2-3'], 'Roll under to the right.'], ['block', ['3-2'], 'Lead glove to the ear.']],
    '5': [['pull', ['2'], 'Pull from the uppercut.'], ['forearm', ['3-2'], 'Forearms close.']],
    '6': [['pull', ['3'], 'Pull from the uppercut and hook back.'], ['forearm', ['3-2'], 'Forearms close.']],
    '1b': [['elbow', ['3-2'], 'Elbow and hook back.']],
    '2b': [['elbow', ['3'], 'Elbow and hook back.']],
    '3b': [['elbow', ['2-3'], 'Elbow and 2.']],
    '4b': [['elbow', ['3-2'], 'Elbow and hook.']],
  },
  soviet: {
    '1': [['catch', ['1-2', '1'], 'Catch and jab back: score and do not get scored on.'],
      ['step back', ['1-2'], 'Step out of range, step in with the 1-2.']],
    '2': [['block', ['2-3'], 'Block and return.'], ['step back', ['1-2'], 'Out of range, then in.']],
    '3': [['block', ['3-2'], 'Rear glove to the head, return.'], ['step back', ['1-2'], 'Step out of range.']],
    '4': [['block', ['3-2'], 'Lead glove to the head, return.']],
    '5': [['forearm', ['2-3'], 'Forearm block, return.']],
    '6': [['forearm', ['3-2'], 'Forearm block, return.']],
    '1b': [['parry', ['1-2'], 'Parry down, score upstairs.']],
    '2b': [['elbow', ['3-2'], 'Elbow and hook.']],
    '3b': [['elbow', ['2-3'], 'Elbow and 2.']],
    '4b': [['elbow', ['3-2'], 'Elbow and hook.']],
  },
};

// WHAT A GOOD OPPONENT THROWS BACK, keyed by what I just did (from the course's counters rules).
// For each guard: [my defence, my return]. Other guards fall back to their COUNTERS row.
export const REPLIES = {
  jab: { coach: ['1', '2'], why: 'After your jab he jabs back or throws a right hand over it.',
    high: { '1': ['catch', '1-2'], '2': ['block', '2-3'] }, philly: { '1': ['pull', '2'], '2': ['shoulder roll', '2'] } },
  onetwo: { coach: ['1-2'], why: 'After your 1-2 you are square, so he returns 1-2.',
    high: { '1-2': ['block both', '2-3-2'] }, philly: { '1-2': ['catch, shoulder roll', '2'] } },
  cross: { coach: ['3'], why: 'The lead hook is the classic counter to a right hand.',
    high: { '3': ['block', '3-2'] }, philly: { '3': ['catch', '2-3'] } },
  rearhook: { coach: ['3'], why: 'After your rear hook he answers with the lead hook.',
    high: { '3': ['block', '3-2'] }, philly: { '3': ['catch', '2-3'] } },
  hook: { coach: ['2'], why: 'After your lead hook he throws a right hand over the top.',
    high: { '2': ['block', '3-2'] }, philly: { '2': ['shoulder roll', '2'] } },
  body: { coach: ['3'], why: 'As you come up from the body he throws a lead hook upstairs.',
    high: { '3': ['block', '3'] }, philly: { '3': ['roll', '2'] } },
  upper: { coach: ['2'], why: 'After your uppercut he fires a straight 2 down the middle.',
    high: { '2': ['slip left', '3'] }, philly: { '2': ['parry', '3'] } },
};

// Positional replies: what he does when I stay in front, or back straight up.
export const POSITION_REPLIES = {
  stayed: { why: 'You stayed in front after the combination, so he steps in with 1-2-3.',
    high: 'C: steps in with 1-2-3 → block all → pivot left', philly: 'C: steps in with 1-2-3 → catch, shoulder roll, catch → l-step',
    other: 'C: steps in with 1-2-3 → block all → pivot left' },
  backed: { why: 'You backed straight up, so he lunges with 1-2.',
    high: 'C: lunging 1-2 → pivot left → 3-2', philly: 'C: lunging 1-2 → pivot left → 3-2', other: 'C: lunging 1-2 → pivot left → 3-2' },
};

export function replyKey(combo) {
  const last = combo && combo.length ? String(combo[combo.length - 1]) : '1';
  if (last.endsWith('b')) return 'body';
  if (combo.length >= 2 && combo[combo.length - 2] === '1' && last === '2') return 'onetwo';
  return { 1: 'jab', 2: 'cross', 3: 'hook', 4: 'rearhook', 5: 'upper', 6: 'upper' }[last[0]] || 'jab';
}

// The coach's realistic answer to my last combination, for my guard. pick chooses between his options.
export function replyFor(combo, guard, pick = 0) {
  const key = replyKey(combo);
  const r = REPLIES[key];
  const punch = r.coach[pick % r.coach.length];
  let defence, counter;
  const g = r[guard];
  if (g && g[punch]) [defence, counter] = g[punch];
  else {
    const first = punch.split('-')[0];
    const row = counterFor(guard, first);
    defence = punch.includes('-') ? row.defence + ' both' : row.defence;
    counter = row.counters[0];
  }
  return { key, punch, defence, counter, why: r.why, seq: `C: ${punch} → ${defence} → ${counter}` };
}

// Kept for callers that only need the punch
export function fireBackPunch(lastPunch) { return REPLIES[replyKey([String(lastPunch || '2')])].coach[0]; }

export function counterFor(guard, punch, pick = 0) {
  const g = COUNTERS[guard] || COUNTERS.high;
  const rows = g[punch] || g[punch[0]] || COUNTERS.high[punch] || COUNTERS.high['2'];
  const row = rows[Math.min(pick, rows.length - 1)];
  return { defence: row[0], counters: row[1], note: row[2] };
}

// The textbook exit for each style after the combination
export const EXIT_MOVE = { high: 'pivot left', philly: 'pivot left', peekaboo: 'pivot left', long: 'step back', crossarm: 'step back', cuban: 'l-step', soviet: 'step back' };
