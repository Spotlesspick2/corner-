// CORNER drill notation parser.
//
//   1 jab · 2 cross · 3 lead hook · 4 rear hook · 5 lead uppercut · 6 rear uppercut
//   "b" = to the body (1b, 3b ...)
//   "→" = then          "+" = at the same time          "C:" = what the coach does
//   ","  = list of defences answering the coach's punches in order
//   " · " (in a drill's seq) = alternate sequences, rep by rep
//
// Example: "1-2 → C: 2 → slip left → side-step left → 2"
//
// parseSequence(str) -> { beats: Beat[], errors: string[] }
// Beat types: hit | incoming | sim | move | feint | rhythm

export const PUNCH_RE = /^[1-6]b?$/;
export const COMBO_RE = /^[1-6]b?(?:-[1-6]b?)*$/;

export const PUNCH_NAMES = {
  1: 'jab', 2: 'cross', 3: 'lead hook', 4: 'rear hook', 5: 'lead uppercut', 6: 'rear uppercut',
};
export const NUM_WORDS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };

export const DEFENCES = [
  'slip left', 'slip right', 'roll', 'roll left', 'roll right', 'roll out left', 'roll out right', 'pull', 'catch', 'parry',
  'block', 'shoulder roll', 'elbow', 'shell', 'dip', 'lean right', 'lean left', 'forearm',
  // movement used as defence
  'step back', 'pivot left', 'pivot right', 'step off left', 'step off right',
  'side-step left', 'side-step right', 'l-step', 'l-step right', 'check pivot',
];

export const MOVES = [
  'step back', 'step in', 'pivot left', 'pivot right', 'l-step', 'l-step right',
  'side-step left', 'side-step right', 'step off left', 'step off right', 'switch step',
  'bounce in', 'bounce out', 'step across left', 'step across right', 'step left', 'step right',
  'step around', 'pivot 90', 'pivot 90 right', 'check pivot',
];

export const COACH_ACTIONS = ['shell up', 'lateral left', 'lateral right', 'to ropes', 'retreat', 'advance'];

export const FEINTS = ['1', '2', '3', '1b', '2b', 'shoulder', 'hand', 'foot', 'level', 'head', 'draw', 'switch'];

export const RHYTHMS = ['slow', 'fast', 'pause', 'bounce', 'break'];

// Allowed defences for each kind of incoming punch (orthodox vs orthodox, my point of view).
export const ALLOWED_DEFENCE = {
  1: ['catch', 'parry', 'slip right', 'slip left', 'pull', 'step back', 'dip', 'block', 'shoulder roll', 'lean right', 'shell',
      'pivot left', 'pivot right', 'step off left', 'step off right', 'side-step left', 'side-step right', 'l-step', 'l-step right', 'check pivot'],
  2: ['block', 'shoulder roll', 'slip left', 'slip right', 'pull', 'step back', 'parry', 'catch', 'shell', 'roll', 'roll left', 'roll right', 'roll out left', 'roll out right',
      'pivot left', 'pivot right', 'step off left', 'step off right', 'side-step left', 'side-step right', 'l-step', 'l-step right', 'check pivot'],
  3: ['block', 'catch', 'roll', 'roll left', 'roll out left', 'pull', 'step back', 'shell', 'pivot left', 'pivot right', 'step off left', 'step off right', 'l-step'],
  4: ['block', 'roll', 'roll right', 'roll out right', 'shoulder roll', 'pull', 'step back', 'shell', 'pivot left', 'pivot right', 'step off left', 'step off right', 'l-step'],
  5: ['forearm', 'catch', 'block', 'pull', 'step back', 'shell', 'parry'],
  6: ['forearm', 'catch', 'block', 'pull', 'step back', 'shell', 'parry'],
  '1b': ['elbow', 'block', 'step back', 'shell', 'parry', 'pull'],
  '2b': ['elbow', 'block', 'step back', 'shell', 'parry', 'pull'],
  '3b': ['elbow', 'block', 'step back', 'shell', 'pull'],
  '4b': ['elbow', 'block', 'step back', 'shell', 'pull'],
  '5b': ['elbow', 'block', 'step back', 'shell'],
  '6b': ['elbow', 'block', 'step back', 'shell'],
};

// Which of MY hands/body parts does the work for a defence against a punch.
export function defenceSide(defence, punch) {
  const p = String(punch);
  if (defence === 'catch' || defence === 'parry') return (p[0] === '3') ? 'rear' : (p[0] === '5' || p[0] === '6') ? 'rear' : 'rear';
  if (defence === 'block' || defence === 'elbow' || defence === 'forearm') {
    if (p[0] === '3') return 'rear';         // his lead hook lands on my right side
    if (p[0] === '4') return 'lead';         // his rear hook lands on my left side
    if (p[0] === '2') return 'lead';         // lead glove block of the right hand
    if (p[0] === '1') return 'rear';
    if (p[0] === '5') return 'rear';
    if (p[0] === '6') return 'lead';
  }
  if (defence === 'shoulder roll') return 'lead';
  return 'both';
}

const NORMALISE = [
  [/\s+/g, ' '],
  [/–|—/g, '-'],
  [/->|>/g, '→'],
  [/\bl step\b/g, 'l-step'],
  [/\bside step\b/g, 'side-step'],
  [/\bsidestep\b/g, 'side-step'],
];

function norm(s) {
  let out = s.toLowerCase().trim();
  for (const [re, rep] of NORMALISE) out = out.replace(re, rep);
  return out;
}

export function splitAlternatives(seq) {
  return String(seq).split(/\s+·\s+|\s+\|\s+/).map((x) => x.trim()).filter(Boolean);
}

function canonDefence(word) {
  let w = word.trim();
  w = w.replace(/^(a |the )/, '');
  if (/^shoulder[- ]roll/.test(w)) return 'shoulder roll';
  if (/^slip (left|right)/.test(w)) return 'slip ' + w.match(/^slip (left|right)/)[1];
  if (/^lean (left|right)/.test(w)) return 'lean ' + w.match(/^lean (left|right)/)[1];
  if (/^slight lean right/.test(w)) return 'lean right';
  // a roll that takes the feet with it: under the punch and out to the side, onto a new angle
  if (/^(roll|weave)( under)?( and step)? out (left|right)/.test(w) || /^(roll|weave)( under)? (left|right) (and step )?out\b/.test(w)) return 'roll out ' + w.match(/(left|right)/)[1];
  if (/^(roll|weave)( under)? (left|right)/.test(w)) return 'roll ' + w.match(/(left|right)/)[1];
  if (/^(roll|weave)/.test(w)) return 'roll';
  if (/^pull/.test(w)) return 'pull';
  if (/^catch/.test(w)) return 'catch';
  if (/^parry/.test(w)) return 'parry';
  if (/^(lead |rear )?elbow/.test(w)) return 'elbow';
  if (/^(lead[- ]glove |rear[- ]glove |double )?block/.test(w)) return 'block';
  if (/^(shell|cover)/.test(w)) return 'shell';
  if (/^dip/.test(w)) return 'dip';
  if (/^forearm/.test(w)) return 'forearm';
  return null;
}

function canonMove(word) {
  const w = word.trim();
  if (/^step back/.test(w) || /^step out/.test(w)) return 'step back';
  if (/^step in/.test(w)) return 'step in';
  // the check hook's turn: on the lead foot the other way, clockwise, so the rear foot swings round behind
  // you to the left and you leave his line to your left as the hook lands
  if (/^check (pivot|turn)/.test(w)) return 'check pivot';
  if (/^pivot (out|left)/.test(w) || w === 'pivot') return 'pivot left';
  if (/^pivot right/.test(w)) return 'pivot right';
  if (/^pivot 90 right/.test(w)) return 'pivot 90 right';
  if (/^pivot 90/.test(w)) return 'pivot 90';
  if (/^l-step right/.test(w)) return 'l-step right';
  if (/^l-step/.test(w)) return 'l-step';
  if (/^side-step (left|right)/.test(w)) return 'side-step ' + w.match(/(left|right)/)[1];
  if (/^step off( 45)?( (left|right))?/.test(w)) {
    const m = w.match(/(left|right)/);
    return 'step off ' + (m ? m[1] : 'left');
  }
  if (/^switch[- ]step/.test(w)) return 'switch step';
  if (/^bounce in/.test(w)) return 'bounce in';
  if (/^bounce out/.test(w)) return 'bounce out';
  if (/^step across( (left|right))?/.test(w)) {
    const m = w.match(/(left|right)/);
    return 'step across ' + (m ? m[1] : 'right');
  }
  if (/^step around/.test(w)) return 'step around';
  if (/^step (left|right)$/.test(w)) return w;
  if (/^exit$/.test(w)) return 'pivot left';
  return null;
}

function canonFeint(word) {
  const w = word.trim();
  let m;
  if ((m = w.match(/^(?:hand )?feint (?:the )?([1-6]b?)$/))) return m[1];
  if (/^shoulder feint( 2)?$/.test(w)) return w.endsWith('2') ? '2' : 'shoulder';
  if (/^hand feint/.test(w)) return 'hand';
  if (/^(foot[- ]stomp|stomp) feint|^foot feint|^stomp$/.test(w)) return 'foot';
  if (/^level[- ]change feint|^level feint/.test(w)) return 'level';
  if (/^head feint/.test(w)) return 'head';
  if (/^(draw|drop the lead hand|show an opening)/.test(w)) return 'draw';
  if (/^switch feint/.test(w)) return 'switch';
  return null;
}

function canonRhythm(word) {
  const w = word.trim();
  if (/^(slow)$/.test(w)) return 'slow';
  if (/^(fast)$/.test(w)) return 'fast';
  if (/^pause$/.test(w)) return 'pause';
  if (/^bounce$/.test(w)) return 'bounce';
  if (/^(rhythm )?break$/.test(w)) return 'break';
  return null;
}

// Parse "my" part: may be "step in 2-3", "slow 1", "fast 1-2-3", "lead 2", "southpaw 2", "1-2-3b"
function parseMine(part) {
  const w = part.trim();
  let m;
  // modifier + combo
  if ((m = w.match(/^(.*?)\s*([1-6]b?(?:-[1-6]b?)*)$/))) {
    const pre = m[1].trim();
    const combo = m[2];
    const out = { combo: combo.split('-'), pre: null, tempo: null, lead: false, southpaw: false };
    if (!pre) return out;
    const mv = canonMove(pre);
    if (mv) { out.pre = mv; return out; }
    const rh = canonRhythm(pre);
    if (rh) { out.tempo = rh; return out; }
    if (pre === 'lead') { out.lead = true; return out; }
    if (pre === 'southpaw') { out.southpaw = true; return out; }
    return null;
  }
  return null;
}

function parseCoach(stepRaw, step, errors) {
  const s = stepRaw.replace(/^c:\s*/, '');
  const flags = {
    stepIn: /\bsteps? in\b/.test(s) || /\brushes\b/.test(s),
    lunge: /\blung(e|es|ing)\b/.test(s),
    pressure: /\bwalks forward\b|\bpressure\b/.test(s),
    follow: /\bfollows\b/.test(s),
    short: /\(short\)|falls short|fall short/.test(s),
    flurry: /\bflurry\b/.test(s),
  };
  const beats = [];
  if (/\bshells? up\b/.test(s)) { beats.push({ type: 'move', actor: 'coach', move: 'shell up', step }); }
  else if (/\bmoves? (sideways|left|right)\b|\bcircles\b/.test(s)) {
    const dir = /right/.test(s) ? 'lateral right' : 'lateral left';
    beats.push({ type: 'move', actor: 'coach', move: dir, step });
  } else if (/\bbacks? (up )?(to|onto) the ropes\b|\bto the ropes\b/.test(s)) {
    beats.push({ type: 'move', actor: 'coach', move: 'to ropes', step });
  } else if (/\bretreats?\b/.test(s)) {
    beats.push({ type: 'move', actor: 'coach', move: 'retreat', step });
  }
  const combos = s.match(/[1-6]b?(?:-[1-6]b?)*/g) || [];
  for (const c of combos) {
    for (const p of c.split('-')) {
      if (!PUNCH_RE.test(p)) { errors.push(`bad coach punch "${p}"`); continue; }
      beats.push({ type: 'incoming', punch: p, defence: null, step, ...pickFlags(flags) });
    }
  }
  if (!beats.length) errors.push(`coach step has no action: "${stepRaw}"`);
  return beats;
}

function pickFlags(f) {
  const o = {};
  for (const k of Object.keys(f)) if (f[k]) o[k] = true;
  return o;
}

function classifyPart(part) {
  const p = part.trim();
  if (!p) return null;
  const f = canonFeint(p);
  if (f) return { kind: 'feint', feint: f };
  // a combo, maybe with a modifier
  if (/[1-6]b?$/.test(p) && !/^(catch|block|roll|slip|parry|pull|elbow)\s+[1-6]b?$/.test(p)) {
    const mine = parseMine(p);
    if (mine) return { kind: 'mine', ...mine };
  }
  // defence that names the punch it answers: "catch 1", "roll 2", "block 3"
  let m;
  if ((m = p.match(/^(.*?)\s+([1-6]b?)$/))) {
    const d = canonDefence(m[1]);
    if (d) return { kind: 'defence', defence: d, ref: m[2] };
  }
  const all = /\b(both|all|everything)\b/.test(p);
  const d = canonDefence(p.replace(/\b(both|all|everything|with the (rear|lead) (glove|hand)|with the (lead|rear) elbow|on the (first|second))\b/g, '').trim());
  if (d) return { kind: 'defence', defence: d, all };
  const mv = canonMove(p);
  if (mv) return { kind: 'move', move: mv };
  const r = canonRhythm(p);
  if (r) return { kind: 'rhythm', tempo: r };
  return null;
}

const SIM_NAMES = {
  'slip right|1': 'SLIP-JAB', 'slip left|1': 'INSIDE SLIP-JAB', 'parry|1': 'PARRY-JAB', 'catch|1': 'CATCH-JAB',
  'dip|1b': 'DIP-JAB', 'step back|1': 'STEP-BACK JAB', 'slip left|2': 'CROSS-COUNTER',
  'slip right|2': 'SLIP-CROSS', 'lean right|5': 'LEAN-UPPERCUT', 'pull|2': 'PULL-COUNTER',
  'shoulder roll|2': 'ROLL-FIRE', 'roll|3': 'ROLL-HOOK', 'slip right|3': 'SLIP-HOOK', 'check pivot|3': 'CHECK HOOK',
};

export function simName(defence, mine) {
  return SIM_NAMES[`${defence}|${mine}`] || `${defence.toUpperCase()} + ${mine}`;
}

// Main entry: parse one sequence string.
export function parseSequence(seq) {
  const errors = [];
  const beats = [];
  const steps = norm(seq).split('→').map((x) => x.trim()).filter(Boolean);
  let pending = []; // incoming beats awaiting a defence

  steps.forEach((stepRaw, step) => {
    if (stepRaw.startsWith('c:')) {
      if (pending.length) {
        // previous coach punches were never defended
        for (const b of pending) if (!b.short) errors.push(`undefended coach ${b.punch} before "${stepRaw}"`);
        pending = [];
      }
      const cb = parseCoach(stepRaw, step, errors);
      for (const b of cb) {
        beats.push(b);
        if (b.type === 'incoming' && !b.short) pending.push(b);
      }
      return;
    }

    const items = stepRaw.split(',').map((x) => x.trim()).filter(Boolean);
    for (const item of items) {
      const parts = item.split('+').map((x) => x.trim()).filter(Boolean);
      const cls = parts.map((p) => {
        const c = classifyPart(p);
        if (!c) errors.push(`cannot read "${p}" in "${stepRaw}"`);
        return c;
      }).filter(Boolean);
      if (!cls.length) continue;

      const defs = cls.filter((c) => c.kind === 'defence');
      const mines = cls.filter((c) => c.kind === 'mine');
      const moves = cls.filter((c) => c.kind === 'move');
      const feints = cls.filter((c) => c.kind === 'feint');
      const rhythms = cls.filter((c) => c.kind === 'rhythm');

      for (const r of rhythms) beats.push({ type: 'rhythm', tempo: r.tempo, step });
      for (const f of feints) beats.push({ type: 'feint', feint: f.feint, reaction: null, step });

      if (pending.length && (defs.length || moves.length)) {
        const def = defs[0];
        const mv = moves[0];
        const defence = def ? def.defence : mv.move;
        const isAll = (def && def.all) || (!def && mv) || (items.length === 1 && pending.length > 1 && !mines.length);
        const targets = isAll ? pending.splice(0, pending.length) : [pending.shift()];
        if (def && def.ref && targets[0] && def.ref !== targets[0].punch) {
          errors.push(`defence "${item}" names ${def.ref} but coach threw ${targets[0].punch}`);
        }
        for (const t of targets) t.defence = defence;
        if (mines.length) {
          // simultaneous: convert the last target into a SIM beat
          const t = targets[targets.length - 1];
          const first = mines[0].combo[0];
          t.type = 'sim';
          t.mine = first;
          t.call = simName(defence, first);
          // remaining punches of my combo follow as hits
          for (const p of mines[0].combo.slice(1)) beats.push({ type: 'hit', punch: p, step });
        }
        // a later defence item in the same step with no more pending: ignore
        continue;
      }

      if (pending.length && mines.length && !defs.length && !moves.length) {
        for (const b of pending) errors.push(`coach ${b.punch} not defended before my ${mines[0].combo.join('-')}`);
        pending = [];
      }
      if (!pending.length && defs.length && !mines.length && !moves.length) {
        // a defence with no attack (e.g. "shoulder roll" practised as rhythm) is invalid
        errors.push(`defence "${item}" has no coach punch to answer`);
      }

      for (const mv of moves) {
        if (mines.length) continue; // handled as a moving punch below
        beats.push({ type: 'move', actor: 'me', move: mv.move, step });
      }
      for (const m of mines) {
        if (m.pre) beats.push({ type: 'move', actor: 'me', move: m.pre, step, withPunch: true });
        m.combo.forEach((p, i) => {
          if (!PUNCH_RE.test(p)) { errors.push(`bad punch "${p}"`); return; }
          const b = { type: 'hit', punch: p, step };
          if (i === 0 && moves.length) b.move = moves[0].move;
          if (m.tempo) b.tempo = m.tempo;
          if (m.lead) b.leadRight = true;
          if (m.southpaw) b.switched = true;
          beats.push(b);
        });
      }
    }
  });

  for (const b of pending) if (!b.short) errors.push(`coach ${b.punch} never defended`);

  // feints: what does the coach do? bite if the next beat is a coach attack, otherwise react by type
  beats.forEach((b, i) => {
    if (b.type !== 'feint') return;
    const nxt = beats[i + 1];
    if (nxt && (nxt.type === 'incoming' || nxt.type === 'sim')) b.reaction = 'bite';
    else if (b.feint === 'level' || b.feint === '1b' || b.feint === '2b') b.reaction = 'drop';
    else if (b.feint === 'draw') b.reaction = 'bite';
    else if (b.feint === 'foot') b.reaction = 'flinch';
    else b.reaction = 'guard';
  });
  return { beats, errors };
}

export function parseDrill(drill) {
  const alts = splitAlternatives(drill.seq);
  const all = alts.map((s) => parseSequence(s));
  return {
    alternatives: all.map((a) => a.beats),
    errors: all.flatMap((a, i) => a.errors.map((e) => `[${drill.id} alt ${i}] ${e}`)),
  };
}

export function validateBeat(b) {
  const errs = [];
  switch (b.type) {
    case 'hit':
      if (!PUNCH_RE.test(b.punch)) errs.push('hit punch invalid');
      break;
    case 'incoming':
      if (!PUNCH_RE.test(b.punch)) errs.push('incoming punch invalid');
      if (!b.short && !b.defence) errs.push('incoming without defence');
      if (b.defence && !(ALLOWED_DEFENCE[b.punch] || []).includes(b.defence)) errs.push(`defence ${b.defence} wrong vs ${b.punch}`);
      break;
    case 'sim':
      if (!PUNCH_RE.test(b.punch) || !PUNCH_RE.test(b.mine)) errs.push('sim punches invalid');
      if (!b.defence) errs.push('sim without defence');
      if (b.defence && !(ALLOWED_DEFENCE[b.punch] || []).includes(b.defence)) errs.push(`sim defence ${b.defence} wrong vs ${b.punch}`);
      break;
    case 'move':
      if (b.actor === 'coach' ? !COACH_ACTIONS.includes(b.move) : !MOVES.includes(b.move)) errs.push(`move ${b.move} unknown`);
      break;
    case 'feint':
      if (!FEINTS.includes(b.feint)) errs.push(`feint ${b.feint} unknown`);
      break;
    case 'rhythm':
      if (!RHYTHMS.includes(b.tempo)) errs.push(`rhythm ${b.tempo} unknown`);
      break;
    default:
      errs.push(`unknown beat type ${b.type}`);
  }
  return errs;
}

export function beatTypesOf(beats) {
  const t = new Set();
  for (const b of beats) {
    if (b.type === 'hit') t.add(b.move ? 'movement' : 'hit');
    else if (b.type === 'incoming') t.add('incoming');
    else if (b.type === 'sim') t.add('simultaneous');
    else if (b.type === 'move') t.add('movement');
    else if (b.type === 'feint') t.add('feint');
    else if (b.type === 'rhythm') t.add('rhythm');
  }
  return [...t];
}

// ---- Calls: what is shown and spoken ----

export function punchCall(p) { return String(p).toUpperCase(); }

export function speakCombo(punches) {
  return punches.map((p) => {
    const n = NUM_WORDS[p[0]];
    return p.endsWith('b') ? `${n} body` : n;
  }).join(', ');
}

export const DEF_CALL = {
  'slip left': 'SLIP LEFT', 'slip right': 'SLIP RIGHT', roll: 'ROLL', 'roll left': 'ROLL', 'roll right': 'ROLL', 'roll out left': 'ROLL OUT LEFT', 'roll out right': 'ROLL OUT RIGHT',
  pull: 'PULL', catch: 'CATCH', parry: 'PARRY', block: 'BLOCK', 'shoulder roll': 'SHOULDER ROLL', elbow: 'ELBOW',
  shell: 'SHELL UP', dip: 'DIP', 'lean right': 'LEAN', 'lean left': 'LEAN', forearm: 'FOREARM',
  'step back': 'STEP BACK', 'pivot left': 'PIVOT', 'pivot right': 'PIVOT RIGHT', 'step off left': 'STEP OFF',
  'step off right': 'STEP OFF RIGHT', 'side-step left': 'SIDE-STEP LEFT', 'side-step right': 'SIDE-STEP RIGHT',
  'l-step': 'L-STEP', 'l-step right': 'L-STEP RIGHT', 'check pivot': 'CHECK HOOK',
};
export function defenceCall(d) { return DEF_CALL[d] || String(d).toUpperCase(); }

export const MOVE_CALL = {
  'step back': 'STEP BACK', 'step in': 'STEP IN', 'pivot left': 'PIVOT', 'pivot right': 'PIVOT RIGHT', 'pivot 90': 'PIVOT 90', 'pivot 90 right': 'PIVOT 90 RIGHT', 'check pivot': 'CHECK HOOK',
  'l-step': 'L-STEP', 'l-step right': 'L-STEP RIGHT', 'side-step left': 'SIDE-STEP LEFT', 'side-step right': 'SIDE-STEP RIGHT',
  'step off left': 'STEP OFF 45', 'step off right': 'STEP OFF 45 RIGHT', 'switch step': 'SWITCH', 'bounce in': 'BOUNCE IN',
  'bounce out': 'BOUNCE OUT', 'step across left': 'CUT HIM OFF', 'step across right': 'CUT HIM OFF', 'step left': 'STEP LEFT',
  'step right': 'STEP RIGHT', 'step around': 'STEP AROUND',
};
export function moveCall(m) { return MOVE_CALL[m] || String(m).toUpperCase(); }

export const FEINT_CALL = { '1': 'FEINT 1', '2': 'FEINT 2', '3': 'FEINT 3', '1b': 'FEINT BODY', '2b': 'FEINT BODY', shoulder: 'SHOULDER FEINT', hand: 'HAND FEINT', foot: 'STOMP FEINT', level: 'LEVEL FEINT', head: 'HEAD FEINT', draw: 'SHOW IT', switch: 'SWITCH FEINT' };
export function feintCall(f) { return FEINT_CALL[f] || 'FEINT'; }

// Human-readable summary of a beat list, e.g. "1-2 · ROLL · 2"
export function summarise(beats) {
  const out = [];
  let combo = [];
  const flush = () => { if (combo.length) { out.push(combo.join('-')); combo = []; } };
  let lastStep = -1;
  for (const b of beats) {
    if (b.step !== lastStep) { flush(); lastStep = b.step; }
    if (b.type === 'hit') combo.push(b.punch);
    else {
      flush();
      if (b.type === 'incoming') out.push(`C:${b.punch}${b.defence ? '›' + defenceCall(b.defence) : ''}`);
      else if (b.type === 'sim') out.push(`C:${b.punch}›${b.call}`);
      else if (b.type === 'move') out.push(b.actor === 'coach' ? `C:${b.move.toUpperCase()}` : moveCall(b.move));
      else if (b.type === 'feint') out.push(feintCall(b.feint));
      else if (b.type === 'rhythm') out.push(b.tempo.toUpperCase());
    }
  }
  flush();
  return out.join(' · ');
}

// Swap left/right for southpaw display
export function mirrorText(s) {
  return String(s).replace(/\b(LEFT|RIGHT|left|right|Left|Right)\b/g, (w) => {
    const map = { LEFT: 'RIGHT', RIGHT: 'LEFT', left: 'right', right: 'left', Left: 'Right', Right: 'Left' };
    return map[w];
  });
}
