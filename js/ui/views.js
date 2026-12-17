// SCREENS. Each view returns { title, crumbs, el }. Routes live in app.js.
import { h, icon, toast, fmtTime } from './dom.js';
import { GRAPHICS, graphicsMode, renderBudget } from '../core/graphics.js';
import { steadyPads } from '../core/pads.js';
import { viewMind, calmCharts, trendChart } from './mind.js';
import { spaceSetting } from './stationary.js';
import { viewRounds } from './rounds.js';
import { viewFootwork } from './footwork.js';
import { viewCamp, viewCampSession } from './conditioning.js';
import { viewGym, viewGymWorkout, viewGymLifts, viewGymLift } from './gym.js';
import { viewProgrammes, viewProgramme, viewProgSession, inProgrammeFlow } from './programmes.js';
import { viewToday } from './today.js';
import { DAY_KINDS, DAYS, BLOCKS } from '../../data/today.js';
import * as TD from '../core/today.js';
import { PROGRAMMES } from '../../data/programmes.js';
import * as PP from '../core/programmes.js';
import { viewDiary, viewBuilder } from './diary.js';
export { viewToday };
export { inProgrammeFlow };
import * as L from '../content/library.js';
import * as S from '../core/store.js';
import { MODULES, QUICK_START, INFO, SCHOOLS, GUARDS, STYLES } from '../../data/course.js';
import { DEF_LEVELS, DEF_PACES } from '../../data/defence.js';
import { BOTS, BOT_ORDER, BRAINS, TIERS, SPAR_SESSIONS, STYLE_TAGS, STYLE_TIPS, SPAR_PUNCHES } from '../../data/bots.js';
import { COACHES, KIT_PARTS, myStyle, cleanName, NAME_MAX } from '../../data/coaches.js';
// the coach whose voice the Settings test plays: the one swapped in for every drill, else the head coach
const coachForTest = () => COACHES[(S.settings().coachSwap || {}).all] || COACHES.eli;
import { mirrorText } from '../core/notation.js';
import { GLOVE_MODELS } from '../../data/gloves.js';
import { listVoices, configureVoice, speak, stopSpeech, isSpeaking } from '../core/voice.js';
import { setVolume } from '../core/audio.js';
import { comboToNotation, looksLikeCombo } from '../content/combo.js';
import { VERSION } from '../core/version.js';
import * as OFF from '../core/offline.js';

const TILE_COLORS = ['#ffb02e', '#d9ad52', '#ff6b75', '#4aa8ff', '#d9ad52', '#3ccf7a', '#4aa8ff', '#59c2ff', '#ffb02e', '#c792ff', '#ff6b75', '#3ccf7a', '#ff6b75'];
const PHASE_NOTE = { 2: 'phase 2', 3: 'phase 3', 4: 'phase 4', 5: 'phase 5' };

export function ctx() {
  const p = S.progress();
  return { needsWork: new Set(S.needsWork()), favs: new Set(p.favs), mastery: (id) => S.masteryOf(id) };
}
export function coachFor(l) {
  const sw = S.settings().coachSwap || {};
  return COACHES[sw.all] ? sw.all : l.coach;
}
export function seqText(s) { return S.settings().southpaw ? mirrorText(s) : s; }

function dots(r) {
  return h('span', { class: 'dots', title: r ? `Mastery ${r}/5` : 'Not rated yet' }, [1, 2, 3, 4, 5].map((i) => h('span', { class: i <= r ? '' : 'off' }, '●')));
}

export function card(l) {
  const c = COACHES[coachFor(l)];
  const fav = S.isFav(l.id);
  const favBtn = h('button', { class: 'fav' + (fav ? ' on' : ''), 'aria-label': fav ? 'Remove from favourites' : 'Add to favourites', title: 'Favourite',
    onclick: (e) => { const on = S.toggleFav(l.id); e.currentTarget.classList.toggle('on', on); e.currentTarget.textContent = on ? '★' : '☆'; } }, fav ? '★' : '☆');
  return h('article', { class: 'card' },
    h('div', { class: 'head' },
      h('a', { href: '#/l/' + l.id }, l.name),
      S.isDone(l.id) ? h('span', { class: 'tick', title: 'Done' }, '✓') : null,
      favBtn),
    h('div', { class: 'seq' }, seqText(l.seq)),
    h('div', { class: 'meta' },
      h('span', null, L.schoolName(l.school)),
      h('span', null, c.name),
      h('span', null, `${l.minutes} min`),
      h('span', null, l.equipment === 'None' ? 'No kit' : l.equipment),
      h('span', null, l.where),
      h('span', { class: 'tag' + (l.level >= 4 ? ' red' : l.level === 3 ? ' gold' : '') }, 'L' + l.level),
      dots(S.masteryOf(l.id))),
    h('div', { class: 'row' },
      h('a', { class: 'btn play', href: '#/play/' + l.id }, 'PLAY NOW'),
      h('a', { class: 'btn learn', href: '#/learn/' + l.id }, 'LEARN FIRST'),
      h('a', { class: 'btn form', href: '#/form/' + l.id, title: 'Perfect-form demo: slow motion, any angle' }, '▶ FORM')));
}

// "Demo any combo" box: plain words → perfect-form demo
export function comboBox(opts = {}) {
  const s = S.settings();
  const input = h('input', { type: 'text', placeholder: opts.placeholder || 'Type any combo, e.g. "1-2 shoulder roll 2"', 'aria-label': 'Type any combo', enterkeyhint: 'go' });
  const msg = h('div', { class: 'muted small' });
  const go = (text) => {
    const r = comboToNotation(text ?? input.value, { guard: opts.guard || 'high', southpaw: !!s.southpaw });
    if (r.errors.length || !r.seq) { msg.textContent = r.errors[0] || 'Try something like "1-2 shoulder roll 2".'; return; }
    location.hash = `#/form?seq=${encodeURIComponent(r.seq)}&guard=${r.guard}&name=${encodeURIComponent((text ?? input.value).trim())}`;
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  input.addEventListener('input', () => {
    const v = input.value.trim();
    if (!v) { msg.textContent = ''; return; }
    const r = comboToNotation(v, { guard: opts.guard || 'high', southpaw: !!s.southpaw });
    msg.textContent = r.errors.length ? '' : `Shows: ${seqText(r.seq)}  ·  ${GUARDS[r.guard] || ''}${r.unknown.length ? '  ·  skipped: ' + r.unknown.join(', ') : ''}`;
  });
  const examples = ['1-2 shoulder roll 2', 'jab cross slip left hook', '1-2-3 pivot 3-2', 'catch 1-2', 'roll 3-2', 'feint jab 2b-3'];
  return h('div', { class: 'combo-box' },
    h('h3', null, 'Demo any combo'),
    h('p', { class: 'muted small' }, 'Type it how you would say it: numbers or names, defences and moves. If you name a defence, the coach throws the punch it is really used against.'),
    h('div', { class: 'searchbar' }, input, h('button', { class: 'btn gold', onclick: () => go() }, 'Show me')),
    msg,
    h('div', { class: 'chips' }, examples.map((x) => h('button', { class: 'chip', onclick: () => go(x) }, x))));
}

function cardList(list, limit = 40) {
  const wrap = h('div', { class: 'cards' });
  let shown = 0;
  const more = h('button', { class: 'btn', style: { marginTop: '12px', width: '100%' } }, 'Show more');
  const add = () => {
    list.slice(shown, shown + limit).forEach((l) => wrap.append(card(l)));
    shown = Math.min(list.length, shown + limit);
    more.textContent = `Show more (${list.length - shown} left)`;
    if (shown >= list.length) more.remove();
  };
  more.onclick = add;
  add();
  return list.length > limit ? h('div', null, wrap, more) : wrap;
}

function guardPrimer(guard) {
  const note = {
    philly: 'The shell leaves less cover on the lead side. Learn to catch a jab, keep the rear glove home and step away in balance before practising a shoulder roll.',
    peekaboo: 'Practise a stable high guard and small steps first. A deep bend can hide the next punch. Keep your eyes up and your feet under you.',
    long: 'Start with a balanced jab and a quick recovery. A reaching lead hand can leave the near side open. Keep the rear glove home.',
    cuban: 'Before lowering a hand, learn to judge range and leave in balance with both hands up. A low lead hand leaves less protection against a quick counter.',
  }[guard];
  if (!note) return null;
  return h('aside', { class: 'info' }, h('h3', null, 'Before you try this guard'), h('p', null, note),
    h('a', { href: '#/basics', class: 'btn' }, 'Review the basics'));
}

function infoPanel(key) {
  const inf = INFO[key];
  if (!inf) return null;
  return h('div', { class: 'info' }, h('h3', null, inf.title), inf.text.map((t) => h('p', null, t)));
}

function coachLine(id) {
  const c = COACHES[id] || COACHES.eli;
  return h('div', { class: 'coachline' },
    h('div', { class: 'avatar', style: { background: c.colors[0] } }, c.name.split(' ').pop()[0]),
    h('div', null, h('b', null, `${c.name} “${c.nickname}”`), h('div', { class: 'muted small' }, c.role)));
}

// ---------------- AUTO COACH ----------------
function roundSummary() {
  const settings = S.settings();
  return `${steadyPads(settings) ? '3 rounds' : 'Up to 30 rounds'} · ${settings.roundLen} s each · ${settings.restLen} s rest. Stop whenever you need to.`;
}
function viewAuto(m) {
  const el = h('div');
  el.append(h('h1', null, m.title), h('p', { class: 'lead' }, 'Choose a style for spoken pad combinations. ' + roundSummary()));
  const lvl = S.settings().level;
  const grid = h('div', { class: 'units' });
  for (const st of STYLES) {
    const pool = L.stylePool(st.id, lvl), n = pool.length;
    const c = COACHES[st.coach] || COACHES.eli;
    if (!n) {
      const first = Math.min(...L.stylePool(st.id, 4).map(l => l.level));
      grid.append(h('div', { class: 'unit style-pick' }, h('b', null, st.title),
        h('span', { class: 'muted small' }, `Auto drills start at Level ${first}. Practise high guard first.`)));
      continue;
    }
    const detail = n === 1 ? pool[0].name : st.blurb;
    grid.append(h('a', { class: 'unit style-pick', href: '#/auto/' + st.id },
      h('b', null, st.title), h('span', { class: 'muted small' }, `${detail} · ${c.name} · ${n} ${n === 1 ? 'drill' : 'drills'}`)));
  }
  el.append(grid, h('p', { class: 'muted small', style: { marginTop: '14px' } },
    `Drills up to Level ${lvl}. `, steadyPads(S.settings()) ? 'Your pace stays steady. ' : 'The last thirty seconds go to fight speed. ',
    h('a', { href: '#/settings' }, 'Training settings')));
  return { title: m.title, crumbs: [[m.title]], el };
}

// ---------------- DEFENCE LAB ----------------
function viewDefence(m) {
  const el = h('div');
  el.append(h('h1', null, m.title), h('p', { class: 'lead' }, 'A sparring partner in gloves and headguard throws real combinations at you, head and body, with two to three seconds between each. Defend however you like: block, catch, slip, roll, step back. ' + roundSummary()));
  const st = S.settings();
  const opt = { guard: st.defGuard || 'high', level: st.defLevel || (st.level <= 1 ? 'simple' : 'mixed'),
    pace: st.defPace || (steadyPads(st) ? 'slow' : 'medium') };
  const row = (label, key, choices) => {
    const btns = choices.map(([v, t]) => {
      const b = h('button', { class: 'btn' + (opt[key] === v ? ' gold' : ''), onclick: () => { opt[key] = v; S.setSetting('def' + key[0].toUpperCase() + key.slice(1), v); btns.forEach((x) => x.classList.toggle('gold', x === b)); } }, t);
      return b;
    });
    return h('div', { class: 'setting' }, h('div', { class: 'lab' }, h('b', null, label)), h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '8px' } }, ...btns));
  };
  el.append(
    row('My guard on screen', 'guard', [['high', 'High guard'], ['philly', 'Philly shell']]),
    row('What he throws', 'level', Object.entries(DEF_LEVELS).map(([k, v]) => [k, v.name.split(':')[0]])),
    row('His hand speed', 'pace', Object.entries(DEF_PACES).map(([k, v]) => [k, v.name])),
    h('div', { style: { margin: '16px 0' } }, h('button', { class: 'btn play', onclick: () => { location.hash = `#/defence/go?guard=${opt.guard}&level=${opt.level}&pace=${opt.pace}`; } }, 'Start')),
    h('div', { class: 'info' }, h('h3', null, 'How it works'),
      h('p', null, 'Automatic mode: the partner throws and your guard on screen takes the punches cleanly. You defend for real in the room, eyes open on his chest. Labels (bottom bar) shows what he threw, just after it lands.'),
      h('p', null, 'Camera tracking estimates your timing and defensive movements. It can miss actions and cannot tell whether a real punch would land.')));
  return { title: m.title, crumbs: [[m.title]], el };
}

// ---------------- SPARRING BOTS ----------------
const sparOpts = () => {
  const s = S.settings();
  const punches = Array.isArray(s.sparPunches) ? s.sparPunches.filter((p) => SPAR_PUNCHES.some(([k]) => k === p)) : [];
  return { guard: s.sparGuard === 'philly' ? 'philly' : 'high', tier: TIERS.some((t) => t.id === s.sparTier) ? s.sparTier : 'national', session: SPAR_SESSIONS[s.sparSession] ? s.sparSession : 'competition', punches };
};
const sparHref = (id, o = sparOpts()) => `#/spar/${id}?tier=${o.tier}&session=${o.session}&guard=${o.guard}${o.punches.length ? '&p=' + o.punches.join(',') : ''}`;
const botRecord = (id) => (S.progress().bots || {})[id] || null;
function botFacts(b) {
  return `${b.stance === 'southpaw' ? 'Southpaw' : 'Orthodox'} · ${GUARDS[b.guard] || b.guard} · ${b.height} cm, reach ${b.reach} cm`;
}
// Which punches he may throw: Any (his natural game), or tick exactly the ones you want to work against.
function punchPicker(opt, changed) {
  const note = h('div', { class: 'muted small' });
  const say = () => { note.textContent = opt.punches.length ? 'He throws only: ' + opt.punches.map((p) => SPAR_PUNCHES.find(([k]) => k === p)[1].toLowerCase()).join(', ') + '. His combinations use only these.' : 'Any: his natural game, everything he likes to throw.'; };
  const save = () => { S.setSetting('sparPunches', opt.punches.slice()); say(); sync(); changed(); };
  const anyB = h('button', { class: 'btn', onclick: () => { opt.punches = []; save(); } }, 'Any');
  const chips = SPAR_PUNCHES.map(([k, name]) => h('button', { class: 'btn small chip', 'data-p': k, 'aria-pressed': 'false', title: name, onclick: () => {
    const i = opt.punches.indexOf(k);
    if (i >= 0) opt.punches.splice(i, 1); else opt.punches.push(k);
    opt.punches.sort((a, b) => SPAR_PUNCHES.findIndex(([x]) => x === a) - SPAR_PUNCHES.findIndex(([x]) => x === b));
    save();
  } }, (k.endsWith('b') ? k[0] + ' body' : k) + ' · ' + name.replace(' to the body', '')));
  const quick = [['Only 1-2s', ['1', '2']], ['Only body shots', ['1b', '2b', '3b', '4b', '5b', '6b']], ['Only hooks', ['3', '4', '3b', '4b']], ['Only straights', ['1', '2', '1b', '2b']]]
    .map(([t, ps]) => h('button', { class: 'btn small', onclick: () => { opt.punches = ps.slice(); save(); } }, t));
  function sync() {
    anyB.classList.toggle('gold', !opt.punches.length);
    chips.forEach((c) => { const on = opt.punches.includes(c.dataset.p); c.classList.toggle('gold', on); c.setAttribute('aria-pressed', String(on)); });
  }
  say(); sync();
  return h('div', { class: 'setting' }, h('div', { class: 'lab' }, h('b', null, 'Punches he throws'), note),
    h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '8px' } }, anyB, ...quick),
    h('div', { class: 'row chips', style: { flexWrap: 'wrap', gap: '6px', marginTop: '8px' } }, ...chips));
}

function viewSpar(m) {
  const el = h('div');
  el.append(h('h1', null, m.title), h('p', { class: 'lead' }, 'First person in the ring against an original fighter with his own style, his own habits and his own mistakes. Your corner talks to you during the rounds, gives you two instructions at every rest, and you get a full report at the end: what landed, where you got hit, his mistakes and your weaknesses.'));
  const opt = sparOpts();
  const keyOf = { guard: 'sparGuard', tier: 'sparTier', session: 'sparSession' };
  const row = (label, key, choices, note) => {
    const sub = note ? h('div', { class: 'muted small' }, note(opt[key])) : null;
    const btns = choices.map(([v, t]) => {
      const b = h('button', { class: 'btn' + (opt[key] === v ? ' gold' : ''), onclick: () => {
        opt[key] = v; S.setSetting(keyOf[key], v); btns.forEach((x) => x.classList.toggle('gold', x === b));
        if (sub) sub.textContent = note(v);
        el.querySelectorAll('a[data-bot]').forEach((a) => { a.href = sparHref(a.dataset.bot, opt); });
      } }, t);
      return b;
    });
    return h('div', { class: 'setting' }, h('div', { class: 'lab' }, h('b', null, label), sub), h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '8px' } }, ...btns));
  };
  el.append(
    row('His level', 'tier', TIERS.map((t) => [t.id, t.name]), (v) => TIERS.find((t) => t.id === v)?.blurb || ''),
    row('The session', 'session', Object.values(SPAR_SESSIONS).map((x) => [x.id, x.name]), (v) => SPAR_SESSIONS[v]?.blurb || ''),
    row('My guard on screen', 'guard', [['high', 'High guard'], ['philly', 'Philly shell']]),
    punchPicker(opt, () => el.querySelectorAll('a[data-bot]').forEach((a) => { a.href = sparHref(a.dataset.bot, opt); })));
  el.append(h('h2', null, 'Pick your opponent'));
  const list = h('div', { class: 'bots' });
  for (const id of BOT_ORDER) {
    const b = BOTS[id], B = BRAINS[id], rec = botRecord(id);
    const last = rec && rec.results[rec.results.length - 1];
    list.append(h('div', { class: 'bot-card', style: { borderLeftColor: b.look.gloves } },
      h('div', { class: 'bot-head' }, h('b', null, b.name), h('span', { class: 'nick' }, `“${b.nickname}”`)),
      h('div', { class: 'tags' }, ...B.tags.map((t) => h('span', { class: 'tag' }, STYLE_TAGS[t] || t))),
      h('div', { class: 'muted small' }, botFacts(b), ' · ', b.from),
      h('p', null, b.style),
      rec ? h('div', { class: 'muted small' }, `Sparred ${rec.n}×${last ? ` · last time you landed ${last.landed}, he landed ${last.took}` : ''}`) : null,
      h('div', { class: 'row' }, h('a', { class: 'btn play', href: sparHref(id, opt), 'data-bot': id }, 'Spar'), h('a', { class: 'btn', href: '#/scout/' + id }, 'Scouting report'))));
  }
  el.append(list,
    h('div', { class: 'info' }, h('h3', null, 'How it works'),
      h('p', null, 'Automatic mode: your boxer on screen throws, defends and moves for you while you shadowbox along in the room. Listen to the corner: when he makes his mistake, they call the counter.'),
      h('p', null, 'Camera tracking (Settings › How you train): your real punches land or miss on him, his punches land when you do not defend, and the report estimates patterns in your tracked movements.'),
      h('p', { class: 'muted small' }, 'Every fighter here is fictional. Sparring is about learning: no knockouts, no damage counters.')));
  return { title: m.title, crumbs: [[m.title]], el };
}

export function viewScout(id) {
  const b = BOTS[id], B = BRAINS[id];
  if (!b || !B) return viewNotFound();
  const opt = sparOpts(), g = opt.guard;
  const el = h('div');
  el.append(h('h1', null, `${b.name} “${b.nickname}”`),
    h('div', { class: 'tags' }, ...B.tags.map((t) => h('span', { class: 'tag' }, STYLE_TAGS[t] || t))),
    h('p', { class: 'muted' }, botFacts(b), ' · ', b.from),
    h('p', { class: 'lead' }, b.backstory),
    h('div', { class: 'info' }, h('h3', null, 'His style'), h('p', null, b.style),
      h('p', null, h('b', null, 'Favourite punches: '), B.favourites.join(', ')),
      h('p', null, h('b', null, 'Game plan: '), (B.tags.map((t) => STYLE_TIPS[t]).filter(Boolean)).join(' '))),
    h('h2', null, 'His tells'), h('ul', { class: 'tips' }, ...B.tells.map((t) => h('li', null, t))),
    h('h2', null, 'His habits'), h('ul', { class: 'tips' }, ...B.habits.map((t) => h('li', null, t))),
    h('h2', null, 'His mistakes and how to punish them'));
  for (const mk of B.mistakes) {
    el.append(h('div', { class: 'mistake' },
      h('h3', null, mk.name), h('p', null, mk.detail),
      h('p', null, h('b', null, 'High guard: '), mk.how.high),
      h('p', null, h('b', null, 'Philly shell: '), mk.how.philly),
      mk.how.other ? h('p', { class: 'muted small' }, mk.how.other) : null,
      h('p', { class: 'muted small' }, 'The corner shouts: “', mk.call, '”'),
      h('div', { class: 'row' },
        h('a', { class: 'btn gold', href: `#/drill/${id}/${mk.id}?guard=${g}` }, `Drill this counter (${GUARDS[g]})`),
        h('a', { class: 'btn', href: `#/drill/${id}/${mk.id}?guard=${g === 'philly' ? 'high' : 'philly'}` }, g === 'philly' ? 'High guard' : 'Philly shell'))));
  }
  const rec = botRecord(id);
  if (rec && rec.results.length) {
    el.append(h('h2', null, 'Your spars with him'), h('table', { class: 'rtable' },
      h('tr', null, h('th', null, 'Date'), h('th', null, 'Level'), h('th', null, 'You landed'), h('th', null, 'He landed'), h('th', null, 'Mode')),
      ...rec.results.slice(-8).reverse().map((r) => h('tr', null, h('td', null, r.date), h('td', null, TIERS.find((t) => t.id === r.tier)?.name || r.tier),
        h('td', null, `${r.landed}/${r.thrown}`), h('td', null, `${r.took}/${r.faced}`), h('td', null, r.camera ? 'camera' : 'auto')))));
  }
  el.append(h('div', { style: { margin: '18px 0' } }, h('a', { class: 'btn play', href: sparHref(id, opt) }, `Spar ${b.name.split(' ')[0]}`)));
  return { title: b.name, crumbs: [[L.module('bots')?.title || 'Sparring Bots', '#/m/bots'], [b.name]], el };
}

// ---------------- HOME ----------------
// Chrome and Android offer their own install prompt: keep it for the Install button on Home
let installPrompt = null;
if (typeof addEventListener === 'function') addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });

export function viewHome() {
  const s = S.settings(), p = S.progress();
  const el = h('div');
  // TV suggestion
  if (s.display === 'auto' && !s.tvSuggested && innerWidth >= 1280 && innerWidth / innerHeight > 1.5) {
    const b = h('div', { class: 'banner' }, h('div', { class: 'txt' }, 'Big landscape screen detected. Switch to TV mode? (huge calls, remote/keyboard control, subtitles on)'),
      h('button', { class: 'btn gold small', onclick: () => { S.setSetting('display', 'tv'); S.setSetting('tvSuggested', true); S.save(true); applyDisplay(); b.remove(); } }, 'TV mode'),
      h('button', { class: 'btn small', onclick: () => { S.setSetting('tvSuggested', true); b.remove(); } }, 'No thanks'));
    el.append(b);
  }
  const q = h('input', { type: 'search', placeholder: 'Search drills, e.g. "check hook"', 'aria-label': 'Search', enterkeyhint: 'search' });
  const go = () => { location.hash = '#/search?q=' + encodeURIComponent(q.value.trim()); };
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  el.append(h('div', { class: 'searchbar' }, q, h('button', { class: 'btn', onclick: go, 'aria-label': 'Search' }, icon('search'))));

  // Opened in the browser, not from the Home Screen: on iPhone, Safari can clear a website's saved data
  // after a week without a visit (Home Screen apps keep theirs), so say how to install it.
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const later = s.installLater ? (Date.now() - new Date(s.installLater + 'T00:00:00')) / 864e5 < 14 : false;
  if (!standalone && !later && innerWidth < 1100) {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const how = ios ? 'Tap Share (the square with the arrow) and then Add to Home Screen.' : 'Use your browser menu: Install app, or Add to Home screen.';
    const b = h('div', { class: 'banner install' }, h('div', { class: 'txt' }, h('b', null, 'Put CORNER on your Home Screen'), h('div', { class: 'small' }, `Open full screen and check offline storage in Settings. Keep a separate backup of your progress. ${how}`)),
      installPrompt ? h('button', { class: 'btn gold small', onclick: async () => { installPrompt.prompt(); try { await installPrompt.userChoice; } catch (e) { /* */ } installPrompt = null; b.remove(); } }, 'Install') : null,
      h('button', { class: 'btn small', 'aria-label': 'Hide this', onclick: () => { S.setSetting('installLater', S.todayStr()); b.remove(); } }, 'Later'));
    el.append(b);
  }
  // today, first: what kind of day it is and what the session is for
  {
    const t = TD.today({ settings: s }), day = DAYS[t.kind] || DAYS.free;
    const rec = p.today && p.today.date === S.todayStr() ? p.today : null;
    const doneN = rec ? Object.values(rec.parts || {}).filter((n) => n > 0).length : 0;
    const camp = t.camp ? `Fight camp week ${t.camp.week} · ${(BLOCKS[t.camp.block] || {}).name || t.camp.block}${t.camp.deload ? ' · deload' : ''}${t.camp.daysToFight >= 0 ? ` · ${t.camp.daysToFight} days to go` : ''}` : null;
    el.append(h('a', { class: 'home-today', href: '#/today' },
      h('div', { class: 'ht-txt' },
        h('span', { class: 'ht-kicker' }, `Today · ${t.dayName}`),
        h('b', null, day.name + (t.run ? ' + run' : '')),
        h('span', { class: 'muted small' }, day.plan),
        camp ? h('span', { class: 'ht-camp small' }, camp) : null,
        doneN ? h('span', { class: 'ht-done small' }, `✓ ${doneN} part${doneN > 1 ? 's' : ''} done today`) : null),
      h('span', { class: 'btn play ht-go' }, doneN ? 'Carry on' : 'Start')));
  }
  if (p.last && p.last.route) {
    el.append(h('div', { class: 'continue' }, h('div', { class: 'txt' }, h('span', { class: 'muted small' }, 'Continue where you left off'), h('b', null, p.last.title || 'Last session')),
      h('a', { class: 'btn play', href: '#/' + p.last.route, style: { flex: 'none' } }, 'Continue')));
  }

  el.append(h('h2', null, 'Quick start'));
  const quick = h('div', { class: 'quick' });
  for (const qs of [
    { go: 'basics', title: 'Boxing basics', sub: 'Start here · five steps' },
    { go: 'stationary', title: 'Stationary rounds', sub: 'Limited space · no steps' },
    { go: 'iq', title: 'Boxing IQ', sub: 'Read the situation' },
    { go: 'passport', title: 'Boxer Passport', sub: 'Your private training record' },
    ...QUICK_START,
  ]) {
    let ok = true;
    if (qs.needs && !L.select(qs.needs).length) ok = false;
    if (qs.needsModule && L.module(qs.needsModule)?.phase) ok = false;
    quick.append(h('a', { class: 'qs' + (ok ? '' : ' off'), href: ok ? '#/' + qs.go : '#/m/' + (qs.needsModule || 'library'), style: { textDecoration: 'none', color: 'inherit' } },
      h('b', null, qs.title), h('span', null, ok ? qs.sub : 'Coming soon')));
  }
  el.append(quick);

  el.append(h('h2', null, 'Course map'));
  const tiles = h('div', { class: 'tiles' });
  const c = ctx();
  MODULES.forEach((m, i) => {
    const ls = m.units ? L.moduleLessons(m, c) : [];
    const done = ls.filter((l) => S.isDone(l.id)).length;
    tiles.append(h('a', { class: 'tile' + (m.phase ? ' soon' : ''), href: '#/m/' + m.id },
      h('span', { class: 'num' }, String(i + 1)),
      icon(m.icon, TILE_COLORS[i % TILE_COLORS.length]),
      h('div', null, h('b', null, m.title),
        h('div', { class: 'meta' }, m.phase ? `Arrives in ${PHASE_NOTE[m.phase]}` : ls.length ? `${ls.length} items · ${done} done` : m.blurb.split(':')[0])),
      ls.length ? h('div', { class: 'bar' }, h('i', { style: { width: Math.round((100 * done) / ls.length) + '%' } })) : null));
  });
  el.append(tiles);

  const favs = p.favs.map((id) => L.lesson(id)).filter(Boolean);
  if (favs.length) { el.append(h('h2', null, 'Favourites'), cardList(favs, 6)); }
  const nw = S.needsWork().map((id) => L.lesson(id)).filter(Boolean);
  if (nw.length) {
    el.append(h('h2', null, 'Needs work'), h('p', { class: 'lead' }, 'Drills you rated low or that are due for review.'), cardList(nw, 4),
      h('a', { class: 'btn', href: '#/free?rounds=3&needsWork=1', style: { marginTop: '10px' } }, 'Free pads from my needs-work list'));
  }
  return { title: 'CORNER', crumbs: [], el };
}

// ---------------- MODULE ----------------
// old module ids from before the library was merged into style folders
const MODULE_ALIAS = { schools: 'library', counter: 'library' };
export function viewModule(id) {
  if (MODULE_ALIAS[id]) id = MODULE_ALIAS[id];
  const m = L.module(id);
  if (!m) return viewNotFound();
  if (m.view === 'today') return viewToday();
  if (m.view === 'auto') return viewAuto(m);
  if (m.view === 'defence') return viewDefence(m);
  if (m.view === 'spar') return viewSpar(m);
  if (m.view === 'mind') return viewMind(m);
  if (m.view === 'rounds') return viewRounds(m);
  if (m.view === 'footwork') return viewFootwork(m);
  if (m.view === 'camp') return viewCamp(m);
  if (m.view === 'gym') return viewGym(m);
  if (m.view === 'programmes') return viewProgrammes(m);
  const el = h('div');
  el.append(h('h1', null, m.title), h('p', { class: 'lead' }, m.blurb), coachLine(m.coach));
  if (m.phase) {
    el.append(h('div', { class: 'info' }, h('h3', null, `Arrives in ${PHASE_NOTE[m.phase]}`),
      h('p', null, 'This module is part of the build plan and is being built next. Everything already in the app is unlocked: try the Drill Library, Guard Academies or Counter-Punching while you wait.')),
    h('a', { class: 'btn gold', href: '#/m/library' }, 'Open the Drill Library'));
    return { title: m.title, crumbs: [[m.title]], el };
  }
  if (m.id === 'technique') el.append(comboBox());
  if (m.id === 'library') {
    const n = L.lessons().filter((l) => l.kind === 'pads').length;
    el.append(h('div', { style: { margin: '14px 0' } },
      h('a', { class: 'btn gold', href: '#/search' }, `Search & filter all ${n} drills`), ' ',
      h('a', { class: 'btn', href: '#/free?rounds=3' }, 'Free pads (random mix)')));
  }
  const units = h('div', { class: 'units' });
  const c = ctx();
  for (const u of m.units) {
    const ls = L.unitLessons(u, c);
    const done = ls.filter((l) => S.isDone(l.id)).length;
    units.append(h('a', { class: 'unit', href: `#/m/${m.id}/${u.id}` }, h('b', null, u.title),
      h('span', { class: 'muted small' }, u.view ? 'Open' : ls.length ? `${ls.length} drills · ${done} done` : 'More arrives in phase 2')));
  }
  el.append(units);
  return { title: m.title, crumbs: [[m.title]], el };
}

// ---------------- UNIT ----------------
export function viewUnit(modId, unitId) {
  if (modId === 'conditioning') return viewCampSession(unitId) || viewNotFound();
  if (modId === 'gym') return (unitId === 'lifts' ? viewGymLifts() : String(unitId).startsWith('lift.') ? viewGymLift(String(unitId).slice(5)) : viewGymWorkout(unitId)) || viewNotFound();
  if (modId === 'programmes') { const [pid, key] = String(unitId).split('.'); return (key ? viewProgSession(pid, key) : viewProgramme(pid)) || viewNotFound(); }
  if (MODULE_ALIAS[modId]) { unitId = modId === 'counter' ? 'counters' : { peekaboo: 'inside' }[unitId] || unitId; modId = MODULE_ALIAS[modId]; }
  const m = L.module(modId);
  const u = L.unit(modId, unitId) || (modId === 'library' ? L.unit('library', 'counters') : null);
  if (!m || !u) return viewNotFound();
  if (u.view === 'timer') return { ...viewTimerStub(), crumbs: [[m.title, '#/m/' + m.id], [u.title]] };
  if (u.view === 'progress') return { ...viewProgress(), crumbs: [[m.title, '#/m/' + m.id], [u.title]] };
  if (u.view === 'diary') return viewDiary(m, u);
  if (u.view === 'builder') return viewBuilder(m);
  S.setLast(`m/${modId}/${unitId}`, `${m.title} › ${u.title}`);
  lastUnit = { modId, unitId };
  const el = h('div');
  el.append(h('h1', null, u.title));
  if (u.coach) el.append(coachLine(u.coach));
  const primer = guardPrimer(u.info?.replace(/^guard-/, '') || (u.id === 'def-philly' ? 'philly' : ''));
  if (primer) el.append(primer);
  if (u.info) el.append(infoPanel(u.info));
  const c = ctx();
  const all = L.unitLessons(u, c).filter(l => l.kind === 'pads' && !l.continuous && l.level <= S.settings().level);
  if (all.length > 1) {
    el.append(h('div', { style: { margin: '10px 0' } }, h('a', { class: 'btn gold', href: `#/free?rounds=3&unit=${modId}.${unitId}` }, `Mixed pads from this unit (${all.length} drills)`)));
  }
  for (const s of u.sections || []) {
    el.append(h('h2', null, s.title));
    if (s.info && s.info !== u.info) el.append(infoPanel(s.info));
    const ls = L.easyFirst(L.select(s.match, c));
    if (ls.length) el.append(cardList(ls, 24));
    else el.append(h('div', { class: 'section-empty' }, s.match && (s.match.needsWork || s.match.fav) ? 'Nothing here yet.' : 'More drills for this arrive in phase 2.'));
  }
  return { title: u.title, crumbs: [[m.title, '#/m/' + m.id], [u.title]], el };
}
let lastUnit = null;

// ---------------- LESSON ----------------
export function viewLesson(id) {
  const l = L.lesson(id);
  if (!l) return viewNotFound();
  const sc = l.script;
  const c = COACHES[coachFor(l)];
  const el = h('div', { class: 'lesson-hero' });
  el.append(h('div', null,
    h('h1', null, l.name),
    h('div', { class: 'card', style: { marginTop: '8px' } },
      h('div', { class: 'seq', style: { fontSize: '16px' } }, seqText(l.seq)),
      h('div', { class: 'meta' }, h('span', null, SCHOOLS[l.school]?.name), h('span', null, GUARDS[l.guard]), h('span', null, c.name), h('span', null, `${l.minutes} min`), h('span', null, 'No kit'), h('span', null, l.where), h('span', { class: 'tag gold' }, 'Level ' + l.level), dots(S.masteryOf(l.id))),
      h('div', { class: 'row' }, h('a', { class: 'btn play', href: '#/play/' + l.id }, 'PLAY NOW'), h('a', { class: 'btn learn', href: '#/learn/' + l.id }, 'LEARN FIRST'),
        h('a', { class: 'btn form', href: '#/form/' + l.id }, '▶ PERFECT FORM')))));
  const primer = guardPrimer(l.guard);
  if (primer) el.prepend(primer);
  if (l.note) el.append(h('div', { class: 'info' }, h('h3', null, 'This variation'), h('p', null, l.note)));
  el.append(h('div', { class: 'info' },
    h('h3', null, 'Key points'), h('ol', { class: 'keypoints' }, (sc.key || []).map((k) => h('li', null, k))),
    h('p', null, h('b', null, 'Common mistake: '), sc.mistake),
    h('p', null, h('b', null, 'Cue: '), h('span', { style: { color: 'var(--gold)', fontWeight: 800 } }, sc.cue)),
    h('p', null, h('b', null, 'Why it works: '), sc.why),
    sc.fight ? h('p', null, h('b', null, 'In a fight: '), sc.fight) : null,
    sc.timing ? h('p', null, h('b', null, 'Timing: '), sc.timing) : null));
  const bd = h('div', { class: 'info bd hidden' }, h('h3', null, 'Full breakdown'), L.breakdown(l).map((s) => [h('h4', null, s.title), s.lines.map((t) => h('p', null, seqText(t)))]));
  el.append(h('div', null, h('button', { class: 'btn', onclick: (e) => { bd.classList.toggle('hidden'); e.currentTarget.textContent = bd.classList.contains('hidden') ? 'Show full breakdown' : 'Hide full breakdown'; } }, 'Show full breakdown'),
    ' ', h('a', { class: 'btn', href: '#/demo/' + l.id }, 'Quick demo'), ' ', h('a', { class: 'btn gold', href: '#/form/' + l.id }, 'Perfect-form demo (slow motion, any angle)')), bd);
  // variations
  const fam = L.lessons().filter((x) => x.baseId === l.baseId && x.id !== l.id);
  if (fam.length) el.append(h('h2', null, l.base ? 'Variations' : 'Same drill family'), cardList(fam, 12));
  const places = L.placesOf(l);
  const pl = lastUnit && places.find((p) => p.module === lastUnit.modId && p.unit === lastUnit.unitId) || places[0];
  const crumbs = pl ? [[L.module(pl.module).title, '#/m/' + pl.module], [L.unit(pl.module, pl.unit).title, `#/m/${pl.module}/${pl.unit}`], [l.name]] : [[l.name]];
  return { title: l.name, crumbs, el };
}

// ---------------- SEARCH & FILTERS ----------------
export function viewSearch(params) {
  const el = h('div');
  const f = { school: params.get('school') || '', guard: params.get('guard') || '', type: params.get('type') || '', level: params.get('level') || '',
    minutes: params.get('minutes') || '', equipment: params.get('equipment') || '', where: params.get('where') || '', mastery: params.get('mastery') || '', fav: params.get('fav') === '1', baseOnly: params.get('base') === '1' };
  const q = h('input', { type: 'search', value: params.get('q') || '', placeholder: 'Search, e.g. "check hook", "shoulder roll", "3b"', 'aria-label': 'Search' });
  const results = h('div');
  const comboHint = h('div');
  const count = h('p', { class: 'muted' });
  const sel = (key, label, opts) => {
    const s = h('select', { 'aria-label': label }, h('option', { value: '' }, label), opts.map(([v, t]) => h('option', { value: v, selected: String(f[key]) === String(v) }, t)));
    s.onchange = () => { f[key] = s.value; run(); };
    return s;
  };
  const filt = h('div', { class: 'filters' },
    sel('school', 'Any school', Object.entries(SCHOOLS).filter(([k]) => L.select({ school: k }).length).map(([k, v]) => [k, v.short])),
    sel('guard', 'Any guard', Object.entries(GUARDS).filter(([k]) => L.select({ guard: k }).length).map(([k, v]) => [k, v])),
    sel('type', 'Any beat type', [['hit', 'Hits'], ['incoming', 'Defence (incoming)'], ['simultaneous', 'Simultaneous'], ['movement', 'Movement'], ['feint', 'Feints'], ['rhythm', 'Rhythm']]),
    sel('level', 'Any level', [[1, 'Level 1'], [2, 'Level 2'], [3, 'Level 3'], [4, 'Level 4']]),
    sel('minutes', 'Any time', [[5, '≤ 5 min'], [10, '≤ 10 min'], [20, '≤ 20 min']]),
    sel('equipment', 'Any equipment', [['None', 'No kit'], ['Heavy bag', 'Heavy bag'], ['Reflex bag', 'Reflex bag'], ['Speed ladder', 'Speed ladder']]),
    sel('where', 'Home or gym', [['home', 'Home'], ['gym', 'Gym']]),
    sel('mastery', 'Any mastery', [['new', 'Not rated'], ['low', 'Rated 1–3'], ['high', 'Rated 4–5']]));
  const favChip = h('button', { class: 'chip' + (f.fav ? ' on' : ''), onclick: () => { f.fav = !f.fav; favChip.classList.toggle('on', f.fav); run(); } }, '★ Favourites');
  const baseChip = h('button', { class: 'chip' + (f.baseOnly ? ' on' : ''), onclick: () => { f.baseOnly = !f.baseOnly; baseChip.classList.toggle('on', f.baseOnly); run(); } }, 'Main drills only');
  let t = null;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 160); });
  function run() {
    const list = L.search(q.value, f, ctx());
    comboHint.replaceChildren();
    if (looksLikeCombo(q.value)) {
      const r = comboToNotation(q.value, { southpaw: !!S.settings().southpaw });
      comboHint.append(h('div', { class: 'banner' }, h('div', { class: 'txt' }, h('b', null, 'Perfect-form demo of this combo: '), seqText(r.seq)),
        h('a', { class: 'btn gold small', href: `#/form?seq=${encodeURIComponent(r.seq)}&guard=${r.guard}&name=${encodeURIComponent(q.value.trim())}` }, '▶ Show me')));
    }
    count.textContent = `${list.length} drill${list.length === 1 ? '' : 's'}`;
    results.replaceChildren(list.length ? cardList(list, 30) : h('p', { class: 'section-empty' }, 'Nothing matches. Try fewer words or clear a filter.'));
    const sp = new URLSearchParams();
    if (q.value) sp.set('q', q.value);
    for (const [k, v] of Object.entries(f)) if (v && v !== '') sp.set(k === 'baseOnly' ? 'base' : k, v === true ? '1' : v);
    history.replaceState(null, '', '#/search' + (sp.toString() ? '?' + sp : ''));
  }
  el.append(h('h1', null, 'Search & filter'), h('div', { class: 'searchbar' }, q), comboHint, filt, h('div', { class: 'chips' }, favChip, baseChip), count, results);
  run();
  setTimeout(() => q.focus(), 30);
  return { title: 'Search', crumbs: [['Drill Library', '#/m/library'], ['Search']], el };
}

// ---------------- MY WEEK (Settings) ----------------
// what each day is: Today, Programmes and the Conditioning Camp all plan around it
// Use it offline: the coach voices and the camera tracker, stored now for a gym with no signal
function offlineBox() {
  const box = h('div', { class: 'offline-box' });
  let ctl = null;
  const draw = async () => {
    const list = await OFF.packList(), st = await OFF.status().catch(() => null);
    if (!list || !st) { box.replaceChildren(h('h2', null, 'Use it offline'), h('p', { class: 'muted small' }, 'Could not check offline storage. Check your connection and browser storage permissions.'), h('button', { class: 'btn', onclick: draw }, 'Try again')); return; }
    const pct = (f) => (f === 1 ? 'ready ✓' : f > 0 ? `${Math.floor(f * 100)}% stored` : 'not stored');
    const ticks = {};
    const rowOf = (key, label, mb, f) => {
      const cb = h('input', { type: 'checkbox', checked: f < 1 });
      ticks[key] = cb;
      cb.onchange = sum;
      return h('label', { class: 'off-row' + (f === 1 ? ' ready' : '') }, cb, h('span', null, h('b', null, label), h('small', { class: 'muted' }, ` · ${Math.round(mb)} MB · ${pct(f)}`)));
    };
    const rows = [
      ...Object.entries(list.voices).map(([id, v]) => rowOf(id, `${COACHES[id] ? COACHES[id].name : id}'s voice`, v.mb, st.voices[id] || 0)),
      rowOf('tracker', 'Camera tracker', list.tracker.mb, st.tracker),
    ];
    const go = h('button', { class: 'btn gold' }, 'Download');
    const stop = h('button', { class: 'btn', hidden: true }, 'Stop');
    const bar = h('div', { class: 'off-bar', hidden: true }, h('i'));
    const note = h('p', { class: 'muted small', role: 'status' });
    const choice = () => ({ coaches: Object.keys(list.voices).filter((id) => ticks[id].checked), tracker: ticks.tracker.checked });
    function sum() {
      const c = choice(), mb = c.coaches.reduce((a, id) => a + list.voices[id].mb * (1 - (st.voices[id] || 0)), 0) + (c.tracker ? list.tracker.mb * (1 - st.tracker) : 0);
      go.textContent = mb > 0.5 ? `Download about ${Math.max(1, Math.round(mb))} MB` : 'Download';
      go.disabled = !(c.coaches.length || c.tracker);
    }
    sum();
    go.onclick = async () => {
      if (ctl) return;
      ctl = new AbortController();
      for (const cb of Object.values(ticks)) cb.disabled = true;
      if (remove) remove.disabled = true;
      go.hidden = true; stop.hidden = false; bar.hidden = false;
      note.textContent = 'Starting… keep the app open, on Wi-Fi if you can.';
      try {
        const r = await OFF.download(choice(), ({ done, total, failed }) => {
          bar.firstChild.style.width = (total ? (100 * done) / total : 100) + '%';
          note.textContent = total ? `${done} of ${total} files${failed ? ` · ${failed} failed` : ''}` : 'Everything ticked is already stored.';
        }, ctl.signal);
        toast(ctl.signal.aborted ? 'Stopped. Press Download again to carry on.' : r.failed ? `${r.failed} files failed: press Download again to retry them.` : 'Selected files stored on this device.', 4000);
      } catch (e) { toast(e.message || 'Download failed.', 4000); }
      ctl = null;
      draw();
    };
    stop.onclick = () => { if (ctl) ctl.abort(); };
    const space = await OFF.used();
    const anyStored = Object.values(st.voices).some((f) => f > 0) || st.tracker > 0;
    const remove = anyStored ? h('button', { class: 'btn', onclick: async () => {
      if (ctl || !confirm('Remove all the stored voices and the camera tracker? They download again bit by bit as you use them.')) return;
      go.disabled = remove.disabled = true;
      for (const cb of Object.values(ticks)) cb.disabled = true;
      try {
        await OFF.remove({ coaches: Object.keys(list.voices), tracker: true });
        toast('Space freed.');
      } catch { toast('Could not remove all files. Check browser storage.'); }
      draw();
    } }, 'Free up the space') : null;
    box.replaceChildren(
      h('h2', null, 'Use it offline'),
      st.shell ? h('p', { class: 'small' }, 'App and drills stored on this device.')
        : st.missing ? h('div', { class: 'info' },
          h('p', null, `Offline copy incomplete. Missing files · ${st.missing}. Connect to the internet to repair it.`),
          h('button', { class: 'btn small', onclick: async e => {
            const btn = e.currentTarget;
            btn.disabled = true;
            btn.textContent = 'Checking files…';
            const result = await OFF.inspectShell(true);
            if (result?.missing === 0) draw();
            else {
              btn.textContent = 'Retry repair';
              btn.disabled = false;
              toast('Repair failed. Check your connection and storage, then reopen CORNER online for updates.', 6000);
            }
          } }, 'Repair offline copy'))
        : h('div', { class: 'info' }, h('p', null, 'Offline setup is not confirmed. Stay online until the app finishes installing.'),
          h('button', { class: 'btn small', onclick: () => {
            window.__cornerCheckUpdate?.();
            draw();
          } }, 'Check again')),
      h('p', { class: 'muted small' }, 'Choose the voices and camera files you want before training without a signal. Your browser may clear stored files when space runs low.'),
      h('div', { class: 'off-list' }, ...rows),
      bar, note,
      h('div', { class: 'row mb-actions' }, go, stop, remove),
      space ? h('p', { class: 'muted small' }, `This app uses ${space.mb} MB on this phone.`) : null);
  };
  draw();
  return box;
}

// My boxer: your name on the sparring scorecards, and any colour for your own gloves and kit
function myBoxer(s, set) {
  const box = h('div', { class: 'my-boxer' });
  const colour = (label, value, onpick) => {
    const i = h('input', { type: 'color', value, 'aria-label': label });
    i.oninput = () => onpick(i.value);
    return h('label', { class: 'mb-col' }, i, h('span', null, label));
  };
  const draw = () => {
    const st = S.settings(), me = myStyle(st), kit = st.kit || {};
    const name = h('input', { type: 'text', maxlength: NAME_MAX, value: cleanName(st.profile && st.profile.name), placeholder: 'You', autocomplete: 'nickname', 'aria-label': 'Your boxer\'s name' });
    name.onchange = () => { const v = cleanName(name.value); name.value = v; set('profile', { ...(S.settings().profile || {}), name: v }); toast(v ? `Scorecards now say ${v}.` : 'Scorecards say You.'); };
    const gm = h('select', { 'aria-label': 'Glove style' }, Object.entries(GLOVE_MODELS).map(([k, g]) => h('option', { value: k, selected: me.gloveModel === k }, g.name)));
    // picking a style puts on that style's usual colour; the colour can still be changed after
    gm.onchange = () => { set('gloveModel', gm.value); set('gloveColor', GLOVE_MODELS[gm.value].color); draw(); };
    const setKit = (k, v) => set('kit', { ...(S.settings().kit || {}), [k]: v });
    const changed = Object.keys(kit).length > 0;
    box.replaceChildren(
      h('h2', null, 'My boxer'),
      h('p', { class: 'muted small' }, 'Only your boxer changes: the coaches and sparring partners keep their own kit. You see your gloves in first person, and the whole of you in the demos, side and coach views.'),
      h('div', { class: 'field' }, h('label', null, 'Name', h('small', null, 'Shown in sparring and on the scorecards')), name),
      h('div', { class: 'field' }, h('label', null, 'Gloves', h('small', null, 'Generic styles: no makers\' names or logos')), gm),
      h('div', { class: 'mb-grid' },
        colour('Gloves', me.gloves, (v) => set('gloveColor', v)),
        ...KIT_PARTS.map(([k, label]) => colour(label, me[k], (v) => setKit(k, v)))),
      h('div', { class: 'row mb-actions' },
        h('a', { class: 'btn', href: '#/form/tq-1' }, 'See my boxer'),
        changed ? h('button', { class: 'btn', onclick: () => { set('kit', {}); draw(); toast('Kit back to the default.'); } }, 'Default kit') : null));
  };
  draw();
  return box;
}

function weekEditor() {
  const box = h('div', { class: 'field week-edit' });
  const order = [1, 2, 3, 4, 5, 6, 0], names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const valueOf = (sch, d) => (sch.spar || []).includes(d) ? 'spar' : (sch.club || []).includes(d) ? 'club' : sch.gym && sch.gym[d] ? 'gym:' + (['lower', 'upper', 'speed'].includes(sch.gym[d]) ? sch.gym[d] : 'full') : (sch.rest || []).includes(d) ? 'rest' : 'free';
  const draw = () => {
    const sch = S.settings().schedule;
    const write = (d, v, run) => {
      const cur = S.settings().schedule;
      const nx = { club: (cur.club || []).filter((x) => x !== d), gym: { ...(cur.gym || {}) }, run: (cur.run || []).filter((x) => x !== d), rest: (cur.rest || []).filter((x) => x !== d), spar: (cur.spar || []).filter((x) => x !== d) };
      delete nx.gym[d];
      if (v === 'club') nx.club.push(d);
      else if (v === 'spar') { nx.club.push(d); nx.spar.push(d); } else if (v.startsWith('gym:')) nx.gym[d] = v.slice(4);
      else if (v === 'rest') nx.rest.push(d);
      if (run) nx.run.push(d);
      S.setSetting('schedule', nx);
    };
    box.replaceChildren(h('label', null, 'My week', h('small', null, 'Club nights, gym days and rest days. Today, the programmes and the Conditioning Camp plan around them.')),
      h('div', { class: 'we-grid' }, order.map((d) => {
        const sel = h('select', { 'aria-label': names[d] }, DAY_KINDS.map(([v, t]) => h('option', { value: v, selected: valueOf(sch, d) === v }, t)));
        const run = h('input', { type: 'checkbox', checked: (sch.run || []).includes(d), 'aria-label': `${names[d]}: run` });
        sel.onchange = () => write(d, sel.value, run.checked);
        run.onchange = () => write(d, sel.value, run.checked);
        return h('div', { class: 'we-day' }, h('b', null, names[d].slice(0, 3)), sel, h('label', { class: 'we-run small' }, run, ' run'));
      })));
  };
  draw();
  return box;
}

// ---------------- PROGRESS ----------------
export function viewProgress() {
  const p = S.progress();
  const el = h('div');
  const days = new Set(p.log.map((x) => x.date));
  let streak = 0;
  const dt = new Date();
  if (!days.has(S.todayStr(dt))) dt.setDate(dt.getDate() - 1);
  while (days.has(S.todayStr(dt))) { streak++; dt.setDate(dt.getDate() - 1); }
  const mins = p.log.reduce((a, x) => a + (x.mins || 0), 0);
  const rounds = p.log.reduce((a, x) => a + (x.rounds || 0), 0);
  el.append(h('h1', null, 'Progress & mastery'), h('a', { class: 'btn small', href: '#/passport' }, 'Boxer Passport'), h('div', { class: 'stats' },
    [[p.log.length, 'Sessions'], [rounds, 'Rounds'], [Math.round(mins), 'Minutes'], [streak, 'Day streak'], [Object.keys(p.mastery).length, 'Drills rated'], [S.needsWork().length, 'Needs work']]
      .map(([n, t]) => h('div', { class: 'stat' }, h('b', null, String(n)), h('span', null, t)))));
  const bar = (label, list) => {
    const rated = list.filter((l) => S.masteryOf(l.id) >= 4).length;
    const pct = list.length ? Math.round((100 * rated) / list.length) : 0;
    return h('div', { class: 'mbar' }, h('span', { class: 'lbl' }, label), h('div', { class: 'bar' }, h('i', { style: { width: pct + '%' } })), h('span', { class: 'small muted' }, `${rated}/${list.length}`));
  };
  // bests: the reaction test, the eyes-open defence score
  const eo = (p.eyesOpen || []).reduce((a, e) => (e.pct > (a ? a.pct : -1) ? e : a), null);
  const outs = p.output || [];
  const bo = outs.reduce((a, e) => (e.ppm > (a ? a.ppm : -1) ? e : a), null);
  const bests = [p.reactionBest ? `Fastest reaction: ${p.reactionBest.ms} ms (${p.reactionBest.date})` : null, eo ? `Best eyes-open defence: ${eo.pct}% (${eo.made}/${eo.of}, ${eo.pace}, ${eo.date})` : null,
    bo ? `Best output: ${bo.ppm} punches a minute (${bo.date})` : null].filter(Boolean);
  if (bests.length) el.append(h('h2', null, 'Bests'), h('ul', { class: 'bests' }, bests.map((x) => h('li', null, x))));
  // output on the bag and in shadow rounds (camera tracking counts the punches)
  if (outs.length) {
    const last = outs.slice(-20), top = Math.max(40, ...last.map((e) => e.ppm));
    const yMax = Math.ceil(top / 20) * 20;
    el.append(h('h2', null, 'Output: punches a minute'), h('p', { class: 'muted small' }, 'Camera estimates for Shadow & Bag rounds. Pace, drill type, light and missed movements can change the count. Sessions with gaps in tracking may be left out.'),
      trendChart({ pts: last.map((e) => ({ x: e.date.slice(5), y: e.ppm, tip: `${e.date}: ${e.ppm} a minute · rounds ${e.rounds.join(', ')}${e.equip ? ' · ' + e.equip : ''}` })), yMin: 0, yMax, ticks: [0, yMax / 2, yMax], fmt: (v) => String(v), label: 'Punches a minute in each session' }));
  }
  // sparring bots completed at each tier
  const botIds = BOT_ORDER.filter((id) => BOTS[id]);
  if (Object.keys(p.bots || {}).length) {
    el.append(h('h2', null, 'Sparring bots completed'), h('div', { class: 'tbl-wrap' }, h('table', { class: 'bot-tiers' },
      h('thead', null, h('tr', null, h('th', null, 'Bot'), TIERS.map((t) => h('th', null, t.name)))),
      h('tbody', null, botIds.map((id) => { const res = (p.bots[id] || {}).results || []; return h('tr', null, h('td', null, BOTS[id].name), TIERS.map((t) => h('td', { 'aria-label': res.some((r) => r.tier === t.id) ? 'done' : 'not yet' }, res.some((r) => r.tier === t.id) ? '✓' : '·'))); })))));
  }
  // programmes
  const pst = p.programme && p.programme.list ? p.programme.list : {};
  const progs = PROGRAMMES.filter((x) => pst[x.id] && pst[x.id].start);
  if (progs.length) el.append(h('h2', null, 'Programmes'), progs.map((x) => { const pct = PP.progressPct(pst[x.id], x); return h('div', { class: 'mbar' }, h('span', { class: 'lbl' }, x.title), h('div', { class: 'bar' }, h('i', { style: { width: pct + '%' } })), h('span', { class: 'small muted' }, pct + '%')); }));
  el.append(h('h2', null, 'Mastery map (drills rated 4–5)'));
  for (const [k, v] of Object.entries(SCHOOLS)) { const ls = L.select({ school: k, base: true }); if (ls.length) el.append(bar(v.short, ls)); }
  for (const [k, v] of Object.entries(GUARDS)) { const ls = L.select({ guard: k, base: true }); if (ls.length) el.append(bar(v + ' (guard)', ls)); }
  for (const m of MODULES) if (m.units && m.id !== 'timer') { const ls = L.moduleLessons(m, ctx()).filter((l) => l.base); if (ls.length) el.append(bar(m.title, ls)); }
  const recent = [...p.log].reverse().slice(0, 12);
  if (recent.length) el.append(h('h2', null, 'Recent'), h('div', null, recent.map((x) => h('div', { class: 'field' }, h('span', null, x.title), h('span', { class: 'muted small' }, `${x.date} · ${x.rounds || 0} rds · ${Math.round(x.mins || 0)} min`)))));
  const favCount = {};
  for (const x of p.log) favCount[x.id] = (favCount[x.id] || 0) + 1;
  const top = Object.entries(favCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => L.lesson(id)).filter(Boolean);
  if (top.length) el.append(h('h2', null, 'Most trained'), cardList(top, 5));
  el.append(calmCharts());
  return { title: 'Progress', crumbs: [['Progress']], el };
}

function viewTimerStub() { location.hash = '#/timer'; return { title: 'Timer', crumbs: [], el: h('div') }; }

// ---------------- SETTINGS ----------------
export function viewSettings() {
  const s = S.settings();
  const el = h('div', { class: 'form' });
  const set = (k, v) => { S.setSetting(k, v); onSettings(k, v); };
  const toggle = (k, label, sub) => {
    const b = h('button', { class: 'switch' + (s[k] ? ' on' : ''), role: 'switch', 'aria-checked': String(!!s[k]), 'aria-label': label,
      onclick: () => { const v = !S.settings()[k]; set(k, v); b.classList.toggle('on', v); b.setAttribute('aria-checked', String(v)); } });
    return h('div', { class: 'field' }, h('label', null, label, sub ? h('small', null, sub) : null), b);
  };
  const range = (k, label, min, max, step, fmt) => {
    const out = h('span', { class: 'small muted', style: { width: '64px', textAlign: 'right' } }, fmt(s[k]));
    const r = h('input', { type: 'range', min, max, step, value: s[k], 'aria-label': label });
    r.oninput = () => { out.textContent = fmt(+r.value); set(k, +r.value); };
    return h('div', { class: 'field' }, h('label', null, label), r, out);
  };
  const select = (k, label, opts, sub) => {
    const sl = h('select', { 'aria-label': label }, opts.map(([v, t]) => h('option', { value: v, selected: String(s[k]) === String(v) }, t)));
    sl.onchange = () => set(k, isNaN(+sl.value) || sl.value === '' ? sl.value : +sl.value);
    return h('div', { class: 'field' }, h('label', null, label, sub ? h('small', null, sub) : null), sl);
  };
  el.append(h('h1', null, 'Settings'), spaceSetting());
  // a long page on a phone: jump straight to a section (some are filled in later, so look them up on tap)
  const jump = (name) => { const t = [...el.querySelectorAll('h2')].find((x) => x.textContent.trim() === name); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  el.append(h('nav', { class: 'chips jump', 'aria-label': 'Settings sections' },
    [['Training', 'Training'], ['Voice & sound', 'Voice'], ['Screen', 'Screen'], ['My boxer', 'My boxer'], ['Technique', 'Technique'], ['Use it offline', 'Offline'], ['Back up progress', 'Back up'], ['Safety', 'Safety']]
      .map(([name, label]) => h('button', { class: 'chip', onclick: () => jump(name) }, label))));
  // stance first: everything (calls, mitts, the coach, the demos) follows it
  const stBtns = [];
  const stBtn = (sp, label) => {
    const b = h('button', { class: 'btn small' + (!!s.southpaw === sp ? ' gold' : ''), 'aria-pressed': String(!!s.southpaw === sp),
      onclick: () => { set('southpaw', sp); stBtns.forEach(([x, v]) => { x.classList.toggle('gold', v === sp); x.setAttribute('aria-pressed', String(v === sp)); }); } }, label);
    stBtns.push([b, sp]);
    return b;
  };
  el.append(h('div', { class: 'field' }, h('label', null, 'My stance', h('small', null, 'Southpaw mirrors every drill, call and demo')),
    h('div', { style: { display: 'flex', gap: '8px' } }, stBtn(false, 'Orthodox'), stBtn(true, 'Southpaw'))));
  // how you train: the app moves your boxer for you, or the phone camera watches you and you move him
  const tmBtns = [];
  const tmNote = h('small', null, '');
  const tmText = (m) => (m === 'camera'
    ? 'Camera frames stay on this device and are not saved. Scores and punch counts are estimates. Poor light or hidden joints can cause missed movements. The camera cannot measure force or judge your full technique. Prop the phone about 2 m away at chest height.'
    : 'Your boxer on screen does every move for you: you shadow it.');
  const cameraNotice = 'Video stays on this device. Google’s MediaPipe notice says it sends usage and performance metrics to Google. Choose Automatic to train without the camera or MediaPipe.';
  const chooseTracking = (mode) => {
    const camera = mode === 'camera';
    if (camera && s.trackMode !== mode && !confirm(cameraNotice + '\n\nEnable camera tracking on this device?')) return false;
    set('cameraNotice', camera ? 1 : null);
    set('trackMode', mode);
    if (!camera) {
      set('tvMirror', false);
      tvB.classList.remove('on');
      tvB.setAttribute('aria-checked', 'false');
    }
    tmNote.textContent = tmText(mode);
    for (const [button, value] of tmBtns) {
      button.classList.toggle('gold', value === mode);
      button.setAttribute('aria-pressed', String(value === mode));
    }
    return true;
  };
  const tmBtn = (m, label) => {
    const b = h('button', { class: 'btn small' + ((s.trackMode || 'auto') === m ? ' gold' : ''), 'aria-pressed': String((s.trackMode || 'auto') === m),
      onclick: () => chooseTracking(m) }, label);
    tmBtns.push([b, m]);
    return b;
  };
  tmNote.textContent = tmText(s.trackMode || 'auto');
  el.append(h('div', { class: 'field' }, h('label', null, 'How you train', tmNote),
    h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, tmBtn('auto', 'Automatic'), tmBtn('camera', 'Camera tracking'))));
  el.append(h('p', { class: 'muted small' }, cameraNotice, ' ',
    h('a', { href: 'https://policies.google.com/privacy', target: '_blank', rel: 'noopener noreferrer' }, 'Google privacy policy')));
  // camera tracking: just the upper body (close, phone at chest height) or the whole body with the feet
  const tbBtns = [];
  const tbNote = h('small', null, '');
  const tbText = (m) => (m === 'full'
    ? 'Full body: stand about 3 m back so it sees you from head to feet. Your feet, knees and hips move your boxer too, and every step you take, he takes.'
    : 'Upper body: about 2 m back, head to hips in the picture. Your hands, shoulders and head move your boxer; when your whole upper body moves sideways or in and out, he steps with you.');
  const tbBtn = (m, label) => {
    const b = h('button', { class: 'btn small' + ((s.trackBody || 'upper') === m ? ' gold' : ''), 'aria-pressed': String((s.trackBody || 'upper') === m),
      onclick: () => { set('trackBody', m); tbNote.textContent = tbText(m); tbBtns.forEach(([x, v]) => { x.classList.toggle('gold', v === m); x.setAttribute('aria-pressed', String(v === m)); }); } }, label);
    tbBtns.push([b, m]);
    return b;
  };
  tbNote.textContent = tbText(s.trackBody || 'upper');
  el.append(h('div', { class: 'field' }, h('label', null, 'Camera tracking: what it follows', tbNote),
    h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, tbBtn('upper', 'Upper body'), tbBtn('full', 'Full body'))));
  el.append(toggle('liveFixes', 'Live corrections', 'Camera tracking: after each combination the coach calls the one thing to fix, or says when it was clean'));
  // how the last camera session ran on this phone: if it felt slow, a screenshot of this says why
  const cs = s.camStats;
  if (cs && cs.fps) {
    const tr = `tracker ${cs.rate}/s (${cs.model}, ${cs.gpu === 'page' ? 'on page' : cs.gpu ? 'GPU' : 'CPU'}, ${cs.ms} ms a frame${cs.cam ? ', camera ' + cs.cam : ''})`;
    const delay = cs.delay;
    el.append(h('div', { class: 'field' }, h('label', null, 'Last camera session'),
      h('small', { class: 'cam-stats' }, `${cs.date} · 3D picture ${cs.fps} fps (estimated refresh ${cs.hz} Hz, quality step ${cs.q}) · ${tr}.`,
        delay ? ` Tracker response over ${delay.n} recent frames had a median of ${delay.median} ms. 95% returned within ${delay.p95} ms. Excludes camera and screen delay.` : '')));
  }
  // TV: the phone stands back and tracks you, its screen is mirrored to the TV, and you never touch it
  const tvB = h('button', { class: 'switch' + (s.tvMirror ? ' on' : ''), role: 'switch', 'aria-checked': String(!!s.tvMirror), 'aria-label': 'Phone tracks me, TV shows the fight',
    onclick: () => {
      const v = !S.settings().tvMirror;
      if (v && !chooseTracking('camera')) return;
      set('tvMirror', v);
      tvB.classList.toggle('on', v); tvB.setAttribute('aria-checked', String(v));
      if (v) { // a living-room ring needs the feet: full body and camera tracking go with it
        set('trackBody', 'full'); tbNote.textContent = tbText('full'); tbBtns.forEach(([x, m]) => { x.classList.toggle('gold', m === 'full'); x.setAttribute('aria-pressed', String(m === 'full')); });
      }
    } });
  el.append(h('div', { class: 'field' }, h('label', null, 'Phone tracks me, TV shows the fight',
    h('small', null, 'Mirror the phone to the TV (iPhone: Control Centre › Screen Mirroring; Android: Cast or Smart View). Stand the phone sideways at waist height, 3 m back, screen toward you. Tap Start and walk to your spot: the round starts by itself when it sees you head to feet in your guard. Both gloves straight up over your head for a second pauses; do it again to carry on. Put the TV in Game mode for less lag.')), tvB));
  el.append(h('h2', null, 'Training'));
  // age: one box that sets the recommended speed, reaction time, rounds and sparring level for that age
  const ageIn = h('input', { type: 'number', min: 4, max: 100, inputmode: 'numeric', value: s.age || '', placeholder: 'Age', 'aria-label': 'Your age', style: { width: '84px' } });
  const ageApply = () => {
    if (!ageIn.reportValidity()) return;
    const rec = S.applyAge(ageIn.value);
    if (!ageIn.value) { toast('Age cleared. Your training settings are unchanged.'); return; }
    if (!rec) { toast('Type an age between 4 and 100.'); return; }
    toast(`Set for age ${S.settings().age}: ${rec.padSpeed}x pads, ${rec.roundLen / 60} min rounds. Change anything below.`, 3500);
    dispatchEvent(new HashChangeEvent('hashchange'));
  };
  ageIn.onchange = ageApply;
  el.append(h('div', { class: 'field' }, h('label', null, 'My age', h('small', null, 'Sets the recommended pad speed, reaction time, round length and sparring level for your age, and matches the conditioning sessions to it. You can still change each one.')), ageIn));
  el.append(weekEditor());
  el.append(toggle('ageNotes', 'Age advice when a section opens', 'A short safety and advice card for your age, once a day per section'));
  if (Object.keys(s.ageNotesOff || {}).length) el.append(h('div', { class: 'field' }, h('label', null, 'Sections with age advice turned off', h('small', null, Object.keys(s.ageNotesOff).map((k) => L.module(k)?.title || k).join(', '))), h('button', { class: 'btn small', onclick: () => { S.setSetting('ageNotesOff', {}); toast('Age advice back on for every section.'); dispatchEvent(new HashChangeEvent('hashchange')); } }, 'Turn back on')));
  el.append(select('level', 'Level', [[1, 'Level 1'], [2, 'Level 2'], [3, 'Level 3 (default)'], [4, 'Level 4']], 'Sets the maximum drill level for automatic pads, Today and programmes. Levels 1 and 2 keep a steady pad pace.'));
  el.append(select('pace', 'Starting pace', [['slow', 'Slow'], ['medium', 'Medium (default)'], ['fast', 'Fast']]));
  el.append(range('reaction', 'Reaction time for incoming punches', 0.35, 1.2, 0.05, (v) => v.toFixed(2) + ' s'));
  el.append(range('fireBack', 'How often the coach fires back', 0, 0.8, 0.05, (v) => Math.round(v * 100) + '%'));
  el.append(toggle('labelsOff', 'Labels off', 'Hide calls and mitt numbers: read his body like real pads'));
  el.append(select('comboCall', 'Coach calls the combo', [['every', 'Every time'], ['some', 'Every few times'], ['once', 'Once (first time only)']], 'After he has said it, read his pads'));
  el.append(toggle('padRed', 'Red pad before he punches', 'Off: no warning colour, read his shoulders and hands'));
  el.append(select('padSpeed', 'Pad drill speed', [[0.5, '0.5x · slow feed'], [0.75, '0.75x'], [1, '1x (default)'], [1.25, '1.25x'], [1.5, '1.5x'], [2, '2x · fight-fast feed']], 'How fast the coach feeds the combinations. Also on the bar during pads.'));
  el.append(select('roundLen', 'Round length (timer, pads & Defence Lab)', [[60, '1 min'], [90, '1.5 min'], [120, '2 min'], [180, '3 min']]));
  el.append(select('restLen', 'Rest', [[30, '30 s'], [45, '45 s'], [60, '60 s']]));
  const sw = S.settings().coachSwap || {};
  const coachSel = h('select', { 'aria-label': 'Coach' }, h('option', { value: '' }, 'Automatic (right coach for each module)'), Object.values(COACHES).map((c) => h('option', { value: c.id, selected: sw.all === c.id }, `${c.name} “${c.nickname}”`)));
  coachSel.onchange = () => set('coachSwap', { ...(S.settings().coachSwap || {}), all: coachSel.value });
  el.append(h('div', { class: 'field' }, h('label', null, 'Coach', h('small', null, 'Swap the coach for every drill')), coachSel));
  el.append(h('h2', null, 'Voice & sound'));
  el.append(toggle('voiceOn', 'Coach voice', 'If off (or no voice on this device): big text and beeps'));
  const voices = listVoices();
  const vSel = h('select', { 'aria-label': 'Voice' }, h('option', { value: '' }, "Each coach's own recorded voice (recommended)"), voices.map((v) => h('option', { value: v.voiceURI, selected: s.voiceURI === v.voiceURI }, `Device voice: ${v.name} (${v.lang})`)));
  vSel.onchange = () => set('voiceURI', vSel.value);
  el.append(h('div', { class: 'field' }, h('label', null, 'Voice', h('small', null, voices.length ? `${voices.length} voices on this device` : 'No voices found yet')), vSel));
  const vsSel = h('select', { 'aria-label': 'Coach voices' },
    h('option', { value: 'philly', selected: (s.voiceStyle || 'philly') === 'philly' }, 'Philly gym coaches (every coach)'),
    h('option', { value: 'own', selected: s.voiceStyle === 'own' }, "Each coach's own accent"));
  vsSel.addEventListener('change', () => { set('voiceStyle', vsSel.value); stopSpeech(); speak('Hands up. One-two!', { coach: COACHES.eli, priority: 'call' }); });
  el.append(h('div', { class: 'field' }, h('label', null, 'Coach voices', h('small', null, 'Two Philly gym voices, or each coach with his own accent')), vsSel));
  el.append(range('voiceVolume', 'Voice volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'));
  el.append(range('voiceRate', 'Voice speed', 0.7, 1.4, 0.05, (v) => v.toFixed(2) + '×'));
  el.append(range('sfxVolume', 'Bell & sounds volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'));
  // one tap speaks the line, the next tap stops it: never queues the line up again and again
  const testBtn = h('button', { class: 'btn small' }, 'Speak');
  let testTimer = 0;
  const testDone = () => { clearTimeout(testTimer); testBtn.textContent = 'Speak'; };
  testBtn.onclick = () => {
    if (testBtn.textContent === 'Stop' || isSpeaking()) { stopSpeech(); testDone(); return; }
    stopSpeech();
    speak('Hands up. Chin down. Make him miss, make him pay.', { priority: 'call', coach: coachForTest(), onend: testDone });
    testBtn.textContent = 'Stop';
    testTimer = setTimeout(testDone, 6000);
  };
  el.append(h('div', { class: 'field' }, h('label', null, 'Test the voice'), testBtn));
  el.append(toggle('subtitles', 'Subtitles', 'Always on in TV mode'));
  el.append(toggle('cuesOn', 'Constant coach cues'));
  el.append(range('cueMin', 'Cues: shortest gap', 10, 40, 1, (v) => v + ' s'));
  el.append(range('cueMax', 'Cues: longest gap', 15, 60, 1, (v) => v + ' s'));
  el.append(range('bpm', 'Metronome BPM', 60, 200, 1, (v) => v + ''));
  el.append(h('h2', null, 'Screen'));
  el.append(select('display', 'Phone or TV', [['phone', 'Phone'], ['mirror', 'TV (phone mirrored to the TV)'], ['tv', 'TV browser (app open on the TV or a laptop)'], ['auto', 'Automatic'], ['audio', 'Audio only (screen off / pocket)']]));
  el.append(h('p', { class: 'muted small' }, 'TV: menus stay exactly like the phone. As soon as you start a drill, sparring or any session the screen switches to a TV layout: big calls and clock, the buttons fade when you are not touching the phone (tap anywhere to bring them back). Turn the phone sideways to fill the TV (rotation lock off in Control Centre).'));
  const flat = toggle('lowPower', 'Low-power graphics', 'Use flat 2D figures instead of 3D. Your 3D setting is saved.');
  const automatic = graphicsMode('auto', navigator);
  const quality = select('graphics', '3D graphics', [['auto', 'Auto · ' + GRAPHICS[automatic].name],
    ...Object.entries(GRAPHICS).map(([id, profile]) => [id, profile.name])]);
  const choice = quality.querySelector('select');
  const detail = h('small', { role: 'status' });
  quality.querySelector('label').append(detail);
  const controls = h('section', { class: 'graphics-controls', 'aria-label': 'Graphics controls' });
  const summary = h('p', { class: 'graphics-budget', role: 'status' });
  const sliders = [];
  const slider = (key, label, min, max, step, format) => {
    const out = h('output');
    const input = h('input', { type: 'range', min, max, step, value: s[key], 'aria-label': label });
    const update = () => {
      out.textContent = format(+input.value);
      input.setAttribute('aria-valuetext', out.textContent);
    };
    update();
    input.oninput = () => { set(key, +input.value); update(); describe(); };
    sliders.push(input);
    return h('label', { class: 'graphics-slider' }, h('span', null, label), out, input);
  };
  const fps = select('frameTarget', 'Frame rate target', [[60, '60 fps'], [30, '30 fps']]);
  const describe = () => {
    const budget = renderBudget(s, navigator, matchMedia('(prefers-reduced-motion: reduce)').matches);
    choice.disabled = !!s.lowPower || !!s.batterySaver;
    fps.querySelector('select').disabled = !!s.batterySaver;
    sliders.forEach((input, i) => {
      input.disabled = !!s.lowPower || (i === 1 && budget.mode === 'low') ||
        (i === 2 && (budget.mode === 'low' || budget.reduced));
    });
    detail.textContent = s.lowPower ? 'Turn off low-power graphics to use 3D.' :
      GRAPHICS[budget.mode].detail + ' Resolution adapts during training.';
    const effective = s.lowPower ? '2D' : [GRAPHICS[budget.mode].name, Math.round(budget.scale * 100) + '% scale',
      budget.shadow ? budget.shadow + ' px shadows' : 'Shadows off', ['Still gym', 'Light activity', 'Full activity'][budget.activity]].join(' · ');
    summary.textContent = effective + ' · ' + budget.fps + ' fps target';
  };
  controls.append(quality,
    slider('renderScale', '3D resolution', 55, 100, 5, v => v + '%'),
    slider('shadowDetail', 'Shadow limit', 0, 3, 1, v => ['Off', '512 px', '1024 px', '2048 px'][v]),
    slider('gymActivity', 'Gym activity', 0, 2, 1, v => ['Still', 'Light', 'Full'][v]),
    fps, toggle('batterySaver', 'Battery saver', 'Use Performance, up to 85% resolution and a 30 fps target. Keeps your choices for later.'),
    toggle('reducedMotion', 'Reduce motion', 'Disable gym movement, automatic camera sweeps and hit jolts. Device motion preferences also apply.'),
    flat, summary, h('small', { class: 'muted' }, 'Changes apply to the next session. Quality limits shadows and gym activity. Background boxers appear in the pad gym only when tracking is off and drawing stays smooth.'),
    h('a', { class: 'btn', href: '#/form/tq-1' }, 'Check graphics with a jab'));
  controls.addEventListener('change', describe);
  controls.addEventListener('click', e => { if (e.target.closest('button')) describe(); });
  describe();
  el.append(controls);
  el.append(myBoxer(s, set));
  el.append(h('h2', null, 'Technique'));
  el.append(select('catchHand', 'Catch and parry the jab with', [['auto', 'Auto: by my guard (long: lead, Philly: rear, high: either)'], ['lead', 'My lead hand'], ['rear', 'My rear hand']]));
  el.append(offlineBox());
  el.append(h('h2', { id: 'backup', tabindex: '-1' }, 'Back up progress'));
  const code = h('textarea', { class: 'code', readonly: true, 'aria-label': 'Backup code' });
  el.append(h('div', { class: 'info' }, h('p', null, 'This code contains your private profile and diary. It is not encrypted. Keep a copy somewhere safe and only restore your own codes.'),
    h('div', { class: 'row', style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
      h('button', { class: 'btn', onclick: async () => { code.value = S.makeBackup(); code.select(); try { await navigator.clipboard.writeText(code.value); toast('Backup code copied.'); } catch (e) { toast('Code ready: copy it from the box.'); } } }, 'Make backup code')),
    code));
  const paste = h('textarea', { class: 'code', placeholder: 'Paste a CORNER1… code here', 'aria-label': 'Restore code' });
  el.append(h('div', { class: 'info' }, h('p', null, 'Restore progress (replaces what is on this device).'), paste,
    h('button', { class: 'btn gold', style: { marginTop: '8px' }, onclick: () => { if (!confirm('Replace the profile, settings and training history on this device with this backup?')) return; try { S.restoreBackup(paste.value); toast('Progress restored.'); setTimeout(() => location.reload(), 600); } catch (e) { toast(e.message, 4000); } } }, 'Restore')));
  el.append(h('h2', null, 'Safety'), h('div', { class: 'info' },
    h('p', null, 'Warm up first. Drink water. Stop if you feel dizzy or have chest pain.'),
    h('p', null, 'If you get headaches, dizziness or blurred vision after sparring, stop and see a doctor.'),
    h('p', null, 'Pad drills here are shadow pads: punch the air in front of the screen, never toward a TV or a wall. Clear your space first.')));
  const upd = h('button', { class: 'btn small', onclick: () => { if (window.__cornerCheckUpdate) { window.__cornerCheckUpdate(); toast('Checking… return Home after training to apply updates.'); } else toast('Updates need the installed app online.'); } }, 'Check for update');
  el.append(h('div', { class: 'field' }, h('label', null, 'App version', h('small', null, VERSION.replace('corner-', ''))), upd));
  el.append(h('p', { class: 'muted small' }, 'CORNER · all characters are original · 3D engine: three.js (MIT licence).'));
  return { title: 'Settings', crumbs: [['Settings']], el };
}

export function onSettings(k, v) {
  const s = S.settings();
  if (['voiceOn', 'voiceURI', 'voiceVolume', 'voiceRate', 'voiceStyle'].includes(k)) configureVoice(s);
  if (k === 'sfxVolume') setVolume(v);
  if (k === 'display') applyDisplay();
}

export function displayMode() {
  const d = S.settings().display;
  if (d !== 'auto') return d;
  return 'phone';
}
export function applyDisplay() {
  const m = displayMode();
  document.body.classList.toggle('tv', m === 'tv');
  document.body.classList.toggle('mirror', m === 'mirror');
  watchTasks();
}

// A task (drill, sparring, Learn first, perfect form, rounds, footwork, Mind & Calm) is open: body.task.
// With the phone mirrored to a TV, that switches the layout to the TV one; menus stay the phone's.
const TASKS = '.player, .studio, .feet-run, .rounds-run, .mind-run, .camp-run';
let taskWatch = null;
function watchTasks() {
  if (taskWatch) return;
  const body = document.body;
  const tip = h('div', { class: 'rotate-tip', 'aria-hidden': 'true' }, h('b', null, '\u21bb Turn your phone sideways'), h('span', null, 'to fill the TV'));
  body.append(tip);
  let idle = 0;
  const wake = () => {
    body.classList.remove('idle');
    clearTimeout(idle);
    // on the TV the buttons fade after a few seconds without a touch; any touch brings them back
    idle = setTimeout(() => { if (body.classList.contains('mirror') && body.classList.contains('task')) body.classList.add('idle'); }, 4500);
  };
  const update = () => {
    const on = !!document.querySelector(TASKS);
    if (on !== body.classList.contains('task')) { body.classList.toggle('task', on); if (on) wake(); else body.classList.remove('idle'); }
  };
  taskWatch = new MutationObserver(update);
  taskWatch.observe(body, { childList: true });
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, wake, { passive: true, capture: true });
  update();
}

export function viewNotFound() {
  return { title: 'Not found', crumbs: [['Not found']], el: h('div', null, h('h1', null, 'Not found'), h('p', null, 'That page does not exist.'), h('a', { class: 'btn', href: '#/' }, 'Home')) };
}
export { fmtTime };
