// TODAY: the session for today, built from your week (club, gym, rest and free days), the fight-camp block you are
// in, and your programme. Pure functions: the page (js/ui/today.js) fills in the drills and runs the parts.
import { BLOCKS, DAYS } from '../../data/today.js';
import { campWeek } from './camp.js';
import { dayKind } from './programmes.js';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// the shape of today's session: a list of parts (kinds as in js/ui/parts.js; drills filled in by the page)
// opts: { kind, gym (the gym label), camp (campWeek()), run (a run day) }
export function dayShape({ kind, gym, camp, run = false, day = 1 }) {
  const block = camp && camp.block && BLOCKS[camp.block] ? camp.block : null;
  const deload = !!(camp && camp.deload);
  const last5 = !!(camp && camp.block === 'fight' && camp.daysToFight <= 5);
  // a deload week cuts sets by a third (3 → 2, 2 → 1)
  const r = (n) => (deload ? Math.max(1, Math.round((n * 2) / 3)) : n);
  const warm = (short = true) => ({ id: 'warm', kind: 'warm', short, title: 'Warm-up' });
  const cool = (short = true) => ({ id: 'cool', kind: 'cool', short, title: 'Cool-down: mobility' });
  const tech = (n) => ({ id: 'tech', kind: 'tech', n, title: `Technique: ${n} drill${n > 1 ? 's' : ''}, demo first` });
  const parts = [];
  let title = DAYS[kind].name, plan = DAYS[kind].plan, note = null;
  if (last5) {
    // the last days before the fight: sharp and light, nothing hard
    title = 'Fight week: stay sharp';
    plan = 'Nothing hard now. A few sharp drills, breathing, mobility, and rest.';
    parts.push(warm(), tech(1), { id: 'calm', kind: 'calm', title: 'Calm breathing: 2 minutes' }, cool());
    return { title, plan, parts, deload, last5, note: `${camp.daysToFight} day${camp.daysToFight === 1 ? '' : 's'} to the fight.` };
  }
  if (kind === 'club' || kind === 'spar') {
    parts.push(warm(), tech(2 + (block ? BLOCKS[block].techExtra : 0)));
    if (kind === 'spar') parts.push({ id: 'calm', kind: 'calm', title: 'Pre-spar breathing: just before you spar' });
    parts.push(cool());
  } else if (kind === 'gym') {
    if (block === 'sharpen' && BLOCKS.sharpen.bagHiit && (gym === 'speed' || day === 6)) {
      title = 'Gym day: bag HIIT';
      plan = 'In the sharpen block, bag HIIT replaces the bike sprints: three bag rounds with surges, then max output.';
      parts.push(warm(), { id: 'hiit', kind: 'camp', session: 'special', title: 'Bag HIIT: special endurance rounds' }, cool());
    } else {
      // pads and defence take turns through the week
      const pads = day % 2 === 0;
      parts.push(warm(), pads ? { id: 'pads', kind: 'pads', rounds: r(3), title: `Pads: ${r(3)} rounds` } : { id: 'def', kind: 'def', rounds: r(3), title: `Defence: ${r(3)} rounds` }, cool());
    }
  } else if (kind === 'rest') {
    parts.push(warm(), { id: 'shadow', kind: 'rounds', theme: 'hitmove', rounds: r(2), equip: 'shadow', light: true, title: `Light shadowboxing: ${r(2)} rounds` },
      { id: 'feet', kind: 'feet', rounds: r(2), title: `Footwork: ${r(2)} rounds` }, { id: 'mob', kind: 'camp', session: 'recovery', title: 'Mobility routine' });
  } else {
    parts.push(warm(false), tech(2 + (block ? BLOCKS[block].techExtra : 0)), { id: 'pads', kind: 'pads', rounds: r(3), title: `Pads: ${r(3)} rounds` },
      { id: 'def', kind: 'def', rounds: r(2), title: `Defence: ${r(2)} rounds` }, { id: 'rounds', kind: 'rounds', rounds: r(3), title: `Shadow or bag: ${r(3)} rounds` }, cool(false));
  }
  if (deload) note = 'Deload week: sets cut by a third. Let your body catch up.';
  if (run && kind !== 'rest') note = [note, 'Run day: the run counts as your conditioning.'].filter(Boolean).join(' ');
  return { title, plan, parts, deload, last5, note };
}

// the conditioning for today (a Conditioning Camp session id), or null with the reason
// suggestions: suggestSessions() output, safest first ({ s, score })
export function conditioningFor({ kind, camp, run, suggestions = [] }) {
  const block = camp && camp.block && BLOCKS[camp.block] ? camp.block : null;
  const ok = (id) => { const x = suggestions.find((y) => y.s.id === id); return x && x.score < 2; };
  if (camp && camp.block === 'fight' && camp.daysToFight <= 5) return { id: 'recovery', why: 'Fight week: recovery and mobility only.' };
  if (kind === 'gym') return { id: null, why: 'The gym is your conditioning today.' };
  if (kind === 'club' || kind === 'spar') return run ? { id: ok('fartlek') ? 'fartlek' : null, why: 'Run day: an easy fartlek, well before the club.' } : { id: null, why: 'Club night: the club does the conditioning.' };
  if (kind === 'rest') return { id: null, why: 'Rest day: the mobility routine is in today’s session.' };
  const prefer = block ? BLOCKS[block].cond : suggestions.map((x) => x.s.id);
  const id = prefer.find((x) => ok(x)) || null;
  return { id, why: id ? (block ? `${BLOCKS[block].name} block: ${BLOCKS[block].focus.split('.')[0].toLowerCase()}.` : 'The safest session for your week so far.') : 'Your week is full: rest from conditioning today.' };
}

export function today({ settings, date = new Date() }) {
  const d = date.getDay();
  const sch = settings.schedule || {};
  const kind = dayKind(sch, d);
  const camp = campWeek(settings, date);
  const run = (sch.run || []).includes(d);
  return { day: d, dayName: DAY_NAMES[d], kind, gym: sch.gym ? sch.gym[d] : null, camp: camp && !camp.before && camp.week <= 12 ? camp : null, before: camp && camp.before ? camp : null, run };
}

// the 12-week fight camp starts 83 days before the fight
export function campStartFor(fightDate) {
  const d = new Date(fightDate + 'T00:00:00');
  if (isNaN(d)) return null;
  d.setDate(d.getDate() - 83);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function fightDateOf(start) {
  if (!start) return null;
  const d = new Date(start + 'T00:00:00');
  d.setDate(d.getDate() + 83);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// a deload week: a Conditioning Camp session's sets cut by a third
export function deloaded(s) {
  const c = (n) => Math.max(1, Math.round((n * 2) / 3));
  return { ...s, blocks: s.blocks.map((b) => ({ ...b, ...(b.sets ? { sets: c(b.sets) } : {}), ...(b.rounds ? { rounds: c(b.rounds) } : {}), ...(b.runs ? { runs: Math.max(3, c(b.runs)) } : {}) })) };
}
