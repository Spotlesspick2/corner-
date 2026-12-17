// FORM STUDIO: a perfect-form demonstration of any drill or any combo you type.
// The demo boxer throws it against the coach (who throws the realistic attacks), and you can:
//   watch it at full speed, then step by step in slow motion with freeze-frames,
//   see form labels pinned to the body at every key moment,
//   change the camera (side, 3/4, his view, behind, feet, orbit, or drag to any angle),
//   slow it to ½ or ¼ speed, scrub, loop and jump between steps.
import { h } from '../ui/dom.js';
import * as S from '../core/store.js';
import { COACHES, myStyle } from '../../data/coaches.js';
import { GUARDS } from '../../data/course.js';
import { createScene, scheduleRep } from '../engine/choreo.js';
import { parseSequence, splitAlternatives, mirrorText } from '../core/notation.js';
import { play, unlockAudio } from '../core/audio.js';
import { speak, stopSpeech } from '../core/voice.js';
import { drawArrows } from '../engine/render.js';
import { View } from './view.js';
import { formSteps, stepSpeech } from '../content/form.js';
import { comboToNotation } from '../content/combo.js';

// camera presets: angle around the boxer (0 = from the opponent, -PI/2 = his right side, PI = behind)
export const CAMS = {
  auto: { label: 'Auto' },
  side: { label: 'Side', angle: -Math.PI / 2, height: 128, dist: 430, lookY: 100, focus: 0.5, fitW: 300, fitH: 215, coach: 1 },
  front34: { label: '3/4 front', angle: -1.0, height: 140, dist: 330, lookY: 104, focus: 0.1, fitW: 190, fitH: 212, coach: 0.5 },
  front: { label: 'His view', angle: -0.5, height: 158, dist: 300, lookY: 110, focus: 0, fitW: 165, fitH: 208, coach: 0.28 },
  behind: { label: 'Behind', angle: -2.6, height: 172, dist: 300, lookY: 112, focus: 0.3, fitW: 230, fitH: 215, coach: 1 },
  top: { label: 'Feet', angle: -1.25, height: 350, dist: 120, lookY: 0, focus: 0.2, fitW: 250, fitH: 250, coach: 0.55 },
  orbit: { label: 'Orbit', angle: -Math.PI / 2, height: 138, dist: 360, lookY: 102, focus: 0.15, fitW: 200, fitH: 214, coach: 1 },
};
const CAM_KEYS = ['auto', 'side', 'front34', 'front', 'behind', 'top', 'orbit'];
const SPEEDS = [[1, '1×'], [0.5, '½×'], [0.25, '¼×']];
const SLOW = 0.32;

const wrapAngle = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export class FormStudio {
  // opts: { lesson } or { seq, guard, name }, onClose(reason)
  constructor(opts) {
    this.o = opts;
    this.s = S.settings();
    this.mirror = !!this.s.southpaw;
    this.closed = false;
    const l = opts.lesson;
    this.lesson = l || null;
    if (l) {
      this.name = l.name; this.guard = l.guard; this.alts = l.alts; this.seqText = l.seq; this.pace = l.pace === 'fast' ? 'fast' : 'medium';
    } else {
      this.name = opts.name || 'Your combo'; this.guard = opts.guard || 'high'; this.seqText = opts.seq; this.pace = 'medium';
      this.alts = splitAlternatives(opts.seq).map((x) => parseSequence(x).beats).filter((b) => b.length);
    }
    const coachId = l ? ((COACHES[(this.s.coachSwap || {}).all] ? this.s.coachSwap.all : l.coach)) : (opts.coach || 'eli');
    this.coach = COACHES[coachId] || COACHES.eli;
    this.altIdx = 0;
    this.speed = 1; this.paused = false; this.st = 0;
    this.freeze = false; this.guided = true; this.phase = 'full';
    this.camKey = 'auto'; this.drag = { a: 0, hgt: 0, zoom: 1 };
    this.arrows = true; this.labels = true; this.loop = false; this.coachMode = 'auto'; // auto | show | hide
    this.cam = this.raf = null;
    this.holdId = 0;
  }

  fix(t) { return this.mirror ? mirrorText(t) : t; }

  // ---------- build ----------
  build() {
    const beats = this.alts[this.altIdx] || [];
    this.sc = createScene({ guard: this.guard, myBounce: 1.2, catchHand: (this.s || S.settings()).catchHand || 'auto' });
    const t0 = 1.15;
    this.end = scheduleRep(this.sc, beats, t0, { pace: this.pace, reaction: 0.62, arrows: true, speakCombos: false, labelsOff: true }) + 0.7;
    this.steps = formSteps(this.sc.marks, this.guard, { stanceT: 0.5 });
    this.sounds = this.sc.sounds.slice().sort((a, b) => a.t - b.t);
    this.renderSteps();
    this.renderTicks();
  }

  // ---------- DOM ----------
  open() {
    unlockAudio();
    const root = h('div', { class: 'studio', role: 'dialog', 'aria-label': 'Perfect-form demo' });
    this.root = root;
    this.stageEl = h('div', { class: 'st-canvas' });
    this.capEl = h('div', { class: 'st-cap' });
    this.markerKey = h('div', { class: 'st-key hidden' });
    this.compact = matchMedia('(max-width: 900px)');
    this.phaseEl = h('div', { class: 'st-phase' });
    this.holdEl = h('div', { class: 'st-hold hidden' });
    this.endEl = h('div', { class: 'st-end hidden' });
    const top = h('div', { class: 'st-top' },
      h('div', { class: 'st-title' }, h('b', null, this.name), h('span', null, 'Perfect form · ' + (GUARDS[this.guard] || ''))),
      h('button', { class: 'btn small', onclick: () => this.close('exit'), 'aria-label': 'Close' }, '✕'));
    const stage = h('div', { class: 'st-stage' }, this.stageEl, top, this.phaseEl, this.capEl, this.endEl);
    // controls
    this.scrub = h('input', { type: 'range', min: 0, max: 100, step: 0.01, value: 0, 'aria-label': 'Timeline' });
    this.scrub.addEventListener('input', () => { this.manual(); this.paused = true; this.st = +this.scrub.value; this.held = null; this.hideHold(); this.updateBtns(); });
    this.ticksEl = h('div', { class: 'st-ticks' });
    this.playBtn = h('button', { class: 'btn st-play', onclick: () => this.togglePlay() }, '❚❚');
    const prev = h('button', { class: 'btn', onclick: () => this.jump(-1), title: 'Previous step (←)', 'aria-label': 'Previous step' }, 'Previous');
    const next = h('button', { class: 'btn', onclick: () => this.jump(1), title: 'Next step (→)', 'aria-label': 'Next step' }, 'Next');
    this.speedEls = SPEEDS.map(([v, lab]) => h('button', { class: 'chip', onclick: () => { this.manual(); this.setSpeed(v); } }, lab));
    this.camEls = CAM_KEYS.map((k) => h('button', { class: 'chip', onclick: () => this.setCam(k) }, CAMS[k].label));
    const tog = (label, key, fn) => {
      const b = h('button', { class: 'chip tog', onclick: () => { this[key] = !this[key]; b.classList.toggle('on', this[key]); if (fn) fn(); this.requestFrame(); } }, label);
      b.classList.toggle('on', !!this[key]);
      return b;
    };
    this.freezeBtn = tog('Freeze at each step', 'freeze', () => this.manual());
    this.loopBtn = tog('Loop', 'loop');
    this.coachBtn = h('button', { class: 'chip', onclick: () => this.cycleCoach() }, 'Opponent: auto');
    const bar = h('div', { class: 'st-bar' },
      h('div', { class: 'st-scrub' }, this.ticksEl, this.scrub),
      h('div', { class: 'st-row st-transport' }, prev, this.playBtn, next),
      this.markerKey,
      h('div', { class: 'st-row' }, h('span', { class: 'st-group', role: 'group', 'aria-label': 'Speed' }, ...this.speedEls),
        h('button', { class: 'btn', onclick: () => this.stepByStep() }, 'Step by step')),
      h('div', { class: 'st-row' }, h('span', { class: 'st-lab' }, 'Camera'), h('span', { class: 'st-group' }, ...this.camEls)),
      h('div', { class: 'st-row' }, this.freezeBtn, tog('Body labels', 'labels'), tog('Arrows', 'arrows'), this.loopBtn, this.coachBtn));
    // side panel: the steps, and "demo any combo"
    this.altRow = h('div', { class: 'st-alts' });
    this.stepsEl = h('ol', { class: 'st-steps' });
    const input = h('input', { type: 'text', placeholder: 'e.g. 1-2 shoulder roll 2', 'aria-label': 'Type any combo', enterkeyhint: 'go' });
    const err = h('div', { class: 'muted small' });
    const go = () => {
      const r = comboToNotation(input.value, { guard: this.guard, southpaw: this.mirror });
      if (r.errors.length || !r.seq) { err.textContent = r.errors[0] || 'Try something like "1-2 shoulder roll 2".'; return; }
      location.hash = `#/form?seq=${encodeURIComponent(r.seq)}&guard=${r.guard}&name=${encodeURIComponent(input.value.trim())}`;
    };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); });
    const side = h('aside', { class: 'st-side' },
      h('div', { class: 'seq' }, this.fix(this.seqText)),
      this.altRow,
      h('h3', null, 'Step by step'),
      this.stepsEl,
      h('div', { class: 'st-any' }, h('h3', null, 'Demo any combo'),
        h('p', { class: 'muted small' }, 'Type it how you would say it. If you name a defence, the coach throws the punch it is really used against.'),
        h('div', { class: 'searchbar' }, input, h('button', { class: 'btn gold', onclick: go }, 'Show me')), err),
      this.lesson ? h('div', { class: 'row', style: { marginTop: '12px' } },
        h('a', { class: 'btn play', href: '#/play/' + this.lesson.id }, 'Drill it now (first person)'),
        h('a', { class: 'btn', href: '#/l/' + this.lesson.id }, 'Drill page')) : null);
    root.append(h('div', { class: 'st-main' }, stage, bar, this.holdEl), side);
    document.body.append(root);
    document.body.style.overflow = 'hidden';
    this.view = new View(this.stageEl, { lowPower: !!this.s.lowPower, graphics: this.s.graphics, settings: this.s, env: 'gym' });
    if (!this.view.use3d) this.camEls.forEach((b) => { b.disabled = true; });
    if (this.view.budget.reduced) this.camEls[CAM_KEYS.indexOf('orbit')].disabled = true;
    this.setupDrag();
    this.onKey = (e) => this.key(e);
    addEventListener('keydown', this.onKey);
    this.onResize = () => this.requestFrame();
    this.onVisibility = () => {
      this.lastMs = performance.now();
      if (!document.hidden) this.requestFrame();
    };
    document.addEventListener('visibilitychange', this.onVisibility);
    addEventListener('resize', this.onResize);
    if (this.alts.length > 1) {
      this.altRow.append(h('span', { class: 'muted small' }, 'Version: '), ...this.alts.map((_, i) => h('button', { class: 'chip' + (i === 0 ? ' on' : ''), onclick: (e) => {
        this.altIdx = i; this.altRow.querySelectorAll('.chip').forEach((c) => c.classList.remove('on')); e.currentTarget.classList.add('on'); this.build(); this.restart('steps');
      } }, String(i + 1))));
    }
    this.build();
    this.setSpeed(1);
    this.setCam('auto');
    this.restart('full');
  }

  close(reason) {
    if (this.closed) return;
    this.closed = true;
    cancelAnimationFrame(this.raf);
    this.cancelResume();
    stopSpeech();
    removeEventListener('keydown', this.onKey);
    removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.view) this.view.dispose();
    this.root.remove();
    document.body.style.overflow = '';
    if (this.o.onClose) this.o.onClose(reason);
  }

  say(text, extra = {}) {
    if (!this.s.voiceOn) return false;
    return speak(this.fix(text), { priority: 'info', coach: this.coach, ...extra });
  }

  // ---------- flow ----------
  restart(phase) {
    this.cancelResume();
    stopSpeech();
    this.phase = phase;
    this.st = 0; this.lastT = -1; this.held = null; this.paused = false;
    this.endEl.classList.add('hidden');
    this.hideHold();
    this.guided = phase !== 'free';
    this.freeze = phase === 'steps';
    this.loop = phase === 'free';
    this.loopBtn.classList.toggle('on', this.loop);
    this.markActive(-1, false);
    if (phase === 'full') {
      this.setSpeed(1);
      this.phaseEl.textContent = 'Full speed';
      this.say(`${this.name}. Perfect form. Full speed first, then step by step.`);
    } else if (phase === 'steps') {
      this.setSpeed(SLOW);
      this.phaseEl.textContent = 'Slow motion · step by step';
    } else {
      this.phaseEl.textContent = '';
    }
    this.freezeBtn.classList.toggle('on', this.freeze);
    this.updateBtns();
  }
  stepByStep() { this.camKey = this.camKey || 'auto'; this.restart('steps'); }
  cancelResume() {
    this.holdId++;
    clearTimeout(this.resumeTimer);
  }
  manual() {
    this.cancelResume();
    this.guided = false;
    this.phase = 'free';
    this.phaseEl.textContent = '';
    this.endEl.classList.add('hidden');
    stopSpeech();
  }

  setSpeed(v) {
    this.speed = v;
    this.requestFrame();
    this.speedEls.forEach((b, i) => b.classList.toggle('on', SPEEDS[i][0] === v));
    if (v !== 1 && v !== 0.5 && v !== 0.25) this.speedEls.forEach((b) => b.classList.remove('on'));
  }
  setCam(k) {
    if (k === 'orbit' && this.view.budget.reduced) k = 'auto';
    this.camKey = k;
    this.requestFrame();
    this.drag = { a: 0, hgt: 0, zoom: 1 };
    this.camEls.forEach((b, i) => b.classList.toggle('on', CAM_KEYS[i] === k));
  }
  cycleCoach() {
    this.requestFrame();
    this.coachMode = this.coachMode === 'auto' ? 'show' : this.coachMode === 'show' ? 'hide' : 'auto';
    this.coachBtn.textContent = 'Opponent: ' + { auto: 'auto', show: 'solid', hide: 'hidden' }[this.coachMode];
  }
  togglePlay() {
    if (this.endEl && !this.endEl.classList.contains('hidden')) { this.restart('steps'); return; }
    this.cancelResume();
    stopSpeech();
    if (this.held) { this.held = null; this.hideHold(); this.paused = false; this.st += 0.001; }
    else this.paused = !this.paused;
    if (!this.paused && this.st >= this.end) this.st = 0;
    this.updateBtns();
  }
  updateBtns() {
    this.playBtn.textContent = this.paused ? 'Play' : 'Pause';
    this.playBtn.setAttribute('aria-label', this.paused ? 'Play' : 'Pause');
    this.lastMs = performance.now();
    this.requestFrame();
  }

  jump(dir) {
    this.manual();
    const cur = this.held ? this.held.t : this.st;
    let target;
    if (dir > 0) target = this.steps.find((s) => s.t > cur + 0.01);
    else target = [...this.steps].reverse().find((s) => s.t < cur - 0.01);
    if (!target) target = dir > 0 ? this.steps[this.steps.length - 1] : this.steps[0];
    this.st = target.t;
    this.hold(target, false);
  }

  hold(step, auto) {
    this.paused = true;
    this.held = step;
    this.updateBtns();
    const i = this.steps.indexOf(step);
    this.holdEl.replaceChildren(
      h('div', { class: 'k' }, `Step ${i + 1} of ${this.steps.length}${step.tag ? ' · ' + this.fix(step.tag) : ''}`),
      h('b', null, this.fix(step.title)),
      h('ul', null, step.points.slice(0, 4).map(([k, t]) => h('li', null, h('em', null, k + ': '), this.fix(t)))));
    this.holdEl.classList.remove('hidden');
    this.markActive(i, true);
    if (auto) {
      const words = stepSpeech(step, 2).split(' ').length;
      const fallback = Math.max(3200, words * 360 + 900);
      // A late speech callback must not clear the next step's timer or resume a manual freeze.
      const id = ++this.holdId;
      const current = () => !this.closed && this.guided && this.held === step && this.holdId === id;
      const resume = () => {
        if (!current()) return;
        this.held = null;
        this.hideHold();
        this.paused = false;
        this.st += 0.001;
        this.updateBtns();
      };
      this.resumeTimer = setTimeout(resume, fallback + 2500);
      const t0 = performance.now();
      const minHold = Math.max(2600, words * 300);
      const spoke = this.say(stepSpeech(step, 2), { onend: () => {
        if (!current()) return;
        clearTimeout(this.resumeTimer);
        this.resumeTimer = setTimeout(resume, Math.max(650, minHold - (performance.now() - t0)));
      } });
      if (!spoke) { clearTimeout(this.resumeTimer); this.resumeTimer = setTimeout(resume, fallback); }
    } else {
      stopSpeech();
      this.say(stepSpeech(step, 2));
    }
  }
  hideHold() { this.holdEl.classList.add('hidden'); }

  showEnd() {
    this.paused = true;
    this.updateBtns();
    this.endEl.replaceChildren(h('div', { class: 'p-panel' },
      h('h2', null, this.name),
      h('p', { class: 'muted' }, 'Watch it again from another angle, or take it to the pads.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn gold', onclick: () => this.restart('steps') }, 'Step by step again'),
        h('button', { class: 'btn', onclick: () => this.restart('full') }, 'Full speed'),
        h('button', { class: 'btn', onclick: () => { this.restart('free'); this.setSpeed(0.5); } }, 'Loop at ½ speed'),
        this.lesson ? h('a', { class: 'btn play', href: '#/play/' + this.lesson.id }, 'Drill it now') : null)));
    this.endEl.classList.remove('hidden');
    const b = this.endEl.querySelector('.btn.gold'); if (b) setTimeout(() => b.focus(), 30);
  }

  // ---------- side panel ----------
  renderSteps() {
    this.stepsEl.replaceChildren(...this.steps.map((s, i) => h('li', { class: 'st-step' },
      h('button', { onclick: () => { this.manual(); this.st = s.t; this.hold(s, false); } },
        h('span', { class: 'n' }, String(i + 1)),
        h('span', { class: 't' }, h('b', null, this.fix(s.title)), s.tag ? h('small', null, this.fix(s.tag)) : null)),
      h('ul', { class: 'pts' }, s.points.map(([k, t]) => h('li', null, h('em', null, k + ': '), this.fix(t)))))));
  }
  markActive(i, open) {
    if (this.activeIdx === i && !open) return;
    this.activeIdx = i;
    [...this.stepsEl.children].forEach((li, j) => { li.classList.toggle('on', j === i); });
    const li = this.stepsEl.children[i];
    // scroll the step list only where it is its own panel (wide screens); on phones it would scroll the video away
    if (li && open && !matchMedia('(max-width: 900px)').matches) {
      const box = this.stepsEl.closest('.st-side');
      if (box) box.scrollTo({ top: Math.max(0, li.offsetTop - box.offsetTop - 80), behavior: 'smooth' });
    }
  }
  renderTicks() {
    if (!this.ticksEl) return;
    this.scrub.max = this.end.toFixed(2);
    this.ticksEl.replaceChildren(...this.steps.map((s) => h('i', { style: { left: (100 * s.t / this.end) + '%' }, title: s.title })));
  }

  // ---------- input ----------
  key(e) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' && e.key !== 'Escape') return;
    if (e.key === 'Escape') { e.preventDefault(); this.close('exit'); return; }
    if (e.key === ' ' && (tag === 'BUTTON' || tag === 'A')) return;
    if (e.key === ' ') { e.preventDefault(); this.togglePlay(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); this.jump(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); this.jump(-1); }
    else if (e.key === '1') { this.manual(); this.setSpeed(1); }
    else if (e.key === '2') { this.manual(); this.setSpeed(0.5); }
    else if (e.key === '3') { this.manual(); this.setSpeed(0.25); }
    else if (e.key === 'c' || e.key === 'C') { const i = CAM_KEYS.indexOf(this.camKey); this.setCam(CAM_KEYS[(i + 1) % CAM_KEYS.length]); }
  }
  setupDrag() {
    const el = this.stageEl;
    let p = null;
    el.addEventListener('pointerdown', (e) => { p = { x: e.clientX, y: e.clientY, a: this.drag.a, hgt: this.drag.hgt }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (Math.abs(dx) + Math.abs(dy) < 4) return;
      if (this.camKey === 'auto') { this.camKey = this.lastAutoKey || 'front34'; this.camEls.forEach((b, i) => b.classList.toggle('on', CAM_KEYS[i] === this.camKey)); }
      this.drag.a = p.a - dx * 0.008 * (this.mirror ? -1 : 1);
      this.requestFrame();
      this.drag.hgt = Math.max(-100, Math.min(260, p.hgt - dy * 0.7));
    });
    const up = () => { p = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.requestFrame(); this.drag.zoom = Math.max(0.55, Math.min(1.8, this.drag.zoom * (e.deltaY > 0 ? 1.08 : 0.93))); }, { passive: false });
    el.addEventListener('dblclick', () => { this.requestFrame(); this.drag = { a: 0, hgt: 0, zoom: 1 }; });
  }

  // ---------- loop ----------
  requestFrame() {
    if (this.closed || this.raf !== null) return;
    if (this.lastMs === null) this.lastMs = performance.now();
    this.raf = requestAnimationFrame(() => this.frame());
  }
  frame() {
    this.raf = null;
    if (this.closed) return;
    const ms = performance.now();
    // Limit demonstration steps so a slow device still shows the movement.
    // The camera can catch up independently during a frozen pose.
    const elapsed = (ms - this.lastMs) / 1000;
    const dt = Math.min(0.1, elapsed);
    this.lastMs = ms;
    // A cold character build can take longer than a jab. Keep the demonstration
    // clock, impact sounds and freeze-frames together until the figures are ready.
    const v = this.view;
    const meStyle = myStyle(this.s);
    if (v.use3d && !v.gate(v.stage.stylesFor({ coachStyle: this.coach.style, meStyle }))) {
      this.requestFrame();
      return;
    }
    this.realT = (this.realT || 0) + dt;
    if (!this.paused) {
      const prev = this.st;
      let next = this.st + dt * this.speed;
      // freeze-frames
      if (this.freeze) {
        const s = this.steps.find((x) => x.t > prev + 1e-4 && x.t <= next + 1e-4);
        if (s) { next = s.t; this.st = next; this.playSounds(prev, next); this.hold(s, this.guided); }
      }
      if (!this.paused) {
        this.playSounds(prev, next);
        this.st = next;
        if (this.st >= this.end) {
          if (this.phase === 'full' && this.guided) { this.restart('steps'); }
          else if (this.loop) { this.st = 0; }
          else { this.st = this.end; this.showEnd(); }
        }
      }
    }
    if (!this.held) {
      let ai = -1;
      for (let i = 0; i < this.steps.length; i++) if (this.steps[i].t <= this.st + 0.05) ai = i;
      this.markActive(ai, false);
    }
    if (document.activeElement !== this.scrub) this.scrub.value = String(this.st);
    // Include time skipped by the draw cap in the next camera update so
    // a 30 fps target does not halve the speed of a camera transition.
    this.cameraElapsed = (this.cameraElapsed || 0) + (this.paused ? elapsed : dt);
    if (!this.paused && !v.clock.due(ms)) { this.requestFrame(); return; }
    const movingCamera = this.render(this.cameraElapsed, meStyle);
    this.cameraElapsed = 0;
    if (!this.paused || movingCamera) this.requestFrame();
    else if (this.raf === null) this.lastMs = null;
  }
  playSounds(a, b) {
    if (this.speed < 0.3 && this.held) return;
    for (const s of this.sounds) if (s.t > a && s.t <= b) play(s.name, s);
  }

  currentStep() {
    if (this.held) return this.held;
    let best = null;
    for (const s of this.steps) if (Math.abs(s.t - this.st) < (this.speed < 1 ? 0.28 : 0.12) && (!best || Math.abs(s.t - this.st) < Math.abs(best.t - this.st))) best = s;
    return best;
  }

  camTarget() {
    let key = this.camKey;
    if (key === 'auto') {
      const s = this.currentStep() || this.nextStepAhead();
      key = this.phase === 'full' ? 'side' : (s && s.cam) || 'front34';
      this.lastAutoKey = key;
    }
    const c = { ...CAMS[key] };
    if (key === 'orbit') c.angle = -Math.PI / 2 + this.realT * 0.45;
    // The rear foot is closer to the lens than the body centre. Leave room
    // for the heel and the lower markers, especially on a wide phone.
    if (key === 'behind') {
      c.lookY = 94;
      c.fitH = 302;
    } else if (key !== 'top') {
      c.lookY = Math.min(c.lookY, 96);
      c.fitH = Math.max(c.fitH, 250);
    }
    c.angle += this.drag.a;
    c.height = Math.max(20, c.height + this.drag.hgt);
    c.dist *= this.drag.zoom; c.fitW *= this.drag.zoom; c.fitH *= this.drag.zoom;
    c.coach = this.coachMode === 'show' ? 1 : this.coachMode === 'hide' ? 0 : c.coach;
    return c;
  }
  nextStepAhead() {
    return this.steps.find((s) => s.t >= this.st && s.t - this.st < 0.9);
  }

  render(dt, meStyle) {
    const v = this.view;
    let moving = false;
    v.resize();
    v.clear2();
    const sc = this.sc, t = this.st;
    const step = this.currentStep();
    const showLabels = this.labels && step && (this.held || this.speed < 1);
    const ctx = v.ctx2;
    let legend = [];
    if (v.use3d) {
      const tgt = this.camTarget();
      const myRot = sc.me.rootAt(t).rot;
      if (!this.cam || this.view.budget.reduced) this.cam = { ...tgt, baseRot: myRot };
      const k = 1 - Math.exp(-dt * (this.held ? 5 : 3.2));
      const c = this.cam;
      c.angle += wrapAngle(tgt.angle - c.angle) * k;
      for (const f of ['height', 'dist', 'lookY', 'focus', 'fitW', 'fitH', 'coach']) c[f] += (tgt[f] - c[f]) * k;
      c.baseRot += wrapAngle(myRot - c.baseRot) * (1 - Math.exp(-dt * 2.5));
      // Orbit deliberately keeps circling a frozen pose. Other views need
      // frames only until the camera has eased into its new position.
      moving = this.camKey === 'orbit' || Math.abs(wrapAngle(tgt.angle - c.angle)) > 0.001 ||
        Math.abs(wrapAngle(myRot - c.baseRot)) > 0.001 ||
        ['height', 'dist', 'lookY', 'fitW', 'fitH'].some(f => Math.abs(tgt[f] - c[f]) > 0.1) ||
        Math.abs(tgt.focus - c.focus) > 0.001 || Math.abs(tgt.coach - c.coach) > 0.001;
      const r = v.stage.renderCam(sc, t, { ...c, mirror: this.mirror, coachStyle: this.coach.style, meStyle, coachOpacity: c.coach });
      if (this.arrows && this.speed < 1 && !this.held) drawArrows(ctx, r.projector, sc, t, {});
      if (showLabels) legend = drawMarkers(ctx, r.projector, r.meJ, r.coachJ, step, v.w, v.h,
        x => this.fix(x), c.coach > 0.3, this.compact.matches);
    } else {
      v.side(sc, t, { coachStyle: this.coach.style, meStyle, mirror: this.mirror, arrows: this.arrows && this.speed < 1 });
    }
    // Keep the playback controls in place as the set of visible joints changes.
    const key = legend.map(x => x.col + x.text).join('|');
    if (this.lastKey !== key) {
      this.lastKey = key;
      this.markerKey.classList.toggle('hidden', !key);
      this.markerKey.replaceChildren(...legend.map(({ text, col }, i) =>
        h('div', null, h('span', { style: { background: col } }, String(i + 1)), text)));
    }
    const capText = step ? this.fix(step.title) : '';
    if (capText !== this.lastCap) { this.capEl.textContent = capText; this.lastCap = capText; }
    return moving;
  }
}

// Labels pinned to the body: a dot on the joint, a line out to a label on the left or right.
export function drawMarkers(ctx, proj, J, CJ, step, W, H, fix, showAttack, compact = false) {
  const items = [];
  const hip = proj.project(J.hip);
  if (!hip) return [];
  for (const [j, text] of step.markers || []) {
    const p = J[j] && proj.project(J[j]);
    if (p) items.push({ p, text: fix(text), col: '#ffd34a' });
  }
  if (showAttack && step.attack && CJ && CJ[step.attack.hand]) {
    const p = proj.project(CJ[step.attack.hand]);
    if (p) items.push({ p, text: fix(step.attack.text), col: '#ff6b6b' });
  }
  if (compact) return numberedMarkers(ctx, items, W, H);
  const fs = Math.round(Math.max(12, Math.min(17, W / 70)));
  ctx.save();
  ctx.font = `700 ${fs}px system-ui, sans-serif`;
  const pad = 6, lh = fs + pad * 2 + 4;
  const sides = { L: [], R: [] };
  for (const it of items) (it.p.x < hip.x ? sides.L : sides.R).push(it);
  const spread = Math.max(90, Math.min(W * 0.2, 200));
  for (const [sd, arr] of Object.entries(sides)) {
    arr.sort((a, b) => a.p.y - b.p.y);
    let lastY = -1e9;
    for (const it of arr) {
      const tw = ctx.measureText(it.text).width + pad * 2;
      let lx = sd === 'L' ? Math.min(it.p.x - 40, hip.x - spread) - tw : Math.max(it.p.x + 40, hip.x + spread);
      lx = Math.max(6, Math.min(W - tw - 6, lx));
      let ly = Math.max(it.p.y - lh / 2, lastY + lh + 4);
      ly = Math.min(ly, H - lh - Math.round(H * 0.09) - 8);
      lastY = ly;
      it.box = { x: lx, y: ly, w: tw, h: lh };
    }
  }
  for (const it of items) {
    const b = it.box;
    const ax = b.x + (b.x + b.w / 2 < it.p.x ? b.w : 0), ay = b.y + b.h / 2;
    ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(it.p.x, it.p.y); ctx.lineTo(ax, ay); ctx.stroke();
    ctx.strokeStyle = it.col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(it.p.x, it.p.y); ctx.lineTo(ax, ay); ctx.stroke();
    ctx.fillStyle = it.col; ctx.beginPath(); ctx.arc(it.p.x, it.p.y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = 'rgba(10,11,14,.86)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 7); ctx.fill();
    ctx.strokeStyle = it.col; ctx.lineWidth = 1.5; roundRect(ctx, b.x, b.y, b.w, b.h, 7); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
    ctx.fillText(it.text, b.x + pad, b.y + b.h / 2 + 1);
  }
  ctx.restore();
  return [];
}

// Number the projected joints on small displays. Both hands can share a
// cue. Move the badge away from nearby joints and keep the dot at the joint.
function numberedMarkers(ctx, items, w, hgt) {
  const legend = [], badges = [];
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 13px system-ui, sans-serif';
  for (const { p, text, col } of items) {
    if (p.x < 0 || p.x > w || p.y < 0 || p.y > hgt) continue;
    let n = legend.findIndex(entry => entry.text === text && entry.col === col);
    if (n < 0) n = legend.push({ text, col }) - 1;
    let best, cost = Infinity;
    for (const radius of [30, 49, 68]) {
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const x = Math.min(w - 14, Math.max(14, p.x + radius * Math.cos(angle)));
        const y = Math.min(hgt - 14, Math.max(14, p.y + radius * Math.sin(angle)));
        const overlaps = badges.filter(b => Math.hypot(x - b.x, y - b.y) < 26).length;
        const near = items.filter(j => Math.hypot(x - j.p.x, y - j.p.y) < 20).length;
        const penalty = overlaps * 500 + near * 150 + radius - Math.abs(x - w / 2) * 0.1 + (y < 70 ? 60 : 0);
        if (penalty < cost) { cost = penalty; best = { x, y, p, col, n }; }
      }
    }
    badges.push(best);
  }
  for (const { p, x, y, col } of badges) {
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(x, y);
    ctx.lineWidth = 4; ctx.strokeStyle = '#080b11'; ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
  }
  for (const { p, x, y, col, n } of badges) {
    ctx.fillStyle = col; ctx.strokeStyle = '#080b11';
    for (const [cx, cy, radius] of [[p.x, p.y, 4], [x, y, 11]]) {
      ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#080b11'; ctx.fillText(String(n + 1), x, y + 0.5);
  }
  ctx.restore();
  return legend;
}
function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
