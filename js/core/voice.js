// Coach voice: Web Speech API (speechSynthesis), preferring an en-GB voice.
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

export function voiceSupported() { return state.supported && state.voices.length > 0; }
export function listVoices() { return state.voices; }
export function onSubtitle(cb) { state.subtitleCb = cb; }
export function isSpeaking() { return state.supported && (state.speaking || globalThis.speechSynthesis.speaking); }

function pickVoice() {
  const vs = state.voices;
  if (!vs.length) { state.voice = null; return; }
  if (state.preferURI) {
    const v = vs.find((x) => x.voiceURI === state.preferURI);
    if (v) { state.voice = v; return; }
  }
  const gb = vs.filter((v) => /en[-_]GB/i.test(v.lang));
  const prefer = ['Daniel', 'Google UK English Male', 'Arthur', 'Oliver', 'Malcolm', 'George', 'Ryan', 'Thomas'];
  for (const name of prefer) {
    const v = gb.find((x) => x.name.includes(name));
    if (v) { state.voice = v; return; }
  }
  state.voice = gb[0] || vs.find((v) => /^en/i.test(v.lang)) || vs[0];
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

export function unlockVoice() {
  if (!state.supported || state.unlocked) return;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    globalThis.speechSynthesis.speak(u);
    state.unlocked = true;
  } catch (e) { /* ignore */ }
}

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
  const canSpeak = state.enabled && state.supported && state.voices.length > 0;
  if (!canSpeak) {
    if (priority === 'call' && opts.beep !== false) play('beep', { freq: 1046, dur: 0.08 });
    return false;
  }
  const synth = globalThis.speechSynthesis;
  if (priority === 'cue' && (synth.speaking || synth.pending)) return false;
  if (priority === 'call') synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (state.voice) { u.voice = state.voice; u.lang = state.voice.lang; } else u.lang = 'en-GB';
  const cv = (coach && coach.voice) || {};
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
