// SPARRING: first person in the ring against an original bot. The fight brain (engine/spar.js) runs
// both fighters; this player adds the rounds, the corner, the top-down ring map, the hit effects, the
// between-round advice and the end-of-session report (stats, heat maps, weaknesses).
// Automatic mode: the app throws your punches and defends for you, so its numbers are a simulation.
// Camera tracking: your real punches land or miss on him, and his punches land when you don't defend.
import { Player } from './player.js';
import { h } from '../ui/dom.js';
import * as S from '../core/store.js';
import { BOTS, BRAINS, tierOf, SPAR_SESSIONS, ROUND_TALK } from '../../data/bots.js';
import { Fight, cornerAdvice, topKey, pct, KIND_SAY, LIMIT, RING_HALF, ZONE_TIP, reachOf } from '../engine/spar.js';
import { offsetRoot } from '../track/puppet.js';
import { practiceTime } from '../core/pads.js';
import { makeTimeline, events as timelineEvents } from '../core/timer.js';
import { makeRng, freshSeed } from '../core/rng.js';
import { play, now as audioNow } from '../core/audio.js';
import { preloadVoice } from '../core/voice.js';
import { SessionScore } from '../track/moves.js';
import { GUARDS } from '../../data/course.js';
import { myName } from '../../data/coaches.js';
import { mirrorText } from '../core/notation.js';

const ZONES = ['head-l', 'head-c', 'head-r', 'body-l', 'body-c', 'body-r'];

export class SparPlayer extends Player {
  constructor(opts) {
    // a competition bout is a fight night in the hall; other sessions are a normal club night
    super({ ...opts, mode: 'free', env: opts.spar?.session === 'competition' ? 'show' : 'ring', title: 'Sparring' });
    this.sp = opts.spar;
    this.bot = BOTS[this.sp.botId] || BOTS.hlynenko;
    this.brain = BRAINS[this.bot.id];
    this.tier = tierOf(this.sp.tier);
    // camera tracking: he sees your step and answers it like a person, slower at the lower levels (choice
    // reaction ~0.3-0.4 s), and he never lets you walk through him
    this.followDelay = 0.45 - 0.22 * (this.tier.ringIQ ?? 0.5);
    this.session = SPAR_SESSIONS[this.sp.session] || SPAR_SESSIONS.competition;
    this.figStyle = { ...this.bot.look, gloveModel: 'pillow' };
    this.figureSilent = true; // the voice is your corner, not the man in front of you
    // the corner does the talking: no pad-drill cue lines on top
    this.s = { ...this.s, cuesOn: false };
    // camera tracking: my real steps are my place in the ring (no pad-man follower), and he decides only a
    // moment ahead so he answers what I really do
    this.pinMe = true;
  }
  get lookahead() { return this.ghost ? 0.45 : 2.5; }

  open() {
    super.open();
    this.mapEl = h('canvas', { class: 'ring-map', width: 120, height: 120, 'aria-hidden': 'true' });
    this.root.append(this.mapEl);
  }

  freeTimeline() {
    const ss = this.session;
    const segs = [{ type: 'prep', dur: 6 }];
    for (let i = 1; i <= ss.rounds; i++) {
      segs.push({ type: 'work', dur: ss.work, label: `ROUND ${i}/${ss.rounds}` });
      if (i < ss.rounds) segs.push({ type: 'rest', dur: ss.rest, next: `ROUND ${i + 1}` });
    }
    return makeTimeline(segs, { warn: 10 });
  }

  newScene() {
    this.fight = new Fight({ botId: this.bot.id, tier: this.tier.id, guard: this.sp.guard, rng: makeRng(freshSeed()),
      ghost: !!this.ghost, labelsOff: !!this.labelsOff, callMistakes: this.s.cornerCalls !== false, punches: this.sp.punches || null });
    this.sc = this.fight.sc;
    this.st = 0; this.lastSound = -1; this.lastSpeech = -1; this.pruneAt = 0;
    this.roundNo = 0;
    this.hits = 0;
    preloadVoice(this.coach, ['one', 'two', 'three', 'one, two', 'one, two, three', 'one, one, two'].map((text) => ({ text, kind: 'combo' })));
  }

  startSession(tl) {
    this.beginPractice();
    this.hidePanel();
    this.phase = 'session';
    this.root.classList.remove('demo');
    this.camMode = 'fp';
    this.labelsOff = !!this.s.labelsOff;
    this.speed = 1;
    this.newScene();
    this.tl = tl;
    this.tlEvents = timelineEvents(tl);
    this.sessT0 = 0.5;
    this.lastEvT = -1;
    this.nextRepT = null;
    this.segIdx = -1;
    this.camWait = 0;
    this.phaseEl.textContent = '';
    this.sessionBar('Skip ▸');
    this.score = this.tracker ? new SessionScore() : null;
    if (this.s.trackMode === 'camera' && !this.audioMode) this.startTracking();
    this.title(`${this.bot.name} “${this.bot.nickname}”`, `${this.tier.name} · ${this.session.name}`);
    this.say(`${this.bot.name}. ${this.tier.name} level. Touch gloves. Hands up, eyes open.`, 'info');
    this.setLastRoute();
  }
  // no feed-speed button: he fights at his own pace
  sessionBar(skip) {
    this.skipLabel = skip;
    this.setBar([[this.paused ? 'Resume' : 'Pause', () => this.togglePause(), this.paused ? 'primary' : ''], ['Labels', () => this.toggleLabels()], [skip, () => this.skipSeg(), skip.startsWith('Skip rest') ? 'gold' : ''], ['✕', () => this.close('exit')]]);
  }
  setLastRoute() {
    S.setLast(`spar/${this.bot.id}?tier=${this.tier.id}&session=${this.session.id}&guard=${this.sp.guard}`, `Spar · ${this.bot.name}`);
  }

  enterSeg(i, seg) {
    this.segIdx = i;
    const f = this.fight;
    if (seg.type === 'work') {
      this.hidePanel();
      this.roundNo = seg.round;
      f.startRound(seg.round, this.session.plan[seg.round - 1] || 1);
      this.toCentre();
      this.nextRepT = null;
      const talk = ROUND_TALK[this.session.id] || ROUND_TALK.hard;
      this.say(seg.round === this.session.rounds && seg.round > 1 ? talk[talk.length - 1] : talk[seg.round - 1] || 'Box!', 'info');
      this.phaseEl.textContent = `Round ${seg.round} · ${this.tier.name}`;
      this.sessionBar('Skip ▸');
    } else if (seg.type === 'rest') {
      this.nextRepT = null;
      const rs = f.rs;
      const lines = cornerAdvice(f, rs, this.sp.guard);
      this.toCorners();
      // one line at a time, so each one is a whole pre-recorded sentence
      ['Sit down. One long slow breath. Drop the shoulders.', ...lines].forEach((x) => this.say(x, 'info'));
      this.phaseEl.textContent = 'Rest · your corner';
      this.restPanel(rs, lines);
      this.sessionBar('Skip rest ▸');
    } else {
      this.say('Get set.', 'info');
    }
  }
  // both fighters walk back to the middle to start a round, and to their corners at the bell
  // every round opens at the centre about 1.6 m apart (feeling-out range); a pressure fighter walks in from there
  toCentre() { const d = Math.max(160, this.brain.range); this.walk({ x: 0, z: -d / 2 }, { x: 0, z: d / 2 }); }
  toCorners() { const c = LIMIT - 30; this.walk({ x: -c, z: -c }, { x: c, z: c }); }
  walk(botTo, meTo) {
    const f = this.fight, sc = this.sc;
    let t = Math.max(this.st + 0.2, f.busyUntil + 0.15);
    const b0 = sc.coach.lastRoot(), m0 = sc.me.lastRoot();
    const far = Math.max(Math.hypot(botTo.x - b0.x, botTo.z - b0.z), Math.hypot(meTo.x - m0.x, meTo.z - m0.z));
    const n = Math.max(1, Math.ceil(far / 40)); // a walking step is about 40 cm
    const lerp = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
    // between rounds both of us walk (with the camera too: the ring resets, your room does not)
    const g = f.ghost;
    f.ghost = false;
    for (let i = 1; i <= n; i++) t = f.place(t, lerp(b0, botTo, i / n), lerp(m0, meTo, i / n), 0.4, 0.05, true) - 0.03;
    f.ghost = g;
    f.busyUntil = t;
    this.lastLive = null;
  }

  scheduleNext(seg, segEndSt) {
    const f = this.fight;
    f.ghost = !!this.ghost;
    f.labelsOff = !!this.labelsOff && !this.audioMode;
    if (this.nextRepT > segEndSt - 1.4) { this.nextRepT = segEndSt + 99; return false; }
    const next = f.decide(this.nextRepT);
    this.nextRepT = Math.max(next, this.nextRepT + 0.3);
    this.scoreLine();
    return true;
  }

  updateSession() {
    if (this.ghost) this.liveRing();
    super.updateSession();
    if (!this.sc || this.ghost || this.phase !== 'session') return;
    // Automatic mode: when one of his gets through, you feel it
    for (const m of this.sc.marks) {
      if (m.kind === 'def' && m.landed && !m.fxDone && this.st >= m.t) { m.fxDone = true; this.hitFx(m.punch, false); }
    }
  }
  hitFx(punch, sound = true) {
    this.hits += 1;
    if (sound) play('taken', { punch, body: String(punch).endsWith('b') }, audioNow());
    const body = String(punch).endsWith('b');
    this.flashEl.className = 'flash hitfx' + (body ? ' body' : '');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('go');
    this.stageEl.classList.remove('jolt'); void this.stageEl.offsetWidth; this.stageEl.classList.add('jolt');
    this.scoreLine();
  }
  scoreLine() {
    const rs = this.fight && this.fight.rs;
    if (!rs) return;
    this.title(`${this.bot.name} “${this.bot.nickname}”`, `R${this.roundNo || 1} · you landed ${rs.mine.landed} · he landed ${rs.his.landed}`);
  }

  // ---------- camera tracking ----------
  // Who moves me in the ring. A room is not a ring, so the app does the ring craft (round him, off the ropes,
  // out of corners: Fight.myAutoRing / myAutoCircle, sideways only, never a step back). Everything the camera
  // can see is yours and comes first: your real steps (back, in, to the side) and your pivots move you, and
  // the moment you move, any automatic move still under way stops where it is. Walking slowly back to your
  // spot in the room afterwards doesn't count, so your step backs add up and he can back you up.
  liveRing() {
    const L = this.liveCur; // my body played back smoothly (Player.liveNow), so my ring position glides too
    const f = this.fight, sc = this.sc;
    if (!L || !sc || !f) return;
    const sx = this.mirror ? -1 : 1;
    const cur = [L.root[0] * sx, L.root[1]];
    const prev = this.lastLive, prevT = this.lastLiveT ?? this.st;
    this.lastLive = cur; this.lastLiveT = this.st;
    const seg = this.tl && this.segIdx >= 0 ? this.tl.segs[this.segIdx] : null;
    if (!prev || !seg || seg.type !== 'work' || this.paused) { this.pivotArmed = true; return; }
    // let the walk to the centre finish first
    // (an automatic ring move or a pivot of yours under way is not that walk: your steps add onto those)
    const last = sc.me.roots[sc.me.roots.length - 1], lastEnd = last.t0 + last.dur;
    if (lastEnd > this.st && lastEnd > (f.autoUntil ?? -1) + 1e-3 && lastEnd > (this.pivotUntil ?? -1) + 1e-3) return;
    let d = [cur[0] - prev[0], cur[1] - prev[1]];
    if (Math.hypot(d[0], d[1]) > 40) return; // a tracking jump, not a step
    // drift back toward your calibration spot at walking-back speed: not a ring move
    const dt = Math.max(1e-3, this.st - prevT);
    const toward = Math.hypot(cur[0], cur[1]) < Math.hypot(prev[0], prev[1]);
    if (toward && Math.hypot(d[0], d[1]) / dt < 45) d = [0, 0];
    const now = sc.me.rootAt(this.st), bot = sc.coach.rootAt(this.st);
    // how far you have really moved in the last ~0.35 s
    const hist = (this.liveHist || (this.liveHist = []));
    hist.push({ t: this.st, x: cur[0], z: cur[1], used: Math.hypot(d[0], d[1]) });
    while (hist.length && hist[0].t < this.st - 0.35) hist.shift();
    const movedReal = hist.reduce((a, h) => a + h.used, 0);
    // a pivot: your shoulders and hips swing well round (then you square back up to the screen, which isn't one)
    // A punch turns you too (a cross or a hook swings the hips ~0.4-0.6 rad) but comes straight back: a pivot
    // is the hips AND shoulders held round with no punch out, for a fifth of a second. Turning your shoulders
    // and hips to your right (clockwise from above) swings you round him to your left, the way a real pivot
    // off the lead foot does, and the other way to your right.
    const yaw = (L.hipYaw ?? 0) * sx, syaw = (L.yaw ?? 0) * sx;
    const punchOut = ['l', 'r'].some((k) => (L.ext?.[k] ?? 0) > 0.45 || (L.elbowUp?.[k] ?? 0) > 0.55);
    let pivot = 0;
    const turned = Math.abs(yaw) > 0.42 && Math.sign(syaw) === Math.sign(yaw) && Math.abs(syaw) > 0.45 && !punchOut;
    if (!turned) this.turnSince = null;
    else if (this.turnSince == null) this.turnSince = this.st;
    if (this.pivotArmed !== false && turned && this.st - this.turnSince >= 0.2) { pivot = yaw > 0 ? 1 : -1; this.pivotArmed = false; }
    else if (Math.abs(yaw) < 0.2) this.pivotArmed = true;
    const mine = movedReal > 12 || pivot !== 0;
    if (mine) {
      // you move: any automatic move stops where it is, and you have the next ~0.6 s to yourself
      if (f.autoUntil > this.st) { const at = { ...now }; sc.me.roots = [{ t0: -1e9, dur: 0, from: at, to: at }]; f.autoUntil = -1; }
      f.userUntil = this.st + 0.6;
    }
    // move my ring position by what you did (every key of the track, so a move under way keeps going from there)
    const moved = offsetRoot(now, d);
    let dx = moved.x - now.x, dz = moved.z - now.z;
    if (pivot) {
      // round him off the lead foot, the way you turned (about 35 degrees at this range)
      const r = Math.max(100, Math.hypot(now.x - bot.x, now.z - bot.z));
      const p = f.around(now, bot, pivot, 0.6 * r, r);
      sc.me.roots = [{ t0: -1e9, dur: 0, from: { ...now }, to: { ...now } }];
      let rot = Math.atan2(bot.x - p.x, bot.z - p.z);
      while (rot - now.rot > Math.PI) rot -= Math.PI * 2;
      while (rot - now.rot < -Math.PI) rot += Math.PI * 2;
      sc.me.moveRoot(this.st, 0.3, { x: p.x, z: p.z, rot }, { lift: 5, pivot: true, quiet: true });
      this.pivotUntil = this.st + 0.3;
      f.userUntil = this.st + 0.9;
    } else if (dx || dz) {
      for (const r of sc.me.roots) { r.from = { ...r.from, x: r.from.x + dx, z: r.from.z + dz }; r.to = { ...r.to, x: r.to.x + dx, z: r.to.z + dz }; }
    }
    // keep inside the ropes and never inside him; always facing him (you face the screen)
    const at = sc.me.rootAt(this.st);
    let p = { x: Math.max(-LIMIT, Math.min(LIMIT, at.x)), z: Math.max(-LIMIT, Math.min(LIMIT, at.z)) };
    const ex = p.x - bot.x, ez = p.z - bot.z, dist = Math.hypot(ex, ez) || 1;
    if (dist < 76) p = { x: bot.x + (ex * 76) / dist, z: bot.z + (ez * 76) / dist };
    const fix = [p.x - at.x, p.z - at.z];
    const lastR = sc.me.roots[sc.me.roots.length - 1];
    const moving = lastR.t0 + lastR.dur > this.st;
    if (!moving) {
      let rot = Math.atan2(bot.x - p.x, bot.z - p.z);
      while (rot - at.rot > Math.PI) rot -= Math.PI * 2;
      while (rot - at.rot < -Math.PI) rot += Math.PI * 2;
      const hold = { x: p.x, z: p.z, rot };
      sc.me.roots = [{ t0: -1e9, dur: 0, from: hold, to: hold }];
    } else if (fix[0] || fix[1]) {
      for (const r of sc.me.roots) { r.from = { ...r.from, x: r.from.x + fix[0], z: r.from.z + fix[1] }; r.to = { ...r.to, x: r.to.x + fix[0], z: r.to.z + fix[1] }; }
    }
    // he keeps square to me: a turn when I have gone round him and he is not already stepping
    const bLast = sc.coach.roots[sc.coach.roots.length - 1];
    const want = Math.atan2(p.x - bot.x, p.z - bot.z);
    let err = want - bot.rot;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    if (Math.abs(err) > 0.3 && bLast.t0 + bLast.dur < this.st) sc.coach.moveRoot(this.st + 0.12, 0.3, { rot: bot.rot + err }, { lift: 3, pivot: true });
    // a real step or pivot from me while he is between actions: he answers it now (his footwork filler is dropped)
    if (mine && (movedReal > 22 || pivot) && f.busyUntil < this.st && this.nextRepT !== null && this.nextRepT > this.st + 0.5) {
      const react = 0.42 - 0.2 * (this.tier.ringIQ ?? 0.5);
      const t0 = this.st + react;
      sc.coach.roots = sc.coach.roots.filter((r, i) => i === 0 || r.t0 <= this.st);
      sc.coach.actions = sc.coach.actions.filter((a) => !(a.t0 > this.st && (a.tag === 'rhythm' || a.tag === 'idle')));
      f.busyUntil = t0;
      this.nextRepT = t0;
      this.liveHist = [];
    }
  }
  onStrike(e) {
    if (!this.sc || this.paused || this.phase !== 'session' || !this.fight) return;
    const stt = this.tl && this.segIdx >= 0 ? this.tl.segs[this.segIdx] : null;
    if (!stt || stt.type !== 'work') return;
    const out = this.fight.onMyPunch(e.punch || (e.hand === 'lead' ? '1' : '2'), this.st, 0);
    play('exhale', {}, audioNow());
    const pu = e.punch || (e.hand === 'lead' ? '1' : '2');
    if (out.short) play('whoosh', {}, audioNow());
    else if (out.land) play('land', { punch: pu, body: String(pu).endsWith('b') }, audioNow() + 0.03);
    else if (out.hand) play('blocked', { punch: pu }, audioNow() + 0.03);
    else play('whoosh', {}, audioNow());
    this.scoreLine();
  }
  judgeDefence(m, an) {
    // out of his reach when it arrived (I stepped back or off the line): it misses, whatever my hands did
    const me = this.sc.me.rootAt(m.t), bot = this.sc.coach.rootAt(m.t);
    if (Math.hypot(me.x - bot.x, me.z - bot.z) > reachOf(m.his || m.punch) + 22) {
      this.score.defence('step back', { ok: true, how: 'step', seen: true });
      m.judgedLanded = false;
      this.fight.judged(m, false, 'step');
      return;
    }
    const r = an.defended(this.wallOf(m.t), m.punch);
    const c = this.score.defence(m.defence, r);
    const landed = c === 0;
    m.judgedLanded = landed;
    this.fight.judged(m, landed, r.how);
    if (landed) this.hitFx(m.punch, true);
    else if (r.ok && r.how === 'cover') play('hitMe', { power: 0.45 }, audioNow());
  }

  // ---------- the ring map ----------
  render() {
    super.render();
    this.drawMap();
  }
  drawMap() {
    const c = this.mapEl;
    if (!c || !this.sc) return;
    const g = c.getContext('2d');
    const W = c.width, pad = 10, sz = W - pad * 2;
    const k = sz / (RING_HALF * 2);
    // seen from above with your corner at the bottom; southpaw mirrors the world
    const mx = this.mirror ? -1 : 1;
    // you face -z at the start; your left is -x, so world x runs left to right on the map
    const P = (p) => [pad + (RING_HALF + mx * p.x) * k, pad + (RING_HALF + p.z) * k];
    g.clearRect(0, 0, W, W);
    g.fillStyle = 'rgba(10,14,30,0.72)'; g.fillRect(pad, pad, sz, sz);
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2; g.strokeRect(pad, pad, sz, sz);
    const corners = [[-RING_HALF, -RING_HALF, '#c4202c'], [RING_HALF, RING_HALF, '#1f49b8'], [RING_HALF, -RING_HALF, '#eee'], [-RING_HALF, RING_HALF, '#eee']];
    for (const [x, z, col] of corners) { const [px, pz] = P({ x, z }); g.fillStyle = col; g.fillRect(px - 4, pz - 4, 8, 8); }
    const dot = (r, col) => {
      const [px, pz] = P(r);
      g.fillStyle = col; g.beginPath(); g.arc(px, pz, 6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(px, pz);
      g.lineTo(px + mx * Math.sin(r.rot) * 11, pz + Math.cos(r.rot) * 11); g.stroke();
    };
    dot(this.sc.coach.rootAt(this.st), this.bot.look.gloves || '#e33');
    dot(this.sc.me.rootAt(this.st), '#ffd24a');
  }

  // ---------- between rounds ----------
  // the names on the scorecards: yours from Settings › My boxer (or You), and his first name
  names() { return { me: myName(this.s), him: this.bot.name.split(' ')[0] }; }
  restPanel(rs, lines) {
    const row = (a, b) => h('div', { class: 'srow' }, h('span', null, a), h('b', null, b));
    const n = this.names();
    this.panel(h('h2', null, `Round ${this.roundNo} · your corner`),
      h('div', { class: 'sgrid' },
        row(`${n.me} landed`, `${rs.mine.landed} of ${rs.mine.thrown}`),
        row(`${n.him} landed`, `${rs.his.landed} of ${rs.his.thrown}`),
        row('Time on the ropes', rs.ropes ? `${rs.ropes} times` : 'never')),
      h('ul', { class: 'tips' }, ...lines.map((t) => h('li', null, this.mirror ? mirrorText(t) : t))),
      h('div', { class: 'row' }, h('button', { class: 'btn gold', onclick: () => { this.hidePanel(); this.skipSeg(); } }, 'Skip rest ▸')));
    this.centerEl.classList.add('soft');
  }

  // ---------- the report ----------
  endSession() {
    if (this.phase !== 'session') return;
    this.phase = 'idle';
    this.overrideCall = '';
    this.clock('', '');
    const st = this.fight.stats;
    const { mins, rounds, work, complete } = practiceTime(this.tl, this.sessTime(), this.skipped);
    const id = `spar:${this.bot.id}:${this.session.id}`;
    const title = `Spar · ${this.bot.name}`;
    try {
      if (!complete) {
        if (rounds || work >= 60) S.markDone('partial:' + id, { ids: [], kind: 'spar', mins, rounds, title: title + ' · partial' });
        this.setBar([['✕', () => this.close('done')]]);
        this.panel(h('h2', null, 'Sparring ended'),
          h('p', null, `${rounds} full rounds. Skipped work leaves this session unscored.`),
          h('button', { class: 'btn primary', onclick: () => this.close('done') }, 'Done'));
        return;
      }
      S.markDone(id, { kind: 'spar', mins, rounds, title });
      S.recordSpar(this.bot.id, { tier: this.tier.id, session: this.session.id, camera: !!this.ghost, landed: st.mine.landed, thrown: st.mine.thrown, took: st.his.landed, faced: st.his.thrown });
      this.say(`Time! Touch gloves. ${this.ghost ? '' : 'Good work.'}`, 'call');
      this.showSummary();
    } finally { this.finishPractice(); }
  }
  showRate() { this.showSummary(); }
  showSummary() {
    this.setBar([['✕', () => this.close('done')]]);
    const f = this.fight, st = f.stats, B = this.brain, real = !!this.ghost;
    const g = this.sp.guard;
    const n = this.names();
    const kids = [h('h2', null, `Sparring done · ${n.me === 'You' ? 'you' : n.me} v ${this.bot.name}`), h('p', { class: 'muted' }, `${this.tier.name} · ${this.session.name} · ${GUARDS[g] || g}`)];
    const sc = real ? this.scoreCard() : null;
    if (sc) kids.push(sc);
    // scoreline
    const cardMine = st.mine.landed, cardHis = st.his.landed;
    kids.push(h('div', { class: 'sgrid' },
      h('div', { class: 'srow' }, h('span', null, `${n.me} landed`), h('b', null, `${st.mine.landed} of ${st.mine.thrown} (${pct(st.mine.landed, st.mine.thrown)}%)`)),
      h('div', { class: 'srow' }, h('span', null, `${n.him} landed`), h('b', null, `${st.his.landed} of ${st.his.thrown} (${pct(st.his.landed, st.his.thrown)}%)`)),
      h('div', { class: 'srow' }, h('span', null, 'Clean-punch count'), h('b', null, cardMine > cardHis ? `${n.me} ${n.me === 'You' ? 'win' : 'wins'} ${cardMine}–${cardHis}` : cardMine < cardHis ? `${n.him} wins ${cardHis}–${cardMine}` : `Even ${cardMine}–${cardHis}`))));
    if (!real) kids.push(h('p', { class: 'muted small' }, 'Automatic mode decides what lands, so these numbers are a simulation. Turn on Camera tracking (Settings › How you train) to score your real punches and your real defence.'));
    // heat maps
    kids.push(h('div', { class: 'heatmaps' }, heatMap('Where he hit you', 'front view, as he sees you', st.his.zones, '#ff5a5a', this.mirror), heatMap('Where you landed', 'front view, as you see him', st.mine.zones, '#ffc23a', this.mirror)));
    // rounds
    kids.push(h('table', { class: 'rtable' }, h('tr', null, h('th', null, 'Round'), h('th', null, n.me), h('th', null, n.him)),
      ...st.rounds.map((r, i) => h('tr', null, h('td', null, String(i + 1)), h('td', null, `${r.mine.landed}/${r.mine.thrown}`), h('td', null, `${r.his.landed}/${r.his.thrown}`)))));
    // what he did, and his mistakes
    const top = topKey(st.his.kinds);
    const mlist = B.mistakes.filter((m) => st.mistakes[m.id]);
    kids.push(h('h3', null, 'What he did'),
      h('ul', { class: 'tips' },
        top ? h('li', null, `He threw ${KIND_SAY[top]} most.`) : null,
        ...mlist.map((m) => h('li', null, `${m.name}: ${st.mistakes[m.id]}×${real ? `, you made him pay ${st.punished[m.id] || 0}×` : ''}. `, h('a', { href: drillHref(m, g, this.bot) }, 'Drill the counter')))));
    // your weaknesses
    kids.push(h('h3', null, 'Your weaknesses'), h('ul', { class: 'tips' }, ...weaknesses(f, this, real).map((t) => h('li', null, this.mirror ? mirrorText(t) : t))));
    kids.push(h('p', { class: 'muted small' }, 'Drink water. Walk it off, then your mobility. If you closed your eyes or froze, log it in Mind & Calm.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => { this.hidePanel(); this.startSession(this.freeTimeline()); } }, 'Again'),
        h('a', { class: 'btn', href: '#/scout/' + this.bot.id, onclick: () => this.close('replace') }, 'Scouting report'),
        h('a', { class: 'btn', href: '#/m/mind', onclick: () => this.close('replace') }, 'Journal: how calm?'),
        h('button', { class: 'btn', onclick: () => this.close('done') }, 'Done')));
    this.panel(...kids.filter(Boolean));
    this.centerEl.querySelector('.p-panel')?.classList.add('wide');
  }
}

// the counter drill for one of his mistakes, on the pads
export function drillHref(m, guard, bot) {
  return `#/drill/${bot.id}/${m.id}?guard=${guard === 'philly' ? 'philly' : 'high'}`;
}

// front-on outline of a boxer, head and body split left / centre / right (the receiver's own sides:
// his left is on your right as you look at him)
let heatN = 0;
function heatMap(title, note, zones0, col, mirror) {
  const ns = 'http://www.w3.org/2000/svg';
  // a southpaw sees the whole fight mirrored, so his sides swap too
  const zones = {};
  for (const [k, n] of Object.entries(zones0 || {})) zones[mirror ? k.replace(/-l$/, '-X').replace(/-r$/, '-l').replace(/-X$/, '-r') : k] = n;
  const cid = 'hc' + (++heatN);
  const el = (tag, at) => { const e = document.createElementNS(ns, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  const max = Math.max(1, ...ZONES.map((z) => zones[z] || 0));
  const svg = el('svg', { viewBox: '0 0 120 170', width: '120', height: '170', role: 'img', 'aria-label': title });
  const fill = (n) => (n ? col : '#2a2f3a');
  const op = (n) => (n ? 0.25 + 0.75 * (n / max) : 1);
  // head: three bands (receiver's right on the viewer's left)
  const bands = [['head-r', 38, 15], ['head-c', 53, 14], ['head-l', 67, 15]];
  const clip = el('clipPath', { id: cid }); clip.append(el('ellipse', { cx: 60, cy: 32, rx: 22, ry: 26 })); svg.append(clip);
  for (const [z, x, w] of bands) {
    const n = zones[z] || 0;
    const r = el('rect', { x, y: 4, width: w, height: 58, fill: fill(n), 'fill-opacity': op(n), 'clip-path': `url(#${cid})` });
    svg.append(r);
  }
  svg.append(el('ellipse', { cx: 60, cy: 32, rx: 22, ry: 26, fill: 'none', stroke: '#9aa3b5', 'stroke-width': 1.5 }));
  svg.append(el('rect', { x: 52, y: 58, width: 16, height: 10, fill: '#2a2f3a' }));
  const body = [['body-r', 24, 24], ['body-c', 48, 24], ['body-l', 72, 24]];
  for (const [z, x, w] of body) {
    const n = zones[z] || 0;
    svg.append(el('rect', { x, y: 70, width: w, height: 90, rx: 4, fill: fill(n), 'fill-opacity': op(n), stroke: '#9aa3b5', 'stroke-width': 1 }));
  }
  for (const [z, x, y] of [['head-r', 45, 36], ['head-c', 60, 36], ['head-l', 75, 36], ['body-r', 36, 120], ['body-c', 60, 120], ['body-l', 84, 120]]) {
    const n = zones[z] || 0;
    if (!n) continue;
    const t = el('text', { x, y, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: '#fff' }); t.textContent = String(n); svg.append(t);
  }
  return h('figure', { class: 'heat' }, svg, h('figcaption', null, title, h('small', null, note)));
}

function weaknesses(f, pl, real) {
  const st = f.stats, out = [];
  if (!real) {
    out.push('Automatic mode cannot see you, so it cannot judge your weaknesses. Turn on Camera tracking to get your own report.');
    out.push(`Against ${pl.bot.name}: ${f.brain.mistakes.map((m) => m.name.toLowerCase()).join('; ')}. Drill those counters.`);
    return out;
  }
  const zoneTop = topKey(st.his.zones);
  const side = (z) => (z.endsWith('-c') ? 'down the middle' : (z.endsWith('-r') !== !!pl.mirror) ? 'your right side' : 'your left side');
  if (zoneTop && st.his.zones[zoneTop] >= 2) out.push(`You got hit most ${zoneTop.startsWith('head') ? 'to the head' : 'to the body'}, ${side(zoneTop)}. ${ZONE_TIP[zoneTop]}`);
  if (st.his.thrown && st.his.landed / st.his.thrown > 0.35) out.push(`${pct(st.his.landed, st.his.thrown)}% of his punches got through. Hands back to your face after every punch, and move your head after you throw.`);
  const rounds = Math.max(1, st.rounds.length);
  if (st.mine.thrown / rounds < 25) out.push(`You only threw ${Math.round(st.mine.thrown / rounds)} punches a round. Lead more: jab to start everything.`);
  if (st.mine.thrown && st.mine.landed / st.mine.thrown < 0.25) out.push('Most of your punches missed or hit gloves: set them up with the jab and feints, and change levels to the body.');
  if (st.ropes >= 3) out.push(`You ended up on the ropes ${st.ropes} times. Pivot out the moment you feel them.`);
  const an = pl.tracker && pl.tracker.analyser;
  if (an && an.ready) {
    const gr = an.guardReport();
    if (gr && gr.low > 0.15) out.push(`Your hands were low ${Math.round(gr.low * 100)}% of the time. Gloves on the cheekbones.`);
    if (gr && gr.chinUp > 0.15) out.push('Your chin came up. Chin down, eyes up through the eyebrows.');
  }
  const punishedAll = Object.values(st.punished).reduce((a, b) => a + b, 0), shown = Object.values(st.mistakes).reduce((a, b) => a + b, 0);
  if (shown >= 3 && punishedAll / shown < 0.4) out.push(`He made his mistakes ${shown} times and you punished ${punishedAll}. Listen for the corner and let the counter go straight away.`);
  if (!out.length) out.push('Nothing stood out. Move up a tier.');
  return out;
}
