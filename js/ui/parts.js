// Session parts: one way to run any piece of a built session (a programme session, Today's session) in the mode
// that already does it best, and to know when it got done. Camp parts (warm-up, finisher, cool-down, a whole
// Conditioning Camp session), breathing, shadow or bag rounds and footwork run as overlays here and call back;
// drills, pad rounds and defence rounds run in the player, which comes back to the page (history.back), and the
// page then checks the training log ("the flow").
import * as S from '../core/store.js';
import { homeSession } from '../../data/conditioning.js';
import { ageSession } from '../core/camp.js';
import { ageBand } from '../../data/age.js';
import { allRoundThemes } from '../../data/rounds.js';
import { footPlan } from '../core/feet.js';
import { freshSeed } from '../core/rng.js';
import { runCamp } from './conditioning.js';
import { runRounds, roundsPlan } from './rounds.js';
import { runPlan, prePlan } from './mind.js';
import { runFootwork } from './footwork.js';

// ---------- the flow ----------
const FLOW = 'corner.partflow';
export function readFlow() {
  try { const f = JSON.parse(sessionStorage.getItem(FLOW) || 'null'); return f && Date.now() - f.t < 3 * 3600e3 ? f : null; } catch (e) { return null; }
}
function setFlow(f) { try { sessionStorage.setItem(FLOW, JSON.stringify({ ...f, t: Date.now() })); } catch (e) { /* */ } }
export function clearFlow() { try { sessionStorage.removeItem(FLOW); } catch (e) { /* */ } }
export const inFlow = () => !!readFlow();
// back on the page: the part that was running in the player, if it got done ({ part, lesson }), else null
export function settle(scope, key) {
  const f = readFlow();
  if (!f || f.scope !== scope || f.key !== key) return null;
  clearFlow();
  const log = S.progress().log.filter((e) => (e.time || 0) >= f.t);
  let ok = false;
  if (f.kind === 'tech') ok = log.some((e) => e.id === f.lesson);
  else if (f.kind === 'pads') ok = log.some((e) => e.id === f.done);
  else if (f.kind === 'def') ok = log.some((e) => String(e.id).startsWith('defence:'));
  return ok ? { part: f.part, lesson: f.lesson || null } : null;
}

// ---------- No equipment and your age, on every camp part ----------
export function partCamp(s) {
  const st = S.settings();
  let x = s;
  if (st.campHome) x = homeSession(x);
  if (st.age) {
    x = ageSession(x, st.age);
    const band = ageBand(st.age);
    if (band && band.warmExtra && /warm/.test(x.id)) x = { ...x, blocks: x.blocks.map((b, i) => (i || !b.list ? b : { ...b, list: b.list.map((e, j) => (j ? e : [e[0], e[1] + band.warmExtra, ...e.slice(2)])) })) };
  }
  return x;
}
export const equipOf = () => (S.settings().campHome ? 'shadow' : S.settings().progEquip || 'bag');
export function themeFor(id) {
  const all = allRoundThemes();
  // no reflex bag with No equipment ticked: the shadow version of the same idea
  if (id.startsWith('reflex') && S.settings().campHome) id = id === 'reflex-slip' ? 'counter' : 'jab';
  return all.find((t) => t.id === id) || all[0];
}

// ---------- run one part ----------
// part: { kind, ... } (below). where: { scope, key, part } names it for the flow. onDone(ok) for overlay parts.
// Returns the running overlay (with .stop()) or null when the player took over.
export function launch(part, where, onDone) {
  const done = (ok) => onDone && onDone(!!ok);
  switch (part.kind) {
    case 'camp': return runCamp(partCamp(part.session), { onDone: done });
    case 'calm': return runPlan(prePlan(part.word || 'Calm'), () => done(true));
    case 'rounds': {
      const t = themeFor(part.theme), equip = t.id.startsWith('reflex') ? 'shadow' : part.equip || equipOf();
      return runRounds(roundsPlan(t.id, equip, { rounds: part.rounds || 3, work: part.work, rest: part.rest,
        light: part.light || S.settings().pace === 'slow', level: Math.min(part.level || 4, S.settings().level || 3) }), { equip, onDone: done });
    }
    case 'feet': {
      const st = S.settings();
      const cfg = { rounds: part.rounds || 2, work: part.work || 90, rest: part.rest || 30, tempo: st.feetTempo || (st.level <= 2 || st.pace === 'slow' ? 0.8 : 1), space: st.feetSpace || 3, southpaw: !!st.southpaw };
      return runFootwork(footPlan(part.drills, cfg, freshSeed()), { title: part.title || 'Footwork', coach: 'ramon', space: cfg.space, onDone: done });
    }
    case 'tech': {
      setFlow({ ...where, kind: 'tech', lesson: part.lesson.id });
      location.hash = '#/learn/' + part.lesson.id;
      return null;
    }
    case 'pads': {
      const id = `${where.scope}:${where.key}:pads`;
      setFlow({ ...where, kind: 'pads', done: id });
      const q = new URLSearchParams({ ids: part.ids.join(','), rounds: String(part.rounds || 3), work: String(part.work), rest: String(part.rest), title: part.title || 'Pads', done: id });
      location.hash = '#/free?' + q.toString();
      return null;
    }
    case 'def': {
      setFlow({ ...where, kind: 'def' });
      const q = new URLSearchParams({ guard: part.def.guard, level: part.def.level, pace: part.def.pace, rounds: String(part.rounds || 2), work: String(part.work), rest: String(part.rest), title: part.title || 'Defence' });
      location.hash = '#/defence/go?' + q.toString();
      return null;
    }
    default: return null;
  }
}
