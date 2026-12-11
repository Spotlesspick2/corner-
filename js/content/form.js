// PERFECT FORM: what every punch, defence, move and feint should look like at its key moment.
// Turns the choreographer's timed marks into freeze-frame steps: a title, the form points to check,
// labels pinned to the body (joint + short text) and the best camera angle for seeing it.
// Orthodox wording ("lead" = left); the studio mirrors words and picture for southpaw.
import { FEINT_TECH, MOVE_TECH } from '../../data/technique.js';
import { GUARDS } from '../../data/course.js';

export const HIS_PUNCH = {
  '1': 'jab', '2': 'straight right', '3': 'left hook', '4': 'right hook', '5': 'left uppercut', '6': 'right uppercut',
};
export const MY_PUNCH = { '1': 'Jab', '2': 'Cross', '3': 'Lead hook', '4': 'Rear hook', '5': 'Lead uppercut', '6': 'Rear uppercut' };

// where the hand that is NOT punching lives, per guard
const HOME = {
  high: { lead: 'Lead glove back on the cheekbone', rear: 'Rear glove glued to the cheek, elbow in' },
  philly: { lead: 'Lead glove comes up by the face as the right hand goes', rear: 'Rear glove stays on the chin' },
  peekaboo: { lead: 'Lead glove high on the cheek', rear: 'Rear glove high on the cheek' },
  long: { lead: 'Lead glove back to the cheek', rear: 'Rear glove on the cheek' },
  crossarm: { lead: 'Lead forearm back across the body', rear: 'Rear glove high on the temple' },
  cuban: { lead: 'Lead hand back to the chin', rear: 'Rear glove by the chin' },
  soviet: { lead: 'Lead hand back to the chin', rear: 'Rear glove on the chin' },
};
const home = (g, which) => (HOME[g] || HOME.high)[which];

// --- stance and guard (the first freeze-frame of every demo) ---
export const GUARD_FORM = {
  high: {
    points: [
      ['Feet', 'Shoulder-width apart, lead foot forward, rear heel slightly off the floor.'],
      ['Knees', 'Soft and springy, weight about 50/50.'],
      ['Hands', 'Both gloves on the cheekbones, elbows in front of the ribs.'],
      ['Chin', 'Down. Look at him through your eyebrows.'],
      ['Eyes', 'Open, on his chest: you see both hands and his feet from there.'],
    ],
    markers: [['lHand', 'Glove on the cheekbone'], ['rHand', 'Glove on the cheekbone'], ['lEl', 'Elbows cover the ribs'], ['head', 'Chin down, eyes up'], ['rHeel', 'Rear heel slightly up'], ['lKn', 'Knees soft']],
  },
  philly: {
    points: [
      ['Body', 'Turned more side-on than a high guard: your lead shoulder points at him.'],
      ['Lead shoulder', 'High, with the chin tucked behind it.'],
      ['Lead arm', 'Across the stomach, elbow covering the liver.'],
      ['Rear hand', 'On the chin or cheek, ready to catch and to fire.'],
      ['Weight', 'A little more on the back leg, knees soft.'],
      ['Eyes', 'Open, on his chest, looking over the lead shoulder.'],
    ],
    markers: [['lSh', 'Lead shoulder high'], ['head', 'Chin behind the shoulder'], ['lHand', 'Lead arm across the stomach'], ['rHand', 'Rear glove on the chin'], ['rKn', 'Weight a bit more on the back leg']],
  },
  peekaboo: {
    points: [
      ['Hands', 'Gloves high on the cheeks, elbows tight together.'],
      ['Stance', 'Crouched, knees well bent, more square on.'],
      ['Head', 'Always moving side to side, chin down.'],
      ['Feet', 'Ready to spring in: weight on the balls of the feet.'],
    ],
    markers: [['lHand', 'Gloves high on the cheeks'], ['lEl', 'Elbows tight'], ['head', 'Chin down, head moving'], ['lKn', 'Knees well bent']],
  },
  long: {
    points: [
      ['Lead arm', 'Long in front, palm turned out, measuring and blocking his view.'],
      ['Rear hand', 'On the cheek.'],
      ['Feet', 'Slightly longer stance, ready to step back.'],
      ['Chin', 'Down behind the lead shoulder.'],
    ],
    markers: [['lHand', 'Lead arm long, measuring'], ['rHand', 'Rear glove on the cheek'], ['head', 'Chin down']],
  },
  crossarm: {
    points: [
      ['Lead arm', 'Forearm across the body, covering the stomach and ribs.'],
      ['Rear hand', 'High on the temple, elbow covering the body.'],
      ['Chin', 'Tucked into the lead shoulder.'],
      ['Weight', 'Slightly forward, knees bent.'],
    ],
    markers: [['lHand', 'Lead forearm across the body'], ['rHand', 'Rear glove high on the temple'], ['head', 'Chin in the shoulder']],
  },
  cuban: {
    points: [
      ['Body', 'Upright and relaxed, light on the feet.'],
      ['Hands', 'A little lower than a high guard, loose, ready to flick and parry.'],
      ['Feet', 'On the balls of the feet, always ready to move off the line.'],
    ],
    markers: [['lHand', 'Lead hand loose'], ['rHand', 'Rear glove by the chin'], ['lAnk', 'Light on the feet']],
  },
  soviet: {
    points: [
      ['Body', 'Upright, slightly longer stance.'],
      ['Lead hand', 'Forward, ready to jab and measure.'],
      ['Rear hand', 'On the chin.'],
      ['Feet', 'Ready to step in and out in straight lines.'],
    ],
    markers: [['lHand', 'Lead hand forward'], ['rHand', 'Rear glove on the chin'], ['head', 'Chin down']],
  },
};

// --- my punches ---
function punchForm(p, g) {
  const k = p[0];
  const body = p.endsWith('b');
  const leadPunch = ['1', '3', '5'].includes(k);
  const other = leadPunch ? home(g, 'rear') : home(g, 'lead');
  const otherJ = leadPunch ? 'rHand' : 'lHand';
  let f;
  switch (k) {
    case '1': f = {
      cam: 'front34',
      points: [
        ['Hand', 'Straight out from the cheek; the fist turns over at the end, knuckles level.'],
        ['Shoulder', 'Lead shoulder comes up to cover the chin.'],
        ['Feet', 'Small push off the back foot; the front foot can slide 5–10 cm for range.'],
        ['Other hand', other + '.'],
        ['Head', 'Chin down, head just off the centre line.'],
        ['Back to guard', 'Snaps back on the same line, straight to the cheek.'],
      ],
      markers: [['lHand', 'Fist turns over'], ['lSh', 'Shoulder up to the chin'], [otherJ, other], ['rHeel', 'Push off the back foot'], ['head', 'Chin down, off the line']],
    }; break;
    case '2': f = {
      cam: 'side',
      points: [
        ['Feet', 'Pivot on the ball of the back foot: the rear heel turns out.'],
        ['Hips', 'Rear hip drives through to face the target. The power starts in the floor.'],
        ['Hand', 'Straight down the middle, fist turns over; arm long but the elbow not locked.'],
        ['Other hand', other + '.'],
        ['Head', 'Goes over the front knee, never past it. Chin tucked behind the rear shoulder.'],
        ['Back to guard', 'Same line home to the cheek, then the hips reset.'],
      ],
      markers: [['rHand', 'Fist turns over'], ['rHeel', 'Rear heel turns out'], ['hip', 'Rear hip drives through'], [otherJ, other], ['head', 'Head over the front knee']],
    }; break;
    case '3': f = {
      cam: 'front34',
      points: [
        ['Arm', 'Elbow up at shoulder height, forearm flat: a short hook, not a swing.'],
        ['Feet', 'Pivot on the ball of the front foot: the lead heel turns out.'],
        ['Hips', 'Lead hip turns in. The arm is just the end of the hip turn.'],
        ['Other hand', other + '.'],
        ['Head', 'Chin down, head stays inside your stance.'],
        ['Back to guard', 'Turn back into your stance, glove home to the cheek.'],
      ],
      markers: [['lEl', 'Elbow at shoulder height'], ['lHeel', 'Lead heel turns out'], ['hip', 'Lead hip turns in'], [otherJ, other], ['head', 'Chin down']],
    }; break;
    case '4': f = {
      cam: 'front34',
      points: [
        ['Arm', 'Elbow up, short arc: it is a turn of the body, not a swing of the arm.'],
        ['Feet', 'Pivot on the back foot like a cross: the rear heel turns out.'],
        ['Hips', 'Rear hip drives through.'],
        ['Other hand', other + '.'],
        ['Head', 'Over the front knee, chin down.'],
        ['Back to guard', 'Glove straight back to the cheek.'],
      ],
      markers: [['rEl', 'Elbow up, short arc'], ['rHeel', 'Rear heel turns out'], ['hip', 'Rear hip drives through'], [otherJ, other], ['head', 'Chin down']],
    }; break;
    case '5': f = {
      cam: 'side',
      points: [
        ['Legs', 'Sit a little onto the lead leg, then drive up from the floor.'],
        ['Hips', 'Lead hip rises and turns.'],
        ['Hand', 'Palm faces you, short and tight up the middle. Never drop the hand to load it.'],
        ['Other hand', other + '.'],
        ['Head', 'Off the centre line.'],
        ['Back to guard', 'Straight back up to the cheek.'],
      ],
      markers: [['lHand', 'Palm toward you, short'], ['lKn', 'Sit, then drive up'], [otherJ, other], ['head', 'Off the centre line']],
    }; break;
    default: f = {
      cam: 'side',
      points: [
        ['Legs', 'Rear foot pivots and drives up.'],
        ['Hips', 'Rear hip drives up and forward.'],
        ['Hand', 'Palm faces you, elbow close to the body, short up the middle.'],
        ['Other hand', other + '.'],
        ['Head', 'Slightly forward and off the line.'],
        ['Back to guard', 'Straight back up to the cheek.'],
      ],
      markers: [['rHand', 'Palm toward you, elbow close'], ['rHeel', 'Rear foot drives up'], [otherJ, other], ['head', 'Off the line']],
    };
  }
  let title = MY_PUNCH[k] + (body ? ' to the body' : '');
  if (body) {
    f.cam = 'front34';
    f.points = [['Level', 'Bend the knees to drop your level, not the waist. Eyes stay up on him.'], ...f.points.filter((x) => x[0] !== 'Head'),
      ['Head', 'Goes down and off the centre line, never straight down the middle.']];
    f.markers = f.markers.filter((m) => m[0] !== 'head').concat([[leadPunch ? 'rKn' : 'lKn', 'Bend the knees, not the waist'], ['head', 'Head off the line, eyes up']]);
  }
  return { ...f, title, short: p.toUpperCase() };
}

// --- my defences (what he throws decides the details) ---
function defenceForm(d, p, g) {
  const k = String(p || '1')[0];
  const body = String(p || '').endsWith('b');
  const rearSide = k === '3' || k === '5' ? 'r' : 'l'; // the side his punch arrives on
  const his = HIS_PUNCH[k] + (body ? ' to the body' : '');
  const N = (s) => s;
  switch (d) {
    case 'shoulder roll': return {
      cam: 'front',
      points: [
        ['Shoulder', `Lead shoulder rolls up and in; his ${his} skims off the shoulder.`],
        ['Chin', 'Tucked behind the lead shoulder: you look at him over it.'],
        ['Weight', 'Rocks onto the back leg, turning a little to the right, so the punch runs out of distance.'],
        ['Rear hand', 'On the chin, ready to catch or fire back.'],
        ['Eyes', 'Open and on his chest. Never turn your eyes away.'],
        ['Next', 'The weight on the back leg loads your right hand: fire it straight back as he resets.'],
      ],
      markers: [['lSh', 'Lead shoulder up'], ['head', 'Chin behind the shoulder, eyes on him'], ['rHand', 'Rear glove on the chin'], ['rKn', 'Weight on the back leg'], ['lHand', 'Lead arm across the body']],
    };
    case 'catch': {
      if (k === '5' || k === '6') return {
        cam: 'front34',
        points: [['Hand', 'Rear palm turns down and catches the uppercut under your chin.'], ['Head', 'Chin down onto the glove, eyes open.'], ['Other hand', 'Lead hand stays ready to fire back.']],
        markers: [['rHand', 'Palm down, catch it under the chin'], ['head', 'Chin down, eyes open'], ['lHand', 'Ready to fire back']],
      };
      return {
        cam: 'front34',
        points: [
          ['Hand', `Rear palm opens a touch and catches his ${his} close to your own face. Do not reach for it.`],
          ['Elbow', 'Stays down and in, protecting the body.'],
          ['Head', 'Still behind the glove, chin down.'],
          ['Other hand', 'Lead hand stays ready to fire straight back.'],
          ['Eyes', 'On his chest, not his glove.'],
        ],
        markers: [['rHand', 'Catch it close to your face'], ['rEl', 'Elbow in'], ['head', 'Chin down, eyes open'], ['lHand', 'Ready to fire back']],
      };
    }
    case 'parry': {
      const j = k === '2' ? 'lHand' : 'rHand';
      return {
        cam: 'front34',
        points: [
          ['Hand', `A small tap across with the ${k === '2' ? 'lead' : 'rear'} glove sends his ${his} off line. Tap, not a swat.`],
          ['Distance', 'Parry late and close to your face, so you are not opening yourself up.'],
          ['Head', 'A slight move off the line as you parry.'],
          ['Next', 'His arm is out of the way: fire straight down the middle.'],
        ],
        markers: [[j, 'Small tap across, not a swat'], ['head', 'Slightly off the line'], [j === 'rHand' ? 'lHand' : 'rHand', 'Other hand home']],
      };
    }
    case 'block': case 'elbow': case 'forearm': {
      if (d === 'forearm' || k === '5' || k === '6') return {
        cam: 'front34',
        points: [['Arms', 'Forearms close together in front of the chin.'], ['Head', 'Chin down behind the forearms, eyes open.'], ['Body', 'Do not lean back: stay over your feet.']],
        markers: [['lHand', 'Forearms close in front of the chin'], ['head', 'Chin down, eyes open']],
      };
      if (body || d === 'elbow') {
        const el = k === '4' || k === '2' ? 'lEl' : 'rEl';
        return {
          cam: 'front34',
          points: [
            ['Elbow', `Drop the ${el === 'lEl' ? 'lead' : 'rear'} elbow onto the side his ${his} is coming to.`],
            ['Glove', 'Stays near the cheek: only the elbow drops, not the whole arm.'],
            ['Legs', 'Sink a little into the knees to take it.'],
            ['Head', 'Chin down.'],
          ],
          markers: [[el, 'Elbow drops onto the body'], [el === 'lEl' ? 'lHand' : 'rHand', 'Glove stays up'], [el === 'lEl' ? 'lKn' : 'rKn', 'Sink into the legs'], ['head', 'Chin down']],
        };
      }
      if (k === '3' || k === '4') {
        const s = k === '3' ? 'r' : 'l';
        return {
          cam: 'front34',
          points: [
            ['Glove', `${s === 'r' ? 'Rear' : 'Lead'} glove glued to the side of your head: the glove and forearm take his ${his}.`],
            ['Elbow', 'Tight to the body. Do not lift it or reach out.'],
            ['Head', 'Chin down, eyes open: watch the next punch.'],
            ['Legs', 'Knees soft to absorb it.'],
            ['Next', 'Fire back with the other hand straight away.'],
          ],
          markers: [[s + 'Hand', 'Glove glued to the head'], [s + 'El', 'Elbow tight'], ['head', 'Chin down, eyes open'], [s + 'Kn', 'Knees soft']],
        };
      }
      const j = k === '2' ? 'lHand' : 'rHand';
      return {
        cam: 'front34',
        points: [
          ['Glove', `${k === '2' ? 'Lead' : 'Rear'} glove takes his ${his} in front of the face.`],
          ['Elbows', 'Stay in, covering the body.'],
          ['Head', 'Chin down behind the gloves, eyes open.'],
        ],
        markers: [[j, 'Glove takes the punch'], ['head', 'Chin down, eyes open']],
      };
    }
    case 'slip right': return {
      cam: 'front',
      points: [
        ['Head', `Moves a few centimetres right, just outside his ${his}. Make him miss by inches.`],
        ['Body', 'Turn the shoulders and bend the knees a little. Do not lean from the waist.'],
        ['Weight', 'Shifts slightly onto the back leg.'],
        ['Hands', 'Stay up on the face.'],
        ['Next', 'You are outside his arm: counter over the top.'],
      ],
      markers: [['head', 'Just outside his glove'], ['rKn', 'Weight onto the back leg'], ['lKn', 'Bend the knees, not the waist'], ['rHand', 'Hands stay up']],
    };
    case 'slip left': return {
      cam: 'front',
      points: [
        ['Head', `Moves left, outside his ${his}.`],
        ['Body', 'Turn the shoulders right and bend the knees. Your head ends over the lead knee.'],
        ['Weight', 'Onto the lead leg, which loads your lead hook and your rear hand.'],
        ['Hands', 'Stay up on the face.'],
        ['Timing', 'Move only when he commits, not before.'],
      ],
      markers: [['head', 'Outside his right hand'], ['lKn', 'Weight onto the lead leg'], ['lHand', 'Hands stay up']],
    };
    case 'lean right': case 'lean left': return {
      cam: 'front',
      points: [['Head', 'Lean just out of his reach behind the shoulder.'], ['Weight', 'On the back foot, ready to come forward.'], ['Hands', 'Stay up.']],
      markers: [['head', 'Just out of reach'], ['rKn', 'Weight on the back foot']],
    };
    case 'roll': case 'roll left': case 'roll right': return {
      cam: 'front',
      points: [
        ['Head', `A U-shape under his ${his}: down, across and up on the other side.`],
        ['Legs', 'Bend the knees: the legs do the work, the feet stay planted.'],
        ['Waist', 'Do not duck forward at the waist.'],
        ['Eyes', 'Up on his chest the whole way.'],
        ['Next', 'You come up loaded on the other side: fire back.'],
      ],
      markers: [['head', 'U under the punch, eyes up'], ['lKn', 'Legs do the work'], ['rKn', 'Knees bend'], ['hip', 'Do not bend at the waist']],
    };
    case 'pull': return {
      cam: 'side',
      points: [
        ['Weight', `Rocks onto the back leg so your head goes back just out of range of his ${his}.`],
        ['Feet', 'Stay where they are: only the weight moves.'],
        ['Chin', 'Down. Do not lean back with the chin up.'],
        ['Rear hand', 'Loaded on the chin for the counter.'],
        ['Next', 'Spring forward off the back leg with the counter as his punch comes back.'],
      ],
      markers: [['head', 'Just out of range, chin down'], ['rKn', 'Weight over the back knee'], ['lAnk', 'Feet stay put'], ['rHand', 'Rear hand loaded']],
    };
    case 'shell': return {
      cam: 'front34',
      points: [['Gloves', 'On the forehead, elbows together, covering the body.'], ['Legs', 'Knees bent, wide and low.'], ['Eyes', 'OPEN. Look for the gap and the way out.'], ['Rule', 'Shell for a moment, then punch or move. Never stay in there.']],
      markers: [['lHand', 'Gloves on the forehead'], ['lEl', 'Elbows together'], ['head', 'Eyes open, look for the exit']],
    };
    case 'dip': return {
      cam: 'side',
      points: [['Legs', 'Bend the knees to drop under his punch.'], ['Head', 'Below his glove and off the line.'], ['Waist', 'Do not bend at the waist.']],
      markers: [['hip', 'Bend the knees'], ['head', 'Below his glove, off the line']],
    };
    default: {
      const mv = moveForm(d);
      return { ...mv, points: [['Why', `Moving takes you off the line of his ${his}.`], ...mv.points] };
    }
  }
}

// --- footwork ---
const MOVE_MARK = {
  'step back': [['rAnk', 'Rear foot moves first'], ['lAnk', 'Lead foot follows the same distance']],
  'step in': [['lAnk', 'Lead foot moves first'], ['rAnk', 'Rear foot follows']],
  'pivot left': [['lToe', 'Turn on the ball of the lead foot'], ['rHeel', 'Rear foot swings round']],
  'pivot right': [['lToe', 'Turn on the ball of the lead foot'], ['rHeel', 'Rear foot swings the other way']],
  'pivot 90': [['lToe', 'Turn on the ball of the lead foot'], ['rHeel', 'Rear foot swings a full 90°']],
  'l-step': [['rAnk', 'Rear foot steps back first'], ['lAnk', 'Then the lead foot steps left']],
  'l-step right': [['rAnk', 'Rear foot steps back first'], ['lAnk', 'Then the lead foot steps right']],
  'side-step left': [['lAnk', 'Lead foot steps left first'], ['rAnk', 'Rear foot follows, never cross']],
  'side-step right': [['rAnk', 'Rear foot steps right first'], ['lAnk', 'Lead foot follows, never cross']],
  'step off left': [['lAnk', 'Step 45° forward-left'], ['rAnk', 'Turn to face him']],
  'step off right': [['rAnk', 'Step 45° forward-right'], ['lAnk', 'Turn to face him']],
  'switch step': [['lAnk', 'Small switch, stay balanced'], ['rAnk', 'Ready to punch']],
};
function moveForm(m) {
  const how = MOVE_TECH[m] || 'Move, then reset your stance.';
  return {
    cam: 'top',
    points: [['Feet', how], ['Hands', 'Stay up the whole time: no reaching while you move.'], ['Stance', 'Finish in your stance, feet shoulder-width, ready to punch.']],
    markers: [...(MOVE_MARK[m] || [['lAnk', 'Stay in your stance']]), ['head', 'Hands up, chin down']],
  };
}

function feintForm(f) {
  const how = FEINT_TECH[f] || 'Sell it: short and sharp, full intent.';
  const j = /level|1b|2b/.test(f) ? 'hip' : f === 'foot' ? 'lAnk' : f === '2' ? 'rSh' : 'lSh';
  return {
    cam: 'front34',
    points: [['How', how], ['Sell it', 'Make it look exactly like the real thing for the first few centimetres.'], ['Watch', 'See what he does: block, flinch or drop. Then hit the gap.']],
    markers: [[j, 'Sell it here'], ['head', 'Eyes on his reaction']],
  };
}

const COACH_MOVE = {
  'shell up': ['He shells up', 'He covers up: go round the guard or to the body, do not punch his gloves.'],
  'lateral left': ['He moves', 'He moves to the side: follow and cut the ring, do not chase.'],
  'lateral right': ['He moves', 'He moves to the side: follow and cut the ring, do not chase.'],
  'to ropes': ['He backs to the ropes', 'Stay at range and work: he has nowhere to go.'],
  retreat: ['He backs off', 'Step in behind the jab, do not lunge.'],
  advance: ['He comes forward', 'Hold your ground or take an angle.'],
};

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const swapLR = (j) => (j[0] === 'l' ? 'r' + j.slice(1) : j[0] === 'r' ? 'l' + j.slice(1) : j);

// Build the freeze-frame steps for a scene's marks. The stance step comes first at time `stanceT`.
export function formSteps(marks, guard, { stanceT = 0.45 } = {}) {
  const steps = [];
  const gf = GUARD_FORM[guard] || GUARD_FORM.high;
  steps.push({ t: stanceT, kind: 'stance', title: `Stance & guard · ${GUARDS[guard] || 'High guard'}`, short: 'GUARD', tag: 'Start here', cam: 'front34', points: gf.points, markers: gf.markers });
  for (const m of marks) {
    let f;
    if (m.kind === 'hit') {
      f = punchForm(m.punch, guard);
      if (m.move) f.points = [['Feet', `${cap(m.move)} as you punch: ${MOVE_TECH[m.move] || ''}`], ...f.points];
      f.tag = 'Your punch';
    } else if (m.kind === 'def' || m.kind === 'sim') {
      const k = String(m.punch)[0];
      const his = HIS_PUNCH[k] + (String(m.punch).endsWith('b') ? ' to the body' : '');
      if (m.defence) {
        f = defenceForm(m.defence, m.punch, guard);
        f.title = `${cap(m.defence)} · his ${his}`;
        f.short = m.defence.toUpperCase();
      } else {
        f = { cam: 'front', points: [['Eyes', 'Watch it come: eyes open, chin down, hands up.']], markers: [['head', 'Eyes open']], title: `He throws a ${his}`, short: String(m.punch).toUpperCase() };
      }
      if (m.kind === 'sim' && m.mine) {
        const pf = punchForm(m.mine, guard);
        f.title = `${cap(m.defence || 'defend')} + ${pf.title.toLowerCase()} at the same time`;
        f.points = [['Together', `Defend and hit in one movement: the ${m.defence || 'defence'} puts you in position for the ${pf.title.toLowerCase()}.`], ...f.points.slice(0, 2), ...pf.points.slice(0, 2)];
        f.markers = [...f.markers.slice(0, 2), ...pf.markers.slice(0, 2)];
      }
      f.tag = `He throws a ${his}`;
      f.attack = { hand: m.attackHand === 'lh' ? 'lHand' : 'rHand', text: `His ${his}` };
    } else if (m.kind === 'move') {
      f = moveForm(m.move);
      f.title = cap(m.move);
      f.short = m.move.toUpperCase();
      f.tag = 'Footwork';
    } else if (m.kind === 'feint') {
      f = feintForm(m.feint);
      f.title = m.feint === 'draw' ? 'Draw him' : `Feint${/^\d/.test(m.feint) ? ' ' + m.feint : ' · ' + m.feint}`;
      f.short = 'FEINT';
      f.tag = 'Feint';
    } else if (m.kind === 'coach') {
      const c = COACH_MOVE[m.move] || ['He moves', 'Watch his feet and stay at your range.'];
      f = { cam: 'side', title: c[0], short: c[0].toUpperCase(), tag: 'Read him', points: [['Read it', c[1]]], markers: [] };
    } else continue;
    if (m.switched) f.markers = f.markers.map(([j, txt]) => [swapLR(j), txt]);
    steps.push({ t: m.t, t0: m.t0 ?? m.t - 0.2, kind: m.kind, ...f });
  }
  return steps;
}

// one-line spoken version of a step
export function stepSpeech(step, n = 2) {
  return [step.title + '.', ...step.points.slice(0, n).map((p) => p[1])].join(' ');
}
