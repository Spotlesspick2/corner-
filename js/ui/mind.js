// MIND & CALM: the guided pre-sparring routine, the between-round reset, the after-sparring journal and the
// charts that show whether it is working (calm score and eyes-closed over time, Defence Lab scores).
import { h, fmtTime } from './dom.js';
import * as S from '../core/store.js';
import { roundCursor } from '../core/rounds.js';
import { play, unlockAudio, startKeepAlive, stopKeepAlive } from '../core/audio.js';
import { holdAwake } from '../core/wake.js';
import { speak, stopSpeech } from '../core/voice.js';
import { COACHES } from '../../data/coaches.js';
import { PRE_SPAR, BOX_CALLS, CUE_WORDS, wordLine, RESET, RESET_TIPS, EYES } from '../../data/mind.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dShort = (s) => `${+s.slice(8, 10)}/${+s.slice(5, 7)}`;           // UK day/month
const dLong = (s) => `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]}`;
const coach = () => COACHES[(S.settings().coachSwap || {}).all] || COACHES.eli;

// ---------- plans: a routine becomes a list of timed lines and visuals ----------
export function prePlan(word) {
  const ev = [], vis = [];
  let t = 0;
  for (const st of PRE_SPAR.steps) {
    if (st.kind === 'say') { ev.push({ t: t + 0.3, text: st.text }); vis.push({ t0: t, t1: t + st.t, kind: 'text', text: st.text }); t += st.t; }
    else if (st.kind === 'box') {
      const d = st.cycles * 4 * st.sec;
      vis.push({ t0: t, t1: t + d, kind: 'box', sec: st.sec });
      for (let c = 0; c < st.cycles; c++) {
        ['in', 'hold', 'out', 'hold2'].forEach((k, i) => ev.push({ t: t + (c * 4 + i) * st.sec + 0.05, text: BOX_CALLS[k], quiet: true }));
      }
      t += d;
    } else if (st.kind === 'see') {
      const gap = st.t / st.lines.length;
      st.lines.forEach((x, i) => { ev.push({ t: t + 0.3 + i * gap, text: x }); vis.push({ t0: t + i * gap, t1: t + (i + 1) * gap, kind: 'text', text: x, dim: 'Picture it' }); });
      t += st.t;
    } else if (st.kind === 'word') {
      ev.push({ t: t + 0.3, text: wordLine(word) });
      vis.push({ t0: t, t1: t + st.t, kind: 'word', text: word });
      t += st.t;
    }
  }
  return { total: t, ev, vis, title: PRE_SPAR.title };
}
export function resetPlan(tips) {
  const T = RESET.secs;
  const ev = [
    { t: 0.2, text: RESET.open },
    { t: 3.2, text: RESET.breathIn, quiet: true },
    { t: 8, text: RESET.breathOut, quiet: true },
    { t: 24, text: RESET.two },
    { t: 26, text: tips[0] },
    { t: 33, text: tips[1] },
    { t: 41, text: RESET.settle, quiet: true },
    { t: T - 10, text: RESET.ten },
    { t: T + 0.6, text: RESET.go },
  ];
  const vis = [
    { t0: 0, t1: 3, kind: 'text', text: RESET.open },
    { t0: 3, t1: 23, kind: 'breath', inS: 5, outS: 7 },
    { t0: 23, t1: 40, kind: 'tips', tips },
    { t0: 40, t1: T, kind: 'breath', inS: 4, outS: 6, tips },
  ];
  return { total: T + 2.5, ev, vis, title: RESET.title, bell: T, beeps: [T - 3, T - 2, T - 1] };
}

// ---------- the runner: full screen, voice and a breathing picture ----------
let running = null;
export function runPlan(plan, onDone) {
  if (running) running.stop();
  unlockAudio();
  const c = coach();
  const visEl = h('div', { class: 'mr-vis' });
  const textEl = h('div', { class: 'mr-text', 'aria-live': 'polite' });
  const clockEl = h('div', { class: 'mr-clock' });
  const pauseBtn = h('button', { class: 'btn primary' }, 'Pause');
  const stopBtn = h('button', { class: 'btn' }, 'Stop');
  const root = h('dialog', { class: 'mind-run', 'aria-label': plan.title },
    h('div', { class: 'mr-top' }, h('b', null, plan.title), clockEl),
    h('div', { class: 'mr-body' }, visEl, textEl),
    h('div', { class: 'mr-bar' }, pauseBtn, stopBtn));
  document.body.append(root);
  root.showModal();
  let t = 0, last, raf, iv, lock, cur = null, done = false, paused = false;
  const voice = roundCursor(plan.ev);
  const sounds = roundCursor([...(plan.beeps || []).map(t => ({ t, name: 'countdown' })),
    ...(plan.bell != null ? [{ t: plan.bell, name: 'bell' }] : [])]);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function label(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }
  // the box: a dot runs round a square, one side per phase
  const box = h('div', { class: 'mr-box' }, h('i', { class: 'dot' }), h('span', { class: 'lab', 'aria-live': 'polite' }), h('span', { class: 'n' }));
  const breath = h('div', { class: 'mr-breath' }, h('i'), h('span', { class: 'lab', 'aria-live': 'polite' }));
  function show(v) {
    if (v && cur === v) return;
    cur = v;
    visEl.replaceChildren();
    if (!v) { label(textEl, plan.bell ? RESET.go : ''); return; }
    if (v.kind === 'box') visEl.append(box);
    else if (v.kind === 'breath') { visEl.append(breath); if (v.tips) visEl.append(h('ol', { class: 'mr-tips small' }, v.tips.map((x) => h('li', null, x)))); }
    else if (v.kind === 'word') visEl.append(h('div', { class: 'mr-word' }, v.text));
    else if (v.kind === 'tips') visEl.append(h('ol', { class: 'mr-tips' }, v.tips.map((x) => h('li', null, x))));
    else if (v.dim) visEl.append(h('div', { class: 'mr-dim' }, v.dim));
    if (v.kind === 'box') textEl.textContent = 'Keep it comfortable. Breathe normally whenever you need to.';
    else if (v.kind === 'breath') textEl.textContent = v.tips ? 'Breathe. Your two things' : 'In through the nose, long and slow out through the mouth.';
    else if (v.kind === 'tips') textEl.textContent = 'Two things for the next round';
    else textEl.textContent = v.kind === 'word' ? 'Your word for today' : v.text;
  }
  function frame() {
    if (paused || done) return;
    const ms = performance.now();
    t += (ms - last) / 1000;
    last = ms;
    // Never queue a future hold or bell that could play after Stop.
    voice.advance(t, t, e => speak(e.text, { priority: e.quiet ? 'cue' : 'info', coach: c }));
    sounds.advance(t, t, s => play(s.name, s.name === 'bell' ? { rings: 1 } : {}));
    if (t >= plan.total) { finish(true); return; }
    if (document.hidden) return;
    const v = plan.vis.find((x) => t >= x.t0 && t < x.t1) || null;
    show(v);
    if (v && v.kind === 'box') {
      const ph = Math.floor((t - v.t0) / v.sec) % 4, f = ((t - v.t0) % v.sec) / v.sec;
      // in: up the left side · hold: along the top · out: down the right · hold: along the bottom
      if (!reduced.matches) {
        const P = [[0, 1 - f], [f, 0], [1, f], [1 - f, 1]][ph];
        box.firstChild.style.left = (P[0] * 100) + '%';
        box.firstChild.style.top = (P[1] * 100) + '%';
      }
      label(box.children[1], ['Breathe in', 'Hold', 'Breathe out', 'Hold'][ph]);
      label(box.children[2], String(Math.max(1, Math.ceil(v.sec * (1 - f)))));
    }
    if (v && v.kind === 'breath') {
      const cyc = v.inS + v.outS, u = (t - v.t0) % cyc, inn = u < v.inS;
      if (!reduced.matches) {
        const k = inn ? u / v.inS : 1 - (u - v.inS) / v.outS;
        breath.firstChild.style.transform = `scale(${0.45 + 0.55 * (0.5 - 0.5 * Math.cos(Math.PI * k))})`;
      }
      label(breath.children[1], inn ? 'In' : 'Out');
    }
    label(clockEl, fmtTime(Math.max(0, plan.total - t)));
    raf = requestAnimationFrame(frame);
  }
  function release() {
    cancelAnimationFrame(raf);
    clearInterval(iv);
    stopKeepAlive();
    lock?.release();
    lock = null;
    stopSpeech();
  }
  function resume() {
    last = performance.now();
    startKeepAlive();
    lock = holdAwake();
    iv = setInterval(() => { if (document.hidden) frame(); }, 250);
    frame();
  }
  function finish(ok) {
    if (done) return;
    done = true;
    release();
    removeEventListener('hashchange', stop);
    document.removeEventListener('visibilitychange', visibility);
    root.close();
    root.remove();
    running = null;
    onDone?.(ok);
  }
  function toggle() {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    if (paused) {
      release();
      // Rejoin box breathing on an inhale, never partway through a hold.
      if (cur?.kind === 'box') {
        t = cur.t0 + Math.floor((t - cur.t0) / (4 * cur.sec)) * 4 * cur.sec;
        voice.seek(t);
      }
      show(null);
      textEl.textContent = 'Paused. Breathe normally.';
      label(clockEl, fmtTime(Math.max(0, plan.total - t)));
    } else resume();
  }
  function visibility() {
    cancelAnimationFrame(raf);
    if (!document.hidden) frame();
  }
  const stop = () => finish(false);
  pauseBtn.onclick = toggle;
  stopBtn.onclick = stop;
  root.oncancel = e => { e.preventDefault(); stop(); };
  root.onkeydown = e => e.stopPropagation();
  document.addEventListener('visibilitychange', visibility);
  addEventListener('hashchange', stop);
  running = { stop };
  resume();
  return running;
}

// ---------- charts ----------
const STATUS = { never: ['#0aac23', 'circle', 'never'], sometimes: ['#fbb315', 'tri', 'sometimes'], often: ['#dc3c3d', 'square', 'often'] };
function markShape(kind, x, y, col) {
  if (kind === 'tri') return `<path d="M${x} ${y - 5.5}L${x + 5.5} ${y + 4.5}H${x - 5.5}Z" fill="${col}" stroke="#1c1f26" stroke-width="2"/>`;
  if (kind === 'square') return `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" rx="1.5" fill="${col}" stroke="#1c1f26" stroke-width="2"/>`;
  return `<circle cx="${x}" cy="${y}" r="5" fill="${col}" stroke="#1c1f26" stroke-width="2"/>`;
}
// One measure over time: a 2 px line in the app's gold, a recessive grid, optional status markers (with a shape
// and a key, never colour alone), tap or hover a point to read it.
export function trendChart({ pts, yMin, yMax, ticks, fmt, label, status }) {
  const W = 340, H = 150, L = 30, R = 10, T = 10, B = 22;
  const n = pts.length;
  const X = (i) => L + (n === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
  const Y = (v) => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${label}">`;
  for (const v of ticks) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#303030" stroke-width="1"/><text x="${L - 6}" y="${Y(v) + 4}" fill="#a7acb7" font-size="10" text-anchor="end">${fmt(v)}</text>`;
  s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#474747" stroke-width="1"/>`;
  if (n > 1) s += `<polyline fill="none" stroke="#d9ad52" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts.map((p, i) => `${X(i)},${Y(p.y)}`).join(' ')}"/>`;
  pts.forEach((p, i) => {
    const st = status && STATUS[p.mark];
    s += st ? markShape(st[1], X(i), Y(p.y), st[0]) : `<circle cx="${X(i)}" cy="${Y(p.y)}" r="4" fill="#d9ad52" stroke="#1c1f26" stroke-width="2"/>`;
    s += `<circle class="hit" data-i="${i}" cx="${X(i)}" cy="${Y(p.y)}" r="14" fill="transparent"/>`;
  });
  const first = pts[0], lastP = pts[n - 1];
  s += `<text x="${L}" y="${H - 6}" fill="#a7acb7" font-size="10">${first.x}</text>`;
  if (n > 1) s += `<text x="${W - R}" y="${H - 6}" fill="#a7acb7" font-size="10" text-anchor="end">${lastP.x}</text>`;
  s += '</svg>';
  const info = h('div', { class: 'small muted chart-info' }, 'Tap a point to read it.');
  const box = h('div', { class: 'chart', html: s });
  const read = (i) => { const p = pts[i]; info.textContent = p.tip; box.querySelectorAll('.hit').forEach((c) => c.setAttribute('stroke', c.dataset.i === String(i) ? '#f2f1ee' : 'none')); };
  box.addEventListener('click', (e) => { const c = e.target.closest('.hit'); if (c) read(+c.dataset.i); });
  box.addEventListener('pointerover', (e) => { const c = e.target.closest('.hit'); if (c) read(+c.dataset.i); });
  const key = status ? h('div', { class: 'chart-key small', html: Object.values(STATUS).map(([col, sh, t]) => `<span><svg width="14" height="14" viewBox="0 0 14 14">${markShape(sh, 7, 7, col)}</svg> eyes closed ${t}</span>`).join('') }) : null;
  return h('div', null, box, key, info);
}

// ---------- the module page ----------
export function viewMind(m) {
  const el = h('div');
  el.append(h('h1', null, m.title), h('p', { class: 'lead' }, 'For freezing and closing your eyes under fire. Breathe it down before you spar, reset properly between rounds, and write down what happened so you can see it change.'));
  const s = S.settings();
  // 1. pre-spar
  let word = CUE_WORDS.includes(s.cueWord) ? s.cueWord : CUE_WORDS[0];
  const wbtns = CUE_WORDS.map((w) => {
    const b = h('button', { class: 'btn small' + (w === word ? ' gold' : ''), 'aria-pressed': String(w === word), onclick: () => { word = w; S.setSetting('cueWord', w); wbtns.forEach((x) => { x.classList.toggle('gold', x === b); x.setAttribute('aria-pressed', String(x === b)); }); } }, w);
    return b;
  });
  const prePl = prePlan(word);
  el.append(h('div', { class: 'card-block' },
    h('h2', null, PRE_SPAR.title, h('span', { class: 'muted small' }, ` · ${Math.round(prePl.total / 60)} min · audio-guided`)),
    h('p', { class: 'muted' }, PRE_SPAR.blurb),
    h('div', { class: 'field col' }, h('label', null, 'Your cue word'), h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '6px' } }, ...wbtns)),
    h('button', { class: 'btn play', onclick: () => runPlan(prePlan(word), ok => ok && S.markDone('mind:pre', { kind: 'mind', mins: prePl.total / 60, title: PRE_SPAR.title })) }, 'Start routine')));
  // 2. reset
  const saved = Array.isArray(s.resetTips) ? s.resetTips : [];
  const tips = [RESET_TIPS.includes(saved[0]) ? saved[0] : RESET_TIPS[0], RESET_TIPS.includes(saved[1]) ? saved[1] : RESET_TIPS[1]];
  const sel = (i) => {
    const x = h('select', { 'aria-label': `Instruction ${i + 1}` }, RESET_TIPS.map((t) => h('option', { value: t, selected: t === tips[i] }, t)));
    x.onchange = () => { tips[i] = x.value; S.setSetting('resetTips', tips.slice()); };
    return h('div', { class: 'field' }, h('label', null, i ? 'Second thing' : 'First thing'), x);
  };
  el.append(h('div', { class: 'card-block' },
    h('h2', null, RESET.title, h('span', { class: 'muted small' }, ' · 1 min')),
    h('p', { class: 'muted' }, RESET.blurb),
    sel(0), sel(1),
    h('button', { class: 'btn play', onclick: () => runPlan(resetPlan(tips.slice()), ok => ok && S.markDone('mind:reset', { kind: 'mind', mins: 1, title: RESET.title })) }, 'Start the minute')));
  // 3. journal
  el.append(journalForm(() => { location.hash = '#/m/mind?saved=' + Date.now(); }));
  el.append(calmCharts());
  return { title: m.title, crumbs: [[m.title]], el, cleanup: () => running && running.stop() };
}

export function journalForm(saved) {
  let calm = 5, eyes = 'sometimes';
  const calmOut = h('b', null, String(calm));
  const slider = h('input', { type: 'range', min: 1, max: 10, step: 1, value: calm, 'aria-label': 'How calm did you feel, 1 to 10' });
  slider.oninput = () => { calm = +slider.value; calmOut.textContent = String(calm); };
  const ebtns = EYES.map(([k, t]) => {
    const b = h('button', { class: 'btn small' + (k === eyes ? ' gold' : ''), 'aria-pressed': String(k === eyes), onclick: () => { eyes = k; ebtns.forEach((x) => { x.classList.toggle('gold', x === b); x.setAttribute('aria-pressed', String(x === b)); }); } }, t);
    return b;
  });
  const worked = h('textarea', { rows: 2, placeholder: 'e.g. slipped his jab and came back with the 2', 'aria-label': 'What worked' });
  const fix = h('textarea', { rows: 2, placeholder: 'e.g. backed straight up when he pressed', 'aria-label': 'What to fix' });
  const note = h('span', { class: 'small muted' });
  return h('div', { class: 'card-block' },
    h('h2', null, 'After sparring: quick journal'),
    h('div', { class: 'field col' }, h('label', null, 'How calm did you feel?', h('small', null, '1 = froze · 10 = calm the whole time')), h('div', { class: 'row', style: { gap: '10px', alignItems: 'center' } }, slider, calmOut)),
    h('div', { class: 'field col' }, h('label', null, 'Did you close your eyes?'), h('div', { class: 'row', style: { gap: '6px' } }, ...ebtns)),
    h('div', { class: 'field col' }, h('label', null, 'What worked'), worked),
    h('div', { class: 'field col' }, h('label', null, 'What to fix'), fix),
    h('div', { class: 'row', style: { gap: '10px', alignItems: 'center' } },
      h('button', { class: 'btn gold', onclick: () => { S.addJournal({ calm, eyes, worked: worked.value.trim().slice(0, 400), fix: fix.value.trim().slice(0, 400) }); note.textContent = 'Saved.'; if (saved) saved(); } }, 'Save entry'), note));
}

export function calmCharts() {
  const p = S.progress();
  const wrap = h('div', { class: 'card-block' }, h('h2', null, 'Calm and eyes, over time'));
  const J = (p.journal || []).slice(-24);
  if (!J.length) wrap.append(h('p', { class: 'muted' }, 'Your calm score and how often you closed your eyes show here after your first journal entry.'));
  else {
    const d = (x) => dShort(x.date);
    wrap.append(h('h3', null, 'Calm score (1–10)'), trendChart({
      pts: J.map((x) => ({ x: d(x), y: x.calm, mark: x.eyes, tip: `${dLong(x.date)}: calm ${x.calm}/10, eyes closed ${x.eyes}.${x.fix ? ' Fix: ' + x.fix : ''}` })),
      yMin: 1, yMax: 10, ticks: [1, 4, 7, 10], fmt: String, label: 'Calm score after each sparring session, with whether you closed your eyes', status: true,
    }));
    const recent = J.slice(-5).reverse();
    wrap.append(h('table', { class: 'mini' }, h('thead', null, h('tr', null, h('th', null, 'Date'), h('th', null, 'Calm'), h('th', null, 'Eyes closed'), h('th', null, 'Fix'))),
      h('tbody', null, recent.map((x) => h('tr', null, h('td', null, dLong(x.date)), h('td', null, `${x.calm}/10`), h('td', null, x.eyes), h('td', null, x.fix || '—'))))));
  }
  const E = (p.eyesOpen || []).slice(-24);
  wrap.append(h('h3', null, 'Eyes open: Defence Lab with camera tracking'));
  if (!E.length) wrap.append(h('p', { class: 'muted' }, 'Do the Defence Lab with Camera tracking on (Settings › How you train) and every session’s defence score lands here: how many of his shots you saw and defended.'));
  else wrap.append(trendChart({
    pts: E.map((x) => ({ x: dShort(x.date), y: x.pct, tip: `${dLong(x.date)}: defended ${x.made} of ${x.of} (${x.pct}%) at ${x.pace} hand speed.` })),
    yMin: 0, yMax: 100, ticks: [0, 50, 100], fmt: (v) => v + '%', label: 'Share of his shots defended in each Defence Lab session',
  }));
  return wrap;
}
