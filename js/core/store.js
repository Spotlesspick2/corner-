// Settings + progress, saved in localStorage. Backup/restore as a copyable code.
const KEY = 'corner.v1';

export const DEFAULT_SETTINGS = {
  voiceOn: true, voiceStyle: 'philly', voiceURI: '', voiceVolume: 1, voiceRate: 1, sfxVolume: 0.85,
  subtitles: true, display: 'auto', // auto | phone | tv | audio
  limitedSpace: false, southpaw: false, level: 3, pace: 'medium', reaction: 0.6, fireBack: 0.3, labelsOff: false,
  cuesOn: true, cueMin: 15, cueMax: 40, lowPower: false, graphics: 'auto',
  renderScale: 100, shadowDetail: 3, gymActivity: 0, frameTarget: 60, batterySaver: false, reducedMotion: false,
  roundLen: 120, restLen: 60, bpm: 120, padSpeed: 1, trackMode: 'auto', trackBody: 'upper', tvMirror: false,
  gloveColor: '#1f4fbf', gloveModel: 'pro', catchHand: 'auto', coachSwap: {}, cornerCalls: true, sparTier: 'national', sparPunches: [],
  sessionLength: 'compact', tvSuggested: false, age: '', padRed: true, comboCall: 'every', catchV: 2,
  schedule: { club: [1, 3, 5], gym: { 2: 'lower', 4: 'upper', 6: 'speed' }, run: [3], rest: [0], spar: [5] },
  fightCamp: { on: false, start: null },
  jumpBudget: 250, gymJumps: 140, campHome: false, pulseCheck: true, ageNotes: true, ageNotesOff: {}, liveFixes: true,
  eyesOpenLevel: 0.8,
  profile: { name: '', heightCm: '', weightKg: '' }, kit: {},
  gymPhase: 'found', gymKit: null, gymVoice: true,
};

export const DEFAULT_PROGRESS = {
  iq: {}, done: {}, mastery: {}, favs: [], log: [], diary: [], journal: [], eyesOpen: [], reactionBest: null,
  bots: {}, programme: null, last: null, custom: [], jumps: [], pulse: [], conditioning: [], output: [],
  lifts: {}, gym: [], gymDraft: null,
};

const mem = { settings: null, progress: null };
let saveTimer = null;
const listeners = new Set();

function storage() {
  try { return globalThis.localStorage || null; } catch (e) { return null; }
}

function clone(o) { return JSON.parse(JSON.stringify(o)); }

export function load() {
  let raw = null;
  const ls = storage();
  if (ls) { try { raw = JSON.parse(ls.getItem(KEY) || 'null'); } catch (e) { raw = null; } }
  mem.settings = { ...clone(DEFAULT_SETTINGS), ...(raw && raw.settings) };
  mem.settings.schedule = { ...clone(DEFAULT_SETTINGS.schedule), ...((raw && raw.settings && raw.settings.schedule) || {}) };
  // glove styles arrived later: the old red default becomes the blue sparring glove
  if (raw && raw.settings && !raw.settings.gloveModel && raw.settings.gloveColor === '#c41e2a') mem.settings.gloveColor = DEFAULT_SETTINGS.gloveColor;
  // the catch hand gained an Auto setting (by guard): the old default moves onto it once
  if (raw && raw.settings && !raw.settings.catchV) { if (raw.settings.catchHand === 'lead') mem.settings.catchHand = 'auto'; mem.settings.catchV = 2; }
  // the cross-arm guard was taken out of the course
  for (const k of ['defGuard', 'sparGuard', 'guard']) if (mem.settings[k] === 'crossarm') mem.settings[k] = 'high';
  // Camera choice is local to this installation. Old profiles predate the metrics notice.
  if (mem.settings.trackMode === 'camera' && mem.settings.cameraNotice !== 1) {
    mem.settings.trackMode = 'auto';
    mem.settings.tvMirror = false;
    mem.settings.reviewCamera = true;
  }
  mem.progress = { ...clone(DEFAULT_PROGRESS), ...(raw && raw.progress) };
  return mem;
}

// Recommended settings for an age: slower feeds, longer reaction windows, fewer return shots and shorter
// rounds for young children and older beginners; full speed and three-minute rounds for youth and senior
// boxers (amateur rounds are shorter for schoolboys and juniors, three minutes from youth upward). Only a
// starting point: every value can still be changed after.
export function ageSettings(age) {
  const a = Number(age);
  if (!Number.isInteger(a) || a < 4 || a > 100) return null;
  const r = (padSpeed, reaction, fireBack, roundLen, level, pace, sparTier) => ({ padSpeed, reaction, fireBack, roundLen, restLen: 60, level, pace, sparTier });
  if (a <= 10) return r(0.5, 1.0, 0.1, 60, 1, 'slow', 'beginner');
  if (a <= 12) return r(0.75, 0.85, 0.15, 90, 2, 'slow', 'beginner');
  if (a <= 14) return r(0.75, 0.75, 0.2, 90, 2, 'medium', 'club');
  if (a <= 16) return r(1, 0.68, 0.25, 120, 3, 'medium', 'club');
  if (a <= 34) return r(1, 0.6, 0.3, 180, 3, 'medium', 'national');
  if (a <= 49) return r(1, 0.68, 0.25, 120, 3, 'medium', 'club');
  if (a <= 64) return r(0.75, 0.8, 0.15, 120, 2, 'medium', 'club');
  return r(0.5, 1.0, 0.1, 90, 1, 'slow', 'beginner');
}
export function applyAge(age) {
  const rec = ageSettings(age);
  if (!rec && String(age).trim()) return null;
  settings().age = rec ? Number(age) : '';
  if (rec) Object.assign(settings(), rec);
  save();
  return rec;
}

export function settings() { if (!mem.settings) load(); return mem.settings; }
export function progress() { if (!mem.progress) load(); return mem.progress; }

function persist(state) {
  const ls = storage();
  if (!ls) return false;
  try {
    ls.setItem(KEY, JSON.stringify({ v: 1, ...state }));
    return true;
  } catch { return false; }
}

function writePending() {
  saveTimer = null;
  const saved = persist(mem);
  listeners.forEach(fn => fn(saved));
}

export function save(immediate = false) {
  clearTimeout(saveTimer);
  if (immediate) writePending();
  else saveTimer = setTimeout(writePending, 150);
}

// Never write an idle tab's old copy over another tab's more recent progress.
export function flushPending() {
  if (saveTimer === null) return;
  clearTimeout(saveTimer);
  writePending();
}

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function setSetting(k, val) { settings()[k] = val; save(); }

// ---- progress helpers ----
export function todayStr(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

// Shadow & Bag rounds with the camera: punches thrown each round (the last 200 sessions)
export function addOutput(entry) {
  const p = progress();
  p.output = [...(p.output || []), { date: todayStr(), ...entry }].slice(-200);
  save();
}

export function markDone(id, info = {}) {
  const p = progress();
  // One log entry can cover several practised footwork drills.
  for (const key of info.ids || [id]) {
    const d = p.done[key] || { n: 0, last: null };
    d.n += 1; d.last = todayStr();
    p.done[key] = d;
  }
  p.log.push({ date: todayStr(), time: Date.now(), id, kind: info.kind || 'drill', mins: info.mins || 0, rounds: info.rounds || 0, title: info.title || id });
  if (p.log.length > 3000) p.log.splice(0, p.log.length - 3000);
  save();
}

export function isDone(id) { return !!progress().done[id]; }
// Mind & Calm: the after-sparring journal, and the Defence Lab's camera-scored sessions (the eyes-open chart)
export function addJournal(e) {
  const p = progress();
  if (!Array.isArray(p.journal)) p.journal = [];
  p.journal.push({ date: todayStr(), time: Date.now(), calm: Math.max(1, Math.min(10, Math.round(Number.isFinite(+e.calm) ? +e.calm : 5))), eyes: ['never', 'sometimes', 'often'].includes(e.eyes) ? e.eyes : 'sometimes', worked: String(e.worked || ''), fix: String(e.fix || '') });
  if (p.journal.length > 500) p.journal.splice(0, p.journal.length - 500);
  save(true);
}
export function addEyesOpen(e) {
  const p = progress();
  if (!Array.isArray(p.eyesOpen)) p.eyesOpen = [];
  p.eyesOpen.push({ date: todayStr(), time: Date.now(), made: e.made, of: e.of, pct: Math.round((100 * e.made) / Math.max(1, e.of)), pace: e.pace || 'medium', level: e.level || 'mixed' });
  if (p.eyesOpen.length > 500) p.eyesOpen.splice(0, p.eyesOpen.length - 500);
  save(true);
}
// sparring history per bot: sessions, the highest tier beaten, and the last few results
export function recordSpar(botId, rec) {
  const p = progress();
  p.bots = p.bots || {};
  const b = p.bots[botId] || { n: 0, results: [] };
  b.n += 1;
  b.results.push({ date: todayStr(), ...rec });
  if (b.results.length > 30) b.results.shift();
  p.bots[botId] = b;
  save();
}
export function isFav(id) { return progress().favs.includes(id); }
export function toggleFav(id) {
  const p = progress();
  const i = p.favs.indexOf(id);
  if (i >= 0) p.favs.splice(i, 1); else p.favs.push(id);
  save();
  return i < 0;
}

// Spaced repetition: rating 1..5. Low ratings come back soon.
const INTERVALS = { 1: 1, 2: 2, 3: 5, 4: 12, 5: 30 };
export function rateMastery(id, r, today = new Date()) {
  const p = progress();
  const m = p.mastery[id] || { r: 0, history: [] };
  m.r = r;
  m.last = todayStr(today);
  const due = new Date(today.getTime());
  due.setDate(due.getDate() + INTERVALS[r]);
  m.due = todayStr(due);
  m.history = [...(m.history || []), { d: m.last, r }].slice(-20);
  p.mastery[id] = m;
  save();
  return m;
}
export function masteryOf(id) { const m = progress().mastery[id]; return m ? m.r : 0; }
export function needsWork(today = todayStr()) {
  const p = progress();
  return Object.entries(p.mastery)
    .filter(([, m]) => m.r <= 2 || (m.due && m.due <= today && m.r < 5))
    .sort((a, b) => a[1].r - b[1].r || String(a[1].due).localeCompare(String(b[1].due)))
    .map(([id]) => id);
}

export function setLast(route, title) { progress().last = { route, title, at: Date.now() }; save(); }

// ---- backup / restore ----
function checksum(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
function b64encode(str) {
  if (typeof btoa === 'function') return btoa(unescape(encodeURIComponent(str)));
  return Buffer.from(str, 'utf8').toString('base64');
}
function b64decode(b) {
  if (typeof atob === 'function') return decodeURIComponent(escape(atob(b)));
  return Buffer.from(b, 'base64').toString('utf8');
}

export function makeBackup() {
  const copy = { ...settings() };
  delete copy.cameraNotice;
  const json = JSON.stringify({ v: 1, settings: copy, progress: progress() });
  const body = b64encode(json);
  return `CORNER1.${body}.${checksum(body)}`;
}

export function restoreBackup(code) {
  const clean = String(code || '').trim().replace(/\s+/g, '');
  const m = clean.match(/^CORNER1\.([A-Za-z0-9+/=]+)\.([a-z0-9]+)$/);
  if (!m) throw new Error('That does not look like a CORNER backup code.');
  if (checksum(m[1]) !== m[2]) throw new Error('The code is incomplete or was changed. Copy it again.');
  let data;
  try { data = JSON.parse(b64decode(m[1])); } catch { throw new Error('The backup could not be read.'); }
  const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const invalid = () => { throw new Error('Invalid backup data. Your progress has not been replaced.'); };
  if (data?.v !== 1 || !record(data.settings) || !record(data.progress)) invalid();
  const settings = { ...clone(DEFAULT_SETTINGS), ...data.settings };
  delete settings.cameraNotice;
  if (settings.trackMode === 'camera') {
    settings.trackMode = 'auto';
    settings.tvMirror = false;
    settings.reviewCamera = true;
  }
  const progress = { ...clone(DEFAULT_PROGRESS), ...data.progress };
  // Older codes can lack newer fields. Reject bad containers before they reach the views.
  for (const [key, value] of Object.entries(DEFAULT_PROGRESS)) {
    if (Array.isArray(value) && !Array.isArray(progress[key])) invalid();
    if (record(value) && !record(progress[key])) invalid();
  }
  if (typeof settings.limitedSpace !== 'boolean' || !record(settings.profile)) invalid();
  const reads = progress.lastReads;
  if (reads != null && (!record(reads) || ![reads.correct, reads.early, reads.total].every(Number.isSafeInteger) ||
      reads.correct < 0 || reads.early < 0 || reads.total < 1 || reads.correct + reads.early > reads.total)) invalid();
  if (!Object.values(progress.iq).every(item => record(item) && typeof item.correct === 'boolean' &&
      Number.isSafeInteger(item.attempts) && item.attempts > 0 && Number.isFinite(item.at))) invalid();
  if (!progress.log.every(item => record(item) && typeof item.date === 'string' &&
      typeof item.id === 'string' && (item.title == null || typeof item.title === 'string') &&
      [item.mins, item.rounds].every(n => n == null || (Number.isFinite(n) && n >= 0)))) invalid();
  if (!progress.favs.every(id => typeof id === 'string') ||
      !Object.values(progress.mastery).every(record) || !record(settings.schedule)) invalid();
  for (const key of ['club', 'run', 'rest', 'spar']) {
    if (key in settings.schedule && !Array.isArray(settings.schedule[key])) invalid();
  }
  settings.schedule = { ...clone(DEFAULT_SETTINGS.schedule), ...settings.schedule };
  // localStorage.setItem is atomic. Keep both the live session and any pending save on failure.
  if (!persist({ settings, progress })) throw new Error('Restore failed. Check available storage. Your progress has not been replaced.');
  clearTimeout(saveTimer);
  saveTimer = null;
  Object.assign(mem, { settings, progress });
  listeners.forEach(fn => fn(true));
  return true;
}

// For tests
export function _reset() { clearTimeout(saveTimer); saveTimer = null; mem.settings = clone(DEFAULT_SETTINGS); mem.progress = clone(DEFAULT_PROGRESS); }
