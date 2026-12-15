// Coach voice. Every coach line is pre-recorded with an open-source neural voice (tools/voice) and
// played through Web Audio, which works on iPhones where the browser's own speech engine stays
// silent. Combo calls are built from single call words ("One!" "Two!" "Slip!") in time with the pads.
// Lines with no clip (a combo you typed yourself) fall back to the device's speech engine.
// Every spoken line is also published as a subtitle, and the coach's mouth follows the clip.
import { parseVisemes, shapeAt } from './visemes.js';
import { play, initAudio, audioCtx, voiceOut } from './audio.js';
const state = {
  voices: [],
  voice: null,
  enabled: true,
  volume: 1,
  rate: 1,
  preferURI: '',
  speaking: false,
  subtitleCb: null,
  lastSpoke: 0,
  supported: typeof globalThis.speechSynthesis !== 'undefined',
  unlocked: false,
  clips: true,
  philly: true,
};

// ---------- recorded clips ----------
const VOICE_BASE = new URL('../../assets/voice/', import.meta.url);
export const keyOf = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const packs = new Map(); // coach id -> { index, ready: Promise, buf: Map(hash -> Promise<AudioBuffer>) }
const COACH_IDS = new Set(['eli', 'askar', 'ramon', 'mack', 'ilyas']);
// Philly gym voices (the default): every coach is voiced by one of the two Philly gym coaches.
// "Each coach's own accent" in Settings gives every coach his own voice pack.
const PHILLY = { eli: 'eli', mack: 'mack', askar: 'mack', ramon: 'eli', ilyas: 'eli' };
const packId = (coach) => {
  const id = coach && COACH_IDS.has(coach.id) ? coach.id : 'eli';
  return state.philly ? PHILLY[id] : id;
};
function pack(id) {
  let p = packs.get(id);
  if (p) return p;
  p = { index: null, buf: new Map() };
  p.ready = fetch(new URL(id + '/index.json', VOICE_BASE)).then((r) => (r.ok ? r.json() : null)).then((j) => { p.index = j; return j; }).catch(() => null);
  packs.set(id, p);
  return p;
}
function decode(ac, ab) {
  return new Promise((res, rej) => { const r = ac.decodeAudioData(ab, res, rej); if (r && r.then) r.then(res, rej); });
}
function bufferOf(p, id, h) {
  let b = p.buf.get(h);
  if (!b) {
    b = fetch(new URL(`${id}/${h}.mp3`, VOICE_BASE)).then((r) => { if (!r.ok) throw new Error('clip'); return r.arrayBuffer(); })
      .then((ab) => decode(initAudio(), ab));
    b.catch(() => p.buf.delete(h));
    p.buf.set(h, b);
  }
  return b;
}
// the clips that say a line: one per sentence, or one per call word for a combo
function planOf(p, text, kind) {
  if (!p.index) return null;
  const has = (t) => { const h = fnv(keyOf(t)); return p.index[h] ? h : null; };
  // two takes of the short lines: pick one, so a call never sounds copied and pasted
  const take = (h) => (h && p.index[h + '-2'] && Math.random() < 0.5 ? h + '-2' : h);
  // a combination is called in one breath ("One-two!"); word by word only if there is no clip for it
  const whole = has(text);
  if (whole) return { hs: [take(whole)], gap: 0 };
  if (kind === 'combo') {
    const hs = String(text).split(/,\s*/).map(has);
    return hs.every(Boolean) ? { hs: hs.map(take), gap: 0.03 } : null;
  }
  const parts = String(text).split(/(?<=[.!?])\s+/).filter(Boolean);
  const hs = parts.map(has);
  return hs.every(Boolean) ? { hs: hs.map(take), gap: 0.12 } : null;
}
// load a coach's clip list and his call words before a session starts
export function preloadVoice(coach, texts = []) {
  const id = packId(coach), p = pack(id);
  return p.ready.then(() => {
    if (!p.index) return;
    for (const t of texts) { const pl = planOf(p, t.text || t, t.kind); if (pl) pl.hs.forEach((h) => bufferOf(p, id, h)); }
  });
}
export function prefetchLine(text, coach, kind) {
  const id = packId(coach), p = pack(id);
  if (!p.index) return;
  const pl = planOf(p, text, kind);
  if (pl) pl.hs.forEach((h) => bufferOf(p, id, h));
}
const playing = []; // {src, t0, dur, env, coach}
let busyUntil = 0;
function stopClips() {
  for (const x of playing) { try { x.src.stop(); } catch (e) { /* */ } }
  playing.length = 0;
  busyUntil = 0;
}
// how open the speaking coach's mouth is right now (0..1), for lip-sync
export function mouthLevel(coachId) { return mouthShape(coachId).jaw; }
// the coach's mouth right now: { jaw, round, spread, tuck, seal, tip } (all 0 when silent). From the clip's
// own sound track where it has one; the clip's loudness alone (jaw only) where it does not.
const SHUT = { jaw: 0, round: 0, spread: 0, tuck: 0, seal: 0, tip: 0 };
export function mouthShape(coachId) {
  const ac = audioCtx();
  if (!ac) return SHUT;
  // what is heard now left the context this long ago; the lips lead the sound by a frame or two, as they do
  const lat = (ac.outputLatency || 0) + (ac.baseLatency || 0);
  const t = ac.currentTime - lat + 0.035;
  for (const x of playing) {
    if (coachId && x.coach !== coachId) continue;
    const u = (t - x.t0) * x.rate;
    if (u < -0.12 || u > x.dur + 0.12) continue;
    const i = Math.max(0, Math.min(x.env.length - 1, Math.floor(u * 25)));
    const lv = parseInt(x.env[i], 36) / 35;
    const loud = Number.isFinite(lv) ? lv : 0;
    if (x.vis) return shapeAt(x.vis, u, Math.max(loud, 0.35));
    return { ...SHUT, jaw: u < 0 || u > x.dur ? 0 : loud };
  }
  if (state.speaking && Date.now() - state.lastSpoke < 8000) { // device voice: no track, a rough flap
    const k = Date.now() / 70;
    return { ...SHUT, jaw: 0.25 + 0.25 * Math.sin(k), spread: 0.2 + 0.2 * Math.sin(k * 0.37), round: 0.15 + 0.15 * Math.sin(k * 0.23 + 1) };
  }
  return SHUT;
}
async function playClips(text, opts, coach) {
  const id = packId(coach), p = pack(id);
  if (!p.index) await Promise.race([p.ready, new Promise((r) => setTimeout(r, 1500))]);
  const pl = planOf(p, text, opts.kind);
  if (!pl) return false;
  const ac = initAudio();
  if (!ac) return false;
  const priority = opts.priority || 'info';
  if (priority === 'cue' && (busyUntil > ac.currentTime + 0.05 || state.speaking)) return true;
  const asked = ac.currentTime;
  let bufs;
  try { bufs = await Promise.all(pl.hs.map((h) => bufferOf(p, id, h))); } catch (e) { return false; }
  // a call that arrives too late is skipped rather than said out of time
  if (priority === 'call' && ac.currentTime - asked > 0.7) return true;
  if (priority === 'call') stopClips();
  if (ac.state !== 'running') ac.resume().catch(() => {});
  const rate = Math.max(0.85, Math.min(1.2, state.rate * (opts.rateMul || 1)));
  let t = Math.max(ac.currentTime + 0.02, priority === 'call' ? 0 : busyUntil);
  const out = voiceOut();
  out.gain.value = state.volume;
  let last = null;
  bufs.forEach((b, i) => {
    const src = ac.createBufferSource();
    src.buffer = b; src.playbackRate.value = rate;
    src.connect(out);
    src.start(t);
    const dur = b.duration;
    const ent = p.index[pl.hs[i]];
    const x = { src, t0: t, dur, rate, env: ent[1] || '', vis: parseVisemes(ent[2]), coach: coach && coach.id ? coach.id : id };
    playing.push(x);
    src.onended = () => { const k = playing.indexOf(x); if (k >= 0) playing.splice(k, 1); };
    t += dur / rate + pl.gap;
    last = src;
  });
  busyUntil = t;
  if (opts.onend && last) { const prev = last.onended; last.onended = (e) => { if (prev) prev(e); opts.onend(); }; }
  return true;
}

export function voiceSupported() { return state.supported || !!(globalThis.AudioContext || globalThis.webkitAudioContext); }
export function listVoices() { return state.voices; }
export function onSubtitle(cb) { state.subtitleCb = cb; }
export function isSpeaking() {
  const ac = audioCtx();
  if (ac && busyUntil > ac.currentTime) return true;
  return state.supported && (state.speaking || globalThis.speechSynthesis.speaking);
}

// Apple's novelty voices (bells, whispers, cartoon characters) never coach
const NOVELTY = /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Kathy|Princess|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Deranged|Hysterical)\b/i;
const MALE = /\b(Daniel|Arthur|Oliver|Malcolm|George|Ryan|Thomas|Harry|Evan|Nathan|Tom|Aaron|Alex|Fred|Guy|Andrew|Christopher|Eric|Roger|Steffan|Davis|Tony|Jason|Brian|Ryan|Liam|Noah|Male)\b/i;
// Best voice on this device for a language: right accent, a man's voice, the best quality installed
function bestVoice(lang) {
  let best = null, bestScore = -1e9;
  for (const v of state.voices) {
    if (NOVELTY.test(v.name)) continue;
    const vl = (v.lang || '').replace('_', '-');
    if (!/^en/i.test(vl)) continue;
    let sc = 0;
    if (vl.toLowerCase() === lang.toLowerCase()) sc += 6;
    else if (/^en-(GB|US)$/i.test(vl)) sc += 2;
    if (MALE.test(v.name)) sc += 4;
    if (/premium/i.test(v.name)) sc += 4;
    else if (/enhanced|natural|neural|online/i.test(v.name)) sc += 3;
    if (/female|woman|samantha|karen|moira|tessa|serena|kate|martha|stephanie|susan|zira|aria|jenny|ava|allison|google us english$/i.test(v.name)) sc -= 3;
    if (v.default) sc += 0.5;
    if (sc > bestScore) { bestScore = sc; best = v; }
  }
  return best || state.voices[0] || null;
}
function pickVoice() {
  state.byLang = {};
  const vs = state.voices;
  if (!vs.length) { state.voice = null; return; }
  if (state.preferURI) {
    const v = vs.find((x) => x.voiceURI === state.preferURI);
    if (v) { state.voice = v; return; }
  }
  state.voice = null; // each coach gets his own accent
}
// the voice for a coach: the one chosen in Settings, else the best for his accent
function voiceFor(coach) {
  if (state.voice) return state.voice;
  const lang = state.philly ? 'en-US' : (coach && coach.voice && coach.voice.lang) || 'en-GB';
  state.byLang = state.byLang || {};
  if (!(lang in state.byLang)) state.byLang[lang] = bestVoice(lang);
  return state.byLang[lang];
}

export function initVoice(settings = {}) {
  configureVoice(settings);
  if (!state.supported) return;
  const load = () => {
    state.voices = globalThis.speechSynthesis.getVoices() || [];
    pickVoice();
  };
  load();
  try { globalThis.speechSynthesis.addEventListener('voiceschanged', load); } catch (e) {
    globalThis.speechSynthesis.onvoiceschanged = load;
  }
}

export function configureVoice(s) {
  if (s.voiceOn !== undefined) state.enabled = !!s.voiceOn;
  if (s.voiceVolume !== undefined) state.volume = s.voiceVolume;
  if (s.voiceRate !== undefined) state.rate = s.voiceRate;
  if (s.voiceURI !== undefined) { state.preferURI = s.voiceURI; pickVoice(); }
  state.philly = (s.voiceStyle || 'philly') === 'philly';
}

// Mobile browsers only let a page talk after a tap; call this from a tap handler.
export function unlockVoice() {
  if (!state.supported || state.unlocked) return state.unlocked;
  try {
    const synth = globalThis.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance('.');
    u.volume = 0; u.rate = 2;
    synth.speak(u);
    if (!state.voices.length) { state.voices = synth.getVoices() || []; pickVoice(); }
    state.unlocked = true;
  } catch (e) { /* ignore */ }
  return state.unlocked;
}
export function voiceUnlocked() { return state.unlocked; }

export function stopSpeech() {
  stopClips();
  if (state.supported) { try { globalThis.speechSynthesis.cancel(); } catch (e) { /* */ } }
  state.speaking = false;
}

// coach: {name, voice:{pitch, rate}}
// priority: 'call' (interrupts), 'info' (queues), 'cue' (only when quiet)
export function speak(text, opts = {}) {
  const priority = opts.priority || 'info';
  const coach = opts.coach;
  if (state.subtitleCb && opts.subtitle !== false) state.subtitleCb(opts.display || text, coach, priority);
  if (!state.enabled) return false;
  // the coach's own recorded voice; the device's speech engine only for lines with no clip
  if (state.clips && !state.preferURI && (globalThis.AudioContext || globalThis.webkitAudioContext)) {
    const id = packId(coach), p = pack(id);
    if (!p.index || planOf(p, text, opts.kind)) {
      state.lastSpoke = Date.now();
      playClips(text, opts, coach).then((ok) => { if (!ok) speakDevice(text, opts); }).catch(() => speakDevice(text, opts));
      return true;
    }
  }
  return speakDevice(text, opts);
}

function speakDevice(text, opts = {}) {
  const priority = opts.priority || 'info';
  const coach = opts.coach;
  // no voice list yet (some phones fill it late): the browser's default voice still speaks
  const canSpeak = state.enabled && state.supported;
  if (!canSpeak) {
    if (priority === 'call' && opts.beep !== false) play('beep', { freq: 1046, dur: 0.08 });
    return false;
  }
  const synth = globalThis.speechSynthesis;
  if (priority === 'cue' && (synth.speaking || synth.pending)) return false;
  if (priority === 'call') synth.cancel();
  const cv = (coach && coach.voice) || {};
  // calls in time with the pads: "One! Two! Three!" rather than a list read aloud
  if (cv.punchy && opts.kind === 'combo') text = text.split(/,\s*/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('! ') + '!';
  const u = new SpeechSynthesisUtterance(text);
  const v = voiceFor(coach);
  u.lang = (v && v.lang) || cv.lang || 'en-GB';
  if (v) { try { u.voice = v; } catch (e) { /* keep the default voice */ } }
  u.pitch = Math.max(0, Math.min(2, cv.pitch ?? 1));
  u.rate = Math.max(0.5, Math.min(2, (cv.rate ?? 1) * state.rate * (opts.rateMul || 1)));
  u.volume = state.volume;
  u.onstart = () => { state.speaking = true; };
  u.onend = () => { state.speaking = false; if (opts.onend) opts.onend(); };
  u.onerror = () => { state.speaking = false; if (opts.onend) opts.onend(); };
  try { synth.speak(u); } catch (e) { return false; }
  state.lastSpoke = Date.now();
  // Chrome sometimes stalls the queue; nudge it.
  if (synth.paused) synth.resume();
  return true;
}

// Speak several sentences in order (keeps each utterance short, which some browsers need).
export function speakLines(lines, opts = {}) {
  lines.forEach((line, i) => speak(line, { ...opts, priority: i === 0 ? (opts.priority || 'info') : 'info' }));
}
