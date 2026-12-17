// Standalone boxing timer: rounds, round length, rest, 10-second clapper, bell, voice calls.
import { h, fmtTime } from './dom.js';
import * as S from '../core/store.js';
import { buildTimeline, stateAt, events } from '../core/timer.js';
import { play, now as audioNow, unlockAudio, startKeepAlive, stopKeepAlive } from '../core/audio.js';
import { holdAwake } from '../core/wake.js';
import { speak, stopSpeech } from '../core/voice.js';
import { TIME_CALLS } from '../../data/cues.js';
import { COACHES } from '../../data/coaches.js';

let active = null; // one timer at a time

export function viewTimer() {
  if (active) active.stop();
  const s = S.settings();
  const cfg = { rounds: s.timerRounds || 3, work: s.roundLen || 180, rest: s.restLen || 60, prep: 10 };
  const coach = COACHES.ilyas;
  const steady = s.limitedSpace || s.level <= 2 || s.pace === 'slow';
  const face = h('div', { class: 'timer-face' }, h('div', { class: 't' }, fmtTime(cfg.work)), h('div', { class: 's', role: 'status' }, 'READY'), h('div', { class: 'muted', style: { marginTop: '6px' } }, ''));
  const tEl = face.children[0], sEl = face.children[1], rEl = face.children[2];
  const startBtn = h('button', { class: 'btn play', style: { minWidth: '160px' } }, 'Start');
  const resetBtn = h('button', { class: 'btn' }, 'Reset');
  const opt = (label, key, values, fmt) => {
    if (!values.includes(cfg[key])) cfg[key] = values[0];
    const sel = h('select', { 'aria-label': label }, values.map((v) => h('option', { value: v, selected: v === cfg[key] }, fmt(v))));
    sel.onchange = () => { cfg[key] = +sel.value; if (key === 'rounds') S.setSetting('timerRounds', cfg.rounds); if (key === 'work') S.setSetting('roundLen', cfg.work); if (key === 'rest') S.setSetting('restLen', cfg.rest); reset(); };
    return h('div', { class: 'field' }, h('label', null, label), sel);
  };
  const form = h('div', { class: 'form', style: { marginTop: '14px' } },
    opt('Rounds', 'rounds', [1, 2, 3, 4, 5, 6, 8, 10, 12], (v) => String(v)),
    opt('Round length', 'work', [30, 60, 90, 120, 150, 180], (v) => fmtTime(v)),
    opt('Rest', 'rest', [15, 30, 45, 60, 90], (v) => fmtTime(v)),
    opt('Get-ready time', 'prep', [5, 10, 15], (v) => v + ' s'));

  let tl = null, evs = [], running = false, t = 0, last = 0, lastEv = -1, raf = 0, iv = 0, lock = null;
  const pending = new Set();
  function later(fn, ms) {
    const id = setTimeout(() => { pending.delete(id); fn(); }, ms);
    pending.add(id);
  }
  function reset() {
    stop();
    t = 0; lastEv = -1;
    tl = buildTimeline(cfg);
    evs = events(tl);
    tEl.textContent = fmtTime(cfg.work); sEl.textContent = 'READY'; rEl.textContent = `${cfg.rounds} × ${fmtTime(cfg.work)} · rest ${fmtTime(cfg.rest)}`;
    face.className = 'timer-face';
    startBtn.textContent = 'Start';
  }
  function tick() {
    const ms = performance.now();
    // Account for slow frames. Do not replay a backlog of old cues after suspension.
    if (running) t += (ms - last) / 1000;
    last = ms;
    const st = stateAt(tl, t);
    const look = document.hidden ? 1.6 : 0.15;
    if (running) {
      for (const e of evs) {
        if (e.t > lastEv && e.t >= t - 1 && e.t <= t + look) {
          const when = audioNow() + Math.max(0, e.t - t);
          if (e.name === 'bell') {
            play('bell', { rings: e.rings }, when);
            if (e.kind === 'start') later(() => speak(!steady && e.round === tl.rounds && tl.rounds > 1 ? TIME_CALLS.last : `Round ${e.round}.`, { priority: 'info', coach }), Math.max(0, (e.t - t) * 1000) + 900);
            if (e.kind === 'end') later(() => speak(e.round === tl.rounds ? 'Time! Workout done. Drink some water.' : 'Time. Rest. Long slow breath.', { priority: 'info', coach }), Math.max(0, (e.t - t) * 1000) + 1300);
          } else if (e.name === 'clapper') { play('clapper', {}, when); if (!steady) later(() => speak(TIME_CALLS.ten, { priority: 'cue', coach }), Math.max(0, (e.t - t) * 1000) + 300); }
          else if (e.name === 'countdown') play(e.n === 1 ? 'countdownFinal' : 'countdown', {}, when);
          else if (e.name === 'call' && !(steady && e.text === 'thirty')) later(() => speak(e.text === 'tenRest' ? 'Ten seconds. Get ready.' : TIME_CALLS[e.text], { priority: 'cue', coach }), Math.max(0, (e.t - t) * 1000));
        }
      }
      lastEv = Math.max(lastEv, t + look);
    }
    if (st.done) {
      tEl.textContent = '0:00'; sEl.textContent = 'DONE'; face.className = 'timer-face';
      if (running) { running = false; S.markDone('timer', { kind: 'timer', mins: tl.total / 60, rounds: tl.rounds, title: `Timer · ${tl.rounds} rounds` }); startBtn.textContent = 'Start again'; release(); }
      return;
    }
    const clock = fmtTime(st.remaining);
    if (clock !== tEl.textContent) tEl.textContent = clock;
    const seg = st.seg;
    const label = seg.type === 'work' ? `ROUND ${seg.round} / ${tl.rounds}` : seg.type === 'rest' ? `REST · NEXT ROUND ${seg.round}` : 'GET READY';
    if (label !== sEl.textContent) sEl.textContent = label;
    const style = 'timer-face' + (seg.type !== 'work' ? ' rest' : st.remaining <= tl.warn ? ' warn' : '');
    if (face.className !== style) face.className = style;
  }
  function loop() { tick(); if (running) raf = requestAnimationFrame(loop); }
  function start() {
    unlockAudio();
    if (!tl) reset();
    if (stateAt(tl, t).done) reset();
    running = !running;
    last = performance.now();
    startBtn.textContent = running ? 'Pause' : 'Resume';
    if (running) {
      loop();
      iv = setInterval(() => { if (document.hidden) tick(); }, 250);
      startKeepAlive();
      if (!lock) lock = holdAwake();
      if (t === 0) speak(`${tl.rounds} rounds. Get ready.`, { priority: 'info', coach });
    } else stop();
  }
  function release() { cancelAnimationFrame(raf); clearInterval(iv); stopKeepAlive(); try { if (lock) lock.release(); } catch (e) { /* */ } lock = null; }
  function stop() {
    running = false;
    pending.forEach(clearTimeout);
    pending.clear();
    stopSpeech();
    release();
  }
  startBtn.onclick = start;
  resetBtn.onclick = reset;
  const onKey = (e) => {
    if (e.key !== ' ' || e.repeat || e.defaultPrevented || document.activeElement?.matches('button, input, select, textarea, a')) return;
    e.preventDefault();
    start();
  };
  addEventListener('keydown', onKey);
  const session = { stop: () => {
    if (active !== session) return;
    stop();
    removeEventListener('keydown', onKey);
    active = null;
  } };
  active = session;
  reset();
  const el = h('div', null, h('h1', null, 'Boxing timer'), face,
    h('div', { style: { display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '14px' } }, startBtn, resetBtn), form,
    h('p', { class: 'muted small' }, 'Bell to start and end each round, clapper at 10 seconds, countdown beeps into each round. Keep the screen on for reliable calls. Some devices suspend audio in the background.'));
  return { title: 'Timer', crumbs: [['Timer, Diary & Progress', '#/m/timer'], ['Boxing timer']], el, cleanup: session.stop };
}
