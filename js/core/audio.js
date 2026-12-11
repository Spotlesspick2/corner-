// All sounds are synthesised with Web Audio: no recordings, no copyrighted audio.
// Sounds are scheduled on the AudioContext clock, so bells and beeps stay on time
// even if the page is busy or throttled.

let ctx = null;
let master = null;
let noiseBuf = null;
let keepAlive = null;
let volume = 0.85;

export function audioCtx() { return ctx; }

export function initAudio() {
  if (ctx) return ctx;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

// Call from a user gesture (first tap) to unlock audio on mobile.
export function unlockAudio() {
  initAudio();
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  if (ctx) {
    // a silent blip satisfies iOS
    const o = ctx.createOscillator(); const g = ctx.createGain();
    g.gain.value = 0.0001; o.connect(g); g.connect(master); o.start(); o.stop(ctx.currentTime + 0.02);
  }
}

export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
export function now() { return ctx ? ctx.currentTime : 0; }

function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

function noise(t, dur, filterType, freq, q, peak, attack = 0.002) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = filterType; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  src.connect(f); f.connect(g); g.connect(master);
  env(g, t, attack, peak, dur);
  src.start(t, Math.random() * 0.5);
  src.stop(t + attack + dur + 0.05);
  return f;
}

function tone(t, freq, dur, type = 'sine', peak = 0.3, attack = 0.003, endFreq) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  const g = ctx.createGain();
  o.connect(g); g.connect(master);
  env(g, t, attack, peak, dur);
  o.start(t); o.stop(t + attack + dur + 0.05);
}

const SOUNDS = {
  // Boxing bell: inharmonic partials, long ring.
  bell(t, o = {}) {
    const rings = o.rings || 1;
    for (let r = 0; r < rings; r++) {
      const tt = t + r * 0.42;
      const f0 = 742;
      [[1, 0.32, 2.2], [2.01, 0.16, 1.4], [2.76, 0.12, 1.1], [4.07, 0.07, 0.7], [5.43, 0.05, 0.5]].forEach(([m, a, d]) => tone(tt, f0 * m, d, 'sine', a, 0.002));
      noise(tt, 0.05, 'highpass', 3000, 0.7, 0.2);
    }
  },
  // 10-second warning: wooden clapper on the apron
  clapper(t) {
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.16;
      noise(tt, 0.045, 'bandpass', 2300, 4, 0.9, 0.001);
      tone(tt, 900, 0.03, 'triangle', 0.15, 0.001);
    }
  },
  whoosh(t) {
    const f = noise(t, 0.22, 'bandpass', 500, 1.2, 0.35, 0.05);
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(2200, t + 0.2);
  },
  pop(t, o = {}) {
    noise(t, o.body ? 0.07 : 0.05, 'lowpass', o.body ? 900 : 1900, 0.8, 0.9, 0.001);
    tone(t, o.body ? 120 : 170, 0.07, 'sine', 0.6, 0.001, 60);
  },
  thud(t) {
    noise(t, 0.08, 'lowpass', 600, 0.7, 0.8, 0.001);
    tone(t, 95, 0.09, 'sine', 0.55, 0.001, 50);
  },
  graze(t) { noise(t, 0.09, 'highpass', 1800, 0.6, 0.35, 0.005); },
  feint(t) { noise(t, 0.04, 'bandpass', 1200, 2, 0.15, 0.002); },
  beep(t, o = {}) { tone(t, o.freq || 880, o.dur || 0.12, 'sine', 0.45, 0.004); },
  countdown(t) { tone(t, 880, 0.11, 'sine', 0.45, 0.004); },
  countdownFinal(t) { tone(t, 1320, 0.28, 'sine', 0.5, 0.004); },
  tick(t, o = {}) { tone(t, o.accent ? 2200 : 1600, 0.025, 'square', o.accent ? 0.25 : 0.16, 0.001); },
  go(t) {
    tone(t, 1480, 0.16, 'square', 0.32, 0.001);
    tone(t, 2960, 0.1, 'square', 0.12, 0.001);
    noise(t, 0.03, 'highpass', 4000, 0.7, 0.5, 0.001);
  },
  stop(t) { tone(t, 330, 0.35, 'sawtooth', 0.25, 0.005, 220); },
  good(t) { tone(t, 660, 0.1, 'sine', 0.3); tone(t + 0.1, 990, 0.16, 'sine', 0.3); },
  cue(t) { tone(t, 520, 0.08, 'sine', 0.18); },
};

export function play(name, opts = {}, when = 0) {
  if (!ctx || !SOUNDS[name]) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  const t = Math.max(ctx.currentTime + 0.005, when || ctx.currentTime + 0.005);
  try { SOUNDS[name](t, opts); } catch (e) { /* ignore */ }
}

// Schedule a sound at an absolute AudioContext time.
export function playAt(name, audioTime, opts = {}) { play(name, opts, audioTime); }

// Keep audio running while the phone is in a pocket (audio-only mode).
export function startKeepAlive() {
  if (!ctx || keepAlive) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  g.gain.value = 0.00001;
  o.frequency.value = 40;
  o.connect(g); g.connect(master);
  o.start();
  keepAlive = o;
}
export function stopKeepAlive() {
  if (keepAlive) { try { keepAlive.stop(); } catch (e) { /* */ } keepAlive = null; }
}

export const SOUND_NAMES = Object.keys(SOUNDS);
