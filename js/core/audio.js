// All sounds are synthesised with Web Audio: no recordings, no copyrighted audio.
// Sounds are scheduled on the AudioContext clock, so bells and beeps stay on time
// even if the page is busy or throttled.

let ctx = null;
let master = null;
let noiseBuf = null;
let keepAlive = null;
let volume = 0.85;

export function audioCtx() { return ctx; }

let voiceBus = null;
export function initAudio() {
  if (ctx) return ctx;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  // a workout app: keep playing with the ring/silent switch on (Safari 17+)
  try { if (globalThis.navigator && navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* */ }
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain();
  master.gain.value = volume;
  // a gentle limiter so loud pad shots can be loud without clipping the phone speaker
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 5; lim.attack.value = 0.002; lim.release.value = 0.12;
  master.connect(lim); lim.connect(ctx.destination);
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
// the coach's voice has its own volume, separate from the bell and effects
export function voiceOut() {
  if (!initAudio()) return null;
  if (!voiceBus) { voiceBus = ctx.createGain(); voiceBus.connect(ctx.destination); }
  return voiceBus;
}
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

// a small gym room: a synthesised impulse response (decaying noise), shared by the hit sounds
let room = null, roomIn = null;
function roomBus() {
  if (roomIn) return roomIn;
  const len = Math.floor(ctx.sampleRate * 0.45);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 11) * (t < 0.012 ? t / 0.012 : 1); }
  }
  room = ctx.createConvolver(); room.buffer = ir;
  roomIn = ctx.createGain(); roomIn.gain.value = 0.16;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800;
  roomIn.connect(lp); lp.connect(room); room.connect(master);
  return roomIn;
}
// noise burst into the dry mix and the room
function burst(t, dur, type, freq, q, peak, attack, wet = true) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  src.connect(f); f.connect(g); g.connect(master);
  if (wet) g.connect(roomBus());
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
  src.start(t, Math.random() * 0.8);
  src.stop(t + attack + dur + 0.05);
  return f;
}
function thump(t, f0, f1, dur, peak) {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  o.connect(g); g.connect(master); g.connect(roomBus());
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.start(t); o.stop(t + dur + 0.05);
}
const POWER = { 1: 0.72, 2: 1, 3: 0.92, 4: 0.97, 5: 0.82, 6: 0.88 };

const SOUNDS = {
  // A punch landing on a focus mitt, as it sounds in a gym: the glove cutting the air just before
  // ("whoosh"), then a loud "POW": the crack of leather on leather, the smack of the mitt face, the air
  // punched out of the padding (a low pop) and the room ringing after it. Every hit varies a little.
  pad(t, o = {}) {
    const k = String(o.punch || '1');
    const body = k.endsWith('b'), hook = k[0] === '3' || k[0] === '4', upper = k[0] === '5' || k[0] === '6';
    const pw = (POWER[k[0]] || 0.85) * (0.88 + Math.random() * 0.24) * (o.power ?? 1);
    const v = 0.92 + Math.random() * 0.16;
    // the air: only when the hit is scheduled ahead (a drill), never late after a live punch
    const lead = Math.min(0.13, t - ctx.currentTime);
    if (lead > 0.05 && o.air !== false) {
      const f = burst(t - lead, lead * 0.9, 'bandpass', 420, 0.85, 0.5 * pw, lead * 0.7, false);
      f.frequency.setValueAtTime(320 * v, t - lead);
      f.frequency.exponentialRampToValueAtTime((hook ? 1500 : 1900) * v, t);
    }
    burst(t, 0.005, 'highpass', 3200 * v, 0.7, 1.05 * pw, 0.0006);                        // crack
    burst(t, (hook ? 0.075 : 0.055) * v, 'bandpass', (body ? 950 : hook ? 1200 : 1450) * v, 1.2, 1.0 * pw, 0.0008); // smack
    burst(t + 0.001, 0.045, 'lowpass', 650, 0.8, 0.6 * pw, 0.0015, false);                 // leather body
    thump(t, (body ? 150 : upper ? 190 : 215) * v, 62, body ? 0.12 : 0.085, 0.8 * pw);    // the padding's air pop
    burst(t + 0.004, 0.16, 'bandpass', 1900 * v, 0.6, 0.12 * pw, 0.004);                   // the room answering
  },
  // the boxer's sharp breath out through the teeth as the punch lands: very quiet, never in the way
  exhale(t, o = {}) {
    const lv = (o.level ?? 1) * (0.8 + Math.random() * 0.4);
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3600 + Math.random() * 1200; hp.Q.value = 0.9;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    const g = ctx.createGain();
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(master);
    const peak = 0.045 * lv, dur = 0.07 + Math.random() * 0.04;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(peak * 0.5, t + 0.012 + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.012 + dur);
    src.start(t, Math.random() * 0.8); src.stop(t + dur + 0.06);
  },
  // a glove or mitt landing on me (a block, or a punch I did not avoid): duller, closer
  hitMe(t, o = {}) {
    const pw = 0.6 * (o.power ?? 1) * (0.9 + Math.random() * 0.2);
    burst(t, 0.012, 'bandpass', 1800, 0.8, 0.5 * pw, 0.001);
    burst(t, 0.09, 'lowpass', 700, 0.7, 0.9 * pw, 0.002);
    thump(t, 110, 45, 0.14, 0.75 * pw);
  },
  // MY punch landing clean on him in sparring: 16 oz leather on a headguard or the ribs. Fuller and lower
  // than a mitt (no hard mitt face), a smack and the thump of the padding; a body shot is a deep thud
  land(t, o = {}) {
    const k = String(o.punch || '2'), body = !!o.body || k.endsWith('b'), hook = k[0] === '3' || k[0] === '4';
    const pw = (POWER[k[0]] || 0.85) * (0.88 + Math.random() * 0.24);
    const v = 0.92 + Math.random() * 0.16;
    burst(t, 0.004, 'highpass', 2600 * v, 0.7, 0.55 * pw, 0.0006);                                // leather contact
    burst(t, (hook ? 0.08 : 0.06) * v, 'bandpass', (body ? 620 : 980) * v, 1.0, 0.95 * pw, 0.001); // smack
    thump(t, (body ? 120 : 170) * v, body ? 48 : 60, body ? 0.16 : 0.11, 0.95 * pw);               // padding / torso
    if (body) burst(t + 0.01, 0.09, 'lowpass', 380, 0.7, 0.35 * pw, 0.004, false);               // air out of him
    burst(t + 0.004, 0.14, 'bandpass', 1600 * v, 0.6, 0.08 * pw, 0.004);                          // the room
  },
  // my punch caught on his gloves or arms: a dull leather pat, shorter and quieter
  blocked(t, o = {}) {
    const pw = (POWER[String(o.punch || '1')[0]] || 0.85) * (0.85 + Math.random() * 0.3);
    burst(t, 0.035, 'bandpass', 1250, 1.1, 0.45 * pw, 0.001);
    thump(t, 150, 80, 0.06, 0.35 * pw);
  },
  // HIS punch landing on me: close and heavy, heard through my own headguard (muffled, bassy); a body shot
  // is a deep thud with my breath knocked out
  taken(t, o = {}) {
    const k = String(o.punch || '2'), body = !!o.body || k.endsWith('b');
    const pw = (POWER[k[0]] || 0.85) * (0.9 + Math.random() * 0.2);
    burst(t, 0.06, 'lowpass', body ? 420 : 900, 0.8, 1.0 * pw, 0.001, false);
    thump(t, body ? 95 : 130, body ? 38 : 50, body ? 0.2 : 0.15, 1.1 * pw);
    burst(t, 0.012, 'bandpass', 1500, 0.8, 0.3 * pw, 0.001);
    if (body) {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.7;
      const g = ctx.createGain(); src.connect(f); f.connect(g); g.connect(master);
      const t1 = t + 0.05; g.gain.setValueAtTime(0.0001, t1); g.gain.exponentialRampToValueAtTime(0.06 * pw, t1 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.22);
      src.start(t1, Math.random() * 0.5); src.stop(t1 + 0.25);
    }
  },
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
    const f = noise(t, 0.22, 'bandpass', 500, 0.9, 0.55, 0.05);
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
  // a boot landing on the canvas: a soft low thud through the padding and a short scuff of the sole;
  // a pivot on the ball of the foot sometimes squeaks
  step(t, o = {}) {
    const lv = (o.level ?? 1) * (0.8 + Math.random() * 0.4);
    if (!o.pivot) {
      burst(t, 0.05, 'lowpass', 260, 0.7, 0.22 * lv, 0.003, false);
      thump(t, 95 + Math.random() * 25, 55, 0.07, 0.16 * lv);
    }
    burst(t + 0.006, 0.035 + Math.random() * 0.03, 'bandpass', 1400 + Math.random() * 900, 1.1, 0.06 * lv, 0.004);
    if (o.pivot && Math.random() < 0.45) {
      const ot = t + 0.02, osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(2300 + Math.random() * 600, ot); osc.frequency.linearRampToValueAtTime(2900 + Math.random() * 500, ot + 0.06);
      osc.connect(g); g.connect(master);
      g.gain.setValueAtTime(0.0001, ot); g.gain.exponentialRampToValueAtTime(0.025 * lv, ot + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, ot + 0.08);
      osc.start(ot); osc.stop(ot + 0.1);
    }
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
  const n = (globalThis.__corSnd = globalThis.__corSnd || {}); n[name] = (n[name] || 0) + 1; // a count for the self-tests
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
