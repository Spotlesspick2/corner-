// THE PLAYER: quick demo (side-on, full speed then slow motion with arrows) → key points →
// optional full breakdown → MY TURN in first person (medium → fast → mixed) → mastery rating.
// Also runs free pads (random drills from a pool, in rounds). Works in phone, TV and audio-only modes.
import { h, fmtTime } from '../ui/dom.js';
import * as L from '../content/library.js';
import * as S from '../core/store.js';
import { COACHES, myStyle } from '../../data/coaches.js';
import { DEF_LEVELS, DEF_PACES, defenceSeq } from '../../data/defence.js';
import { TIME_CALLS, CAM_TALK, FIX_CALLS, FIX_ORDER, punchFault } from '../../data/cues.js';
import { replyFor, POSITION_REPLIES } from '../../data/counters.js';
import { RHYTHMS } from '../engine/poses.js';
import { createScene, scheduleRep, pruneScene, currentCall, paceAt, fwdOf, setMyGuard, liveMittHit, coachCircle } from '../engine/choreo.js';
import { SessionScore } from '../track/moves.js';
import { framing } from '../track/framing.js';
import { puppetPose, offsetRoot, PoseSmoother } from '../track/puppet.js';
import { LiveInterp } from '../track/interp.js';
import { Follower, angDiff } from '../track/follow.js';
import { parseSequence, mirrorText } from '../core/notation.js';
import { makeRng, freshSeed } from '../core/rng.js';
import { play, now as audioNow, startKeepAlive, stopKeepAlive, unlockAudio } from '../core/audio.js';
import { holdAwake } from '../core/wake.js';
import { speak, stopSpeech, onSubtitle, speakLines, preloadVoice, prefetchLine, mouthShape } from '../core/voice.js';
import { CueEngine } from '../core/cues.js';
import { padLesson, padRounds, practiceTime, repPace, steadyPads } from '../core/pads.js';
import { stateAt, events as timelineEvents } from '../core/timer.js';
import { View } from './view.js';
import { displayMode } from '../ui/views.js';

const DEMO_SLOW = 0.35;
// Learn-first camera: Auto (side-on, then the coach's eyes), or one angle throughout
const ANGLES = ['auto', 'side', 'coach', 'front', 'behind'];
const ANGLE_NAMES = { auto: 'Auto', side: 'Side', coach: "Coach's eyes", front: 'Front', behind: 'Behind me' };

export class Player {
  constructor(opts) {
    this.o = opts;
    this.s = S.settings();
    this.mode = opts.mode; // 'play' | 'learn' | 'demo' | 'free'
    this.lesson = opts.lesson || null;
    this.rng = makeRng(freshSeed());
    this.audioMode = displayMode() === 'audio';
    this.tv = displayMode() === 'tv';
    // the phone stands back and tracks you while its screen is mirrored to a TV: hands-free from Start to the bell
    this.tvMirror = this.s.trackMode === 'camera' && !!this.s.tvMirror && !this.audioMode;
    this.mirror = !!this.s.southpaw;
    this.paused = false;
    this.closed = false;
    this.speed = 1;
    this.st = 0; // scene time
    this.stats = { reps: 0, defences: 0, punches: 0 };
    this.used = new Map();
    this.cues = new CueEngine({ rng: () => this.rng.next(), min: this.s.cueMin, max: this.s.cueMax });
    const coachId = opts.coach || (this.lesson ? (COACHES[(this.s.coachSwap || {}).all] ? this.s.coachSwap.all : this.lesson.coach) : 'eli');
    this.coach = COACHES[coachId] || COACHES.eli;
    // who stands in front of me: the coach with mitts, or (Defence Lab) a gloved sparring partner
    this.figStyle = opts.figure || this.coach.style;
  }

  // ---------- DOM ----------
  open() {
    unlockAudio();
    const root = h('div', { class: 'player', role: 'dialog', 'aria-label': 'Training player' });
    this.root = root;
    this.stageEl = h('div', { style: { position: 'absolute', inset: 0 } });
    root.append(this.stageEl);
    this.flashEl = h('div', { class: 'flash' });
    this.titleEl = h('div', { class: 'p-title' });
    this.clockEl = h('div', { class: 'p-clock' }, h('div', { class: 't' }, ''), h('div', { class: 'r' }, ''));
    this.callEl = h('div', { class: 'p-call', 'aria-live': 'assertive' });
    this.subEl = h('div', { class: 'p-sub', 'aria-live': 'polite' });
    this.phaseEl = h('div', { class: 'p-phase' });
    this.slowEl = h('div', { class: 'p-slow hidden' }, 'SLOW MOTION');
    this.barEl = h('div', { class: 'p-bar' });
    this.centerEl = h('div', { class: 'p-center hidden' });
    this.pausedEl = h('div', { class: 'p-paused hidden' }, 'PAUSED');
    root.append(this.flashEl, h('div', { class: 'p-top' }, this.titleEl, this.clockEl), this.callEl, this.subEl, this.phaseEl, this.slowEl, this.pausedEl, this.barEl, this.centerEl);
    if (this.tvMirror) root.classList.add('tvmirror');
    if (this.audioMode) {
      root.classList.add('audio');
      this.audioEl = h('div', { class: 'p-audio' }, h('div', null, h('div', { class: 'muted' }, 'AUDIO-ONLY MODE · you can turn the screen off'), h('div', { class: 'big' }, ''), h('div', { class: 'muted small' }, 'The coach calls everything by voice.')));
      root.append(this.audioEl);
    }
    document.body.append(root);
    document.body.style.overflow = 'hidden';
    if (!this.audioMode) {
      this.view = new View(this.stageEl, { lowPower: !!this.s.lowPower, graphics: this.s.graphics, settings: this.s, tracking: this.s.trackMode === 'camera', env: this.o.env || 'gym' });
    }
    this.root.classList.toggle('quiet-motion', !!this.view?.budget.reduced);
    this.subTimer = null;
    onSubtitle((text) => this.subtitle(text));
    this.onKey = (e) => this.key(e);
    addEventListener('keydown', this.onKey);
    this.onVis = () => { if (!document.hidden) this.wake(); };
    document.addEventListener('visibilitychange', this.onVis);
    this.onResize = () => {
      // Resizing erases the canvas. Repaint a paused scene once, without
      // stepping the clock, scheduling calls or restarting the render loop.
      if (!this.view || this.finished) return;
      if (this.paused && this.sc) this.render();
      else this.view.resize();
    };
    addEventListener('resize', this.onResize);
    this.wake();
    if (this.audioMode) startKeepAlive();
    this.title(this.lesson ? this.lesson.name : (this.o.title || 'Free pads'), '');
    this.lastMs = performance.now();
    this.runLoop();
    // start the flow once both characters are built (in the background, or straight from the device cache)
    const go = () => {
      if (this.closed) return;
      this.lastMs = performance.now();
      if (this.mode === 'learn' || this.mode === 'demo') this.startDemo({});
      else if (this.mode === 'free') this.startSession(this.freeTimeline());
      else this.startSession(this.lessonTimeline());
    };
    if (this.view && this.view.use3d) {
      const styles = this.view.stage.stylesFor({ coachStyle: this.figStyle, meStyle: myStyle(this.s) });
      if (this.view.stage.ready(styles)) go();
      else {
        this.loading = 0;
        const draw = () => { if (this.loading !== null && !this.closed) { this.view.resize(); this.view.loadingCard(this.loading); requestAnimationFrame(draw); } };
        draw();
        this.view.prepare(styles, (p) => { this.loading = p; }).catch((e) => console.warn(e)).finally(() => { this.loading = null; go(); });
      }
    } else go();
  }

  close(reason) {
    if (this.closed) return;
    if (this.phase === 'session' && !this.o.spar && this.skipped) this.logPractice();
    this.closed = true;
    this.stopTracking();
    this.haltLoop();
    clearTimeout(this.autoTimer);
    removeEventListener('keydown', this.onKey);
    removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVis);
    stopSpeech();
    stopKeepAlive();
    onSubtitle(null);
    try { if (this.lock) this.lock.release(); } catch (e) { /* */ }
    if (this.view) this.view.dispose();
    this.root.remove();
    document.body.style.overflow = '';
    if (this.o.onClose) this.o.onClose(reason);
  }

  async wake() {
    if (!this.closed && !this.finished && !this.paused && (!this.lock || this.lock.released)) this.lock = holdAwake();
  }

  title(main, sub) { this.titleEl.replaceChildren(h('b', null, main), sub ? h('span', null, sub) : ''); }
  clock(t, r) { this.clockEl.firstChild.textContent = t; this.clockEl.lastChild.textContent = r; }
  setBar(buttons) {
    this.barEl.replaceChildren(...buttons.filter(Boolean).map(([label, fn, cls]) => h('button', { class: 'btn ' + (cls || ''), onclick: (e) => { e.stopPropagation(); unlockAudio(); fn(); } }, label)));
  }
  panel(...kids) {
    this.centerEl.replaceChildren(h('div', { class: 'p-panel' }, ...kids));
    this.centerEl.classList.remove('hidden');
    const b = this.centerEl.querySelector('.btn.primary, .btn.gold');
    if (b) setTimeout(() => b.focus(), 30);
  }
  hidePanel() { this.centerEl.classList.add('hidden'); this.centerEl.classList.remove('soft'); this.centerEl.replaceChildren(); }
  subtitle(text) {
    const show = this.tv || this.s.subtitles || this.audioMode || !this.s.voiceOn;
    if (!show) return;
    const t = this.mirror ? mirrorText(text) : text;
    this.subEl.textContent = t;
    clearTimeout(this.subTimer);
    this.subTimer = setTimeout(() => { this.subEl.textContent = ''; }, Math.max(1600, t.split(' ').length * 420));
  }
  say(text, priority = 'info', extra = {}) {
    const t = this.mirror ? mirrorText(text) : text;
    return speak(t, { priority, coach: this.coach, ...extra });
  }

  key(e) {
    if (e.key === 'Escape') { e.preventDefault(); this.close('exit'); return; }
    const panelOpen = !this.centerEl.classList.contains('hidden');
    if ((e.key === ' ' || e.key === 'Enter') && !panelOpen) {
      if (e.target.closest?.('button, a, input, select, textarea')) return;
      e.preventDefault();
      if (this.phase === 'demo') this.endDemo(); else this.togglePause();
    }
    if (e.key === 'ArrowRight' && this.phase === 'demo') this.endDemo();
    if ((e.key === 'l' || e.key === 'L') && this.phase === 'session') this.toggleLabels();
  }

  // ---------- main loop ----------
  runLoop() {
    this.haltLoop();
    if (this.closed || this.finished) return;
    if (!this.paused) this.raf = requestAnimationFrame(() => this.frame());
    // Hands-free resume still needs the pose stream while the scene is frozen.
    if (!this.paused || this.ghost) {
      this.interval = setInterval(() => {
        if (this.paused) this.gestureTick();
        else if (document.hidden || this.audioMode) this.step(false);
      }, 80);
    }
  }
  haltLoop() {
    cancelAnimationFrame(this.raf);
    clearInterval(this.interval);
    this.raf = this.interval = null;
  }
  frame() {
    this.raf = null;
    if (this.closed || this.paused || this.finished) return;
    this.step(!document.hidden && !this.audioMode);
    if (!this.closed && !this.paused && !this.finished && this.raf === null) {
      this.raf = requestAnimationFrame(() => this.frame());
    }
  }
  step(render) {
    if (this.closed || this.finished || this.paused) return;
    const ms = performance.now();
    // (a slow frame still moves the session on by the time it took, up to a quarter second: a phone that
    // draws few frames shows a jerkier picture, never a slow-motion one with a round clock running slow)
    const dt = Math.min(document.hidden ? 1.5 : 0.25, (ms - this.lastMs) / 1000);
    this.lastMs = ms;
    this.dt = !this.paused && dt > 0 ? dt * this.speed : 0;
    this.st += this.dt;
    // camera tracking: my body for this frame, played back smoothly between camera frames
    this.liveCur = this.ghost && this.tracker ? this.liveNow() : null;
    if (this.ghost && this.tracker && ms - (this.healthAt || 0) > 2000) this.camHealth(ms);
    if (this.ghost && this.tracker) this.gestureTick();
    if (this.paused) return;
    if (this.sc) {
      if (this.phase === 'demo') this.updateDemo();
      else if (this.phase === 'session') this.updateSession();
      else if (this.phase === 'idle' && this.sc && !this.paused) { /* coach keeps bouncing */ }
      if (this.finished || this.paused) return;
      this.dispatch();
      this.showCall();
      if (render && this.view && this.view.clock.due(ms)) this.render();
      if ((this.pruneAt || 0) < this.st) { pruneScene(this.sc, this.st); this.pruneAt = this.st + 2; }
    }
  }
  render() {
    const meStyle = myStyle(this.s);
    const mouth = this.o.figure || this.figureSilent ? 0 : mouthShape(this.coach && this.coach.id);
    const ang = this.phase === 'demo' ? this.demoAngle() : 'side';
    if (this.camMode === 'side' && ang !== 'side') this.view.angle(this.sc, this.st, { coachStyle: this.figStyle, meStyle, mirror: this.mirror, arrows: this.arrowsOn, mouth, angle: ang });
    else if (this.camMode === 'side') this.view.side(this.sc, this.st, { coachStyle: this.figStyle, meStyle, mirror: this.mirror, arrows: this.arrowsOn, mouth });
    else this.view.fp(this.sc, this.st, { coachStyle: this.figStyle, meStyle, gloveColor: meStyle.gloves, gloveModel: meStyle.gloveModel, mySkin: meStyle.skin, mirror: this.mirror, labelsOff: this.labelsOff, mouth, live: this.ghost ? this.livePose : null, coachShift: this.ghost && !this.pinMe ? this.coachFollow() : null });
  }
  dispatch() {
    const sc = this.sc;
    const look = (document.hidden || this.audioMode ? 1.6 : 0.15) * this.speed;
    // every sound plays once: drills book theirs seconds ahead, but sparring decides a hit only a moment
    // before it lands (or just after), so a sound added late still plays now instead of being skipped
    const b = this.st + look;
    if (!this.paused) {
      for (const s of sc.sounds) {
        if (s.done || s.t > b) continue;
        s.done = true;
        if (s.t < this.st - 0.3) continue; // long gone (a seek or a pause): stay quiet
        play(s.name, s, audioNow() + Math.max(0, (s.t - this.st) / this.speed));
      }
    }
    // fetch the coach's next few seconds of lines ahead of time, so every call lands on time
    for (const sp of sc.speech) if (!sp.pf && sp.t > this.st - 0.1 && sp.t <= this.st + 5) { sp.pf = 1; prefetchLine(sp.text, this.coach, sp.kind); }
    const a2 = this.lastSpeech ?? -1;
    if (!this.paused && this.speed >= 1) {
      for (const sp of sc.speech) {
        if (sp.t > a2 && sp.t <= this.st + 0.02) {
          if (this.labelsOff && !this.audioMode && sp.kind !== 'combo' && sp.kind !== 'corner') continue;
          // pad patter only when the coach is not already calling something
          this.say(sp.text, sp.kind === 'praise' ? 'cue' : 'call', { subtitle: this.audioMode || this.tv, kind: sp.kind });
        }
      }
    }
    this.lastSpeech = this.st + 0.02;
  }
  showCall() {
    const c = this.sc ? currentCall(this.sc, this.st) : null;
    const text = c && !(this.labelsOff && !this.audioMode) ? (this.mirror ? mirrorText(c.text) : c.text) : (this.overrideCall || '');
    const kind = c ? c.kind : 'info';
    if (text !== this.lastCallText) {
      this.callEl.textContent = text;
      this.callEl.className = 'p-call k-' + kind + ' pop';
      void this.callEl.offsetWidth;
      this.lastCallText = text;
      if (this.audioEl) this.audioEl.querySelector('.big').textContent = text;
    }
  }

  newScene(guard) {
    this.sc = createScene({ guard: guard || (this.lesson ? this.lesson.guard : 'high'), catchHand: this.s.catchHand || 'auto', coachBase: this.o.defence ? 'high' : undefined,
      coachRhythm: this.o.defence ? RHYTHMS.standard : this.coach && this.coach.school === 'cuban' ? RHYTHMS.cubanHolder : RHYTHMS.holder });
    preloadVoice(this.coach, ['one', 'two', 'three', 'four', 'five', 'six', 'one body', 'two body', 'three body', 'four body', 'slip right', 'slip left', 'roll', 'catch', 'block', 'step back', 'pivot'].map((text) => ({ text, kind: 'combo' })));
    this.st = 0; this.lastSound = -1; this.lastSpeech = -1; this.pruneAt = 0;
    if (this.follower) this.follower.reset();
  }

  // ---------- DEMO ----------
  startDemo({ slowOnly = false, after = 'keys' }) {
    const l = this.lesson;
    this.hidePanel();
    this.phase = 'demo';
    this.root.classList.add('demo');
    this.afterDemo = after;
    this.camMode = 'side';
    this.labelsOff = false;
    this.newScene(l.guard);
    const alts = l.alts.slice(0, 3);
    let t = 1.0;
    if (!slowOnly) {
      for (const beats of alts) { t = scheduleRep(this.sc, beats, t, { pace: l.pace, reaction: 0.6 }); t += 0.7; }
      t += 0.3;
    }
    this.slowStart = t;
    for (const beats of alts) { t = scheduleRep(this.sc, beats, t + 0.3, { pace: 'medium', reaction: 0.7, arrows: true, speakCombos: false }); t += 0.6; }
    // then once more at full speed through the coach's eyes: what it looks like coming at you
    this.eyeStart = t + 0.3;
    for (const beats of alts.slice(0, 2)) { t = scheduleRep(this.sc, beats, t + 0.5, { pace: l.pace, reaction: 0.6, speakCombos: false, labelsOff: true }); t += 0.5; }
    this.sc.speech = this.sc.speech.filter((s) => s.t < this.slowStart);
    this.demoEnd = t + 0.4;
    this.title(l.name, 'Demo');
    this.phaseEl.textContent = slowOnly ? 'Slow motion' : 'Demo · full speed';
    this.demoBar = () => this.setBar([['Skip ▸▸', () => this.endDemo(), 'skip'], ['Replay', () => this.startDemo({ slowOnly: false, after })],
      ['View: ' + ANGLE_NAMES[this.demoAngleSet()], () => { const i = ANGLES.indexOf(this.demoAngleSet()); S.setSetting('demoAngle', ANGLES[(i + 1) % ANGLES.length]); this.demoBar(); }],
      ['Perfect form', () => { location.hash = '#/form/' + l.id; }], ['✕', () => this.close('exit')]]);
    this.demoBar();
    this.eyeSaid = false;
    this.say(slowOnly ? `${l.name}. Slow motion.` : `${l.name}. Watch it at full speed, then in slow motion.`, 'info');
    this.slowSaid = slowOnly;
  }
  demoAngleSet() { return ANGLES.includes(this.s.demoAngle) ? this.s.demoAngle : 'auto'; }
  // the camera for the demo right now: Auto runs side-on, then the coach's eyes for the last reps
  demoAngle() {
    const a = this.demoAngleSet();
    if (a !== 'auto') return a;
    return this.eyeStart != null && this.st >= this.eyeStart - 0.15 ? 'coach' : 'side';
  }
  updateDemo() {
    const eye = this.eyeStart != null && this.st >= this.eyeStart - 0.15;
    if (eye) {
      this.speed = 1; this.arrowsOn = false; this.slowEl.classList.add('hidden');
      this.phaseEl.textContent = this.demoAngle() === 'coach' ? "The coach's eyes · what it looks like coming at you" : 'Full speed again';
      if (!this.eyeSaid) { this.eyeSaid = true; if (this.demoAngle() === 'coach') this.say("Now from the coach's side. This is what it looks like coming at you.", 'info'); }
      this.clock('', '');
      if (this.st >= this.demoEnd) this.endDemo();
      return;
    }
    const slow = this.st >= this.slowStart - 0.25;
    this.speed = slow ? DEMO_SLOW : 1;
    this.arrowsOn = slow;
    this.slowEl.classList.toggle('hidden', !slow);
    this.phaseEl.textContent = slow ? 'Slow motion · arrows: feet, hips, hands, head, back to guard' : 'Demo · full speed';
    if (slow && !this.slowSaid) { this.slowSaid = true; this.say('Slow motion. Watch the feet, the hips and the hands, and how they come back to guard.', 'info'); }
    this.clock('', '');
    if (this.st >= this.demoEnd) this.endDemo();
  }
  endDemo() {
    if (this.phase !== 'demo') return;
    this.speed = 1; this.slowEl.classList.add('hidden'); this.arrowsOn = false;
    this.phase = 'idle';
    stopSpeech();
    if (this.afterDemo === 'breakdown') this.showBreakdown(); else this.showKeys();
  }

  // ---------- KEY POINTS & BREAKDOWN ----------
  showKeys() {
    const l = this.lesson, sc = l.script;
    this.phase = 'idle';
    this.phaseEl.textContent = 'Key points';
    this.setBar([['✕', () => this.close('exit')]]);
    const fix = (t) => (this.mirror ? mirrorText(t) : t);
    this.panel(
      h('h2', null, l.name),
      l.note ? h('p', { class: 'muted' }, fix(l.note)) : null,
      h('ol', null, (sc.key || []).map((k) => h('li', null, fix(k)))),
      h('p', null, h('b', null, 'Common mistake: '), fix(sc.mistake)),
      h('div', { class: 'cue' }, `“${fix(sc.cue)}”`),
      h('p', null, h('b', null, 'Why it works: '), fix(sc.why)),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => this.go() }, '▶ Start drill'),
        h('button', { class: 'btn', onclick: () => { this.cancelAuto(); this.showBreakdown(); } }, 'Full breakdown'),
        h('button', { class: 'btn', onclick: () => { this.cancelAuto(); this.startDemo({ after: 'keys' }); } }, 'Replay demo'),
        h('button', { class: 'btn', onclick: () => { this.cancelAuto(); this.startDemo({ slowOnly: true, after: 'keys' }); } }, 'Slow motion'),
        h('a', { class: 'btn gold', href: '#/form/' + l.id, onclick: () => this.cancelAuto() }, 'Perfect form, any angle')),
      h('p', { class: 'muted small', id: 'autonote' }, 'Starts by itself when the coach finishes. Tap anything to stay here.'));
    this.centerEl.onclick = (e) => { if (e.target === this.centerEl) this.cancelAuto(); };
    const lines = ['Key points.', ...(sc.key || []), `Common mistake: ${sc.mistake}`, `The cue: ${sc.cue}`, `Why it works: ${sc.why}`];
    const spoke = this.say(lines[0], 'call');
    lines.slice(1).forEach((x, i) => this.say(x, 'info', i === lines.length - 2 ? { onend: () => this.armAuto(2500) } : {}));
    this.armAuto(spoke ? 45000 : 26000);
  }
  armAuto(ms) {
    if (this.autoCancelled) return;
    clearTimeout(this.autoTimer);
    this.autoTimer = setTimeout(() => { if (!this.closed && this.phase === 'idle' && !this.autoCancelled) this.go(); }, ms);
  }
  cancelAuto() {
    this.autoCancelled = true; clearTimeout(this.autoTimer);
    const n = this.centerEl.querySelector('#autonote'); if (n) n.remove();
  }
  showBreakdown() {
    const l = this.lesson;
    this.cancelAuto();
    stopSpeech();
    this.phase = 'idle';
    this.phaseEl.textContent = 'Full breakdown';
    const fix = (t) => (this.mirror ? mirrorText(t) : t);
    this.panel(
      h('h2', null, 'Full breakdown · ' + l.name),
      h('div', { class: 'bd' }, L.breakdown(l).map((s) => [h('h4', null, s.title), s.lines.map((t) => h('p', null, fix(t)))])),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => this.go() }, '▶ Start drill'),
        h('button', { class: 'btn', onclick: () => this.startDemo({ after: 'breakdown' }) }, 'Replay demo'),
        h('button', { class: 'btn', onclick: () => this.startDemo({ slowOnly: true, after: 'breakdown' }) }, 'Slow motion'),
        h('button', { class: 'btn', onclick: () => this.showKeys() }, 'Key points'),
        h('a', { class: 'btn gold', href: '#/form/' + l.id }, 'Perfect form, any angle')));
  }
  go() {
    this.cancelAuto();
    stopSpeech();
    this.hidePanel();
    this.startSession(this.lessonTimeline());
  }

  // ---------- SESSION (my turn / free pads) ----------
  lessonTimeline() { return padLesson(this.s, this.lesson); }
  freeTimeline() { return padRounds(this.s, this.o); }
  beginPractice() {
    this.finished = this.paused = this.eyesSaved = this.ghost = false;
    this.stats = { reps: 0, defences: 0, punches: 0 };
    this.used.clear();
    this.skipped = new Map();
    this.camWait = this.lostAt = this.autoLeft = 0;
    this.camSeen = false;
    this.gestSince = this.lastGestureTick = this.lastPickId = null;
    this.gestArmed = true;
    this.liveCur = this.liveIt = this.poseSm = this.rep = this.callN = this.currentLesson = null;
    this.lastMs = performance.now();
    this.runLoop();
    this.wake();
    if (this.audioMode) startKeepAlive();
  }
  finishPractice() {
    this.finished = true;
    this.haltLoop();
    this.stopTracking();
    this.ghost = false;
    this.liveCur = this.liveIt = this.poseSm = this.rep = null;
    this.lock?.release();
    stopKeepAlive();
  }
  logPractice() {
    const record = practiceTime(this.tl, this.sessTime(), this.skipped);
    const { mins, rounds, complete, work } = record;
    const id = this.lesson?.id || this.o.doneId || 'free-pads';
    const title = this.lesson?.name || this.o.title || 'Free pads';
    const kind = this.lesson ? 'pads' : 'free';
    if (complete) S.markDone(id, { kind, mins, rounds, title });
    else if (rounds || work >= 60) {
      // Partial entries cannot settle a programme part, including Defence Lab.
      S.markDone('partial:' + id, { ids: [], kind, mins, rounds, title: title + ' · partial' });
    }
    return record;
  }
  startSession(tl) {
    this.beginPractice();
    this.hidePanel();
    this.phase = 'session';
    this.root.classList.remove('demo');
    this.camMode = 'fp';
    this.labelsOff = !!this.s.labelsOff;
    this.speed = 1;
    const guard = this.lesson ? this.lesson.guard : this.o.defence ? this.o.defence.guard : (this.o.pool && this.o.pool[0] ? this.o.pool[0].guard : 'high');
    this.newScene(guard);
    this.tl = tl;
    this.tlEvents = timelineEvents(tl).filter(e => e.text !== 'thirty' || !steadyPads(this.s));
    this.sessT0 = 0.5;
    this.lastEvT = -1;
    this.nextRepT = null;
    this.altIdx = 0;
    this.cues.reset(0);
    this.segIdx = -1;
    this.phaseEl.textContent = '';
    this.sessionBar('Skip ▸');
    this.score = null;
    if (this.s.trackMode === 'camera' && !this.audioMode) this.startTracking();
    if (this.lesson) this.title(this.lesson.name, 'My turn · first person');
    else if (this.o.defence) this.title(this.o.title || 'Defence Lab', 'Defend however you like');
    else this.title(this.o.title || 'Free pads', `${this.o.pool.length} drills in the mix`);
    this.say(this.lesson ? 'Your turn. Hands up.' : this.o.defence ? 'Defence. He throws, you defend. Eyes open, hands up.' : this.o.auto ? `${this.o.title}. Hands up.` : `${this.o.title || 'Free pads'}. Hands up.`, 'info');
    S.setLast(location.hash.slice(2), (this.lesson ? this.lesson.name : this.o.title || 'Free pads'));
  }
  sessTime() { return this.st - this.sessT0; }

  // ---------- CAMERA TRACKING ----------
  // My real movement drives the boxer I see through; punches that reach the held mitt pop it,
  // punches I do not defend land on me. Everything is scored out of 100 at the end.
  async startTracking() {
    if (this.tracker) return;
    const session = this.tl;
    const { PoseTracker } = await import('../track/pose.js');
    if (this.closed || this.phase !== 'session' || session !== this.tl || this.tracker) return;
    const withoutCamera = err => {
      if (this.closed || tracker !== this.tracker) return;
      this.stopTracking();
      this.ghost = false;
      if (this.paused) this.haltLoop();
      this.score = this.rep = this.liveCur = null;
      this.subtitle(err.message + ' Carrying on in automatic mode.');
      this.say('Camera tracking is off. Carrying on in automatic mode.', 'info');
    };
    const tracker = this.tracker = new PoseTracker({ onFailure: withoutCamera, southpaw: this.mirror, capture: this.fullBody ? 'full' : 'upper', onStatus: (m) => { this.trackMsg = m; this.subtitle(m); } });
    this.ghost = true;
    this.hits = 0;
    this.score = new SessionScore();
    this.livePose = (pose) => {
      let r = this.liveCur ? puppetPose(pose, this.liveCur, { southpaw: this.mirror }) : null;
      if (r && this.pinMe) r.root = [0, 0]; // sparring: my steps are already in the ring position
      // played back between camera frames (liveNow), then a light easing takes the tracker's own shake out
      if (r) r = (this.poseSm || (this.poseSm = new PoseSmoother({ tau: 0.03 }))).f(r, performance.now() / 1000);
      else if (this.poseSm) this.poseSm.reset();
      return r;
    };
    try {
      await tracker.start(this.root);
      if (this.closed || tracker !== this.tracker) return;
      this.tracker.analyser.onStrike = (e) => this.onStrike(e);
      if (this.tvMirror) this.say(CAM_TALK.walk, 'info');
    } catch (err) {
      withoutCamera(err);
    }
  }
  // My tracked body at this moment, for the screen. The camera gives a new one 15-60 times a second at
  // uneven moments and the screen draws 60-120: each frame shows where I was a moment ago, in between the
  // two camera frames either side of it (track/interp.js), so I move as smoothly as in the automatic mode.
  liveNow() {
    const an = this.tracker && this.tracker.analyser;
    const it = this.liveIt || (this.liveIt = new LiveInterp());
    const now = performance.now() / 1000;
    if (!an || !an.ready || !an.live || !an.visible(now)) { it.reset(); return null; }
    if (an.live !== it.lastBody) it.add(an.live, an.live.t ?? now, an.arrived ?? now);
    return it.at(now);
  }
  stopTracking() {
    const H = this.camDiag;
    if (H && H.n >= 3) {
      S.setSetting('camStats', { date: S.todayStr(), delay: this.tracker?.timingStats() || H.last.delay, fps: Math.round(H.fps / H.n), hz: H.last.hz, rate: Math.round(H.rate / H.n), ms: Math.round(H.ms / H.n), model: H.last.model, gpu: H.last.gpu, cam: H.last.cam, q: H.last.q });
    }
    this.camDiag = null;
    if (this.tracker) { try { this.tracker.stop(); } catch (e) { /* */ } } this.tracker = null;
  }
  // Every 2 s with the camera on: tell the tracker how the 3D picture is coping (it shares the phone's GPU and
  // gives some back when the picture slows), and keep a note of both for Settings.
  camHealth(ms) {
    this.healthAt = ms;
    const st = this.view && this.view.stage, hl = st && st.health;
    if (hl) this.tracker.renderHealth(hl);
    const ts = this.tracker.stats();
    const H = this.camDiag || (this.camDiag = { n: 0, fps: 0, rate: 0, ms: 0, last: null });
    if (hl && ts.rate > 0) { H.n++; H.fps += 1000 / hl.avg; H.rate += ts.rate; H.ms += ts.ms; H.last = { ...ts, delay: this.tracker.timingStats(), q: hl.q, hz: Math.round(1000 / hl.base) }; }
  }
  get fullBody() { return this.s.trackBody === 'full' || this.tvMirror; }
  // Start again from where you stand now (after a pause you may have walked off for a drink): the round
  // holds until the camera has your guard again, and your next step is measured from this new spot.
  recalibrate() {
    const an = this.tracker && this.tracker.analyser;
    if (!an) return;
    an.recalibrate();
    if (this.liveIt) this.liveIt.reset();
    if (this.poseSm) this.poseSm.reset();
    this.lastLive = null; this.liveHist = null;
    this.camWait = 0; this.camSeen = false;
  }
  // Hands-free with the camera: both gloves straight up over your head for a second pauses, and
  // again carries on. It is the gym's "time", and no boxer holds both hands up there in a round.
  gestureTick() {
    const lm = this.tracker && this.tracker.last;
    const now = performance.now() / 1000;
    // Do not bridge a pause or a suspended page with two isolated samples.
    if (now - this.lastGestureTick > 0.4) this.gestSince = null;
    this.lastGestureTick = now;
    let up = false;
    if (lm) {
      const v = (i) => (lm[i].visibility ?? 1) > 0.5;
      if (v(0) && v(11) && v(12) && v(15) && v(16)) {
        const d = (lm[11].y + lm[12].y) / 2 - lm[0].y; // nose to shoulders, in the picture
        up = d > 0 && lm[15].y < lm[0].y - 1.1 * d && lm[16].y < lm[0].y - 1.1 * d;
      }
    }
    if (!up) { this.gestSince = null; this.gestArmed = true; return; }
    if (this.gestSince == null) this.gestSince = now;
    if (this.gestArmed !== false && now - this.gestSince >= 1.0 && this.phase === 'session') {
      this.gestArmed = false;
      this.togglePause();
      this.say(this.paused ? CAM_TALK.time : CAM_TALK.back, 'info');
    }
  }
  // Camera tracking on the pads: when I really step, the coach steps with me a beat later, keeps square in
  // front of me at his range and turns to face me. He never lets me walk into him.
  coachFollow() {
    const L = this.liveCur;
    if (!L || !this.sc || this.phase !== 'session') return null;
    if (!this.follower) this.follower = new Follower({ delay: this.followDelay || 0.26, rng: () => this.rng.next() });
    const sx = this.mirror ? -1 : 1;
    const me = this.sc.me.rootAt(this.st), co = this.sc.coach.rootAt(this.st);
    const myW = offsetRoot(me, [L.root[0] * sx, L.root[1]]);
    const f = fwdOf(me.rot);
    const w = [myW.x - me.x, myW.z - me.z];
    const along = w[0] * f[0] + w[1] * f[1];
    // sideways he follows all of it; in and out he lets you come and go a little (that is your range work)
    const keep = Math.sign(along) * Math.max(0, Math.abs(along) - 14);
    const tx = w[0] - f[0] * along + f[0] * keep, tz = w[1] - f[1] * along + f[1] * keep;
    const want = Math.atan2(myW.x - (co.x + tx), myW.z - (co.z + tz));
    const r = this.follower.update(this.st, [tx, tz, angDiff(want, co.rot)]);
    // too close: he backs off now, he does not wait
    const px = co.x + r.off[0], pz = co.z + r.off[1];
    const d = Math.hypot(px - myW.x, pz - myW.z);
    const MIN = 72;
    if (d < MIN) {
      const k = (MIN - d) / (d || 1);
      const push = [(px - myW.x) * k, (pz - myW.z) * k];
      this.follower.pos[0] += push[0]; this.follower.pos[1] += push[1];
      if (this.follower.step) { this.follower.step.to[0] += push[0]; this.follower.step.to[1] += push[1]; }
      r.off = [r.off[0] + push[0], r.off[1] + push[1], r.off[2]];
    }
    return r;
  }
  // tracker clock (seconds) of a scene time, assuming the scene runs in real time (session speed 1)
  wallOf(tScene) { return performance.now() / 1000 - (this.st - tScene); }
  onStrike(e) {
    if (!this.sc || this.paused) return;
    const wall = performance.now() / 1000;
    // the mitt being held for a punch with that hand right now
    let best = null;
    for (const m of this.sc.marks) {
      if ((m.kind !== 'hit' && m.kind !== 'sim') || m.popped) continue;
      const p = String(m.kind === 'sim' ? m.mine : m.punch);
      // odd numbers are the lead hand; after a switch step the tracker's "lead" is the old lead
      const expectLead = ['1', '3', '5'].includes(p[0]) !== !!m.switched;
      if (expectLead !== (e.hand === 'lead')) continue;
      const dt = Math.abs(this.wallOf(m.t) - e.t);
      if (dt < 0.5 && (!best || dt < best.dt)) best = { m, dt };
    }
    if (best) {
      best.m.popped = true;
      const punch = best.m.kind === 'sim' ? best.m.mine : best.m.punch;
      liveMittHit(this.sc, best.m.coachHand, best.m.orient || 0, this.st, punch);
      play('pad', { punch }, audioNow());
      play('exhale', {}, audioNow());
    } else play('whoosh', {}, audioNow());
    void wall;
  }
  trackTick() {
    const an = this.tracker && this.tracker.analyser;
    if (!an || !this.score) return;
    const nowW = performance.now() / 1000;
    if (!an.ready) {
      const fr = this.framingNow(nowW);
      this.phaseEl.textContent = fr.code === 'ok' ? 'Camera: hold your guard still for a second' : 'Camera: ' + fr.msg;
      return;
    }
    // lost you in the middle of a round: say what is wrong with the picture
    if (!an.visible(nowW)) {
      this.rep = null;
      this.lostAt = this.lostAt || nowW;
      if (nowW - this.lostAt > 1.2) {
        const msg = 'Camera: ' + this.framingNow(nowW).msg;
        if (this.phaseEl.textContent !== msg) this.phaseEl.textContent = msg;
      }
      return;
    }
    this.lostAt = 0;
    if (this.phaseEl.textContent.startsWith('Camera') && this.phaseEl.textContent !== 'Camera tracking ✓') {
      this.phaseEl.textContent = 'Camera tracking ✓';
      if (this.tvMirror && !this.camSeen) this.say(CAM_TALK.got, 'info');
      this.camSeen = true;
    }
    for (const m of this.sc.marks) {
      if (m.scored) continue;
      if ((m.kind === 'hit' || m.kind === 'sim') && this.st > m.t + 0.55) {
        m.scored = true;
        const expected = m.kind === 'hit' ? m.punch : m.mine;
        const r = an.takePunch(expected, this.wallOf(m.t));
        if (this.score.punch(expected, r) !== null) this.noteRep(m.t, punchFault(r), an);
        else this.rep = null;
        if (m.kind === 'sim') this.judgeDefence(m, an);
      } else if (m.kind === 'def' && !m.short && this.st > m.t + 0.08) {
        m.scored = true;
        this.judgeDefence(m, an);
      }
    }
    // the combination is over (nothing thrown for a second): the coach tells you the one thing to fix
    if (this.rep && this.rep.n && this.st > this.rep.lastT + 1.0) this.repFeedback(an);
  }
  // LIVE CORRECTIONS (camera tracking): the faults of the combination you just threw
  noteRep(t, fault, an) {
    if (!this.rep || !this.rep.n) this.rep = { n: 0, faults: {}, t0: t, g0: { ...an.guard } };
    this.rep.n += 1; this.rep.lastT = t;
    if (fault) this.rep.faults[fault] = (this.rep.faults[fault] || 0) + 1;
  }
  repFeedback(an) {
    const rep = this.rep; this.rep = null;
    if (!rep || !rep.n || this.s.liveFixes === false) return;
    const f = { ...rep.faults }, g = an.guard, fr = Math.max(1, g.frames - rep.g0.frames);
    if ((g.low - rep.g0.low) / fr > 0.3) f.guard = 1;
    if ((g.chinUp - rep.g0.chinUp) / fr > 0.35) f.chin = 1;
    const fault = FIX_ORDER.find((k) => f[k]);
    const now = this.st;
    if (fault) {
      // a fault you keep making gets said again sooner; a new one waits for a gap in the talk
      const again = fault === this.lastFix;
      this.fixStreak = again ? (this.fixStreak || 0) + 1 : 1;
      this.lastFix = fault;
      if (now - (this.fixT || -99) < (again ? 7 : 4) || (again && this.fixStreak > 4 && this.fixStreak % 3)) return;
      this.fixT = now;
      this.say(FIX_CALLS[fault], 'cue', { kind: 'fix' });
    } else {
      this.lastFix = null; this.fixStreak = 0;
      this.cleanReps = (this.cleanReps || 0) + 1;
      const patter = this.coach && this.coach.patter;
      if (patter && patter.length && this.cleanReps >= 2 && now - (this.fixT || -99) > 5 && this.rng.chance(0.45)) {
        this.cleanReps = 0; this.fixT = now;
        this.say(this.rng.pick(patter), 'cue', { kind: 'praise' });
      }
    }
  }
  // what is wrong with the camera picture right now (brightness read at most once a second)
  framingNow(nowW) {
    const tr = this.tracker, an = tr && tr.analyser;
    const fr = framing(an && an.visible(nowW) ? tr.last : null, { mode: this.fullBody ? 'full' : 'upper', luma: tr ? tr.brightness() : null });
    // you are a few steps from the phone: the coach says it too, once it has been wrong for a moment,
    // and not again for a few seconds
    if (fr.code !== this.frCode) { this.frCode = fr.code; this.frSince = nowW; }
    if (fr.code !== 'ok' && nowW - this.frSince > 1.5 && (!this.frSaidT || nowW - this.frSaidT > (fr.code === this.frSaid ? 9 : 4))) {
      this.frSaid = fr.code; this.frSaidT = nowW;
      this.say(fr.msg, 'info');
    }
    return fr;
  }
  judgeDefence(m, an) {
    const r = an.defended(this.wallOf(m.t), m.punch);
    const c = this.score.defence(m.defence, r);
    if (c === 0) { this.gotHit(m.punch); this.noteRep(m.t, 'hit', an); }
    else if (r.ok && r.how === 'cover') play('hitMe', { power: 0.45 }, audioNow());
  }
  // a subtle "you got hit": a red edge, a jolt of the view, a dull thud
  gotHit(punch) {
    this.hits = (this.hits || 0) + 1;
    play('taken', { punch, body: String(punch).endsWith('b') }, audioNow());
    const body = String(punch).endsWith('b');
    this.flashEl.className = 'flash hitfx' + (body ? ' body' : '');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('go');
    this.stageEl.classList.remove('jolt'); void this.stageEl.offsetWidth; this.stageEl.classList.add('jolt');
    this.title(this.lesson ? this.lesson.name : this.o.title || 'Free pads', `Hit ${this.hits} · read his shoulders`);
  }

  updateSession() {
    if (this.ghost) {
      this.trackTick();
      // hold the round until the camera can see you in your guard (at most 25 s, then go anyway; with the
      // TV you are walking back to your spot hands-free, so it waits for you as long as it takes)
      const an = this.tracker && this.tracker.analyser;
      if (!(an && an.ready) && ((this.camWait = (this.camWait || 0) + this.dt) < 25 || this.tvMirror)) { this.sessT0 += this.dt; return; }
    }
    const T = this.sessTime();
    const stt = stateAt(this.tl, T);
    // timeline sounds & calls
    const look = document.hidden || this.audioMode ? 1.5 : 0.12;
    for (const e of this.tlEvents) {
      if (e.t > this.lastEvT && e.t <= T + look && !this.paused) {
        if (e.name === 'bell') play('bell', { rings: e.rings }, audioNow() + Math.max(0, e.t - T));
        else if (e.name === 'clapper') { play('clapper', {}, audioNow() + Math.max(0, e.t - T)); this.later(e.t - T, () => this.say(TIME_CALLS.ten, 'cue')); }
        else if (e.name === 'countdown') play('countdown', {}, audioNow() + Math.max(0, e.t - T));
        else if (e.name === 'call') this.later(e.t - T, () => this.say(e.text === 'tenRest' ? 'Ten seconds. Get ready.' : TIME_CALLS[e.text], e.text === 'tenRest' ? 'info' : 'cue'));
      }
    }
    if (!this.paused) this.lastEvT = T + look;
    if (stt.done) { this.endSession(); return; }
    const seg = stt.seg;
    if (stt.index !== this.segIdx) this.enterSeg(stt.index, seg);
    // clock
    const lab = seg.type === 'work' ? seg.label : seg.type === 'rest' ? 'REST' : 'GET SET';
    this.clock(fmtTime(stt.remaining), lab);
    if (seg.type !== 'work') {
      this.overrideCall = seg.type === 'rest' ? `REST ${Math.ceil(stt.remaining)}` : Math.ceil(stt.remaining) <= 3 ? String(Math.ceil(stt.remaining)) : 'GET SET';
      return;
    }
    this.overrideCall = '';
    // keep reps scheduled ~2.5 s ahead, inside this work period
    const segEndSt = this.sessT0 + seg.t1;
    if (this.nextRepT === null || this.nextRepT < this.sessT0 + seg.t0 + 0.9) this.nextRepT = Math.max(this.st + 0.3, this.sessT0 + seg.t0 + 0.9);
    while (this.nextRepT < this.st + (this.lookahead ?? 2.5) && this.nextRepT < segEndSt - 1.2) {
      const ok = this.scheduleNext(seg, segEndSt);
      if (!ok) break;
    }
    // constant cues
    if (this.s.cuesOn) {
      const l = this.currentLesson || this.lesson;
      const line = this.cues.tick(T, { guard: l?.guard, school: l?.school, types: l?.types });
      if (line) this.say(line, 'cue');
    }
  }
  later(dt, fn) {
    const session = this.tl, epoch = this.cueEpoch;
    setTimeout(() => {
      if (!this.closed && !this.paused && !this.finished && session === this.tl && epoch === this.cueEpoch) fn();
    }, Math.max(0, dt * 1000));
  }
  enterSeg(i, seg) {
    this.segIdx = i;
    if (seg.type === 'rest') {
      this.nextRepT = null;
      const lines = ['Rest.', seg.next ? `Next: ${seg.next.toLowerCase()}.` : '', 'One long slow breath. Drop the shoulders.'];
      if (this.o.mode === 'free' && !this.o.defence && this.cornerTip()) lines.push(this.cornerTip());
      if (this.o.auto || this.o.defence) lines.push('Tap skip when you are ready.');
      this.say(lines.filter(Boolean).join(' '), 'info');
      this.phaseEl.textContent = seg.next ? 'Next: ' + seg.next : 'Rest';
      this.sessionBar('Skip rest ▸');
    } else if (seg.type === 'work') {
      this.phaseEl.textContent = this.o.defence ? 'Defend · ' + (this.o.defence.guard === 'philly' ? 'Philly shell' : 'high guard') : this.o.auto ? 'Auto Coach' : seg.mix ? (seg.free ? 'Free pads' : 'Mixed with other drills') : seg.label === 'FAST' ? 'Fight speed' : 'Your speed';
      this.sessionBar('Skip ▸');
      this.autoLeft = 0;
      if ((this.o.auto || this.o.defence) && i > 1) this.say(`${seg.label.toLowerCase()}. Box!`, 'info');
      else if (i > 1) this.say(seg.mix && !seg.free ? 'Mixed. Anything can come. Stay calm, eyes open.' : seg.label === 'FAST' ? 'Fast now. Fight speed.' : 'Box!', 'info');
    } else {
      this.say('Get set.', 'info');
    }
  }
  cornerTip() {
    const top = [...this.used.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!top) return '';
    const l = L.lesson(top[0]);
    return l ? `Remember: ${l.script.cue}` : '';
  }
  skipSeg() {
    const stt = stateAt(this.tl, this.sessTime());
    if (stt.done || !stt.seg) return;
    const jump = stt.seg.t1 - this.sessTime() - 0.05;
    if (jump <= 0) return;
    if (!this.skipped.has(stt.index)) this.skipped.set(stt.index, stt.remaining);
    this.cueEpoch = (this.cueEpoch || 0) + 1;
    this.sessT0 -= jump; // move the session clock forward
    this.lastEvT = this.sessTime();
    this.nextRepT = null;
    stopSpeech();
  }

  pickLesson(seg) {
    const own = this.lesson;
    if (this.o.auto && this.autoLeft > 0 && this.currentLesson) { this.autoLeft -= 1; return this.currentLesson; }
    if (this.o.auto) this.autoLeft = this.rng.int(1, 3);
    if (!seg.mix && own) return own;
    const pool = this.o.pool && this.o.pool.length ? this.o.pool : (own ? L.pool({ guard: own.guard, level: this.s.level }) : L.pool({ level: this.s.level }));
    if (own && this.rng.chance(0.4)) return own;
    // avoid immediate repeats
    for (let k = 0; k < 6; k++) {
      const c = this.rng.pick(pool);
      if (c && c.id !== this.lastPickId) return c;
    }
    return this.rng.pick(pool) || own;
  }
  scheduleNext(seg, segEndSt) {
    if (this.o.defence) return this.scheduleDefence(seg, segEndSt);
    const l = this.pickLesson(seg);
    if (!l) return false;
    this.currentLesson = l;
    let beats;
    if (l.continuous) beats = this.rng.pick(l.alts);
    else if (l.id === (this.lesson && this.lesson.id)) beats = l.alts[this.altIdx++ % l.alts.length];
    else beats = this.rng.pick(l.alts);
    const est = 0.5 * beats.length + 0.8;
    if (this.nextRepT + est > segEndSt - 0.4) { this.nextRepT = segEndSt + 99; return false; }
    // pace: continuous drills speed up through the period
    const segT = this.nextRepT - this.sessT0 - seg.t0;
    const pace = repPace(this.s, l, seg, segT, this.o.auto);
    const spd = this.s.padSpeed || 1;
    const reaction = Math.max(0.3, (this.s.reaction * (pace === 'fast' ? 0.85 : 1)) / spd);
    // how often he says the combo: every time, only the first time, or now and then (Settings)
    const key = l.id + '|' + beats.map((b) => b.punch || b.defence || b.move || '').join(',');
    this.callN = this.callN || new Map();
    const nSaid = this.callN.get(key) || 0;
    this.callN.set(key, nSaid + 1);
    const cc = this.s.comboCall || 'every';
    const speakThisRep = this.audioMode || cc === 'every' || nSaid === 0 || (cc === 'some' && (nSaid % 3 === 0 || this.rng.chance(0.15)));
    const opts = { pace, speed: spd, ghost: !!this.ghost, reaction, labelsOff: this.labelsOff && !this.audioMode, speakCombos: !this.labelsOff || this.audioMode,
      speakThisRep, noRed: this.s.padRed === false };
    if (seg.mix && l.id !== this.lastPickId && (this.labelsOff || this.audioMode)) { /* name not shown */ }
    if (seg.mix && this.lesson && l.id !== this.lesson.id) this.title(this.lesson.name, `Mixed: ${l.name}`);
    else if (seg.free) this.title(this.o.title || 'Free pads', this.labelsOff ? '' : l.name);
    if (l.guard !== this.sc.myGuard && !this.lesson) setMyGuard(this.sc, l.guard, this.nextRepT - 0.35);
    let end = scheduleRep(this.sc, beats, this.nextRepT, opts);
    this.stats.reps += 1;
    this.stats.defences += beats.filter((b) => b.type === 'incoming' || b.type === 'sim').length;
    this.stats.punches += beats.filter((b) => b.type === 'hit' || b.type === 'sim').length;
    this.used.set(l.id, (this.used.get(l.id) || 0) + 1);
    this.lastPickId = l.id;
    // the coach fires back like a real opponent
    const last = beats[beats.length - 1];
    const fb = Math.min(0.9, this.s.fireBack * (seg.fb ?? 1));
    if (last && (last.type === 'hit' || last.type === 'sim') && this.rng.chance(fb) && end + 1.5 < segEndSt) {
      const combo = last.type === 'sim' ? [last.mine] : beats.filter((b) => b.step === last.step && b.type === 'hit').map((b) => b.punch);
      const stayed = seg.mix && !last.move && this.rng.chance(0.15);
      const seq = stayed ? (POSITION_REPLIES.stayed[l.guard] || POSITION_REPLIES.stayed.other) : replyFor(combo, l.guard, this.rng.int(0, 1)).seq;
      const rb = parseSequence(seq).beats;
      if (rb.length) end = scheduleRep(this.sc, rb, end - 0.12, { ...opts, pace });
      this.stats.defences += rb.filter((b) => b.type === 'incoming').length;
    }
    // a real pad-man works from wherever the last angle left you: only when we have drifted near the
    // edge of the space do we both walk back toward the middle
    const me = this.sc.me.lastRoot(), co = this.sc.coach.lastRoot();
    const mid = [(me.x + co.x) / 2, (me.z + co.z) / 2];
    if (Math.hypot(mid[0], mid[1] - 50) > 115) {
      const dx = -mid[0] * 0.8, dz = (50 - mid[1]) * 0.8;
      this.sc.me.moveRoot(end + 0.1, 0.9, { x: me.x + dx, z: me.z + dz, rot: me.rot }, { lift: 5 });
      this.sc.coach.moveRoot(end + 0.1, 0.9, { x: co.x + dx, z: co.z + dz, rot: co.rot }, { lift: 5 });
      end += 1.0;
    }
    // and now and then he takes a step round you after the combination, like a real pad man, so you have
    // to find the new angle before the next one (pad rounds and Auto Coach; never in a single-drill lesson)
    else if (this.o.mode !== 'learn' && !l.continuous && this.rng.chance(0.22)) end = coachCircle(this.sc, end + 0.1, this.rng.chance(0.5) ? 1 : -1);
    // the coach talks between reps like a pad-man: a word of praise or a reminder, not every time
    const patter = this.coach && this.coach.patter;
    const judging = this.s.liveFixes !== false && this.tracker && this.tracker.analyser && this.tracker.analyser.ready;
    if (patter && patter.length && !l.continuous && !judging && this.rng.chance(this.coach.voice?.punchy ? 0.4 : 0.25)) {
      let line = this.rng.pick(patter);
      if (line === this.lastPatter) line = this.rng.pick(patter);
      this.lastPatter = line;
      this.sc.speech.push({ t: end + 0.08, text: line, kind: 'praise' });
    }
    const pc = paceAt(pace, spd);
    const gap = l.continuous ? 0.3 : this.rng.range(pc.repGap[0], pc.repGap[1]);
    this.nextRepT = end + gap;
    return true;
  }
  // Defence Lab: the partner throws a real combination, then a 2-3 s gap. My on-screen guard takes it with
  // a clean hand defence; in the room you defend however you like.
  scheduleDefence(seg, segEndSt) {
    const d = this.o.defence;
    const lv = DEF_LEVELS[d.level] || DEF_LEVELS.mixed, pc = DEF_PACES[d.pace] || DEF_PACES.medium;
    let combo = this.rng.pick(lv.combos);
    if (combo === this.lastCombo) combo = this.rng.pick(lv.combos);
    this.lastCombo = combo;
    const beats = parseSequence(defenceSeq(combo, this.sc.myGuard, (a) => this.rng.pick(a))).beats;
    const est = pc.reaction + 0.4 * beats.length + 0.4;
    if (this.nextRepT + est > segEndSt - 0.4) { this.nextRepT = segEndSt + 99; return false; }
    const late = segEndSt - this.nextRepT < 30;
    const reaction = Math.max(0.35, pc.reaction * (late ? 0.9 : 1));
    const end = scheduleRep(this.sc, beats, this.nextRepT, { pace: late ? 'fast' : 'medium', reaction, labelsOff: true, speakCombos: false, ghost: !!this.ghost });
    // labels on: show what he threw, just after it lands (you read it, you are not told it)
    if (!this.labelsOff) this.sc.calls.push({ t0: end - 0.05, t1: end + 0.9, text: combo.split('-').map((x) => (x.endsWith('b') ? x[0] + ' BODY' : x)).join(' · '), kind: 'def' });
    this.stats.reps += 1;
    this.stats.defences += beats.length;
    this.title(this.o.title || 'Defence Lab', `Combos thrown: ${this.stats.reps}`);
    this.nextRepT = end + this.rng.range(pc.gap[0], pc.gap[1]);
    return true;
  }
  cycleSpeed() {
    const steps = [0.5, 0.75, 1, 1.25, 1.5, 2];
    const cur = this.s.padSpeed || 1;
    const next = steps[(steps.indexOf(cur) + 1) % steps.length] || 1;
    S.setSetting('padSpeed', next);
    this.subtitle(next === 1 ? 'Normal speed.' : next < 1 ? `Slower feed: ${next}x.` : `Faster feed: ${next}x.`);
    this.sessionBar(this.skipLabel || 'Skip ▸');
  }
  sessionBar(skip) {
    this.skipLabel = skip;
    const spd = this.s.padSpeed || 1;
    this.setBar([[this.paused ? 'Resume' : 'Pause', () => this.togglePause(), this.paused ? 'primary' : ''], ['Labels', () => this.toggleLabels()], !this.o.defence && [`${spd}x`, () => this.cycleSpeed()], [skip, () => this.skipSeg(), skip.startsWith('Skip rest') ? 'gold' : ''], ['✕', () => this.close('exit')]]);
  }
  toggleLabels() {
    this.labelsOff = !this.labelsOff;
    this.subtitle(this.labelsOff ? 'Labels off: read his body.' : 'Labels on.');
  }
  togglePause() {
    if (this.phase !== 'session') return;
    this.paused = !this.paused;
    if (this.ghost && this.tracker) {
      this.tracker.pauseScoring(this.paused);
      if (this.paused) {
        this.rep = this.liveHist = this.lastLive = null;
        this.liveIt?.reset();
        this.poseSm?.reset();
        // A punch still awaiting judgement at the interruption has lost
        // part of its observation window. Leave it out of the score.
        for (const mark of this.sc.marks) if (mark.t <= this.st) mark.scored = true;
      }
    }
    // back from a long enough break with the camera on: take your guard again from where you are now
    if (this.paused) {
      this.pausedAt = performance.now();
      this.cueEpoch = (this.cueEpoch || 0) + 1;
      this.lock?.release();
      stopKeepAlive();
    } else {
      this.lastMs = performance.now();
      this.wake();
      if (this.audioMode) startKeepAlive();
    }
    if (!this.paused && this.ghost && performance.now() - (this.pausedAt || 0) > 2500) this.recalibrate();
    this.pausedEl.classList.toggle('hidden', !this.paused);
    if (this.paused) stopSpeech();
    this.runLoop();
    this.sessionBar(this.skipLabel || 'Skip ▸');
  }
  endSession() {
    if (this.phase !== 'session') return;
    this.phase = 'idle';
    this.overrideCall = '';
    this.clock('', '');
    const record = this.logPractice();
    try {
      if (!record.complete) {
        this.setBar([['✕', () => this.close('done')]]);
        this.panel(h('h2', null, 'Practice ended'),
          h('p', null, `${record.rounds} of ${this.tl.rounds} full rounds. Skipped work does not count towards completion.`),
          h('div', { class: 'row' },
            h('button', { class: 'btn primary', onclick: () => this.startSession(this.lesson ? this.lessonTimeline() : this.freeTimeline()) }, 'Again'),
            h('button', { class: 'btn', onclick: () => this.close('done') }, 'Done')));
        return;
      }
      this.say('Time! Good work.', 'call');
      this.showRate();
    } finally { this.finishPractice(); }
  }

  scoreCard() {
    const an = this.tracker && this.tracker.analyser;
    if (!this.score || !an || !an.ready) return null;
    const r = this.score.result(an.guardReport());
    const excluded = r.punches.skipped + r.defence.skipped;
    if (!r.punches.of && !r.defence.of) return excluded
      ? h('p', { class: 'muted' }, 'Too little tracking for a score. Keep both gloves in view or try Automatic.') : null;
    if (this.o.defence && r.defence.of >= 3 && !this.eyesSaved) { this.eyesSaved = true; S.addEyesOpen({ made: r.defence.made, of: r.defence.of, pace: this.o.defence.pace, level: this.o.defence.level }); }
    const col = r.score >= 85 ? '#3ccf7a' : r.score >= 65 ? '#ffb02e' : '#ff6b75';
    this.say(`Camera estimate, ${r.score} out of a hundred. ${r.tips[0]}`, 'info');
    return h('div', { class: 'scorecard' },
      h('div', { class: 'big', style: { color: col } }, String(r.score), h('small', null, '/100')),
      h('p', { class: 'muted' }, 'Camera estimate' + (excluded ? ' · ' + excluded + ' excluded for incomplete tracking' : '')),
      h('p', { class: 'muted' }, `Detected punches ${r.punches.thrown}/${r.punches.of} · defended ${r.defence.made}/${r.defence.of}${r.defence.hit ? ` · hit ${r.defence.hit}` : ''}`),
      h('ul', { class: 'tips' }, ...r.tips.map((t) => h('li', null, t))));
  }

  // ---------- RATE ----------
  showRate() {
    const l = this.lesson;
    this.setBar([['✕', () => this.close('done')]]);
    const st = h('p', { class: 'muted' }, `Planned · ${this.stats.reps} reps · ${this.stats.punches} punches · ${this.stats.defences} defences`);
    const sc = this.scoreCard();
    if (!l) {
      const top = [...this.used.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => L.lesson(id)).filter(Boolean);
      this.panel(h('h2', null, 'Session done'), sc, st,
        top.length ? h('p', null, 'Most used: ', top.map((x) => x.name).join(', ')) : null,
        h('p', { class: 'muted small' }, 'Drink water. Cool down with a slow walk and your mobility routine.'),
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { this.startSession(this.freeTimeline()); } }, 'Again'), h('button', { class: 'btn', onclick: () => this.close('done') }, 'Done')));
      return;
    }
    const rate = h('div', { class: 'rate' });
    const labels = ['', "Can't do it yet", 'Getting there', 'OK', 'Good', 'Automatic'];
    const lab = h('p', { class: 'muted', style: { textAlign: 'center' } }, '1 = can’t do it yet · 5 = automatic');
    const cur = S.masteryOf(l.id);
    for (let r = 1; r <= 5; r++) {
      rate.append(h('button', { class: r === cur ? 'on' : '', 'aria-label': `${r}: ${labels[r]}`, onclick: (e) => {
        S.rateMastery(l.id, r);
        rate.querySelectorAll('button').forEach((b) => b.classList.remove('on'));
        e.currentTarget.classList.add('on');
        lab.textContent = `${r}: ${labels[r]}.` + (r <= 3 ? ' It will come back in your needs-work list.' : '');
      } }, String(r)));
    }
    const next = this.o.next ? this.o.next(l.id) : null;
    this.panel(sc, h('h2', null, 'How automatic is it?'), h('p', null, l.name), st, rate, lab,
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => { this.hidePanel(); this.startSession(this.lessonTimeline()); } }, 'Again'),
        next ? h('button', { class: 'btn gold', onclick: () => this.close('next:' + next.id) }, 'Next: ' + next.name) : null,
        h('button', { class: 'btn', onclick: () => this.close('done') }, 'Done')));
    this.say('How automatic was it? Rate it from one to five.', 'info');
  }
}

export { fwdOf };
