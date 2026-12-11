// SHADOW & BAG ROUNDS: the coach calls themed rounds out loud, built from the drill library, with the bell,
// the 10-second clapper, countdowns and a surge in the last 30 seconds of every round. Made to be heard
// (the phone can sit on the floor or the screen can be off); the screen shows the call big.
import { h, fmtTime } from './dom.js';
import * as S from '../core/store.js';
import * as L from '../content/library.js';
import { buildTimeline, stateAt, events } from '../core/timer.js';
import { makeRng, freshSeed } from '../core/rng.js';
import { play, now as audioNow, unlockAudio, startKeepAlive, stopKeepAlive } from '../core/audio.js';
import { speak, stopSpeech } from '../core/voice.js';
import { mirrorText } from '../core/notation.js';
import { createScene, scheduleRep } from '../engine/choreo.js';
import { TIME_CALLS } from '../../data/cues.js';
import { COACHES } from '../../data/coaches.js';
import { THEMES, REFLEX, EQUIPMENT, SURGE_CALLS, allRoundThemes } from '../../data/rounds.js';

const NUMW = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6' };
// "one, two, three body" -> "1-2-3b"; anything else is shown as it is said
export function showCall(text) {
  const parts = text.split(/,\s*/);
  const nums = parts.map((p) => { const m = p.trim().match(/^(one|two|three|four|five|six)( body)?$/i); return m ? NUMW[m[1].toLowerCase()] + (m[2] ? 'b' : '') : null; });
  return nums.every(Boolean) ? nums.join('-') : text;
}

export function themePool(theme, level = 3) {
  if (!theme.pool) return [];
  const all = L.lessons().filter((l) => l.kind === 'pads' && !l.continuous && L.matches(l, theme.pool));
  const upTo = all.filter((l) => l.level <= +level);
  return upTo.length >= 6 ? upTo : all;
}

// The whole session, worked out up front: the timeline and every call on it.
export function roundsPlan(themeId, equip = 'shadow', cfg = {}, seed = freshSeed()) {
  const theme = allRoundThemes().find((x) => x.id === themeId) || THEMES[0];
  const rng = makeRng(seed);
  const tl = buildTimeline({ rounds: cfg.rounds || 3, work: cfg.work || 180, rest: cfg.rest || 60, prep: cfg.prep ?? 8 });
  const pool = themePool(theme, cfg.level || 3);
  const gapMul = theme.pool ? (EQUIPMENT[equip] || EQUIPMENT.shadow).gapMul : 1;
  const calls = [];
  for (const seg of tl.segs) {
    if (seg.type !== 'work') continue;
    let t = seg.t0 + 3.2, n = 0, surged = false, lastLine = null, lastId = null;
    const surgeAt = seg.dur >= 60 ? seg.t1 - (theme.surge || 30) : Infinity;
    while (t < seg.t1 - 2) {
      const surge = t >= surgeAt;
      if (surge && !surged) { surged = true; t = Math.max(t, surgeAt + 2.2); calls.push({ t, text: rng.pick(SURGE_CALLS), kind: 'line' }); t += 2.2; continue; }
      const gap = rng.range(theme.gap[0], theme.gap[1]) * gapMul * (surge ? 0.55 : 1);
      // every few calls, one of the theme's own instructions instead of a combination
      if (!pool.length || (n % 4 === 3 && !surge)) {
        const opts = theme.lines.filter((x) => x !== lastLine);
        const line = rng.pick(opts.length ? opts : theme.lines);
        lastLine = line;
        calls.push({ t, text: line, kind: 'line' });
        t += Math.max(2.4, line.split(/\s+/).length * 0.38) + gap * 0.6;
        n++;
        continue;
      }
      // a drill from the library, called the way the pads call it
      let l = rng.pick(pool);
      if (l.id === lastId && pool.length > 1) l = rng.pick(pool);
      lastId = l.id;
      const beats = rng.pick(l.alts);
      const sc = createScene({ guard: l.guard });
      const end = scheduleRep(sc, beats, 0, { pace: surge ? 'fast' : l.pace, reaction: 0.6, arrows: false });
      const said = sc.speech.filter((s) => s.kind === 'combo' || s.kind === 'call');
      if (!said.length || end > 9 || t + end > seg.t1 - 1) { n++; if (t + end > seg.t1 - 1) t += 1.5; continue; }
      for (const s of said) calls.push({ t: t + Math.max(0, s.t - said[0].t), text: s.text, kind: s.kind, drill: l.name });
      t += Math.max(1.2, end - said[0].t) + gap;
      n++;
    }
  }
  calls.sort((a, b) => a.t - b.t);
  // never talk over yourself: each call waits until the last one has been said
  const out = [];
  for (const c of calls) {
    const prev = out[out.length - 1];
    if (prev) c.t = Math.max(c.t, prev.t + Math.max(0.7, prev.text.split(/[\s,]+/).length * 0.3));
    const seg = tl.segs.find((x) => x.type === 'work' && c.t >= x.t0 && c.t < x.t1 + 3);
    if (seg && c.t <= seg.t1 - 1) out.push(c);
  }
  return { theme, tl, calls: out, ev: events(tl) };
}

// ---------- runner ----------
let running = null;
export function runRounds(plan, { equip = 'shadow', onDone } = {}) {
  if (running) running.stop();
  unlockAudio();
  const s = S.settings();
  const mirror = !!s.southpaw;
  const coach = COACHES[(s.coachSwap || {}).all] || COACHES[plan.theme.coach] || COACHES.eli;
  const say = (text, priority = 'call') => speak(mirror ? mirrorText(text) : text, { priority, coach });
  const callEl = h('div', { class: 'rr-call' });
  const drillEl = h('div', { class: 'rr-drill muted' });
  const clockEl = h('div', { class: 'rr-clock' });
  const stateEl = h('div', { class: 'rr-state' });
  const pauseBtn = h('button', { class: 'btn primary' }, 'Pause');
  const stopBtn = h('button', { class: 'btn' }, 'Stop');
  const root = h('div', { class: 'rounds-run', role: 'dialog', 'aria-label': plan.theme.title },
    h('div', { class: 'rr-top' }, h('b', null, plan.theme.title), h('span', { class: 'muted' }, plan.theme.pool ? (EQUIPMENT[equip] || EQUIPMENT.shadow).name : 'Reflex bag')),
    h('div', { class: 'rr-face' }, clockEl, stateEl), callEl, drillEl, h('div', { class: 'rr-bar' }, pauseBtn, stopBtn));
  document.body.append(root);
  const tl = plan.tl;
  let t = 0, last = performance.now(), lastEv = -1, paused = false, done = false, raf = 0, iv = 0, lock = null, shown = null;
  function frame() {
    const ms = performance.now();
    const dt = Math.min(document.hidden ? 1.5 : 0.1, (ms - last) / 1000);
    last = ms;
    if (!paused) t += dt;
    const look = document.hidden ? 1.6 : 0.12;
    if (!paused) {
      for (const e of plan.ev) {
        if (e.t <= lastEv || e.t > t + look) continue;
        const when = audioNow() + Math.max(0, e.t - t), ms2 = Math.max(0, (e.t - t) * 1000);
        if (e.name === 'bell') {
          play('bell', { rings: e.rings }, when);
          if (e.kind === 'start') setTimeout(() => !done && say(e.round === tl.rounds && tl.rounds > 1 ? `Last round. ${TIME_CALLS.last}` : `Round ${e.round}.`, 'info'), ms2 + 900);
          if (e.kind === 'end') setTimeout(() => !done && say(e.round === tl.rounds ? 'Time! Workout done. Drink some water.' : 'Time. Rest. Long slow breath.', 'info'), ms2 + 1300);
        } else if (e.name === 'clapper') { play('clapper', {}, when); }
        else if (e.name === 'countdown') play('countdown', {}, when);
        else if (e.name === 'call') setTimeout(() => !done && say(e.text === 'tenRest' ? 'Ten seconds. Get ready.' : TIME_CALLS[e.text], 'cue'), ms2);
      }
      for (const c of plan.calls) if (c.t > lastEv && c.t <= t + look) setTimeout(() => { if (!done && !paused) say(c.text, c.kind === 'line' ? 'cue' : 'call'); }, Math.max(0, (c.t - t) * 1000));
      lastEv = t + look;
    }
    const st = stateAt(tl, t);
    if (st.done) { finish(true); return; }
    clockEl.textContent = fmtTime(st.remaining);
    stateEl.textContent = st.seg.type === 'work' ? `ROUND ${st.seg.round} / ${tl.rounds}` : st.seg.type === 'rest' ? `REST · NEXT ROUND ${st.seg.round}` : 'GET READY';
    root.classList.toggle('rest', st.seg.type !== 'work');
    root.classList.toggle('warn', st.seg.type === 'work' && st.remaining <= 30);
    // the call on screen: the latest one in the last few seconds
    let cur = null;
    for (const c of plan.calls) { if (c.t > t) break; if (t - c.t < 3.2) cur = c; }
    if (st.seg.type !== 'work') cur = null;
    if (cur !== shown) {
      shown = cur;
      const txt = cur ? (mirror ? mirrorText(cur.text) : cur.text) : '';
      callEl.textContent = cur ? (cur.kind === 'combo' ? showCall(txt) : txt) : '';
      callEl.className = 'rr-call ' + (cur ? 'k-' + cur.kind + ' pop' : '');
      drillEl.textContent = cur && cur.drill ? cur.drill : '';
    }
    if (!document.hidden) raf = requestAnimationFrame(frame);
  }
  function finish(ok) {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf); clearInterval(iv); stopKeepAlive();
    try { if (lock) lock.release(); } catch (e) { /* */ }
    if (!ok) stopSpeech();
    const mins = Math.min(t, tl.total) / 60;
    if (mins >= 1) S.markDone('rounds:' + plan.theme.id, { kind: 'rounds', mins, rounds: Math.max(1, stateAt(tl, Math.min(t, tl.total - 0.01)).round), title: plan.theme.title });
    setTimeout(() => root.remove(), ok ? 1500 : 0);
    running = null;
    if (onDone) onDone(ok);
  }
  pauseBtn.onclick = () => { paused = !paused; pauseBtn.textContent = paused ? 'Resume' : 'Pause'; root.classList.toggle('paused', paused); if (paused) stopSpeech(); else lastEv = t; };
  stopBtn.onclick = () => finish(false);
  iv = setInterval(() => { if (document.hidden) frame(); }, 250);
  startKeepAlive();
  (async () => { try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* */ } })();
  raf = requestAnimationFrame(frame);
  addEventListener('visibilitychange', () => { if (!document.hidden && !done) { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); } });
  running = { stop: () => finish(false) };
  return running;
}

// ---------- the module page ----------
export function viewRounds(m) {
  const el = h('div');
  const s = S.settings();
  el.append(h('h1', null, m.title), h('p', { class: 'lead' }, 'Pick a theme. Your coach calls every combination and instruction out loud, built from the drill library: bell, clapper, rest, and the last thirty seconds of every round at fight speed. Put the phone down and listen.'));
  let equip = EQUIPMENT[s.roundsEquip] ? s.roundsEquip : 'shadow';
  const cfg = { rounds: s.roundsCount || 3, work: s.roundLen || 180, rest: s.restLen || 60 };
  const eb = Object.entries(EQUIPMENT).map(([k, v]) => {
    const b = h('button', { class: 'btn small' + (k === equip ? ' gold' : ''), 'aria-pressed': String(k === equip), onclick: () => { equip = k; S.setSetting('roundsEquip', k); eb.forEach((x) => { x.classList.toggle('gold', x === b); x.setAttribute('aria-pressed', String(x === b)); }); note.textContent = v.note; } }, v.name);
    return b;
  });
  const note = h('small', null, EQUIPMENT[equip].note);
  const sel = (label, key, values, fmt, skey) => {
    const x = h('select', { 'aria-label': label }, values.map((v) => h('option', { value: v, selected: v === cfg[key] }, fmt(v))));
    x.onchange = () => { cfg[key] = +x.value; S.setSetting(skey, cfg[key]); };
    return h('div', { class: 'field' }, h('label', null, label), x);
  };
  el.append(h('div', { class: 'field col' }, h('label', null, 'Shadow or bag', note), h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, ...eb)),
    sel('Rounds', 'rounds', [1, 2, 3, 4, 5, 6, 8], String, 'roundsCount'),
    sel('Round length', 'work', [60, 90, 120, 180], fmtTime, 'roundLen'),
    sel('Rest', 'rest', [30, 45, 60], fmtTime, 'restLen'));
  const go = (id, eq) => runRounds(roundsPlan(id, eq, { ...cfg, level: S.settings().level }), { equip: eq });
  const grid = h('div', { class: 'units' });
  for (const th of THEMES) {
    const c = COACHES[th.coach] || COACHES.eli;
    grid.append(h('button', { class: 'unit style-pick', onclick: () => go(th.id, equip) },
      h('b', null, th.title), h('span', { class: 'muted small' }, `${th.blurb} ${c.name} · ${themePool(th, S.settings().level).length} drills`)));
  }
  el.append(h('h2', null, 'Themed rounds'), grid);
  const rg = h('div', { class: 'units' });
  for (const th of REFLEX) {
    const c = COACHES[th.coach] || COACHES.eli;
    rg.append(h('button', { class: 'unit style-pick', onclick: () => go(th.id, 'reflex') }, h('b', null, th.title), h('span', { class: 'muted small' }, `${th.blurb} ${c.name}`)));
  }
  el.append(h('h2', null, 'Reflex bag'), rg);
  return { title: m.title, crumbs: [[m.title]], el, cleanup: () => running && running.stop() };
}
