// FOOTWORK: floor arrows plus coach calls, for a small-ring-sized space. A top-down floor shows both feet as
// they really move (which foot first, pivots on the ball of the lead foot), with the next move ghosted in
// gold and arrows for each foot. The imaginary opponent is drawn from above and turns to find you.
import { h, fmtTime } from './dom.js';
import * as S from '../core/store.js';
import { stateAt, events } from '../core/timer.js';
import { freshSeed } from '../core/rng.js';
import { play, now as audioNow, unlockAudio, startKeepAlive, stopKeepAlive } from '../core/audio.js';
import { holdAwake } from '../core/wake.js';
import { speak, stopSpeech } from '../core/voice.js';
import { roundCursor } from '../core/rounds.js';
import { footLesson, footPlan, footSummary, keyAt, poseAt, rot, upperPose } from '../core/feet.js';
import { COACHES } from '../../data/coaches.js';
import { FOOTWORK, FOOT_CATS } from '../../data/footwork.js';

const GOLD = '#d9ad52', BONE = '#ebe7df', OPP = '#7a2e33';

// ---------- drawing ----------
// a foot sole in its own frame (cm): ball of the foot at 0,0, toes towards +y, the big-toe side at +x
const SOLE = [[2.2, 9.6], [4.6, 6.2], [5.3, 1.2], [4.4, -4], [3.4, -9], [3.9, -14.5], [2.2, -18], [-1.2, -18.6], [-3.9, -16], [-4.4, -10],
  [-4.9, -4], [-5.4, 0.8], [-4.6, 5.2], [-2.6, 8.4]];
function smoothClosed(ctx, pts) {
  const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let m = mid(pts[n - 1], pts[0]);
  ctx.moveTo(m[0], m[1]);
  for (let i = 0; i < n; i++) { const p = pts[i], q = mid(p, pts[(i + 1) % n]); ctx.quadraticCurveTo(p[0], p[1], q[0], q[1]); }
  ctx.closePath();
}

export class FloorView {
  constructor(canvas, plan, opts = {}) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.plan = plan;
    this.space = (opts.space || 3) * 100; this.cam = null; this.lastT = null; this.mini = opts.mini !== false;
    this.fitTo = opts.fitTo || 300;
  }
  size() {
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(this.cv.clientWidth * dpr)), hh = Math.max(1, Math.round(this.cv.clientHeight * dpr));
    if (this.cv.width !== w || this.cv.height !== hh) { this.cv.width = w; this.cv.height = hh; }
    return [w, hh, dpr];
  }
  draw(t) {
    const [W, H, dpr] = this.size();
    const ctx = this.ctx, P = poseAt(this.plan, t);
    const dt = this.lastT == null ? 1 : Math.min(1, Math.abs(t - this.lastT));
    this.lastT = t;
    // the camera follows you, smoothly, with a little more room in front
    const want = [P.c[0] * 0.75, P.c[1] * 0.75 + 30];
    if (!this.cam || dt >= 1) this.cam = want.slice();
    else { const k = 1 - Math.exp(-dt * 2.5); this.cam[0] += (want[0] - this.cam[0]) * k; this.cam[1] += (want[1] - this.cam[1]) * k; }
    const s = Math.min(W, H) / this.fitTo;
    const X = (x) => W / 2 + (x - this.cam[0]) * s, Y = (y) => H * 0.56 - (y - this.cam[1]) * s;
    ctx.save();
    ctx.fillStyle = '#121419'; ctx.fillRect(0, 0, W, H);
    // floor: planks every 50 cm, a heavier line every metre
    const x0 = this.cam[0] - W / s, x1 = this.cam[0] + W / s, y0 = this.cam[1] - H / s, y1 = this.cam[1] + H / s;
    for (let g = Math.floor(x0 / 50) * 50; g < x1; g += 50) line(ctx, X(g), 0, X(g), H, g % 100 ? '#191c22' : '#1e222a', 1 * dpr);
    for (let g = Math.floor(y0 / 50) * 50; g < y1; g += 50) line(ctx, 0, Y(g), W, Y(g), g % 100 ? '#191c22' : '#1e222a', 1 * dpr);
    // your space, roped off, and the middle of it
    const hs = this.space / 2;
    ctx.strokeStyle = '#5b4a2c'; ctx.lineWidth = 4 * dpr; ctx.strokeRect(X(-hs), Y(hs), hs * 2 * s, hs * 2 * s);
    ctx.strokeStyle = '#3a3020'; ctx.lineWidth = 1.5 * dpr; ctx.strokeRect(X(-hs) + 6 * dpr, Y(hs) + 6 * dpr, hs * 2 * s - 12 * dpr, hs * 2 * s - 12 * dpr);
    ctx.fillStyle = '#6b5735';
    for (const [cx, cy] of [[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]]) ctx.fillRect(X(cx) - 6 * dpr, Y(cy) - 6 * dpr, 12 * dpr, 12 * dpr);
    line(ctx, X(-10), Y(0), X(10), Y(0), '#3b414d', 2 * dpr); line(ctx, X(0), Y(-10), X(0), Y(10), '#3b414d', 2 * dpr);
    // ropes or a corner behind you, for those drills
    const rp = this.plan.ropes[keyAt(this.plan.ropes, t + 0.3)];
    if (rp && t - rp.t < 6) {
      const st = rp.st, c = [st.x, st.y];
      const seg = (a, b) => { const A = add(c, rot(a, st.h)), B = add(c, rot(b, st.h)); line(ctx, X(A[0]), Y(A[1]), X(B[0]), Y(B[1]), 'rgba(224,53,63,.75)', 5 * dpr); };
      if (rp.ctx === 'corner') { seg([-95, -45], [0, -95]); seg([0, -95], [95, -45]); }
      else seg([-110, -50], [110, -50]);
    }
    // him, from above: turns to face you
    this.drawOpp(ctx, X, Y, s, P);
    // the next move, ghosted, with an arrow for each foot that moves
    const nx = P.next;
    if (nx && nx.to) {
      const fade = t < nx.t0 ? 1 : Math.max(0, 1 - (t - nx.t0) / (nx.t1 - nx.t0));
      ctx.globalAlpha = 0.35 + 0.65 * fade;
      for (const k of ['L', 'R']) {
        const a = nx.from[k], b = nx.to[k];
        if (Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) < 5 && Math.abs(b.a - a.a) < 0.1) continue;
        this.foot(ctx, X, Y, s, b, k, null, true);
        if (nx.dh && nx.P && !nx.dRoom[0] && !nx.dRoom[1]) arcArrow(ctx, X, Y, s, nx.P, a.p, nx.dh, dpr);
        else arrow(ctx, X(a.p[0]), Y(a.p[1]), X(b.p[0]), Y(b.p[1]), dpr);
      }
      ctx.globalAlpha = 1;
    }
    // you, from above (faint, so the feet stay clear), then your feet on top: gold is your lead foot
    this.drawMe(ctx, X, Y, s, P, dpr);
    for (const k of ['L', 'R']) {
      const lead = P.sw ? k === 'R' : k === 'L';
      this.foot(ctx, X, Y, s, P.feet[k], k, lead ? GOLD : BONE, false);
    }
    if (this.mini) this.drawMini(ctx, W, H, dpr, P);
    ctx.restore();
    return P;
  }
  foot(ctx, X, Y, s, f, k, fill, ghost) {
    const lift = f.lift || 0;
    ctx.save();
    ctx.translate(X(f.p[0]), Y(f.p[1]));
    if (lift > 0.05 && !ghost) {
      // a lifted foot: its shadow stays on the floor
      ctx.save(); ctx.rotate(-f.a); ctx.scale(s, -s); if (k === 'R') ctx.scale(-1, 1);
      ctx.beginPath(); smoothClosed(ctx, SOLE); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fill(); ctx.restore();
      ctx.translate(-3 * s * lift, -5 * s * lift);
    }
    ctx.rotate(-f.a); ctx.scale(s * (1 + 0.08 * lift), -s * (1 + 0.08 * lift)); if (k === 'R') ctx.scale(-1, 1);
    ctx.beginPath(); smoothClosed(ctx, SOLE);
    if (ghost) { ctx.setLineDash([3, 2.5]); ctx.strokeStyle = GOLD; ctx.lineWidth = 1.4; ctx.stroke(); }
    else {
      ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 0.8; ctx.stroke();
      // the sole: heel pad and ball of the foot
      ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.ellipse(0, -14.5, 2.6, 3, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0.5, 3.8, 2.8, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  drawOpp(ctx, X, Y, s, P) {
    const o = P.opp, face = Math.atan2(-(P.c[0] - o.x), P.c[1] - o.y); // heading that looks at you
    ctx.save(); ctx.translate(X(o.x), Y(o.y)); ctx.rotate(-face); ctx.scale(s, -s);
    ctx.fillStyle = OPP; ctx.beginPath(); ctx.ellipse(0, -2, 24, 12, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a1c20'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#9a3a40';
    ctx.beginPath(); ctx.arc(-9, 16, 6.5, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(9, 12, 6.5, 0, 7); ctx.fill();
    ctx.restore();
  }
  drawMe(ctx, X, Y, s, P, dpr) {
    const c = P.c;
    const { head, lead, rear, shoulders } = upperPose(P.sw, P.act);
    ctx.save(); ctx.translate(X(c[0]), Y(c[1])); ctx.rotate(-P.h); ctx.scale(s, -s);
    ctx.save(); ctx.rotate(shoulders);
    ctx.fillStyle = 'rgba(235,231,223,.06)'; ctx.strokeStyle = 'rgba(235,231,223,.28)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, 23, 10, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.fillStyle = 'rgba(235,231,223,.10)'; ctx.strokeStyle = 'rgba(235,231,223,.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(head[0], head[1], 9, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(195,58,68,.55)';
    for (const g of [lead, rear]) { ctx.beginPath(); ctx.arc(g[0], g[1], 5.5, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  drawMini(ctx, W, H, dpr, P) {
    const sz = Math.round(Math.min(W, H) * 0.24), pad = 10 * dpr, ox = W - sz - pad, oy = pad, k = sz / (this.space + 60);
    ctx.fillStyle = 'rgba(10,11,14,.78)'; ctx.fillRect(ox, oy, sz, sz);
    const mx = (x) => ox + sz / 2 + x * k, my = (y) => oy + sz / 2 - y * k;
    ctx.strokeStyle = '#6b5735'; ctx.lineWidth = 2 * dpr; ctx.strokeRect(mx(-this.space / 2), my(this.space / 2), this.space * k, this.space * k);
    ctx.fillStyle = '#9a3a40'; ctx.beginPath(); ctx.arc(mx(P.opp.x), my(P.opp.y), 4 * dpr, 0, 7); ctx.fill();
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(mx(P.c[0]), my(P.c[1]), 4.5 * dpr, 0, 7); ctx.fill();
    const f = rot([0, 26], P.h);
    line(ctx, mx(P.c[0]), my(P.c[1]), mx(P.c[0] + f[0]), my(P.c[1] + f[1]), GOLD, 2 * dpr);
  }
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
function line(ctx, ax, ay, bx, by, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
function head(ctx, x, y, ang, sz) {
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x - sz * Math.cos(ang - 0.45), y - sz * Math.sin(ang - 0.45));
  ctx.lineTo(x - sz * Math.cos(ang + 0.45), y - sz * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
}
function arrow(ctx, ax, ay, bx, by, dpr) {
  const L = Math.hypot(bx - ax, by - ay); if (L < 4) return;
  const ang = Math.atan2(by - ay, bx - ax), sz = Math.min(14 * dpr, L * 0.5);
  ctx.strokeStyle = GOLD; ctx.fillStyle = GOLD; ctx.lineWidth = 3.2 * dpr; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx - Math.cos(ang) * sz * 0.8, by - Math.sin(ang) * sz * 0.8); ctx.stroke();
  head(ctx, bx, by, ang, sz);
}
function arcArrow(ctx, X, Y, s, P, from, dh, dpr) {
  const r = Math.hypot(from[0] - P[0], from[1] - P[1]); if (r < 4) return;
  const a0 = Math.atan2(from[1] - P[1], from[0] - P[0]);
  // canvas angles run the other way because the screen's y points down
  ctx.strokeStyle = GOLD; ctx.fillStyle = GOLD; ctx.lineWidth = 3.2 * dpr; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(X(P[0]), Y(P[1]), r * s, -a0, -(a0 + dh * 0.9), dh > 0); ctx.stroke();
  const ae = a0 + dh, ex = X(P[0] + r * Math.cos(ae)), ey = Y(P[1] + r * Math.sin(ae));
  const tang = -(ae + Math.sign(dh) * Math.PI / 2);
  head(ctx, ex, ey, tang, 14 * dpr);
}

// ---------- the session ----------
let running = null;
export function runFootwork(plan, { title, coach: coachId, space = 3, onDone } = {}) {
  if (running) running.stop();
  unlockAudio();
  const s = S.settings();
  const coach = COACHES[(s.coachSwap || {}).all] || COACHES[coachId] || COACHES.ramon;
  const say = (text, priority = 'call') => speak(text, { priority, coach });
  const cv = h('canvas', { class: 'fr-canvas', 'aria-label': 'Your feet, from above. Gold is your lead foot; the outlined feet show where the next move takes them.' });
  const callEl = h('div', { class: 'fr-call', role: 'status' });
  const clockEl = h('b', { class: 'fr-clock' }), stateEl = h('span', { class: 'fr-state muted' });
  const pauseBtn = h('button', { class: 'btn primary' }, 'Pause');
  const stopBtn = h('button', { class: 'btn' }, 'Stop');
  const root = h('dialog', { class: 'feet-run', 'aria-label': title },
    h('div', { class: 'fr-top' }, h('div', { class: 'fr-title' }, h('b', null, title), stateEl), clockEl),
    h('div', { class: 'fr-stage' }, cv, callEl),
    h('div', { class: 'fr-key muted' }, h('span', { class: 'sw lead' }), 'lead foot ', h('span', { class: 'sw rear' }), 'rear foot ', h('span', { class: 'sw ghost' }), 'next move'),
    h('div', { class: 'fr-bar' }, pauseBtn, stopBtn));
  document.body.append(root);
  root.showModal();
  const view = new FloorView(cv, plan, { space, fitTo: 235 });
  const { tl } = plan;
  const bell = roundCursor(events(tl)), voice = roundCursor(plan.calls);
  let t = 0, last, paused = false, done = false, raf, iv, lock, shown = null;
  const pending = new Set();
  function later(ms, text, priority) {
    const id = setTimeout(() => {
      pending.delete(id);
      if (!paused && !done) say(text, priority);
    }, ms);
    pending.add(id);
  }
  function emit(e) {
    const delay = Math.max(0, e.t - t);
    if (e.name === 'bell') {
      play('bell', { rings: e.rings }, audioNow() + delay);
      if (e.kind === 'start') later(delay * 1000 + 700, 'Round ' + e.round + '.', 'info');
      else if (e.round < tl.rounds) later(delay * 1000 + 1200, 'Time. Walk back to the middle.', 'info');
    } else if (e.name === 'call') {
      if (e.text === 'tenRest') later(delay * 1000, 'Ten seconds. Get ready.', 'cue');
      // Keep movement directions clear of overlapping time announcements.
    } else play(e.name, {}, audioNow() + delay);
  }
  function frame() {
    if (paused || done) return;
    const ms = performance.now();
    t += (ms - last) / 1000;
    last = ms;
    const until = t + (document.hidden ? 1.6 : 0.12);
    bell.advance(t, until, emit);
    voice.advance(t, until, c => later(Math.max(0, c.t - t) * 1000, c.text,
      c.kind === 'reset' || c.kind === 'title' ? 'cue' : 'call'));
    const st = stateAt(tl, t);
    if (st.done) { finish(true); return; }
    if (document.hidden) return;
    const clock = fmtTime(st.remaining);
    const state = st.seg.type === 'work' ? ' · Round ' + st.seg.round + ' of ' + tl.rounds
      : st.seg.type === 'rest' ? ' · Rest, round ' + st.seg.round + ' next' : ' · Get ready';
    if (clockEl.textContent !== clock) clockEl.textContent = clock;
    if (stateEl.textContent !== state) stateEl.textContent = state;
    root.classList.toggle('rest', st.seg.type !== 'work');
    root.classList.toggle('warn', st.seg.type === 'work' && st.remaining <= 10);
    const c = plan.calls[keyAt(plan.calls, t)];
    const cur = c && t - c.t < (c.duration || 1.6) && st.seg.type === 'work' ? c : null;
    if (cur !== shown) {
      shown = cur;
      callEl.textContent = cur ? cur.show : '';
      callEl.className = 'fr-call' + (cur ? ' pop k-' + cur.kind : '');
    }
    view.draw(t);
    raf = requestAnimationFrame(frame);
  }
  function release() {
    cancelAnimationFrame(raf);
    clearInterval(iv);
    stopKeepAlive();
    lock?.release();
    lock = null;
    pending.forEach(clearTimeout);
    pending.clear();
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
    document.removeEventListener('visibilitychange', visibility);
    removeEventListener('hashchange', stop);
    const log = footSummary(plan, t);
    if (log) S.markDone(plan.drills.length > 1 ? 'feet:mixed' : log.ids[0],
      { kind: 'footwork', ...log, title: title + (ok ? '' : ' · partial') });
    root.close();
    root.remove();
    running = null;
    if (onDone) onDone(ok);
  }
  function visibility() {
    cancelAnimationFrame(raf);
    if (!document.hidden) frame();
  }
  const stop = () => finish(false);
  pauseBtn.onclick = () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    root.classList.toggle('paused', paused);
    if (paused) {
      release();
      voice.seek(t);
      stateEl.textContent = ' · Paused';
    } else resume();
  };
  stopBtn.onclick = stop;
  root.oncancel = e => { e.preventDefault(); stop(); };
  root.onkeydown = e => e.stopPropagation();
  document.addEventListener('visibilitychange', visibility);
  addEventListener('hashchange', stop);
  running = { stop, t: () => t, view };
  resume();
  return running;
}

// ---------- the module page ----------
const TEMPOS = [[0.8, 'Learning'], [1, 'Sparring pace'], [1.25, 'Fight pace']];
const SPACES = [2.5, 3, 4, 5];

function cfgNow() {
  const s = S.settings();
  const learning = s.level <= 2 || s.pace === 'slow';
  return {
    rounds: s.feetRounds || (learning ? 1 : 3),
    work: s.feetLen || (learning ? 60 : 120),
    rest: s.feetRest || (learning ? 60 : 45),
    tempo: s.feetTempo || (learning ? 0.8 : 1),
    space: s.feetSpace || 3, southpaw: !!s.southpaw, level: s.level || 3,
  };
}

function drillSheet(d, onStart) {
  const c = COACHES[d.coach] || COACHES.ramon, cfg = cfgNow();
  const lesson = footLesson(d, cfg.southpaw);
  const cv = h('canvas', { class: 'fw-preview', 'aria-label': `${lesson.title}: the feet, from above` });
  const plan = footPlan(d, { ...cfg, rounds: 1, work: 45, rest: 30, prep: 0 }, 1);
  const view = new FloorView(cv, plan, { space: cfg.space, mini: false, fitTo: 200 });
  const cap = h('div', { class: 'fw-prev-call' });
  const end = plan.reps[0].end;
  const steps = plan.calls.filter(cue => cue.t < end);
  const readout = h('div', { class: 'fw-seq' });
  const slow = h('button', { class: 'btn small', 'aria-pressed': 'false', 'aria-label': 'Half speed' }, '½ speed');
  const playBtn = h('button', { class: 'btn small' });
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let speed = 1, t = steps[0].t, last, raf;
  function draw() {
    view.draw(t);
    const i = Math.max(0, keyAt(steps, t));
    const cue = steps[i];
    if (cap.textContent !== cue.show) cap.textContent = cue.show;
    const caption = 'Step ' + (i + 1) + ' of ' + steps.length + ' · ' + cue.text;
    if (readout.textContent !== caption) readout.textContent = caption;
  }
  function loop(ms) {
    if (last != null) t += Math.min(0.1, (ms - last) * 0.001) * speed;
    last = ms;
    if (t >= end + 0.6) { t = steps[0].t; view.cam = null; }
    draw();
    raf = requestAnimationFrame(loop);
  }
  function refresh() {
    cancelAnimationFrame(raf);
    last = null;
    playBtn.textContent = paused ? 'Play' : 'Pause';
    readout.setAttribute('aria-live', paused ? 'polite' : 'off');
    draw();
    if (!paused && !document.hidden) raf = requestAnimationFrame(loop);
  }
  function jump(delta) {
    paused = true;
    const i = Math.max(0, keyAt(steps, t));
    const cue = steps[(i + delta + steps.length) % steps.length];
    const seg = plan.segs.find(s => s.callT === cue.t);
    // Freeze a movement on the arrow, a punch near contact or a defence at mid-action.
    t = cue.hold ?? (seg?.still ? seg.t0 + (seg.t1 - seg.t0) * (seg.punch ? 0.42 : 0.5) : cue.t);
    view.cam = null;
    refresh();
  }
  playBtn.onclick = () => { paused = !paused; refresh(); };
  slow.onclick = () => {
    speed = speed === 1 ? 0.5 : 1;
    slow.setAttribute('aria-pressed', String(speed === 0.5));
    slow.classList.toggle('gold', speed === 0.5);
  };
  const controls = h('div', { class: 'fw-controls', role: 'group', 'aria-label': 'Study one repetition' },
    h('button', { class: 'btn small', 'aria-label': 'Previous step', onclick: () => jump(-1) }, 'Prev'),
    playBtn, h('button', { class: 'btn small', 'aria-label': 'Next step', onclick: () => jump(1) }, 'Next'), slow);
  const close = () => {
    cancelAnimationFrame(raf);
    removeEventListener('hashchange', close);
    removeEventListener('resize', refresh);
    document.removeEventListener('visibilitychange', refresh);
    root.close();
    root.remove();
  };
  const root = h('dialog', { class: 'fw-sheet', 'aria-label': lesson.title },
    h('div', { class: 'fw-card' },
      h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center' } }, h('h2', { style: { margin: 0 } }, lesson.title), h('button', { class: 'btn small', onclick: close }, 'Close')),
      h('p', { class: 'muted small' }, `Level ${d.level} · ${c.name} · ${FOOT_CATS.find((x) => x.id === d.cat).title}`),
      h('div', { class: 'fw-prev' }, cv, cap),
      controls, readout,
      h('p', { class: 'muted small' }, (cfg.southpaw ? 'Southpaw' : 'Orthodox') + ' · ' +
        steps.map(x => x.show).join(' · ') + (d.alt ? ' · Alternate sides each rep.' : '')),
      h('ol', { class: 'fw-keys' }, lesson.key.map((k) => h('li', null, k))),
      h('p', null, h('b', null, 'Common mistake: '), lesson.mistake),
      h('p', null, h('b', null, 'The cue: '), lesson.cue),
      h('p', null, h('b', null, 'Why it works: '), lesson.why),
      h('button', { class: 'btn primary', style: { width: '100%', marginTop: '6px' }, onclick: () => { close(); onStart(d); } }, `Start ${cfg.rounds} × ${fmtTime(cfg.work)}`)));
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  document.body.append(root);
  root.showModal();
  root.oncancel = e => { e.preventDefault(); close(); };
  root.onkeydown = e => e.stopPropagation();
  addEventListener('hashchange', close);
  addEventListener('resize', refresh);
  document.addEventListener('visibilitychange', refresh);
  refresh();
}

export function viewFootwork(m) {
  const el = h('div');
  const cfg = cfgNow();
  el.append(h('h1', null, m.title), h('p', { class: 'lead' }, 'Floor arrows and coach calls, made for a small-ring-sized space. Gold is your lead foot; the outlined feet and arrows show the next move. Choose a clear square with extra room beyond it. Take small steps. Stop if you approach an edge.'));
  el.append(h('a', { href: '#/stationary', class: 'btn' }, 'Short on space? Try stationary rounds'));
  const sel = (label, key, values, fmt, skey) => {
    const x = h('select', { 'aria-label': label }, values.map((v) => h('option', { value: v, selected: v === cfg[key] }, fmt(v))));
    x.onchange = () => { cfg[key] = +x.value; S.setSetting(skey, cfg[key]); };
    return h('div', { class: 'field' }, h('label', null, label), x);
  };
  el.append(
    sel('Your space', 'space', SPACES, (v) => `${v} m × ${v} m`, 'feetSpace'),
    sel('Pace', 'tempo', TEMPOS.map((x) => x[0]), (v) => TEMPOS.find((x) => x[0] === v)[1], 'feetTempo'),
    sel('Rounds', 'rounds', [1, 2, 3, 4, 5, 6], String, 'feetRounds'),
    sel('Round length', 'work', [60, 90, 120, 180], fmtTime, 'feetLen'),
    sel('Rest', 'rest', [30, 45, 60], fmtTime, 'feetRest'));
  const go = (drills, title, coach) => runFootwork(footPlan(drills, { ...cfgNow() }, freshSeed()), { title, coach, space: cfgNow().space });
  const lvl = S.settings().level || 3;
  const mixed = FOOTWORK.filter((d) => d.level <= lvl && d.opp !== 'centre');
  el.append(h('button', { class: 'unit style-pick', style: { width: '100%', marginTop: '10px' }, onclick: () => go(mixed, 'Mixed footwork', 'ramon') },
    h('b', null, 'Mixed footwork rounds'), h('span', { class: 'muted small' }, `${mixed.length} drills at your level, a new one every four reps. Coach Ramón.`)));
  for (const c of FOOT_CATS) {
    el.append(h('h2', null, c.title), h('p', { class: 'muted small', style: { marginTop: '-6px' } }, c.blurb));
    const grid = h('div', { class: 'units' });
    for (const d of FOOTWORK.filter((x) => x.cat === c.id)) {
      const done = (S.progress().done || {})['feet:' + d.id];
      grid.append(h('button', { class: 'unit style-pick', onclick: () => drillSheet(d, (dd) => go(dd, footLesson(dd, cfg.southpaw).title, dd.coach)) },
        h('b', null, footLesson(d, cfg.southpaw).title), h('span', { class: 'muted small' }, `Level ${d.level} · ${(COACHES[d.coach] || COACHES.ramon).name}${done ? ' · done ✓' : ''}`)));
    }
    el.append(grid);
  }
  return { title: m.title, crumbs: [[m.title]], el, cleanup: () => { if (running) running.stop(); } };
}
