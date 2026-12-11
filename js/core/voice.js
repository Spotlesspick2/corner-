// Coach voice: Web Speech API (speechSynthesis). Each coach has his own accent (coach.voice.lang),
// and the device's best matching man's voice is used unless one is chosen in Settings.
// Every spoken line is also published as a subtitle. Without a voice, CORNER falls back
// to big text plus beeps.
import { play } from './audio.js';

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
};

export function voiceSupported() { return state.supported; }
export function listVoices() { return state.voices; }
export function onSubtitle(cb) { state.subtitleCb = cb; }
export function isSpeaking() { return state.supported && (state.speaking || globalThis.speechSynthesis.speaking); }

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
  const lang = (coach && coach.voice && coach.voice.lang) || 'en-GB';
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
  if (state.supported) { try { globalThis.speechSynthesis.cancel(); } catch (e) { /* */ } }
  state.speaking = false;
}

// coach: {name, voice:{pitch, rate}}
// priority: 'call' (interrupts), 'info' (queues), 'cue' (only when quiet)
export function speak(text, opts = {}) {
  const priority = opts.priority || 'info';
  const coach = opts.coach;
  if (state.subtitleCb && opts.subtitle !== false) state.subtitleCb(opts.display || text, coach, priority);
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
