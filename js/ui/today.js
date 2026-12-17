// TODAY: a session built from your week, your fight-camp block and your programme. Every session starts with a
// warm-up and ends with a cool-down (your mobility routine: dynamic before, static holds after). Parts run in the
// mode that does them best (js/ui/parts.js) and tick off here. Plus: today's conditioning, your week at a glance,
// the fight-camp switch and a quick diary entry.
import { h, toast } from './dom.js';
import * as S from '../core/store.js';
import * as L from '../content/library.js';
import * as P from '../core/programmes.js';
import * as T from '../core/today.js';
const { deloaded } = T;
import { BLOCKS, BLOCK_ORDER, DAYS } from '../../data/today.js';
import { FOOTWORK } from '../../data/footwork.js';
import { CUE_WORDS } from '../../data/mind.js';
import { GUARDS } from '../../data/course.js';
import { suggestSessions, session as campBase, campSession, checkSession, buildPlanContacts } from '../core/camp.js';
import { launch, settle, themeFor, equipOf } from './parts.js';
import { todayProgramme } from './programmes.js';
import { diaryCard } from './diary.js';
import { workoutForDay } from './gym.js';

const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));
const rerender = () => dispatchEvent(new HashChangeEvent('hashchange'));
const SCOPE = 'today';
let running = null;

// seeded picks: the same drills all day, new ones tomorrow
function seeded(seed) { let x = seed; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }
function pickN(arr, n, rnd) { const a = [...arr], out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; }

// the record of today's parts (a new one each day)
function record() {
  const p = S.progress(), d = S.todayStr();
  if (!p.today || p.today.date !== d) p.today = { date: d, parts: {}, tech: [] };
  return p.today;
}
function mark(id, { lesson, need = 1 } = {}) {
  const r = record();
  if (lesson) { r.tech = [...new Set([...r.tech, lesson])]; r.parts[id] = Math.min(need, r.tech.length); } else r.parts[id] = need;
  S.save();
}

// everything the shape leaves open: which drills, which pads, defence settings, round lengths
function fill(shape, t) {
  const st = S.settings(), rnd = seeded(Number(S.todayStr().replace(/-/g, '')));
  const pst = P.state(S.progress()), prog = pst.active && P.programme(pst.active);
  const pr = prog ? P.progOf(S.progress(), prog.id) : null;
  const nk = prog ? P.nextKey(pr, prog) : null;
  const pplan = nk ? P.sessionPlan(prog, P.parseKey(nk).week, 0, { guard: pr.guard || 'high', level: st.level || 3, pace: st.pace, mastery: S.masteryOf }) : null;
  const lvl = pplan?.level || +st.level || 3;
  // drills: what needs work first, then your programme's week (or both guards at your level)
  const nw = S.needsWork().map((id) => L.lesson(id)).filter((l) => l && l.kind === 'pads' && !l.continuous && l.level <= lvl);
  const focus = pplan ? P.techPool(prog, pplan.week, pplan.guard, pplan.level)
    : L.select([{ guard: 'philly', base: true, kind: 'pads' }, { guard: 'high', base: true, kind: 'pads' }]).filter((l) => !l.continuous && l.level >= Math.max(1, lvl - 1) && l.level <= lvl);
  const padIds = pplan ? pplan.pads : pickN(L.pool({ level: lvl }).filter((l) => l.base), 30, rnd).map((l) => l.id);
  const camp = t.camp, block = camp && camp.block;
  const def = P.fitDefence({ guard: pplan ? pplan.def.guard : 'high',
    level: block === 'learn' ? 'simple' : block === 'build' ? 'mixed' : block === 'sharpen' ? 'hard' : block === 'fight' ? 'simple' : 'mixed',
    pace: block === 'learn' ? 'medium' : block === 'sharpen' || block === 'fight' ? 'fast' : (st.pace || 'medium') }, lvl, st.pace);
  const gymOrRest = t.kind !== 'free';
  const work = gymOrRest ? Math.min(120, +st.roundLen || 120) : (+st.roundLen || 120), rest = gymOrRest ? 30 : (+st.restLen || 60);
  const theme = block === 'learn' ? 'jab' : block === 'build' ? 'volume' : block === 'sharpen' ? 'surge' : block === 'fight' ? 'fast' : ['jab', 'philly', 'highguard', 'counter', 'cuban', 'volume', 'hitmove'][t.day];
  const feet = FOOTWORK.filter((d) => d.level <= lvl && d.opp !== 'centre');
  return shape.parts.map((pt) => {
    const x = { ...pt };
    if (pt.kind === 'tech') x.lessons = [...new Set([...nw.slice(0, 1), ...pickN(focus, pt.n + 1, rnd)])].slice(0, pt.n);
    if (pt.kind === 'pads') Object.assign(x, { ids: padIds, work, rest });
    if (pt.kind === 'def') Object.assign(x, { def, work, rest });
    if (pt.kind === 'rounds') Object.assign(x, { theme: pt.theme || theme, work, rest });
    if (pt.kind === 'feet') Object.assign(x, { drills: feet, work: 90, rest: 30 });
    x.need = pt.kind === 'tech' ? x.lessons.length : 1;
    return x;
  });
}

const mmss = (s) => (s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60} min`);
function detailOf(x) {
  const rr = (n) => `${n} × ${mmss(x.work)}, rest ${x.rest} s`;
  switch (x.kind) {
    case 'warm': return x.short ? 'Dynamic: jog, ankle rocks, diagonal reach, Cossack, skip.' : 'Dynamic: jog, ankle rocks, diagonal reach, thread the needle, Cossack, deep squat, skipping.';
    case 'cool': return 'Static holds: couch stretch, hamstrings, pecs, deep squat. Breathe out into each one.';
    case 'tech': return 'Watch the demo, then drill it on the pads. Rate it when it’s done.';
    case 'pads': return `${rr(x.rounds)}: drills at your level${P.state(S.progress()).active ? ' from your programme' : ''}.`;
    case 'def': return `${rr(x.rounds)} in the Defence Lab · ${x.def.level} · ${x.def.pace} · ${GUARDS[x.def.guard]}.`;
    case 'rounds': { const th = themeFor(x.theme); return `${rr(x.rounds)} · ${th.title}${x.light ? ' at an easy pace' : ''} · ${(x.equip || equipOf()) === 'bag' ? 'heavy bag' : 'shadowboxing'}.`; }
    case 'feet': return `${x.rounds} × 1:30 of floor arrows, mixed drills at your level.`;
    case 'camp': { const s = campBase(x.session); return s ? `${s.blurb.split('.')[0]}.` : ''; }
    case 'calm': return 'Box breathing and your cue word.';
    default: return '';
  }
}
function specOf(x, lesson) {
  const st = S.settings();
  switch (x.kind) {
    case 'warm': return { kind: 'camp', session: P.warmSession(x.short) };
    case 'cool': return { kind: 'camp', session: P.coolSession(x.short) };
    case 'tech': return { kind: 'tech', lesson: lesson || x.lessons.find((l) => !record().tech.includes(l.id)) || x.lessons[0] };
    case 'pads': return { kind: 'pads', ids: x.ids, rounds: x.rounds, work: x.work, rest: x.rest, title: 'Today · pads' };
    case 'def': return { kind: 'def', def: x.def, rounds: x.rounds, work: x.work, rest: x.rest, title: 'Today · defence' };
    case 'rounds': return { kind: 'rounds', theme: x.theme, rounds: x.rounds, work: x.work, rest: x.rest, equip: x.equip, level: st.level };
    case 'feet': return { kind: 'feet', drills: x.drills, rounds: x.rounds, work: x.work, rest: x.rest, title: 'Footwork' };
    case 'camp': { const s = campBase(x.session); return { kind: 'camp', session: { ...s, warm: 'none', cool: 'none' } }; }
    case 'calm': return { kind: 'calm', word: CUE_WORDS[new Date().getDate() % CUE_WORDS.length] };
    default: return null;
  }
}
export function viewToday() {
  const el = h('div', { class: 'today-page' });
  const back = settle(SCOPE, S.todayStr());
  if (back) { mark(back.part, { lesson: back.lesson, need: back.part === 'tech' ? 99 : 1 }); setTimeout(() => toast('Done.'), 300); }
  const draw = () => {
    const st = S.settings(), p = S.progress();
    const t = T.today({ settings: st });
    const shape = T.dayShape({ kind: t.kind, gym: t.gym, camp: t.camp, run: t.run, day: t.day });
    const parts = fill(shape, t);
    const r = record();
    // a tech part's "need" is its drill count
    if (r.parts.tech > (parts.find((x) => x.kind === 'tech') || {}).need) r.parts.tech = parts.find((x) => x.kind === 'tech').need;
    const isDone = (x) => (r.parts[x.id] || 0) >= x.need;
    const nextI = parts.findIndex((x) => !isDone(x));
    const where = (x) => ({ scope: SCOPE, key: S.todayStr(), part: x.id });
    const go = (x, lesson) => {
      const spec = specOf(x, lesson);
      running = launch(spec, where(x), (ok) => { running = null; if (ok) { mark(x.id, { need: x.need }); toast(`${x.title.split(':')[0]} done.`); } rerender(); });
    };
    const chips = [h('span', { class: 'tag gold' }, DAYS[t.kind].name + (t.gym ? ` · ${t.gym}` : '')), t.run ? h('span', { class: 'tag' }, 'Run') : null,
      t.camp ? h('span', { class: 'tag', style: { background: BLOCKS[t.camp.block].colour + '33', color: BLOCKS[t.camp.block].colour } }, `Fight camp · Week ${t.camp.week} · ${BLOCKS[t.camp.block].name}`) : null,
      t.camp && t.camp.deload ? h('span', { class: 'tag' }, 'Deload') : null,
      t.camp ? h('span', { class: 'tag' }, `${t.camp.daysToFight} days to the fight`) : null];
    // the programme: today's session if today is one of its days
    const pst = P.state(p), prog = pst.active && P.programme(pst.active);
    const pdays = prog ? P.weekDays(st.schedule) : [];
    const progToday = prog && pdays.some((d) => d.day === t.day) && !shape.last5;
    const progBox = prog ? h('section', null, h('h2', null, progToday ? 'Your programme session today' : 'Your programme'), todayProgramme(),
      !progToday && pdays.length ? h('p', { class: 'muted small' }, `Programme days: ${pdays.map((d) => d.name).join(', ')}. Today’s session below fits today.`) : null) : null;
    const allDone = nextI < 0;
    // a gym day: the matching workout from the Gym section (lower A, upper B, speed C, full D)
    const gw = t.kind === 'gym' && !shape.last5 ? workoutForDay(t.gym || 'full') : null;
    const gymDone = gw && (p.gym || []).some((e) => e.id === gw.id && e.date === S.todayStr());
    const gymBox = gw ? h('section', { class: 'today-gym' }, h('h2', null, 'Your gym workout'),
      h('a', { class: 'unit camp-card', href: '#/m/gym/' + gw.id }, h('span', { class: 'cc-top' }, h('span', { class: 'cc-n' }, gw.n)),
        h('b', null, gw.title + (gymDone ? ' ✓' : '')), h('span', { class: 'muted small' }, `${gw.mins} min · log every set`))) : null;
    const sess = h('section', { class: 'today-sess' },
      h('h2', null, progToday ? 'Or today’s own session' : `Today’s session: ${shape.title}`),
      h('p', null, shape.plan), shape.note ? h('p', { class: 'muted small' }, shape.note) : null,
      allDone ? h('div', { class: 'info prog-done' }, h('h3', null, 'Today’s session done ✓'), h('p', null, 'Drink water. Add today to your diary below.')) : null,
      !allDone ? h('button', { class: 'btn primary big prog-go', onclick: () => go(parts[nextI]) }, `${nextI ? 'Next' : 'Start'}: ${parts[nextI].title.split(':')[0]}`) : null,
      h('div', { class: 'prog-parts' }, parts.map((x, i) => {
        const ok = isDone(x);
        const drills = x.kind === 'tech' ? h('div', { class: 'pp-drills' }, x.lessons.map((l) => {
          const got = r.tech.includes(l.id);
          return h('div', { class: 'pp-drill' + (got ? ' got' : '') }, h('span', null, got ? '✓ ' : '', h('a', { href: '#/l/' + l.id }, l.name), h('small', { class: 'muted' }, ` · Level ${l.level}${S.needsWork().includes(l.id) ? ' · needs work' : ''}`)),
            h('button', { class: 'btn small' + (got ? '' : ' gold'), onclick: () => go(x, l) }, got ? 'Again' : 'Demo + drill'));
        })) : null;
        return h('div', { class: 'prog-part' + (ok ? ' ok' : i === nextI ? ' next' : '') },
          h('div', { class: 'pp-n' }, ok ? '✓' : String(i + 1)),
          h('div', { class: 'pp-body' }, h('b', null, x.title), h('small', { class: 'muted' }, detailOf(x)), drills,
            h('div', { class: 'pp-act' }, x.kind === 'tech' ? null : h('button', { class: 'btn small' + (i === nextI ? ' primary' : ''), onclick: () => go(x) }, ok ? 'Again' : 'Start'),
              ok ? h('button', { class: 'linkbtn small', onclick: () => { r.parts[x.id] = 0; if (x.kind === 'tech') r.tech = []; S.save(); draw(); } }, 'Undo')
                : h('button', { class: 'linkbtn small', onclick: () => { if (x.kind === 'tech') r.tech = x.lessons.map((l) => l.id); mark(x.id, { need: x.need }); draw(); } }, 'Mark done'))));
      })));
    put(el,
      h('h1', null, `Today · ${t.dayName}`),
      h('div', { class: 'today-chips' }, chips),
      progToday ? progBox : null,
      gymBox,
      sess,
      condCard(t, st, p),
      prog && !progToday ? progBox : null,
      weekStrip(st, p),
      campPanel(st, draw),
      h('h2', null, 'Diary'), diaryCard());
  };
  draw();
  return { title: 'Today', crumbs: [['Today']], el, cleanup: () => running && running.stop() };
}

// today's conditioning: one Conditioning Camp session that suits the day and the block, or why not
function condCard(t, st, p) {
  const sug = suggestSessions({ progress: p, settings: st });
  const c = T.conditioningFor({ kind: t.kind, camp: t.camp, run: t.run, suggestions: sug });
  const box = h('section', { class: 'today-cond' }, h('h2', null, 'Conditioning'));
  if (!c.id) { box.append(h('p', { class: 'muted' }, c.why)); return box; }
  const s = campSession(c.id, !!st.campHome, st.age);
  const w = checkSession(s, { progress: p, settings: st, contacts: buildPlanContacts(s) });
  const worst = w.find((x) => x.level === 'stop') || w.find((x) => x.level === 'warn');
  const deload = t.camp && t.camp.deload;
  box.append(h('div', { class: 'unit camp-card' },
    h('b', null, s.title), h('small', { class: 'muted' }, c.why), deload ? h('small', { class: 'muted' }, 'Deload week: sets cut by a third.') : null,
    worst ? h('small', { style: { color: worst.level === 'stop' ? 'var(--red)' : 'var(--amber)' } }, worst.text) : null,
    h('div', { class: 'pp-act' },
      h('button', { class: 'btn small primary', onclick: () => {
        const base = campBase(c.id);
        running = launch({ kind: 'camp', session: deload ? deloaded(base) : base }, { scope: SCOPE, key: S.todayStr(), part: 'cond' }, () => { running = null; rerender(); });
      } }, 'Start'),
      h('a', { class: 'btn small', href: '#/m/conditioning/' + c.id }, 'Details'))));
  return box;
}

// Monday to Sunday: what each day is, and a tick where you trained
function weekStrip(st, p) {
  const now = new Date(), mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const days = [...Array(7)].map((_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
  const trained = new Set(p.log.map((e) => e.date));
  const short = { club: 'Club', spar: 'Spar', gym: 'Gym', rest: 'Rest', free: 'Free' };
  return h('section', null, h('h2', null, 'This week'),
    h('div', { class: 'week-strip' }, days.map((d) => {
      const k = P.dayKind(st.schedule, d.getDay()), ds = S.todayStr(d), isT = ds === S.todayStr(now);
      return h('div', { class: 'ws-day ' + k + (isT ? ' today' : '') }, h('b', null, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]),
        h('small', null, short[k] + (st.schedule.gym && st.schedule.gym[d.getDay()] ? '' : '')), h('span', { class: 'ws-tick', 'aria-label': trained.has(ds) ? 'trained' : '' }, trained.has(ds) ? '✓' : ''));
    })),
    h('p', { class: 'muted small' }, h('a', { href: '#/settings' }, 'Change your week'), ' in Settings.'));
}

// fight camp: a fight date turns on the 12-week cycle
function campPanel(st, redraw) {
  const fc = st.fightCamp || {};
  const t = T.today({ settings: st });
  const fight = T.fightDateOf(fc.start);
  const date = h('input', { type: 'date', value: fc.on && fight ? fight : '', 'aria-label': 'Fight date' });
  const set = () => {
    const start = T.campStartFor(date.value);
    if (!start) { toast('Pick the fight date.'); return; }
    S.setSetting('fightCamp', { on: true, start }); toast('Fight camp on: 12 weeks to the fight.'); redraw();
  };
  const cw = t.camp || t.before;
  const bar = h('div', { class: 'camp-bar', role: 'img', 'aria-label': 'The 12 weeks of fight camp' }, BLOCK_ORDER.map((b, i) => h('span', {
    class: 'cb-wk' + (t.camp && t.camp.week === i + 1 ? ' now' : '') + (i === 3 || i === 7 ? ' deload' : ''), style: { background: BLOCKS[b].colour }, title: `Week ${i + 1}: ${BLOCKS[b].name}` }, String(i + 1))));
  const legend = h('div', { class: 'cb-legend small muted' }, Object.values(BLOCKS).map((b) => h('span', null, h('i', { style: { background: b.colour } }), `${b.name} (${b.weeks})`)));
  return h('details', { class: 'today-campset', open: fc.on ? '' : null },
    h('summary', null, h('b', null, 'Fight camp'), h('span', { class: 'muted small' }, fc.on ? (t.camp ? ` · Week ${t.camp.week} of 12 · ${BLOCKS[t.camp.block].name}` : cw && cw.before ? ` · starts in ${cw.daysToFight - 83} days` : ' · finished') : ' · off')),
    h('p', { class: 'muted small' }, 'Twelve weeks to a fight in Soviet blocks: Learn (accumulation), Build, Sharpen (transmutation), then fight week (realisation). Today follows the block you are in.'),
    bar, legend,
    t.camp ? h('p', null, h('b', null, `${BLOCKS[t.camp.block].name}: `), BLOCKS[t.camp.block].focus) : null,
    h('div', { class: 'cw-add' }, h('label', null, 'Fight date '), date, h('button', { class: 'btn small gold', onclick: set }, fc.on ? 'Change' : 'Start fight camp'),
      fc.on ? h('button', { class: 'btn small', onclick: () => { S.setSetting('fightCamp', { on: false, start: null }); redraw(); } }, 'Turn off') : null));
}

