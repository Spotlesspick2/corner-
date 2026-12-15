// CONTENT LIBRARY: turns the drill data into lessons (with variations), builds the course map and search.
import philly from '../../data/drills/philly.js';
import highguard from '../../data/drills/highguard.js';
import counterjab from '../../data/drills/counterjab.js';
import course from '../../data/drills/course.js';
import technique from '../../data/drills/technique.js';
import cuban from '../../data/drills/cuban.js';
import soviet from '../../data/drills/soviet.js';
import inside from '../../data/drills/inside.js';
import { COUNTERS, EXIT_MOVE, replyFor } from '../../data/counters.js';
import { SCHOOLS, GUARDS, MODULES, STYLES } from '../../data/course.js';
import { COACHES } from '../../data/coaches.js';
import { PUNCH_TECH, DEF_TECH, MOVE_TECH, FEINT_TECH } from '../../data/technique.js';
import { parseSequence, splitAlternatives, beatTypesOf, PUNCH_NAMES, defenceCall, summarise } from '../core/notation.js';

export const DRILL_SOURCES = { philly, highguard, counterjab, course, technique, cuban, soviet, inside };

const GUARD_SCHOOL = { high: 'highguard', philly: 'philly' };
const GENERATED_COUNTER_GUARDS = ['high', 'philly', 'peekaboo', 'long'];

// Pad lesson plan (seconds): MY TURN medium → fast → mixed, with short rests
export const PAD_PLAN = { medium: 60, fast: 60, mixed: 75, rest: 20 };
const PAD_MINUTES = Math.round((PAD_PLAN.medium + PAD_PLAN.fast + PAD_PLAN.mixed + 2 * PAD_PLAN.rest + 40) / 60);

function parseAlts(seq) {
  return splitAlternatives(seq).map((s) => parseSequence(s));
}
function lastCombo(beats) {
  for (let i = beats.length - 1; i >= 0; i--) {
    const b = beats[i];
    if (b.type === 'hit') return beats.filter((x) => x.step === b.step && x.type === 'hit').map((x) => x.punch);
    if (b.type === 'sim') return [b.mine];
    if (b.type === 'incoming') return null; // ends on his attack: no fire-back variant
  }
  return null;
}
function endsWithMyMove(beats) {
  const b = beats[beats.length - 1];
  return !!(b && b.type === 'move' && b.actor === 'me');
}

function makeLesson(d, over = {}) {
  const seq = over.seq || d.seq;
  const alts = parseAlts(seq);
  const errors = alts.flatMap((a) => a.errors);
  const beats = alts.flatMap((a) => a.beats);
  const types = new Set(beatTypesOf(beats));
  const coach = d.coach || SCHOOLS[d.school]?.coach || 'eli';
  return {
    kind: 'pads',
    id: over.id || d.id,
    baseId: d.id,
    base: !over.variant,
    variant: over.variant || null,
    name: over.name || d.name,
    note: over.note || null,
    school: d.school,
    guard: d.guard,
    level: over.level || d.level,
    coach,
    seq,
    alts: alts.map((a) => a.beats),
    errors,
    continuous: !!d.continuous,
    pace: over.pace || 'medium',
    tags: [...(d.tags || []), ...(over.tags || [])],
    units: [...(d.units || []), ...(over.units || [])],
    types,
    script: {
      timing: d.timing, key: d.key, mistake: d.mistake, cue: d.cue, why: d.why, fight: d.fight, bd: d.bd || {},
      extra: over.extra || null,
    },
    minutes: PAD_MINUTES,
    equipment: 'None',
    where: 'Home or gym',
  };
}

// Variations: faster version, exit added, coach counter added, plus any written variations.
function expand(d) {
  const out = [makeLesson(d)];
  const altBeats = parseAlts(d.seq).map((a) => a.beats);
  for (const v of d.vars || []) {
    if (v === 'fast') {
      out.push(makeLesson(d, { id: d.id + '-fast', variant: 'fast', name: d.name + ' · fast', pace: 'fast', level: Math.min(4, d.level + 1),
        note: 'Same drill at fight speed: shorter gaps, quicker counters, less time to think.' }));
    } else if (v === 'exit') {
      if (altBeats.every(endsWithMyMove)) continue;
      const mv = EXIT_MOVE[d.guard] || 'pivot left';
      const seq = splitAlternatives(d.seq).map((s, i) => (endsWithMyMove(altBeats[i]) ? s : `${s} → ${mv}`)).join(' · ');
      out.push(makeLesson(d, { id: d.id + '-exit', variant: 'exit', name: `${d.name} · ${mv === 'l-step' ? 'L-step' : mv} out`, seq, tags: ['exit', mv],
        note: `Never stay in front after you score: finish with ${mv === 'l-step' ? 'an L-step' : 'a ' + mv} so his answer hits air.` }));
    } else if (v === 'counter') {
      const parts = [];
      let why = '';
      splitAlternatives(d.seq).forEach((s, i) => {
        const combo = lastCombo(altBeats[i]);
        if (!combo) { parts.push(s); return; }
        const r = replyFor(combo, d.guard, 0);
        why = why || r.why;
        parts.push(`${s} → ${r.seq}`);
      });
      if (!why) continue;
      out.push(makeLesson(d, { id: d.id + '-counter', variant: 'counter', name: d.name + ' · he fires back', seq: parts.join(' · '), level: Math.min(4, d.level + 1),
        tags: ['counter the counter', 'fire back'], units: ['counter-counter'],
        note: `${why} Defend it and land the return: counter the counter.` }));
    } else if (typeof v === 'object') {
      out.push(makeLesson(d, { id: `${d.id}-${v.suf}`, variant: v.suf, name: v.name, seq: v.seq, note: v.note, level: v.level || d.level }));
    }
  }
  return out;
}

// Generated "defence against every punch" lessons, straight from the counters table.
function counterTableLessons() {
  const out = [];
  const punchName = (p) => (p.endsWith('b') ? PUNCH_NAMES[p[0]] + ' to the body' : PUNCH_NAMES[p]);
  for (const g of GENERATED_COUNTER_GUARDS) {
    const tbl = COUNTERS[g];
    for (const p of Object.keys(tbl)) {
      tbl[p].forEach(([def, counters, note], i) => {
        const counter = counters[0];
        const name = `vs the ${punchName(p)}: ${defenceCall(def).toLowerCase()}, ${counter}`;
        const unit = def === 'shoulder roll' ? 'roll-fire' : def === 'catch' || def === 'parry' ? 'catch-shoot' : def === 'pull' ? 'pull-counter'
          : ['block', 'elbow', 'forearm'].includes(def) ? 'block-return' : def === 'slip left' && p === '1' ? 'cross-counter'
            : def.startsWith('slip') && /b$/.test(counter.split('-')[0]) ? 'slip-rip' : def.startsWith('slip') ? 'slip-counter'
              : def.startsWith('roll') ? 'rolling' : def === 'step back' ? 'step-back' : 'defence';
        const lead = p === '1' && def === 'dip' ? ['slip-jab'] : [];
        const d = {
          id: `ct-${g}-${p}-${i}`, name: name[0].toUpperCase() + name.slice(1), school: 'counters', guard: g,
          level: i === 0 ? 2 : 3, coach: g === 'philly' ? 'eli' : g === 'peekaboo' ? 'mack' : 'askar',
          seq: `C: ${p} → ${def} → ${counter}`,
          tags: ['counter', def, punchName(p)], units: ['vs-every', unit, ...lead],
          timing: `${defenceCall(def)} as his ${punchName(p)} arrives; ${counter} leaves before his hand is home.`,
          key: [note, `${DEF_TECH[def]?.how || MOVE_TECH[def] || ''}`.trim(), `Return ${counter} straight away, then hands home.`].filter(Boolean),
          mistake: DEF_TECH[def]?.mistake || 'Defending and not answering.',
          cue: `${defenceCall(def).toLowerCase()} — ${counter}!`,
          why: note,
          fight: `The textbook ${GUARDS[g] || g} answer to the ${punchName(p)}.`,
          bd: { purpose: `Make the ${GUARDS[g] || g} answer to the ${punchName(p)} automatic.`, setup: 'Invite the punch by showing the target, then make him pay.', reactions: 'He will start to feint it: defend only the real one.' },
          vars: i === 0 ? ['fast'] : [],
        };
        if (counters.length > 1) d.vars.push({ suf: 'alt', name: `${d.name} · or ${counters[1]}`, seq: `C: ${p} → ${def} → ${counters[1]}`, note: `Same defence, different return: ${counters[1]}.` });
        out.push(...expand(d));
      });
    }
  }
  return out;
}

// ---------- build ----------
let LESSONS = null;
let BY_ID = null;

export function lessons() {
  if (LESSONS) return LESSONS;
  const list = [];
  for (const src of Object.values(DRILL_SOURCES)) for (const d of src) list.push(...expand(d));
  list.push(...counterTableLessons());
  for (const l of list) l.text = searchText(l);
  LESSONS = list;
  BY_ID = new Map(list.map((l) => [l.id, l]));
  return list;
}
export function lesson(id) { lessons(); return BY_ID.get(id) || null; }
export function baseDrills() { return lessons().filter((l) => l.base); }

function searchText(l) {
  const sch = SCHOOLS[l.school];
  const parts = [l.name, sch?.name, sch?.short, GUARDS[l.guard], l.seq, l.script.cue, l.note, ...(l.tags || []), ...(l.units || []).map((u) => u.replace(/-/g, ' ')),
    COACHES[l.coach]?.name, COACHES[l.coach]?.nick, `level ${l.level}`, summarise(l.alts.flat())];
  return parts.filter(Boolean).join(' | ').toLowerCase().replace(/[-–—]/g, ' ');
}

// ---------- matching (course map) ----------
export function matches(l, m, ctx = {}) {
  if (!m) return false;
  if (Array.isArray(m)) return m.some((x) => matches(l, x, ctx));
  if (m.kind && l.kind !== m.kind) return false;
  if (m.school && l.school !== m.school) return false;
  if (m.guard && l.guard !== m.guard) return false;
  if (m.level && l.level !== m.level) return false;
  if (m.base === true && !l.base) return false;
  if (m.base === false && l.base) return false;
  if (m.units && !m.units.some((u) => l.units.includes(u))) return false;
  if (m.notUnits && m.notUnits.some((u) => l.units.includes(u))) return false;
  if (m.tags && !m.tags.some((t) => l.tags.includes(t))) return false;
  if (m.ids && !m.ids.includes(l.id)) return false;
  if (m.beat && !l.types.has(m.beat)) return false;
  if (m.needsWork && !(ctx.needsWork && ctx.needsWork.has(l.id))) return false;
  if (m.fav && !(ctx.favs && ctx.favs.has(l.id))) return false;
  return true;
}
export function select(m, ctx) { return lessons().filter((l) => matches(l, m, ctx)); }

// How hard a drill is, so lists start with the basics and build up: the jab, then the 1-2, then longer
// combinations, then defence, footwork and counters, then the fast and fire-back variants. Level first.
export function difficulty(l) {
  const a = (l.alts && l.alts[0]) || [];
  let s = (l.level || 1) * 100;
  for (const b of a) {
    if (b.type === 'hit' || b.type === 'sim') s += 6 + (String(b.punch || b.mine || '').endsWith('b') ? 2 : 0) + (/[3-6]/.test(String(b.punch || b.mine || '')[0]) ? 2 : 0);
    else if (b.type === 'incoming') s += 9;
    else if (b.type === 'move') s += 5;
    else if (b.type === 'feint') s += 7;
    else s += 3;
  }
  if (l.alts && l.alts.length > 1) s += 4 * Math.min(4, l.alts.length - 1);
  if (l.continuous) s += 10;
  if (l.variant === 'fast') s += 25;
  else if (l.variant === 'counter') s += 20;
  else if (l.variant) s += 8;
  return s;
}
export function easyFirst(list) {
  return list.map((l, i) => [difficulty(l), i, l]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((x) => x[2]);
}

export function module(id) { return MODULES.find((m) => m.id === id) || null; }
export function unit(modId, unitId) { const m = module(modId); return m && m.units ? m.units.find((u) => u.id === unitId) || null : null; }
export function unitLessons(u, ctx) {
  if (!u.sections) return [];
  const seen = new Set();
  const out = [];
  for (const s of u.sections) for (const l of select(s.match, ctx)) if (!seen.has(l.id)) { seen.add(l.id); out.push(l); }
  return out;
}
export function moduleLessons(m, ctx) {
  const seen = new Map();
  for (const u of m.units || []) for (const l of unitLessons(u, ctx)) seen.set(l.id, l);
  return [...seen.values()];
}
// Where does a lesson live in the course map? (for breadcrumbs and the coverage test)
export function placesOf(l) {
  const out = [];
  for (const m of MODULES) for (const u of m.units || []) for (const s of u.sections || []) {
    if (s.match && (s.match.needsWork || s.match.fav)) continue;
    if (matches(l, s.match)) out.push({ module: m.id, unit: u.id, section: s.title });
  }
  return out;
}

// ---------- search ----------
const SYNONYMS = [[/\bcheck hook\b/, 'check hook'], [/\bshoulder ?roll\b/, 'shoulder roll'], [/\bphilly\b/, 'philly'], [/\bhook\b/, 'hook'],
  [/\bjab\b/, 'jab'], [/\bcross\b/, 'cross'], [/\buppercut\b/, 'uppercut'], [/\bl ?step\b/, 'l step']];
export function search(q, filters = {}, ctx = {}) {
  const query = String(q || '').toLowerCase().replace(/[-–—]/g, ' ').trim();
  let pool = lessons().filter((l) => passFilters(l, filters, ctx));
  if (!query) return easyFirst(pool);
  const phrase = SYNONYMS.find(([re]) => re.test(query));
  const tokens = query.split(/\s+/).filter(Boolean);
  const scored = [];
  for (const l of pool) {
    if (!tokens.every((t) => l.text.includes(t))) continue;
    let s = 0;
    const name = l.name.toLowerCase().replace(/[-–—]/g, ' ');
    if (name.includes(query)) s += 10;
    if (phrase && l.text.includes(phrase[1])) s += 3;
    if (l.tags.some((t) => t === query)) s += 6;
    if (l.base) s += 2;
    s -= l.level * 0.1;
    scored.push([s, l]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.map((x) => x[1]);
}

export function passFilters(l, f, ctx = {}) {
  if (f.school && l.school !== f.school) return false;
  if (f.guard && l.guard !== f.guard) return false;
  if (f.level && l.level !== +f.level) return false;
  if (f.type && !l.types.has(f.type)) return false;
  if (f.minutes && l.minutes > +f.minutes) return false;
  if (f.equipment && f.equipment !== 'any' && l.equipment !== f.equipment && l.equipment !== 'None') return false;
  if (f.where && f.where !== 'any' && !l.where.toLowerCase().includes(f.where)) return false;
  if (f.mastery !== undefined && f.mastery !== '' && f.mastery !== null) {
    const r = ctx.mastery ? ctx.mastery(l.id) : 0;
    if (f.mastery === 'new' && r !== 0) return false;
    if (f.mastery === 'low' && !(r >= 1 && r <= 3)) return false;
    if (f.mastery === 'high' && r < 4) return false;
  }
  if (f.fav && !(ctx.favs && ctx.favs.has(l.id))) return false;
  if (f.baseOnly && !l.base) return false;
  return true;
}

// Pool for free pads / mixed rounds
export function pool(f = {}, ctx = {}) {
  let list = lessons().filter((l) => l.kind === 'pads' && !l.continuous);
  if (f.school) list = list.filter((l) => l.school === f.school);
  if (f.guard) list = list.filter((l) => l.guard === f.guard);
  if (f.units) { const u = String(f.units).split(','); list = list.filter((l) => u.some((x) => l.units.includes(x))); }
  if (f.beat) list = list.filter((l) => l.types.has(f.beat));
  if (f.level) list = list.filter((l) => l.level <= +f.level);
  if (f.needsWork && ctx.needsWork) list = list.filter((l) => ctx.needsWork.has(l.id));
  return list;
}

// Auto Coach: every pad drill in a style folder, up to my level (all levels if that leaves too few)
export function stylePool(styleId, level = 3) {
  const st = STYLES.find((x) => x.id === styleId) || STYLES[STYLES.length - 1];
  const all = lessons().filter((l) => l.kind === 'pads' && !l.continuous && matches(l, st.pool));
  const upTo = all.filter((l) => l.level <= +level);
  return upTo.length >= 8 ? upTo : all;
}

// ---------- breakdown: drill script first, then technique notes for each element ----------
export function breakdown(l) {
  const bd = l.script.bd || {};
  const beats = l.alts.flat();
  const punches = new Set(), defs = new Set(), moves = new Set(), feints = new Set();
  let body = false;
  for (const b of beats) {
    if (b.type === 'hit') { punches.add(b.punch[0]); if (b.punch.endsWith('b')) body = true; if (b.move) moves.add(b.move); }
    if (b.type === 'sim') { punches.add(b.mine[0]); if (b.mine.endsWith('b')) body = true; if (b.defence) defs.add(b.defence); }
    if (b.type === 'incoming' && b.defence) (DEF_TECH[b.defence] ? defs : moves).add(b.defence);
    if (b.type === 'move' && b.actor === 'me') moves.add(b.move);
    if (b.type === 'feint') feints.add(b.feint);
  }
  const P = [...punches].sort().map((k) => PUNCH_TECH[k]).filter(Boolean);
  const D = [...defs].map((k) => DEF_TECH[k]).filter(Boolean);
  const join = (own, extra) => [own, ...extra].filter(Boolean);
  const sec = (title, own, extra) => ({ title, lines: join(own, extra) });
  return [
    sec('Purpose', bd.purpose, []),
    sec('Timing', bd.timing || l.script.timing, []),
    sec('Feet', bd.feet, [...P.map((p) => `${p.name}: ${p.feet}`), ...D.map((d) => `${d.name}: ${d.feet}`), ...[...moves].map((m) => `${m[0].toUpperCase() + m.slice(1)}: ${MOVE_TECH[m] || ''}`), ...(body ? [`Body shots: ${PUNCH_TECH.body.feet}`] : [])].slice(0, bd.feet ? 3 : 6)),
    sec('Hips', bd.hips, P.map((p) => `${p.name}: ${p.hips}`).slice(0, bd.hips ? 2 : 4)),
    sec('Hands', bd.hands, (() => { const x = [...P.map((p) => `${p.name}: ${p.hands}`), ...D.map((d) => `${d.name}: ${d.how}`)].slice(0, bd.hands ? 3 : 6); return x.length ? x : ['Hands stay up on the face the whole time: no reaching or dropping them while you move.']; })()),
    sec('Head', bd.head, D.map((d) => `${d.name}: ${d.head}`).concat(P.slice(0, 2).map((p) => `${p.name}: ${p.head}`)).slice(0, bd.head ? 2 : 4)),
    sec('Breathing', bd.breathing || 'Short sharp exhale on every punch; breathe through the defence, never hold it.', []),
    sec('Back to guard', bd.guard || 'Every punch comes back on the same line it went out; finish in your guard, ready for his answer.', []),
    sec('Mistakes', bd.mistakes || l.script.mistake, [...P, ...D].map((x) => `${x.name}: ${x.mistake}`).slice(0, 3)),
    sec('Feints', null, [...feints].map((f) => FEINT_TECH[f]).filter(Boolean)),
    sec('Set-up in a fight', bd.setup || l.script.fight, []),
    sec('How opponents react', bd.reactions, []),
  ].filter((s) => s.lines.length);
}

export function schoolName(id) { return SCHOOLS[id]?.short || id; }
export function guardName(id) { return GUARDS[id] || id; }
export function coachOf(l) { return COACHES[l.coach] || COACHES.eli; }

// Content counts for summaries and the volume test
export function counts() {
  const all = lessons();
  const pads = all.filter((l) => l.kind === 'pads');
  const counterUnits = ['check-hook', 'pull-counter', 'roll-fire', 'catch-shoot', 'cross-counter', 'slip-jab', 'slip-rip', 'lead-uppercut', 'step-back', 'block-return', 'counter-counter', 'drawing', 'vs-every', 'slip-counter'];
  return {
    pads: pads.length,
    base: pads.filter((l) => l.base).length,
    counter: pads.filter((l) => l.units.some((u) => counterUnits.includes(u)) || l.types.has('simultaneous')).length,
    bySchool: Object.fromEntries(Object.keys(SCHOOLS).map((s) => [s, pads.filter((l) => l.school === s).length]).filter(([, n]) => n)),
    errors: all.filter((l) => l.errors.length).map((l) => [l.id, l.errors]),
  };
}

// A one-off pad drill built from a sequence (sparring: "drill the counter" to a bot's mistake).
// d: { id, name, seq, guard, coach, key[], mistake, cue, why, fight }
export function customLesson(d) {
  const l = makeLesson({ school: 'counters', level: 3, tags: ['sparring'], units: [], timing: d.timing || d.why || '', bd: {}, ...d });
  return l.errors.length ? null : l;
}
