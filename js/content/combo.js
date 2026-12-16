// "DEMO ANY COMBO": turns plain words into CORNER notation, e.g.
//   "1 2 shoulder roll 2"            → "1-2 → C: 2 → shoulder roll → 2"   (Philly shell)
//   "jab cross slip left hook"       → "1-2 → C: 2 → slip left → 3"
//   "one two, pivot, three two"      → "1-2 → pivot left → 3-2"
//   "he jabs, check hook, two"       → "C: lunging 1 → check pivot + 3 → 2"
// When you name a defence without saying what he throws, the coach throws the punch that
// defence is really used against (realism rule), e.g. a shoulder roll is for his right hand.
import { parseSequence, ALLOWED_DEFENCE, mirrorText } from '../core/notation.js';

// what he throws when you only name the defence
export const DEF_ATTACK = {
  'shoulder roll': '2', catch: '1', parry: '1', 'slip right': '1', 'slip left': '2', roll: '3', 'roll left': '3', 'roll right': '4',
  pull: '1', block: '3', elbow: '3b', forearm: '6', shell: '3', dip: '1', 'lean right': '1',
};

const WORD_NUM = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', won: '1', to: '2', too: '2', for: '4' };

// longest phrases first
const PHRASES = [
  // coach / his punches
  [/^(?:c:|coach:?|he throws|his|he|opponent throws|they throw)$/, { kind: 'coach' }],
  // punches by name
  [/^(?:straight right|right straight|right hand|rear straight|cross|crosses)$/, { kind: 'punch', p: '2' }],
  [/^(?:jab|jabs|left jab|lead jab)$/, { kind: 'punch', p: '1' }],
  [/^(?:lead hook|left hook|hook|hooks)$/, { kind: 'punch', p: '3' }],
  [/^(?:rear hook|right hook)$/, { kind: 'punch', p: '4' }],
  [/^(?:lead uppercut|left uppercut|lead upper|left upper)$/, { kind: 'punch', p: '5' }],
  [/^(?:rear uppercut|right uppercut|rear upper|right upper|uppercut|upper)$/, { kind: 'punch', p: '6' }],
  [/^(?:to the body|body|downstairs|to body)$/, { kind: 'body' }],
  // defences
  [/^(?:shoulder roll|roll the shoulder|shoulder|philly roll)$/, { kind: 'def', d: 'shoulder roll' }],
  [/^(?:slip left|slip to the left|slip outside the right)$/, { kind: 'def', d: 'slip left' }],
  [/^(?:slip right|slip to the right|slip outside the jab)$/, { kind: 'def', d: 'slip right' }],
  [/^(?:slip)$/, { kind: 'def', d: 'slip' }],
  [/^(?:roll left)$/, { kind: 'def', d: 'roll left' }],
  [/^(?:roll right)$/, { kind: 'def', d: 'roll right' }],
  [/^(?:roll under|roll|duck under|duck|bob and weave|bob)$/, { kind: 'def', d: 'roll' }],
  [/^(?:catch)$/, { kind: 'def', d: 'catch' }],
  [/^(?:parry)$/, { kind: 'def', d: 'parry' }],
  [/^(?:pull back|pull|lean back|pull counter)$/, { kind: 'def', d: 'pull' }],
  [/^(?:elbow block|elbow)$/, { kind: 'def', d: 'elbow' }],
  [/^(?:forearm block|forearm|forearms)$/, { kind: 'def', d: 'forearm' }],
  [/^(?:block|high guard block|cover)$/, { kind: 'def', d: 'block' }],
  [/^(?:shell up|shell)$/, { kind: 'def', d: 'shell' }],
  [/^(?:dip)$/, { kind: 'def', d: 'dip' }],
  [/^(?:lean right|lean)$/, { kind: 'def', d: 'lean right' }],
  // the check hook: the hook thrown as he rushes in, turning right on the lead foot (rear foot round behind
  // to the left) so he carries on past
  [/^(?:check hook|check-hook|check pivot)$/, { kind: 'check' }],
  // footwork
  [/^(?:pivot left|pivot)$/, { kind: 'move', m: 'pivot left' }],
  [/^(?:pivot right)$/, { kind: 'move', m: 'pivot right' }],
  [/^(?:l-step right|l step right)$/, { kind: 'move', m: 'l-step right' }],
  [/^(?:l-step|l step|lstep)$/, { kind: 'move', m: 'l-step' }],
  [/^(?:step back|back out|step out)$/, { kind: 'move', m: 'step back' }],
  [/^(?:step in|step forward)$/, { kind: 'move', m: 'step in' }],
  [/^(?:side-step left|side step left|sidestep left|step left)$/, { kind: 'move', m: 'side-step left' }],
  [/^(?:side-step right|side step right|sidestep right|step right)$/, { kind: 'move', m: 'side-step right' }],
  [/^(?:step off left|angle left)$/, { kind: 'move', m: 'step off left' }],
  [/^(?:step off right|angle right)$/, { kind: 'move', m: 'step off right' }],
  [/^(?:switch step|switch stance|switch)$/, { kind: 'move', m: 'switch step' }],
  // feints
  [/^(?:jab feint|feint jab|feint the jab|feint 1|feint one)$/, { kind: 'feint', f: 'feint 1' }],
  [/^(?:feint 2|feint two|feint the right|right hand feint|feint right)$/, { kind: 'feint', f: 'feint 2' }],
  [/^(?:feint 3|feint three|feint the hook|hook feint)$/, { kind: 'feint', f: 'feint 3' }],
  [/^(?:shoulder feint)$/, { kind: 'feint', f: 'shoulder feint' }],
  [/^(?:level change|level feint|body feint|feint to the body|feint body)$/, { kind: 'feint', f: 'level feint' }],
  [/^(?:stomp|foot feint|stomp feint)$/, { kind: 'feint', f: 'foot feint' }],
  [/^(?:head feint)$/, { kind: 'feint', f: 'head feint' }],
  [/^(?:feint)$/, { kind: 'feint', f: 'feint 1' }],
  // guard words
  [/^(?:philly|philly shell|shoulder roll guard)$/, { kind: 'guard', g: 'philly' }],
  [/^(?:high guard)$/, { kind: 'guard', g: 'high' }],
  [/^(?:peekaboo|peek-a-boo|peek a boo)$/, { kind: 'guard', g: 'peekaboo' }],
];

function tokenize(text) {
  let s = ' ' + String(text || '').toLowerCase()
    .replace(/[–—]/g, '-').replace(/->|=>|>|→/g, ' , ').replace(/[;|/]+/g, ' , ')
    .replace(/\bthen\b|\band then\b|\binto\b|\bfollowed by\b/g, ' , ')
    .replace(/\bc:/g, ' c: ')
    .replace(/(\d)\s*b\b/g, '$1b')
    .replace(/(\d)\s*-\s*(?=\d)/g, '$1 ')
    .replace(/[,.!?]/g, ' , ') + ' ';
  s = s.replace(/\b(one|two|three|four|five|six)\b/g, (w) => WORD_NUM[w]);
  const words = s.split(/\s+/).filter(Boolean);
  const out = [];
  let i = 0;
  while (i < words.length) {
    const w = words[i];
    if ((w === 'double' || w === 'triple') && /^[1-6]b?$|^jab$|^hook$/.test(words[i + 1] || '')) {
      const p = { jab: '1', hook: '3' }[words[i + 1]] || words[i + 1];
      for (let k = 0; k < (w === 'double' ? 2 : 3); k++) out.push({ kind: 'punch', p });
      i += 2; continue;
    }
    if (w === ',' || w === 'and' || w === 'the' || w === 'a' || w === 'then' || w === 'with') { out.push({ kind: 'sep', raw: w }); i++; continue; }
    if (/^[1-6]b?$/.test(w)) { out.push({ kind: 'punch', p: w }); i++; continue; }
    if (/^[1-6](?:b?-[1-6])+b?$/.test(w)) { for (const p of w.split('-')) out.push({ kind: 'punch', p }); i++; continue; }
    let hit = null;
    for (let n = Math.min(4, words.length - i); n >= 1 && !hit; n--) {
      const phrase = words.slice(i, i + n).join(' ');
      for (const [re, tok] of PHRASES) if (re.test(phrase)) { hit = { ...tok, n }; break; }
    }
    if (hit) { out.push(hit); i += hit.n; continue; }
    out.push({ kind: 'unknown', raw: w }); i++;
  }
  return out;
}

// text → { seq, guard, errors, unknown }
export function comboToNotation(text, { guard: defGuard = 'high', southpaw = false } = {}) {
  const toks = tokenize(southpaw ? mirrorText(text) : text);
  const steps = [];
  let guard = null;
  const unknown = [];
  let coachNext = false;
  let cur = null; // current group: { who: 'me'|'coach', punches: [] }
  const flush = () => { if (cur && cur.punches.length) steps.push({ kind: cur.who === 'coach' ? 'coach' : 'combo', punches: cur.punches }); cur = null; };
  for (const t of toks) {
    if (t.kind === 'sep') { if (t.raw === ',') flush(); continue; }
    if (t.kind === 'guard') { guard = t.g; continue; }
    if (t.kind === 'unknown') { unknown.push(t.raw); continue; }
    if (t.kind === 'coach') { flush(); coachNext = true; continue; }
    if (t.kind === 'punch') {
      const who = coachNext ? 'coach' : 'me';
      if (!cur || cur.who !== who) { flush(); cur = { who, punches: [] }; }
      cur.punches.push(t.p);
      continue;
    }
    if (t.kind === 'body') { if (cur && cur.punches.length) { const k = cur.punches.length - 1; if (!cur.punches[k].endsWith('b')) cur.punches[k] += 'b'; } continue; }
    flush();
    coachNext = false;
    if (t.kind === 'def') steps.push({ kind: 'def', d: t.d });
    else if (t.kind === 'move') steps.push({ kind: 'move', m: t.m });
    else if (t.kind === 'check') steps.push({ kind: 'check' });
    else if (t.kind === 'feint') steps.push({ kind: 'feint', f: t.f });
  }
  flush();
  if (!guard) guard = steps.some((s) => s.kind === 'def' && s.d === 'shoulder roll') ? 'philly' : defGuard;
  // build notation, inserting his punch before a defence when it was not given
  const parts = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.kind === 'combo') parts.push(s.punches.join('-'));
    else if (s.kind === 'coach') {
      // his punches, answered by up to one named defence each (missing ones filled with the usual defence)
      const named = [];
      while (named.length < s.punches.length && steps[i + 1] && steps[i + 1].kind === 'def') { named.push(steps[i + 1].d); i++; }
      const offset = s.punches.length - named.length;
      const defs = s.punches.map((q, j) => {
        let d = j >= offset ? named[j - offset] : bestDefence(q, guard);
        if (d === 'slip') d = q[0] === '2' ? 'slip left' : 'slip right';
        if (!(ALLOWED_DEFENCE[q] || []).includes(d)) d = bestDefence(q, guard);
        return d;
      });
      parts.push(`C: ${s.punches.join('-')} → ${defs.join(', ')}`);
    } else if (s.kind === 'def') {
      let d = s.d;
      const p = d === 'slip' ? '1' : DEF_ATTACK[d] || '1';
      if (d === 'slip') d = 'slip right';
      parts.push(`C: ${p} → ${d}`);
    } else if (s.kind === 'check') {
      // only works on a man coming forward: his punches before it become a rush (no defence: the turn is it)
      const prev = steps[i - 1];
      if (prev && prev.kind === 'coach' && parts.length && parts[parts.length - 1].startsWith('C: ')) parts[parts.length - 1] = `C: lunging ${prev.punches.join('-')}`;
      else parts.push('C: lunging 1');
      parts.push('check pivot + 3');
    } else if (s.kind === 'move') parts.push(s.m);
    else if (s.kind === 'feint') parts.push(s.f);
  }
  const seq = parts.join(' → ');
  const errors = [];
  if (!parts.length) errors.push('I could not find any punches, defences or moves in that.');
  else {
    const r = parseSequence(seq);
    errors.push(...r.errors);
  }
  return { seq, guard, errors, unknown };
}

// the defence a coach would teach first against a punch, for a guard
export function bestDefence(p, guard) {
  const k = String(p);
  const body = k.endsWith('b');
  if (body) return 'elbow';
  const t = k[0];
  if (guard === 'philly') return { 1: 'catch', 2: 'shoulder roll', 3: 'block', 4: 'shoulder roll', 5: 'forearm', 6: 'catch' }[t];
  if (guard === 'peekaboo') return { 1: 'slip right', 2: 'slip left', 3: 'roll', 4: 'roll right', 5: 'forearm', 6: 'forearm' }[t];
  return { 1: 'catch', 2: 'block', 3: 'block', 4: 'block', 5: 'forearm', 6: 'forearm' }[t];
}

// does this text look like a combo someone typed (for search)?
export function looksLikeCombo(text) {
  const t = String(text || '').toLowerCase();
  if (!t.trim()) return false;
  const r = comboToNotation(t);
  return !r.errors.length && r.unknown.length <= 1 && /[1-6]|jab|cross|hook|upper|roll|slip|pivot|catch|parry|block|feint/.test(t);
}
