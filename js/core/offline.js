// OFFLINE PACK: the app itself is stored on the phone when it installs, but the coach voices (a clip per
// line) and the camera tracker download a piece at a time, the first time they are used. This fetches
// them all now, into the same cache the service worker serves them from, so a gym with no signal still
// has every coach line and camera tracking.
import { VERSION } from './version.js';
const STATIC = 'corner-static-1'; // the service worker's cache for files that never change at their URL (sw.js)
const ROOT = new URL('../../', import.meta.url);
const VOICE = new URL('assets/voice/', ROOT);

export const supported = () => typeof caches !== 'undefined' && typeof fetch === 'function';

let listP = null;
export function packList() {
  if (!listP) listP = fetch(new URL('assets/offline.json', ROOT))
    .then(r => r.ok ? r.json() : null).catch(() => null)
    .then(list => { if (!list) listP = null; return list; });
  return listP;
}

const voiceUrls = async (id) => {
  const r = await fetch(new URL(id + '/index.json', VOICE));
  if (!r.ok) throw new Error('voice list');
  return Object.keys(await r.json()).map((h) => new URL(`${id}/${h}.mp3`, VOICE).href);
};
const trackerUrls = (list) => list.tracker.files.map((f) => new URL(f, ROOT).href);

// Ask the controlling worker. A missing or older worker cannot confirm that
// the version running in this tab is ready for an offline restart.
export function inspectShell(repair = false) {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return Promise.resolve(null);
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = result => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(result?.version === VERSION ? result : null);
    };
    const timer = setTimeout(() => finish(null), repair ? 30000 : 3000);
    channel.port1.onmessage = e => finish(e.data);
    try { worker.postMessage({ type: 'inspect-shell', version: VERSION, repair }, [channel.port2]); }
    catch { finish(null); }
  });
}

// what is already stored: { voices: { eli: 0..1 }, tracker: 0..1 }
export async function status() {
  const list = await packList();
  if (!list || !supported()) return null;
  const cache = await caches.open(STATIC);
  const have = new Set((await cache.keys()).map((r) => r.url));
  const voices = {};
  const stored = [...have];
  for (const id of Object.keys(list.voices)) {
    const pre = new URL(id + '/', VOICE).href;
    // Old takes may still be stored. Only current index entries count towards readiness.
    voices[id] = 0;
    if (!stored.some(url => url.startsWith(pre))) continue;
    const expected = await voiceUrls(id);
    voices[id] = expected.filter(url => have.has(url)).length / Math.max(1, expected.length);
  }
  const tu = trackerUrls(list);
  const check = await inspectShell();
  return { shell: check?.missing === 0, missing: check?.missing, voices, tracker: tu.filter((u) => have.has(u)).length / tu.length };
}

// Ask the phone to keep the files even when space runs low (home-screen apps are usually granted it).
export async function keep() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) { /* not offered */ }
  return false;
}
export async function used() {
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); return { mb: Math.round((e.usage || 0) / 1e6), freeMb: Math.round(((e.quota || 0) - (e.usage || 0)) / 1e6) }; } } catch (e) { /* not offered */ }
  return null;
}

// Download what is missing. onProgress({ done, total, failed }); stop with the AbortSignal.
export async function download({ coaches = [], tracker = false }, onProgress = () => {}, signal = null) {
  const list = await packList();
  if (!list || !supported()) throw new Error('This browser cannot store files for offline use.');
  await keep();
  const cache = await caches.open(STATIC);
  const have = new Set((await cache.keys()).map((r) => r.url));
  let urls = [];
  for (const id of coaches) if (list.voices[id]) urls.push(...await voiceUrls(id));
  if (tracker) urls.push(...trackerUrls(list));
  urls = urls.filter((u) => !have.has(u));
  const total = urls.length;
  let done = 0, failed = 0, i = 0;
  onProgress({ done, total, failed });
  const worker = async () => {
    while (i < urls.length) {
      if (signal && signal.aborted) return;
      const u = urls[i++];
      try {
        const res = await fetch(u, { cache: 'no-cache', headers: { 'X-Corner-Pack': '1' }, signal });
        if (!res.ok) throw new Error(res.status);
        await cache.put(u, res);
      } catch (e) {
        if (signal && signal.aborted) return;
        failed++;
      }
      done++;
      if (done % 20 === 0 || done === total) onProgress({ done, total, failed });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  onProgress({ done, total, failed, stopped: !!(signal && signal.aborted) });
  return { done, total, failed };
}

// Free the space again (the clips come back a piece at a time as they are used).
export async function remove({ coaches = [], tracker = false }) {
  const list = await packList();
  if (!list || !supported()) return 0;
  const cache = await caches.open(STATIC);
  const pres = coaches.map((id) => new URL(id + '/', VOICE).href);
  const tu = new Set(tracker ? trackerUrls(list) : []);
  let n = 0;
  for (const r of await cache.keys()) if (pres.some((p) => r.url.startsWith(p)) || tu.has(r.url)) { await cache.delete(r); n++; }
  return n;
}
