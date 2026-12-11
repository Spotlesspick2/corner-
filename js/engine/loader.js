// Fast character loading. A sculpted boxer takes seconds of maths to build, so it is never built on the
// page's thread: the device cache is checked first, then a small pool of module workers builds whatever
// is missing in parallel. If workers are unavailable the build runs here, yielding between pieces.
import { isBuilt, seedBuilt, runBuild, buildKey, jobsFor } from './human.js';
import { getModel, sweep } from './modelStore.js';
import { loadBase } from './mhbase.js';

// mhbase.js carries the version of assets/mh/human.b64.txt, so a new base mesh also rebuilds everything
const SOURCES = ['./human.js', './sdf.js', './rig.js', './mhchar.js', './boots.js', './mhbase.js', '../../data/gloves.js'];
let versionP = null;
function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36) + str.length.toString(36);
}
// the cache version is a hash of the sculpting code itself, so any change to the models rebuilds them
export function engineVersion() {
  if (!versionP) {
    versionP = Promise.all(SOURCES.map((f) => fetch(new URL(f, import.meta.url)).then((r) => (r.ok ? r.text() : Promise.reject(new Error('fetch'))))))
      .then((t) => 'v' + fnv(t.join('\u0000')))
      .catch(() => null); // no version, no cache: always build fresh
    versionP.then((v) => { if (v) setTimeout(() => sweep(v), 4000); });
  }
  return versionP;
}

// ---------- worker pool ----------
let pool = null, broken = false, seq = 0;
const waiting = new Map();
const queue = [];
function makePool() {
  if (pool || broken) return pool;
  try {
    if (typeof Worker === 'undefined') throw new Error('no workers');
    const n = Math.max(1, Math.min(3, ((globalThis.navigator && navigator.hardwareConcurrency) || 2) - 1));
    pool = [];
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./buildWorker.js', import.meta.url), { type: 'module' });
      const slot = { w, job: null };
      w.onmessage = (e) => finish(slot, e.data);
      w.onerror = (e) => { e.preventDefault && e.preventDefault(); fail(slot, e.message || 'worker error'); };
      pool.push(slot);
    }
  } catch (e) { broken = true; pool = null; }
  return pool;
}
function pump() {
  if (!pool) return;
  for (const slot of pool) {
    if (slot.job || !queue.length) continue;
    slot.job = queue.shift();
    const { id, kind, args, key } = slot.job;
    slot.w.postMessage({ id, kind, args, key });
  }
}
function finish(slot, msg) {
  const job = slot.job;
  slot.job = null;
  if (job) {
    if (msg.error) job.reject(new Error(msg.error)); else job.resolve(msg.out);
  }
  pump();
}
function fail(slot, why) {
  // a worker that cannot even load (old browser): give up on workers, run everything on the page
  broken = true;
  const jobs = [slot.job, ...queue.splice(0)].filter(Boolean);
  if (pool) for (const s of pool) { if (s.job && s.job !== slot.job) jobs.push(s.job); try { s.w.terminate(); } catch (e) { /* */ } }
  pool = null;
  for (const j of jobs) j.reject(new Error(why));
}
function inWorker(kind, args, key) {
  return new Promise((resolve, reject) => {
    if (!makePool()) { reject(new Error('no workers')); return; }
    queue.push({ id: ++seq, kind, args, key, resolve, reject });
    pump();
  });
}
const nextFrame = () => new Promise((r) => (globalThis.requestAnimationFrame ? requestAnimationFrame(() => setTimeout(r, 0)) : setTimeout(r, 0)));

// ---------- public ----------
const inflight = new Map();
function ensure(kind, args, version) {
  if (isBuilt(kind, args)) return Promise.resolve();
  const bk = buildKey(kind, args);
  if (inflight.has(bk)) return inflight.get(bk);
  const key = version ? version + '|' + bk : null;
  const p = (async () => {
    let out = key ? await getModel(key) : undefined;
    if (out === undefined && !broken) {
      try { out = await inWorker(kind, args, key); } catch (e) { console.warn('background build failed, building on the page', e); out = undefined; }
    }
    if (isBuilt(kind, args)) return;
    if (out === undefined) {
      if (kind === 'human') await loadBase().catch((e) => console.warn('human base mesh failed to load', e));
      await nextFrame();
      runBuild(kind, args);
      return;
    }
    seedBuilt(kind, args, out);
  })().finally(() => inflight.delete(bk));
  inflight.set(bk, p);
  return p;
}

export function stylesReady(styles) {
  return styles.every((s) => jobsFor(s).every(([k, a]) => isBuilt(k, a)));
}

// Build (or load) everything these characters need. onProgress(0..1) is called as pieces arrive.
export async function prepareStyles(styles, onProgress) {
  const jobs = [];
  const seen = new Set();
  for (const s of styles) for (const j of jobsFor(s)) { const k = buildKey(...j); if (!seen.has(k)) { seen.add(k); jobs.push(j); } }
  const todo = jobs.filter(([k, a]) => !isBuilt(k, a));
  if (!todo.length) { if (onProgress) onProgress(1); return; }
  const version = await engineVersion();
  const weight = (k) => (k === 'human' ? 10 : 1);
  const total = todo.reduce((t, [k]) => t + weight(k), 0);
  let got = 0;
  if (onProgress) onProgress(0);
  // characters first so two bodies build side by side, then the small kit
  todo.sort((a, b) => weight(b[0]) - weight(a[0]));
  await Promise.all(todo.map(([k, a]) => ensure(k, a, version).then(() => { got += weight(k); if (onProgress) onProgress(got / total); })));
}
