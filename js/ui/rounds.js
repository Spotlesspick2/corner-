// SHADOW & BAG ROUNDS: the coach calls themed rounds out loud, built from the drill library, with the bell,
// the 10-second clapper, countdowns and an optional faster finish. Made to be heard
// (the phone can sit on the floor or the screen can be off); the screen shows the call big.
import { h, fmtTime, toast } from './dom.js';
import * as S from '../core/store.js';
import * as L from '../content/library.js';
import { buildTimeline, stateAt, events } from '../core/timer.js';
import { handsVisible, roundCounts, roundCursor } from '../core/rounds.js';
import { makeRng, freshSeed } from '../core/rng.js';
import { play, now as audioNow, unlockAudio, startKeepAlive, stopKeepAlive } from '../core/audio.js';
import { holdAwake } from '../core/wake.js';
import { speak, stopSpeech } from '../core/voice.js';
import { mirrorText } from '../core/notation.js';
import { createScene, scheduleRep } from '../engine/choreo.js';
import { TIME_CALLS, OUTPUT_CALLS, outputTrend } from '../../data/cues.js';
import { framing } from '../track/framing.js';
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
  return all.filter(l => l.level <= +level);
}

// Small pools stay small. Introductory rounds use simple, already recorded
// cues when the full combinations require a higher level.
const INTRO = {
  highguard: ['Gloves to your forehead, elbows in.', 'Block, and answer straight away.'],
  cuban: ['Bounce. Stay on the rhythm.', 'Feint, then hit.'],
  volume: ['Straights in bunches.', 'Keep the hands busy.'],
  hitmove: ['Hit and move.', 'Pivot out, reset your feet.'],
};
const REMINDERS = ['Hands back to your face after every punch.', 'Stay loose, drop your shoulders.', 'Breathe out on every punch.'];

// The whole session, worked out up front: the timeline and every call on it.
export function roundsPlan(themeId, equip = 'shadow', cfg = {}, seed = freshSeed()) {
  const theme = allRoundThemes().find((x) => x.id === themeId) || THEMES[0];
  const rng = makeRng(seed);
  const tl = buildTimeline({
    rounds: Number.isInteger(cfg.rounds) && cfg.rounds > 0 && cfg.rounds <= 12 ? cfg.rounds : 3,
    work: Number.isFinite(cfg.work) && cfg.work > 0 && cfg.work <= 300 ? cfg.work : 180,
    rest: Number.isFinite(cfg.rest) && cfg.rest > 0 && cfg.rest <= 180 ? cfg.rest : 60,
    prep: Number.isFinite(cfg.prep) && cfg.prep >= 0 && cfg.prep <= 60 ? cfg.prep : 8,
  });
  const level = [1, 2, 3, 4].includes(+cfg.level) ? +cfg.level : 3;
  const light = Boolean(cfg.light || level <= 2);
  const pool = themePool(theme, level);
  const lines = light && theme.pool ? [...(INTRO[theme.id] || []), ...REMINDERS] : theme.lines;
  const gapMul = theme.pool ? (EQUIPMENT[equip] || EQUIPMENT.shadow).gapMul : 1;
  const calls = [];
  for (const seg of tl.segs) {
    if (seg.type !== 'work') continue;
    let t = seg.t0 + 3.2, n = 0, surged = false, lastLine = null, lastId = null;
    const surgeAt = !light && seg.dur >= 60 ? seg.t1 - (theme.surge || 30) : Infinity;
    while (t < seg.t1 - 2) {
      const surge = t >= surgeAt;
      if (surge && !surged) { surged = true; t = Math.max(t, surgeAt + 2.2); calls.push({ t, text: rng.pick(SURGE_CALLS), kind: 'line' }); t += 2.2; continue; }
      const gap = light ? rng.range(3.5, 5) : rng.range(theme.gap[0], theme.gap[1]) * gapMul * (surge ? 0.55 : 1);
      // every few calls, one of the theme's own instructions instead of a combination
      if (!pool.length || (n % 4 === 3 && !surge)) {
        const opts = lines.filter((x) => x !== lastLine);
        const line = rng.pick(opts.length ? opts : lines);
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
      const end = scheduleRep(sc, beats, 0, { pace: light ? 'slow' : surge ? 'fast' : l.pace, reaction: light ? 1 : 0.6, arrows: false });
      const said = sc.speech.filter((s) => s.kind === 'combo' || s.kind === 'call');
      if (!said.length || end > 9 || t + end > seg.t1 - 1) { n++; t += 1.5; continue; }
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
  const ev = events(tl).filter(e => !light || e.text !== 'thirty');
  return { theme, tl, light, calls: out, ev };
}

// ---------- runner ----------
let running = null;
export function runRounds(plan, { equip = 'shadow', onDone } = {}) {
  if (running) running.stop();
  unlockAudio();
  const s = S.settings();
  const mirror = !!s.southpaw;
  const coach = COACHES[(s.coachSwap || {}).all] || COACHES[plan.theme.coach] || COACHES.eli;
  const say = (text, priority = 'call', kind) => speak(mirror ? mirrorText(text) : text, { priority, coach, kind });
  const callEl = h('div', { class: 'rr-call', role: 'status' });
  const drillEl = h('div', { class: 'rr-drill muted' });
  const clockEl = h('div', { class: 'rr-clock' });
  const stateEl = h('div', { class: 'rr-state' });
  const outEl = h('div', { class: 'rr-out' });
  const pauseBtn = h('button', { class: 'btn primary' }, 'Pause');
  const stopBtn = h('button', { class: 'btn' }, 'Stop');
  const previousFocus = document.activeElement;
  const root = h('dialog', { class: 'rounds-run', 'aria-label': plan.theme.title },
    h('div', { class: 'rr-top' }, h('b', null, plan.theme.title), h('span', { class: 'muted' }, plan.stationary ? 'Stationary' : plan.light ? 'Steady pace' : plan.theme.pool ? (EQUIPMENT[equip] || EQUIPMENT.shadow).name : 'Reflex bag')),
    h('div', { class: 'rr-face' }, clockEl, stateEl), callEl, drillEl, outEl, h('div', { class: 'rr-bar' }, pauseBtn, stopBtn));
  document.body.append(root);
  root.showModal();
  const tl = plan.tl;
  let t = 0, last = performance.now(), paused = false, done = false, raf = 0, iv = 0, lock = null;
  let current = null, shown = null;
  const sound = roundCursor(plan.ev), voice = roundCursor(plan.calls), display = roundCursor(plan.calls);
  const pending = new Set();
  const later = (delay, fn) => {
    const id = setTimeout(() => {
      pending.delete(id);
      if (!paused && !done) fn();
    }, delay);
    pending.add(id);
  };
  const silence = () => {
    pending.forEach(clearTimeout);
    pending.clear();
    stopSpeech();
  };
  const update = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  const counting = !plan.stationary && s.trackMode === 'camera';
  const record = roundCounts(tl);
  const out = { rounds: record.counts, tracker: null };
  const visible = () => handsVisible(out.tracker?.analyser, performance.now() / 1000);
  const withoutCamera = error => {
    if (done) return;
    out.tracker = null;
    update(outEl, (error.message || 'Camera unavailable.') + ' Continue without a count.');
  };
  if (counting) (async () => {
    try {
      const { PoseTracker } = await import('../track/pose.js');
      if (done) return;
      out.tracker = new PoseTracker({ southpaw: mirror, onFailure: withoutCamera, capture: s.trackBody === 'full' ? 'full' : 'upper',
        onStatus: m => { if (!done && !visible()) update(outEl, m); } });
      await out.tracker.start(root);
      if (done) return;
      out.tracker.analyser.onStrike = () => {
        if (done || paused || !visible()) return;
        const seg = stateAt(tl, t).seg;
        if (seg?.type === 'work') out.rounds[seg.round - 1]++;
      };
    } catch (error) {
      withoutCamera(error);
    }
  })();
  function showOutput(st) {
    const an = out.tracker?.analyser;
    if (!an) return;
    if (!visible()) {
      const fr = framing(an.visible(performance.now() / 1000) ? out.tracker.last : null,
        { mode: s.trackBody === 'full' ? 'full' : 'upper', luma: out.tracker.brightness() });
      update(outEl, fr.code === 'ok' ? 'Camera: hold both gloves in view and reset your guard' : 'Camera: ' + fr.msg);
    } else if (st.seg.type === 'work') {
      update(outEl, 'Detected punches · ' + out.rounds[st.seg.round - 1]);
    } else if (st.seg.type === 'rest') {
      const i = st.seg.round - 2;
      update(outEl, record.canCompare(i) ? 'Round ' + (i + 1) + ' · ' + out.rounds[i] + ' detected' : 'Incomplete tracking · comparison unavailable');
    } else update(outEl, 'Camera ready');
  }
  function playEvent(e) {
    const delay = Math.max(0, (e.t - t) * 1000);
    const when = audioNow() + delay / 1000;
    if (e.name === 'bell') {
      play('bell', { rings: e.rings }, when);
      if (e.kind === 'start') {
        const final = !plan.stationary && !plan.light && e.round === tl.rounds && tl.rounds > 1;
        later(delay + 900, () => say(final ? TIME_CALLS.last : 'Round ' + e.round + '.', 'info'));
      } else if (e.round < tl.rounds) {
        later(delay + 1300, () => say('Time. Rest. Long slow breath.', 'info'));
        if (counting && !plan.light) later(delay + 3800, () => {
          const i = e.round - 1;
          if (out.tracker && record.canCompare(i) && out.rounds[i]) say(OUTPUT_CALLS[outputTrend(out.rounds[i-1], out.rounds[i])], 'cue');
        });
      }
    } else if (e.name === 'clapper' || e.name === 'countdown') play(e.name, {}, when);
    else if (e.name === 'call') later(delay, () => say(e.text === 'tenRest' ? 'Ten seconds. Get ready.' : TIME_CALLS[e.text], 'cue'));
  }
  function frame() {
    if (done || paused) return;
    const ms = performance.now(), from = t;
    t += (ms - last) / 1000;
    last = ms;
    if (counting) record.observe(from, t, visible());
    const until = t + (document.hidden ? 1.6 : 0.12);
    sound.advance(t, until, playEvent);
    voice.advance(t, until, c => later(Math.max(0, (c.t - t) * 1000),
      () => say(c.text, c.kind === 'line' ? 'cue' : 'call', c.kind)));
    display.advance(t, t, c => { current = c; });
    const st = stateAt(tl, t);
    if (st.done) { finish(true); return; }
    update(clockEl, fmtTime(st.remaining));
    showOutput(st);
    update(stateEl, st.seg.type === 'work' ? `ROUND ${st.seg.round} / ${tl.rounds}` : st.seg.type === 'rest' ? `REST · NEXT ROUND ${st.seg.round}` : 'GET READY');
    root.classList.toggle('rest', st.seg.type !== 'work');
    root.classList.toggle('warn', st.seg.type === 'work' && st.remaining <= tl.warn);
    if (current && (st.seg.type !== 'work' || t - current.t >= 3.2)) current = null;
    if (current !== shown) {
      shown = current;
      const txt = current ? (mirror ? mirrorText(current.text) : current.text) : '';
      callEl.textContent = current?.kind === 'combo' ? showCall(txt) : txt;
      callEl.className = 'rr-call ' + (current ? 'k-' + current.kind + ' pop' : '');
      drillEl.textContent = current?.drill || '';
    }
    if (!document.hidden) raf = requestAnimationFrame(frame);
  }
  function release() {
    cancelAnimationFrame(raf);
    clearInterval(iv);
    stopKeepAlive();
    lock?.release();
    lock = null;
    silence();
  }
  function finish(ok) {
    if (done) return;
    done = true;
    release();
    document.removeEventListener('visibilitychange', onVisibility);
    removeEventListener('hashchange', onNav);
    out.tracker?.stop();
    const completed = tl.segs.filter(seg => seg.type === 'work' && seg.t1 <= t).length;
    if (ok || completed) S.markDone('rounds:' + plan.theme.id, {
      kind: 'rounds', mins: Math.min(t, tl.total) / 60,
      rounds: completed, title: plan.theme.title + (ok ? '' : ' · partial'),
    });
    if (ok) {
      const summary = counting && out.tracker && record.summary();
      if (summary) {
        S.addOutput({ theme: plan.theme.id, equip, rounds: summary.rounds, ppm: summary.ppm });
        toast(summary.total + ' punches detected · about ' + summary.ppm + ' per minute', 5000);
      } else if (counting) toast('Workout complete. No reliable session rate to save.', 5000);
      else if (!onDone) toast('Workout complete. Rest and cool down.');
    }
    running = null;
    root.close();
    root.remove();
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    if (onDone) onDone(ok);
  }
  function resume() {
    last = performance.now();
    startKeepAlive();
    lock = holdAwake();
    iv = setInterval(() => { if (document.hidden) frame(); }, 250);
    frame();
  }
  pauseBtn.onclick = () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    root.classList.toggle('paused', paused);
    if (paused) {
      release();
      voice.seek(t);
      stateEl.textContent = 'PAUSED';
    } else resume();
  };
  stopBtn.onclick = () => finish(false);
  const onNav = () => finish(false);
  const onVisibility = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !done && !paused) frame();
  };
  document.addEventListener('visibilitychange', onVisibility);
  addEventListener('hashchange', onNav);
  root.oncancel = e => { e.preventDefault(); finish(false); };
  root.onkeydown = e => e.stopPropagation();
  running = { stop: onNav, out };
  resume();
  return running;
}

// ---------- the module page ----------
export function viewRounds(m) {
  const el = h('div');
  const s = S.settings();
  const light = s.level <= 2 || s.pace === 'slow';
  el.append(h('h1', null, m.title), h('p', { class: 'lead' }, 'Pick a theme and listen for your coach, the bell and the ten-second clapper. ' +
    (light ? 'Your settings give you a steady pace with more time to reset.' : 'The pace picks up in the last 30 seconds of rounds lasting a minute or longer.')));
  el.append(h('a', { href: '#/stationary', class: 'btn' }, 'Short on space? Try stationary rounds'));
  el.append(h('p', { class: 'muted small' }, s.trackMode === 'camera'
    ? 'Camera tracking estimates punches when both gloves are visible. Incomplete tracking can prevent a comparison.'
    : 'Optional camera estimates are available in Settings › How you train.'));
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
    sel('Round length', 'work', [30, 60, 90, 120, 150, 180], fmtTime, 'roundLen'),
    sel('Rest', 'rest', [15, 30, 45, 60, 90], fmtTime, 'restLen'));
  const go = (id, eq) => runRounds(roundsPlan(id, eq, { ...cfg, light, level: S.settings().level }), { equip: eq });
  const grid = h('div', { class: 'units' });
  for (const th of THEMES) {
    const c = COACHES[th.coach] || COACHES.eli;
    const n = themePool(th, s.level).length;
    const intro = light && th.id === 'surge';
    const detail = intro ? 'Mixed combinations with time to reset.' : th.blurb;
    grid.append(h('button', { class: 'unit style-pick', onclick: () => go(th.id, equip) },
      h('b', null, intro ? 'Steady mixed round' : th.title), h('span', { class: 'muted small' },
        detail + ' ' + c.name + ' · ' + (n ? n + (n === 1 ? ' drill' : ' drills') : 'Introductory cues'))));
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
