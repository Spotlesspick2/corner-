// PROGRAMMES: pick a multi-week plan and the app tells you each session. Every session runs the same seven parts
// in order (warm-up, two technique drills with the demo first, three pad rounds, two defence rounds, three shadow
// or bag rounds, a conditioning finisher, cool-down), each in the mode that already does it best. Three sessions
// a week, fitted around club and gym days; each week builds on the last.
import { h, toast } from './dom.js';
import * as S from '../core/store.js';
import * as L from '../content/library.js';
import * as P from '../core/programmes.js';
import { PROGRAMMES, SESSION_LETTERS } from '../../data/programmes.js';
import { GUARDS } from '../../data/course.js';
import { COACHES } from '../../data/coaches.js';
import { homeSession } from '../../data/conditioning.js';
import { DEF_LEVELS, DEF_PACES } from '../../data/defence.js';
import { allRoundThemes } from '../../data/rounds.js';
import { CUE_WORDS } from '../../data/mind.js';
import { ageSession } from '../core/camp.js';
import { ageBand } from '../../data/age.js';
import { runCamp } from './conditioning.js';
import { runRounds, roundsPlan } from './rounds.js';
import { runPlan, prePlan } from './mind.js';

const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));
const MOD = 'programmes';
const href = (id, key) => `#/m/${MOD}/${id}${key ? '.' + key : ''}`;
const rerender = () => dispatchEvent(new HashChangeEvent('hashchange'));
let running = null;

// ---------- the flow: a part that runs in the player (drills, pads, defence) comes back here when it ends ----------
const FLOW = 'corner.progflow';
function readFlow() {
  try { const f = JSON.parse(sessionStorage.getItem(FLOW) || 'null'); return f && Date.now() - f.t < 3 * 3600e3 ? f : null; } catch (e) { return null; }
}
function setFlow(f) { try { sessionStorage.setItem(FLOW, JSON.stringify({ ...f, t: Date.now() })); } catch (e) { /* */ } }
function clearFlow() { try { sessionStorage.removeItem(FLOW); } catch (e) { /* */ } }
export const inProgrammeFlow = () => !!readFlow();

const rec = (id) => P.progOf(S.progress(), id);
function sessionFor(prog, key) {
  const k = P.parseKey(key), r = rec(prog.id), st = S.settings();
  if (!k || k.week > prog.plan.length) return null;
  const d = r.done[key] || {};
  const short = d.len ? d.len === 'short' : defaultShort(st);
  return P.sessionPlan(prog, k.week, k.k, { guard: r.guard || 'high', level: st.level || 3, mastery: S.masteryOf, short });
}
// today a free day → the full session; a gym, club or rest day → the short one
function defaultShort(st) { return P.dayKind(st.schedule, new Date().getDay()) !== 'free'; }

function markPart(prog, key, i, { lesson } = {}) {
  const p = S.progress(), r = P.progOf(p, prog.id), parts = P.partsOf(prog);
  const d = r.done[key] || (r.done[key] = { parts: [] });
  if (!Array.isArray(d.parts)) d.parts = [];
  if (lesson) { d.tech = [...new Set([...(d.tech || []), lesson])]; d.parts[i] = Math.min(P.need(parts[i]), d.tech.length); }
  else d.parts[i] = P.need(parts[i]);
  d.date = S.todayStr();
  if (!r.start) r.start = S.todayStr();
  if (P.sessionComplete(r, key, prog) && !d.complete) {
    d.complete = true;
    S.markDone(`prog:${prog.id}:${key}`, { kind: 'programme', title: `${prog.title} · ${key.toUpperCase()}` });
  }
  S.save();
}
function unmarkPart(prog, key, i) {
  const r = rec(prog.id), d = r.done[key];
  if (!d) return;
  if (d.parts) d.parts[i] = 0;
  if (P.partsOf(prog)[i].id === 'tech') d.tech = [];
  d.complete = false;
  S.save();
}
// back from the player: did the part get done?
function settleFlow(prog, key) {
  const f = readFlow();
  if (!f || f.prog !== prog.id || f.key !== key) return null;
  clearFlow();
  const log = S.progress().log.filter((e) => (e.time || 0) >= f.t);
  const parts = P.partsOf(prog), i = parts.findIndex((x) => x.id === f.part);
  if (i < 0) return null;
  let ok = false;
  if (f.part === 'tech') ok = log.some((e) => e.id === f.lesson);
  else if (f.part === 'pads') ok = log.some((e) => e.id === f.done);
  else if (f.part === 'def') ok = log.some((e) => String(e.id).startsWith('defence:'));
  if (ok) markPart(prog, key, i, { lesson: f.part === 'tech' ? f.lesson : null });
  return ok ? parts[i] : null;
}

// a programme's camp parts get No equipment and your age, like every Conditioning Camp session
function partCamp(s) {
  const st = S.settings();
  let x = s;
  if (st.campHome) x = homeSession(x);
  if (st.age) {
    x = ageSession(x, st.age);
    const band = ageBand(st.age);
    if (band && band.warmExtra && x.id === 'prog-warm') x = { ...x, blocks: x.blocks.map((b, i) => (i ? b : { ...b, list: b.list.map((e, j) => (j ? e : [e[0], e[1] + band.warmExtra, ...e.slice(2)])) })) };
  }
  return x;
}
const equipOf = () => (S.settings().campHome ? 'shadow' : S.settings().progEquip || 'bag');
function roundsTheme(plan) {
  const all = allRoundThemes();
  let id = plan.rounds;
  // no reflex bag with No equipment ticked: the shadow version of the same idea
  if (id.startsWith('reflex') && S.settings().campHome) id = id === 'reflex-slip' ? 'counter' : 'jab';
  return all.find((t) => t.id === id) || all[0];
}
const mmss = (s) => (s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60} min`);

// ---------- what each part says and does ----------
function partInfo(prog, plan, part) {
  const st = S.settings(), { work, rest } = P.roundTimes(st, plan.short);
  const rr = (n) => `${n} × ${mmss(work)}, rest ${rest} s`;
  switch (part.id) {
    case 'warm': return { detail: plan.short ? 'Short dynamic warm-up: jog, ankles, reach, Cossack, skip.' : 'Dynamic warm-up: jog, ankle rocks, diagonal reach, thread the needle, Cossack, deep squat, skipping.' };
    case 'calm': return { detail: 'Box breathing and your cue word before anything comes at you.' };
    case 'tech': return { detail: 'Watch the demo, then drill it on the pads. Rate it when it’s done.', drills: plan.tech };
    case 'pads': return { detail: `${rr(3)}: this week’s drills and the ones before.` };
    case 'def': return { detail: `${rr(2)} in the Defence Lab · ${DEF_LEVELS[plan.def.level].name.split(':')[0]} · ${DEF_PACES[plan.def.pace].name.split(' (')[0].toLowerCase()} · ${GUARDS[plan.def.guard]}.` };
    case 'rounds': { const t = roundsTheme(plan); return { detail: `${rr(3)} · ${t.title}${t.id.startsWith('reflex') ? '' : ` · ${equipOf() === 'bag' ? 'heavy bag' : 'shadowboxing'}`}.` }; }
    case 'fin': return { detail: `${plan.fin.title.replace('Finisher: ', '')}${plan.short ? ', short' : ''}. Matched to your age${st.campHome ? ', no equipment' : ''}.` };
    case 'cool': return { detail: plan.short ? 'Static holds: couch stretch, hamstrings, deep squat.' : 'Static holds: couch stretch, hamstrings, pecs, deep squat.' };
    default: return { detail: '' };
  }
}

function launch(prog, plan, part, i, { lesson } = {}) {
  const st = S.settings(), { work, rest } = P.roundTimes(st, plan.short);
  const key = plan.key;
  const after = (ok) => { running = null; if (ok) { markPart(prog, key, i); toast(`${part.title.split(':')[0]} done.`); } rerender(); };
  if (part.id === 'warm') running = runCamp(partCamp(P.warmSession(plan.short)), { onDone: after });
  else if (part.id === 'cool') running = runCamp(partCamp(P.coolSession(plan.short)), { onDone: after });
  else if (part.id === 'fin') running = runCamp(partCamp(P.finSession(plan.fin, plan.short)), { onDone: after });
  else if (part.id === 'calm') running = runPlan(prePlan(CUE_WORDS[(plan.week + plan.k) % CUE_WORDS.length]), () => after(true));
  else if (part.id === 'rounds') {
    const t = roundsTheme(plan), equip = t.id.startsWith('reflex') ? 'shadow' : equipOf();
    running = runRounds(roundsPlan(t.id, equip, { rounds: 3, work, rest, level: plan.level }), { equip, onDone: after });
  } else if (part.id === 'tech') {
    const l = lesson || plan.tech.find((x) => !(rec(prog.id).done[key]?.tech || []).includes(x.id)) || plan.tech[0];
    setFlow({ prog: prog.id, key, part: 'tech', lesson: l.id });
    location.hash = '#/learn/' + l.id;
  } else if (part.id === 'pads') {
    const done = `prog:${prog.id}:${key}:pads`;
    setFlow({ prog: prog.id, key, part: 'pads', done });
    const q = new URLSearchParams({ ids: plan.pads.join(','), rounds: '3', work: String(work), rest: String(rest), title: `${prog.title} · pads`, done });
    location.hash = '#/free?' + q.toString();
  } else if (part.id === 'def') {
    setFlow({ prog: prog.id, key, part: 'def' });
    const q = new URLSearchParams({ guard: plan.def.guard, level: plan.def.level, pace: plan.def.pace, rounds: '2', work: String(work), rest: String(rest), title: `${prog.title} · defence` });
    location.hash = '#/defence/go?' + q.toString();
  }
}

// ---------- the module page: every programme ----------
export function viewProgrammes(m) {
  const el = h('div', { class: 'prog-page' });
  const p = S.progress(), st = P.state(p);
  el.append(h('h1', null, m.title), h('p', { class: 'lead' }, 'Pick a plan and the app tells you each session. Three sessions a week, fitted around your club and gym days; each week builds on the last.'));
  const act = st.active && P.programme(st.active);
  if (act) el.append(continueCard(act));
  el.append(h('h2', null, act ? 'All programmes' : 'Choose a programme'),
    h('div', { class: 'units prog-grid' }, PROGRAMMES.map((prog) => {
      const r = st.list[prog.id], pct = r ? P.progressPct(r, prog) : 0;
      return h('a', { class: 'unit prog-card' + (st.active === prog.id ? ' active' : ''), href: href(prog.id) },
        h('div', { class: 'pc-top' }, h('span', { class: 'pc-n' }, String(prog.n)), h('span', { class: 'tag' + (st.active === prog.id ? ' gold' : '') }, st.active === prog.id ? 'Active' : `${prog.plan.length} weeks`)),
        h('b', null, prog.title), prog.sub ? h('small', { class: 'muted' }, prog.sub) : null,
        h('p', { class: 'muted small' }, prog.blurb),
        r && pct ? h('div', { class: 'bar' }, h('i', { style: { width: pct + '%' } })) : null,
        r && pct ? h('small', { class: 'muted' }, `${pct}% done`) : null);
    })),
    h('div', { class: 'info' }, h('h3', null, 'Every session, the same seven parts'),
      h('ol', { class: 'prog-steps' }, ['Warm-up', 'Two technique drills, demo first', 'Three pad rounds', 'Two defence rounds', 'Three shadow or bag rounds', 'A short conditioning finisher', 'Cool-down'].map((x) => h('li', null, x))),
      h('p', { class: 'muted small' }, 'On a free day you get the full session (about 50 minutes, with your own round length). On a gym day it’s the short version after the gym (about 35 minutes): 90-second rounds, 30-second rests. No equipment and your age apply to the warm-up, finisher and cool-down.')));
  return { title: m.title, crumbs: [[m.title]], el, cleanup: () => running && running.stop() };
}

function continueCard(prog) {
  const r = rec(prog.id), key = P.nextKey(r, prog);
  if (!key) return h('a', { class: 'info prog-next', href: href(prog.id) }, h('h3', null, `${prog.title}: finished`), h('p', null, 'Every session done. Pick the next programme, or run it again.'));
  const plan = sessionFor(prog, key), done = P.partsDone(r, key, prog), parts = P.partsOf(prog);
  const n = done.filter((x, i) => x >= P.need(parts[i])).length;
  return h('a', { class: 'info prog-next', href: href(prog.id, key) },
    h('small', { class: 'muted' }, `${prog.title} · ${P.progressPct(r, prog)}% done`),
    h('h3', null, `Week ${plan.week} · Session ${plan.letter}: ${plan.title}`),
    h('p', { class: 'muted small' }, n ? `${n} of ${parts.length} parts done. Carry on.` : plan.focus),
    h('span', { class: 'btn primary' }, n ? 'Carry on' : 'Start session'));
}

// ---------- one programme: weeks, this week, progress ----------
export function viewProgramme(id) {
  const prog = P.programme(id);
  if (!prog) return null;
  const el = h('div', { class: 'prog-page' });
  const coach = COACHES[prog.coach] || COACHES.eli;
  const draw = () => {
    const p = S.progress(), st = P.state(p), r = P.progOf(p, prog.id), set = S.settings();
    const active = st.active === prog.id;
    const nk = P.nextKey(r, prog), cur = nk ? P.parseKey(nk).week : prog.plan.length;
    const days = P.weekDays(set.schedule);
    const guardPick = prog.guard === 'pick' ? h('div', { class: 'field' }, h('label', null, 'Your guard', h('small', null, 'The drills and the defence rounds use it')),
      h('div', { class: 'seg' }, ['high', 'philly'].map((g) => h('button', { class: 'btn small' + ((r.guard || 'high') === g ? ' gold' : ''), onclick: () => { r.guard = g; S.save(); draw(); } }, GUARDS[g])))) : null;
    const startBtn = active ? null : h('button', { class: 'btn primary big', onclick: () => {
      const other = st.active && st.active !== prog.id && P.programme(st.active);
      if (other && !confirm(`Switch from ${other.title}? Your progress there is kept.`)) return;
      st.active = prog.id; if (!r.start) r.start = S.todayStr(); S.save(); toast(`${prog.title}: started.`); draw();
    } }, st.active ? 'Switch to this programme' : 'Start this programme');
    const week = (wk) => h('div', { class: 'prog-week' }, SESSION_LETTERS.map((L1, k) => {
      const key = P.sessionKey(wk, k), plan = sessionFor(prog, key), done = P.sessionComplete(r, key, prog);
      const pd = P.partsDone(r, key, prog), parts = P.partsOf(prog), n = pd.filter((x, i) => x >= P.need(parts[i])).length;
      const dy = days[k];
      return h('a', { class: 'unit prog-sess' + (done ? ' done' : key === nk ? ' next' : ''), href: href(prog.id, key) },
        h('div', { class: 'pc-top' }, h('b', null, `Session ${L1}`), (done || key === nk || n) ? h('span', { class: 'tag' + (done ? ' green' : key === nk ? ' gold' : '') }, done ? 'Done ✓' : key === nk ? (n ? `${n}/${parts.length}` : 'Next') : `${n}/${parts.length}`) : null),
        h('small', { class: 'muted' }, plan.tech.map((x) => x.name).join(' · ')),
        dy ? h('small', { class: 'muted' }, `${dy.name}: ${dy.short ? 'short' : 'full'} · about ${P.sessionMinutes({ ...plan, short: dy.short }, set)} min`) : null);
    }));
    put(el,
      h('h1', null, prog.title), prog.sub ? h('p', { class: 'muted' }, prog.sub) : null,
      h('div', { class: 'coachline' }, h('div', { class: 'avatar', style: { background: coach.colors[0] } }, coach.name.split(' ').pop()[0]),
        h('div', null, h('b', null, `${coach.name} “${coach.nickname}”`), h('div', { class: 'muted small' }, `${prog.plan.length} weeks · 3 sessions a week · ${prog.plan.length * 3} sessions`))),
      h('p', { class: 'lead' }, prog.blurb),
      guardPick,
      startBtn,
      h('div', { class: 'prog-progress' }, h('div', { class: 'bar' }, h('i', { style: { width: P.progressPct(r, prog) + '%' } })),
        h('small', { class: 'muted' }, `${P.allKeys(prog).filter((k) => P.sessionComplete(r, k, prog)).length} of ${prog.plan.length * 3} sessions done${r.start ? ` · started ${r.start}` : ''}`)),
      h('h2', null, nk ? `This week: Week ${cur} · ${prog.plan[cur - 1].t}` : 'Programme complete'),
      nk ? h('p', { class: 'muted' }, prog.plan[cur - 1].focus) : h('p', null, 'Every session done. Run it again from Week 1 any time, or start another programme.'),
      nk ? week(cur) : null,
      h('p', { class: 'muted small' }, days.length ? `Fitted around your week: ${days.map((d) => `${d.name} (${d.kind === 'free' ? 'free day, full session' : d.kind === 'gym' ? 'after the gym, short' : 'rest day, short'})`).join(', ')}. Change your club and gym days in Settings.` : 'No free days in your week: any day works, the short version is about 35 minutes.'),
      h('h2', null, 'All weeks'),
      h('div', { class: 'prog-weeks' }, prog.plan.map((w, i) => {
        const wk = i + 1, keys = SESSION_LETTERS.map((_, k) => P.sessionKey(wk, k)), ticks = keys.map((k) => P.sessionComplete(r, k, prog));
        return h('details', { class: 'prog-wk', open: wk === cur && !!nk ? '' : null },
          h('summary', null, h('span', { class: 'pw-n' }, `Week ${wk}`), h('span', { class: 'pw-t' }, w.t), h('span', { class: 'pw-ticks' }, ticks.map((t) => (t ? '●' : '○')).join(' '))),
          h('p', { class: 'muted small' }, w.focus), week(wk));
      })),
      r.start ? h('button', { class: 'btn small', onclick: () => { if (!confirm(`Reset ${prog.title}? Every session goes back to not done.`)) return; r.done = {}; r.start = null; S.save(); draw(); } }, 'Reset this programme') : null);
  };
  draw();
  return { title: prog.title, crumbs: [['Programmes', '#/m/programmes'], [prog.title]], el, cleanup: () => running && running.stop() };
}

// ---------- one session: the seven parts ----------
export function viewProgSession(id, key) {
  const prog = P.programme(id);
  if (!prog || !P.parseKey(key)) return null;
  const back = settleFlow(prog, key);
  if (back) setTimeout(() => toast(`${back.title.split(':')[0]} done.`), 300);
  const el = h('div', { class: 'prog-page prog-session' });
  const draw = () => {
    const p = S.progress(), r = P.progOf(p, prog.id), set = S.settings();
    const plan = sessionFor(prog, key);
    if (!plan) { put(el, h('p', null, 'No such session.')); return; }
    const parts = P.partsOf(prog), done = P.partsDone(r, key, prog);
    const isDone = (i) => done[i] >= P.need(parts[i]);
    const nextI = parts.findIndex((_, i) => !isDone(i));
    const complete = P.sessionComplete(r, key, prog);
    const d = r.done[key] || {};
    const setLen = (len) => { const x = r.done[key] || (r.done[key] = { parts: [] }); x.len = len; S.save(); draw(); };
    const lenRow = h('div', { class: 'seg prog-len', role: 'group', 'aria-label': 'Session length' },
      [['full', 'Full'], ['short', 'Short']].map(([v, t]) => h('button', { class: 'btn small' + ((plan.short ? 'short' : 'full') === v ? ' gold' : ''), onclick: () => setLen(v) },
        `${t} · about ${P.sessionMinutes({ ...plan, short: v === 'short' }, set)} min`)));
    const equipRow = set.campHome ? h('small', { class: 'muted' }, 'No equipment is ticked in Conditioning Camp: shadow rounds and bodyweight finishers.')
      : h('div', { class: 'seg', role: 'group', 'aria-label': 'Rounds on' }, [['bag', 'Heavy bag'], ['shadow', 'Shadowboxing']].map(([v, t]) => h('button', { class: 'btn small' + (equipOf() === v ? ' gold' : ''), onclick: () => { S.setSetting('progEquip', v); draw(); } }, t)));
    const nk = P.nextKey(r, prog);
    const rows = parts.map((part, i) => {
      const info = partInfo(prog, plan, part), ok = isDone(i);
      const drills = info.drills ? h('div', { class: 'pp-drills' }, info.drills.map((l) => {
        const got = (d.tech || []).includes(l.id);
        return h('div', { class: 'pp-drill' + (got ? ' got' : '') }, h('span', null, got ? '✓ ' : '', h('a', { href: '#/l/' + l.id }, l.name), h('small', { class: 'muted' }, ` · Level ${l.level}`)),
          h('button', { class: 'btn small' + (got ? '' : ' gold'), onclick: () => launch(prog, plan, part, i, { lesson: l }) }, got ? 'Again' : 'Demo + drill'));
      })) : null;
      return h('div', { class: 'prog-part' + (ok ? ' ok' : i === nextI ? ' next' : '') },
        h('div', { class: 'pp-n' }, ok ? '✓' : String(i + 1)),
        h('div', { class: 'pp-body' }, h('b', null, part.title), h('small', { class: 'muted' }, info.detail), drills,
          h('div', { class: 'pp-act' },
            part.id === 'tech' ? null : h('button', { class: 'btn small' + (i === nextI ? ' primary' : ''), onclick: () => launch(prog, plan, part, i) }, ok ? 'Again' : 'Start'),
            ok ? h('button', { class: 'linkbtn small', onclick: () => { unmarkPart(prog, key, i); draw(); } }, 'Undo') : h('button', { class: 'linkbtn small', onclick: () => { if (part.id === 'tech') { const x = r.done[key] || (r.done[key] = { parts: [] }); x.tech = plan.tech.map((l) => l.id); } markPart(prog, key, i); draw(); } }, 'Mark done'))));
    });
    const nextPart = nextI >= 0 ? parts[nextI] : null;
    const go = nextPart ? h('button', { class: 'btn primary big prog-go', onclick: () => launch(prog, plan, nextPart, nextI) }, nextI === 0 ? `Start: ${nextPart.title.split(':')[0]}` : `Next: ${nextPart.title.split(':')[0]}`) : null;
    const k = P.parseKey(key), nextSession = nk && nk !== key ? P.parseKey(nk) : null;
    put(el,
      h('small', { class: 'muted prog-kicker' }, `${prog.title} · Week ${k.week} of ${prog.plan.length}`),
      h('h1', null, `Session ${plan.letter}: ${plan.title}`),
      h('div', { class: 'info prog-focus' }, h('b', null, 'This week’s focus'), h('p', null, plan.focus)),
      complete ? h('div', { class: 'info prog-done' }, h('h3', null, 'Session complete ✓'), h('p', null, 'Drink water. Write it in your diary if you keep one.'),
        nextSession ? h('a', { class: 'btn primary', href: href(prog.id, nk) }, `Next: Week ${nextSession.week} · Session ${SESSION_LETTERS[nextSession.k]}`) : h('a', { class: 'btn', href: href(prog.id) }, 'Back to the programme')) : null,
      h('div', { class: 'prog-opts' }, lenRow, equipRow),
      go,
      h('div', { class: 'prog-parts' }, rows),
      h('p', { class: 'muted small' }, 'Each part opens in its own mode and comes back here when it ends. Do them in order; “Mark done” if you did a part another way (at the club, say).'));
  };
  draw();
  S.setLast(`m/${MOD}/${id}.${key}`, `${prog.title} · Week ${P.parseKey(key).week} · Session ${SESSION_LETTERS[P.parseKey(key).k]}`);
  const k = P.parseKey(key);
  return { title: `${prog.title} · W${k.week}${SESSION_LETTERS[k.k]}`, crumbs: [['Programmes', '#/m/programmes'], [prog.title, href(prog.id)], [`Week ${k.week} · ${SESSION_LETTERS[k.k]}`]], el, cleanup: () => running && running.stop() };
}

// Today: the active programme's next session
export function todayProgramme() {
  const st = P.state(S.progress());
  const prog = st.active && P.programme(st.active);
  return prog ? continueCard(prog) : null;
}
