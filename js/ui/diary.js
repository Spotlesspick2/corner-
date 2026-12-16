// TRAINING DIARY (Soviet style: one quick entry a day) and the CUSTOM SESSION BUILDER.
// Diary: body weight, resting pulse, sleep, how you felt 1–5, a note; the sessions you did fill themselves in from
// the training log. Trends over time. Builder: any drills from any module, rounds, round length 1–3 min, rest
// 30–60 s; run it on the pads, save favourites.
import { h, toast } from './dom.js';
import * as S from '../core/store.js';
import * as L from '../content/library.js';
import { trendChart } from './mind.js';

const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));
const FELT = ['', 'Awful', 'Flat', 'OK', 'Good', 'Great'];

const entryFor = (date) => (S.progress().diary || []).find((e) => e.date === date) || null;
// what you did that day, from the training log (newest first, one line per thing)
export function sessionsOn(date) {
  const seen = new Map();
  for (const e of S.progress().log) if (e.date === date && e.kind !== 'programme') {
    const k = e.title || e.id;
    const x = seen.get(k) || { title: k, mins: 0, rounds: 0, n: 0 };
    x.mins += e.mins || 0; x.rounds += e.rounds || 0; x.n++;
    seen.set(k, x);
  }
  return [...seen.values()];
}
function save(e) {
  const p = S.progress();
  if (!Array.isArray(p.diary)) p.diary = [];
  const i = p.diary.findIndex((x) => x.date === e.date);
  if (i >= 0) p.diary[i] = { ...p.diary[i], ...e }; else p.diary.push(e);
  p.diary.sort((a, b) => a.date.localeCompare(b.date));
  if (p.diary.length > 1500) p.diary.splice(0, p.diary.length - 1500);
  S.save();
}
const num = (v, lo, hi) => { const n = +String(v).replace(',', '.'); return v !== '' && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };

function form(date, onSaved, { compact = false } = {}) {
  const e = entryFor(date) || {};
  const box = h('div', { class: 'diary-form' });
  const inp = (label, key, attrs, unit) => {
    const x = h('input', { type: 'number', inputmode: 'decimal', value: e[key] ?? '', 'aria-label': label, ...attrs });
    return [x, h('label', { class: 'df-field' }, h('span', null, label), h('span', { class: 'df-in' }, x, unit ? h('small', { class: 'muted' }, unit) : null))];
  };
  const [w, wf] = inp('Body weight', 'weight', { min: 25, max: 200, step: 0.1, placeholder: 'kg' }, 'kg');
  const [pu, pf] = inp('Resting pulse', 'pulse', { min: 30, max: 120, step: 1, placeholder: 'bpm' }, 'bpm');
  const [sl, sf] = inp('Sleep', 'sleep', { min: 0, max: 16, step: 0.5, placeholder: 'hours' }, 'h');
  let felt = e.felt || 0;
  const feltRow = h('div', { class: 'rate df-felt', role: 'group', 'aria-label': 'How you felt, 1 to 5' });
  const drawFelt = () => put(feltRow, [1, 2, 3, 4, 5].map((n) => h('button', { class: n === felt ? 'on' : '', 'aria-label': `${n}: ${FELT[n]}`, onclick: () => { felt = n; drawFelt(); } }, String(n))));
  drawFelt();
  const note = compact ? null : h('textarea', { rows: 2, placeholder: 'Anything to remember (optional)', 'aria-label': 'Note' }, e.note || '');
  const did = sessionsOn(date);
  const ok = h('button', { class: 'btn primary', onclick: () => {
    const entry = { date, weight: num(w.value, 25, 200), pulse: num(pu.value, 30, 120), sleep: num(sl.value, 0, 16), felt: felt || null };
    if (note) entry.note = note.value.trim().slice(0, 500);
    if ([entry.weight, entry.pulse, entry.sleep, entry.felt].every((x) => x == null) && !entry.note) { toast('Fill in at least one thing.'); return; }
    save(entry); toast('Saved in your diary.'); if (onSaved) onSaved();
  } }, entryFor(date) ? 'Update' : 'Save');
  put(box, h('div', { class: 'df-grid' }, wf, pf, sf),
    h('div', { class: 'df-field' }, h('span', null, 'How did you feel?'), feltRow, h('small', { class: 'muted' }, '1 = awful · 5 = great')),
    note,
    h('div', { class: 'df-did' }, h('b', null, 'Sessions done: '), did.length ? did.map((x) => `${x.title}${x.mins >= 1 ? ` (${Math.round(x.mins)} min)` : ''}`).join(' · ') : h('span', { class: 'muted' }, 'nothing logged yet')),
    ok);
  return box;
}

// Today's quick entry
export function diaryCard() {
  const box = h('div', { class: 'info diary-card' });
  const draw = () => {
    const d = S.todayStr(), e = entryFor(d);
    if (e && !box.dataset.edit) {
      put(box, h('p', null, h('b', null, 'Today: '), [e.weight != null ? `${e.weight} kg` : null, e.pulse != null ? `pulse ${e.pulse}` : null, e.sleep != null ? `${e.sleep} h sleep` : null, e.felt ? `felt ${e.felt}/5 (${FELT[e.felt].toLowerCase()})` : null].filter(Boolean).join(' · ') || 'saved'),
        h('div', { class: 'pp-act' }, h('button', { class: 'btn small', onclick: () => { box.dataset.edit = '1'; draw(); } }, 'Edit'), h('a', { class: 'btn small', href: '#/m/timer/diary' }, 'Diary and trends')));
      return;
    }
    put(box, h('p', { class: 'muted small' }, 'One quick entry a day, Soviet style: weight, resting pulse (take it before you get up), sleep, and how you felt.'),
      form(d, () => { delete box.dataset.edit; draw(); }, { compact: true }), h('a', { class: 'small', href: '#/m/timer/diary' }, 'Full diary and trends'));
  };
  draw();
  return box;
}

// the full diary: any day, the list, the trends
export function viewDiary(m, u) {
  const el = h('div', { class: 'diary-page' });
  let date = S.todayStr();
  const draw = () => {
    const list = [...(S.progress().diary || [])].sort((a, b) => b.date.localeCompare(a.date));
    const pick = h('input', { type: 'date', value: date, max: S.todayStr(), 'aria-label': 'Day' });
    pick.onchange = () => { if (pick.value) { date = pick.value; draw(); } };
    const charts = h('div', { class: 'diary-charts' });
    const last = [...list].reverse().slice(-30);
    const series = (key, label, fmt, pad) => {
      const pts = last.filter((e) => e[key] != null).map((e) => ({ x: e.date.slice(5), y: +e[key], tip: `${e.date}: ${fmt(e[key])}` }));
      if (pts.length < 2) return null;
      const ys = pts.map((p) => p.y), lo = Math.min(...ys), hi = Math.max(...ys);
      const yMin = key === 'felt' ? 1 : Math.floor(lo - pad), yMax = key === 'felt' ? 5 : Math.ceil(hi + pad);
      const step = (yMax - yMin) / 2;
      return h('div', { class: 'diary-chart' }, h('h3', null, label), trendChart({ pts, yMin, yMax, ticks: [yMin, yMin + step, yMax], fmt: (v) => String(Math.round(v * 10) / 10), label: `${label} over time` }));
    };
    put(charts, series('weight', 'Body weight (kg)', (v) => `${v} kg`, 1), series('pulse', 'Resting pulse (bpm)', (v) => `${v} bpm`, 3),
      series('sleep', 'Sleep (hours)', (v) => `${v} h`, 1), series('felt', 'How you felt (1–5)', (v) => `${v}/5`, 0));
    if (!charts.children.length) charts.append(h('p', { class: 'muted small' }, 'Trends appear once you have two or more entries.'));
    const rows = list.slice(0, 60).map((e) => h('div', { class: 'diary-row' + (e.date === date ? ' on' : ''), role: 'button', tabindex: '0', onclick: () => { date = e.date; draw(); scrollTo({ top: 0, behavior: 'smooth' }); } },
      h('b', null, e.date), h('span', { class: 'muted small' }, [e.weight != null ? `${e.weight} kg` : null, e.pulse != null ? `${e.pulse} bpm` : null, e.sleep != null ? `${e.sleep} h` : null, e.felt ? `felt ${e.felt}/5` : null].filter(Boolean).join(' · ')),
      h('small', { class: 'muted' }, sessionsOn(e.date).map((x) => x.title).join(' · ') || ''), e.note ? h('small', null, e.note) : null));
    // a resting pulse well above your usual is the classic sign to train easy (the Soviet diary's main use)
    const pul = list.filter((e) => e.pulse != null).slice(0, 8), todayE = entryFor(S.todayStr());
    let warn = null;
    if (todayE && todayE.pulse != null && pul.length >= 4) {
      const base = pul.slice(1).reduce((a, e) => a + e.pulse, 0) / (pul.length - 1);
      if (todayE.pulse >= base + 7) warn = h('div', { class: 'info warn-box' }, h('b', null, `Resting pulse ${todayE.pulse}: about ${Math.round(todayE.pulse - base)} above your usual.`), h('p', null, 'That often means you are tired or getting ill. Train easy today, or rest.'));
    }
    put(el, h('h1', null, u ? u.title : 'Training diary'),
      h('p', { class: 'lead' }, 'One quick entry a day. Take your pulse before you get up: count 30 seconds and double it. Sessions fill themselves in.'),
      warn,
      h('div', { class: 'field' }, h('label', null, 'Day'), pick),
      form(date, draw),
      h('h2', null, 'Trends'), charts,
      h('h2', null, 'Entries'), rows.length ? h('div', { class: 'diary-list' }, rows) : h('p', { class: 'muted' }, 'No entries yet.'));
  };
  draw();
  return { title: 'Training diary', crumbs: [[m.title, '#/m/' + m.id], ['Training diary']], el };
}

// ---------- the custom session builder ----------
const WORKS = [60, 90, 120, 150, 180], RESTS = [30, 45, 60];
export function viewBuilder(m) {
  const el = h('div', { class: 'builder-page' });
  const st = S.settings();
  const cur = { name: '', ids: [], rounds: 3, work: Math.min(180, Math.max(60, +st.roundLen || 120)), rest: Math.min(60, Math.max(30, +st.restLen || 60)) };
  let q = '';
  const runHref = (c) => '#/free?' + new URLSearchParams({ ids: c.ids.join(','), rounds: String(c.rounds), work: String(c.work), rest: String(c.rest), title: c.name || 'My session' }).toString();
  const draw = () => {
    const saved = S.progress().custom || [];
    const results = q.length >= 2 ? L.search(q, {}, {}).filter((l) => l.kind === 'pads' && !l.continuous && !cur.ids.includes(l.id)).slice(0, 12) : [];
    const search = h('input', { type: 'search', placeholder: 'Find drills: jab, philly, slip, cuban…', value: q, 'aria-label': 'Find drills' });
    search.oninput = () => { q = search.value.trim(); const pos = search.selectionStart; draw(); const s2 = el.querySelector('input[type=search]'); s2.focus(); s2.setSelectionRange(pos, pos); };
    const sel = (label, key, values, fmt) => {
      const x = h('select', { 'aria-label': label }, values.map((v) => h('option', { value: v, selected: v === cur[key] }, fmt(v))));
      x.onchange = () => { cur[key] = +x.value; };
      return h('div', { class: 'field' }, h('label', null, label), x);
    };
    const name = h('input', { type: 'text', value: cur.name, placeholder: 'Name it (to save it)', maxlength: 40, 'aria-label': 'Session name' });
    name.oninput = () => { cur.name = name.value; };
    put(el,
      h('h1', null, 'Build a session'),
      h('p', { class: 'lead' }, 'Pick any drills from any module. The coach mixes them on the pads, round after round.'),
      saved.length ? h('section', null, h('h2', null, 'Your saved sessions'), h('div', { class: 'units' }, saved.map((c, i) => h('div', { class: 'unit' },
        h('b', null, c.name), h('small', { class: 'muted' }, `${c.ids.length} drills · ${c.rounds} × ${c.work / 60} min · rest ${c.rest} s`),
        h('div', { class: 'pp-act' }, h('a', { class: 'btn small primary', href: runHref(c) }, 'Start'),
          h('button', { class: 'btn small', onclick: () => { Object.assign(cur, JSON.parse(JSON.stringify(c))); draw(); scrollTo({ top: el.querySelector('.bld-pick').offsetTop - 80, behavior: 'smooth' }); } }, 'Edit'),
          h('button', { class: 'linkbtn small', onclick: () => { if (!confirm(`Delete “${c.name}”?`)) return; saved.splice(i, 1); S.save(); draw(); } }, 'Delete')))))) : null,
      h('h2', { class: 'bld-pick' }, `Drills (${cur.ids.length})`),
      cur.ids.length ? h('div', { class: 'pp-drills' }, cur.ids.map((id) => { const l = L.lesson(id); return l ? h('div', { class: 'pp-drill' }, h('span', null, l.name, h('small', { class: 'muted' }, ` · ${L.schoolName(l.school)} · Level ${l.level}`)), h('button', { class: 'btn small', 'aria-label': `Remove ${l.name}`, onclick: () => { cur.ids = cur.ids.filter((x) => x !== id); draw(); } }, 'Remove')) : null; })) : h('p', { class: 'muted small' }, 'No drills yet: find some below.'),
      search,
      results.length ? h('div', { class: 'pp-drills bld-results' }, results.map((l) => h('div', { class: 'pp-drill' }, h('span', null, l.name, h('small', { class: 'muted' }, ` · ${L.schoolName(l.school)} · Level ${l.level}`)), h('button', { class: 'btn small gold', onclick: () => { cur.ids.push(l.id); draw(); } }, 'Add')))) : q.length >= 2 ? h('p', { class: 'muted small' }, 'Nothing found.') : null,
      h('h2', null, 'Rounds'),
      sel('Rounds', 'rounds', [1, 2, 3, 4, 5, 6, 8, 10, 12], String),
      sel('Round length', 'work', WORKS, (v) => (v % 60 ? `${Math.floor(v / 60)}:30` : `${v / 60} min`)),
      sel('Rest', 'rest', RESTS, (v) => `${v} s`),
      h('div', { class: 'field' }, h('label', null, 'Name'), name),
      h('div', { class: 'pp-act' },
        h('button', { class: 'btn primary', onclick: () => { if (!cur.ids.length) { toast('Add at least one drill.'); return; } location.hash = runHref(cur); } }, 'Start'),
        h('button', { class: 'btn gold', onclick: () => {
          if (!cur.ids.length) { toast('Add at least one drill.'); return; }
          if (!cur.name.trim()) { toast('Give it a name to save it.'); name.focus(); return; }
          const p = S.progress();
          if (!Array.isArray(p.custom)) p.custom = [];
          const i = p.custom.findIndex((c) => c.name === cur.name.trim());
          const c = { name: cur.name.trim(), ids: [...cur.ids], rounds: cur.rounds, work: cur.work, rest: cur.rest };
          if (i >= 0) p.custom[i] = c; else p.custom.push(c);
          S.save(); toast('Saved as a favourite.'); draw();
        } }, 'Save as favourite')));
  };
  draw();
  return { title: 'Build a session', crumbs: [[m.title, '#/m/' + m.id], ['Build a session']], el };
}
