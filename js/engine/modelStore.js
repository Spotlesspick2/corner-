// On-device cache of built character meshes (IndexedDB). Used from the page and from the build workers.
// Every key starts with the engine version (a hash of the sculpting code), so a change to the models
// never shows an old cached body. Old versions are swept, and only the most recently used entries are kept.
const DB = 'corner-models', DATA = 'data', META = 'meta', KEEP = 10;
let dbP = null;

export function openDB() {
  if (dbP) return dbP;
  dbP = new Promise((res) => {
    try {
      if (!globalThis.indexedDB) { res(null); return; }
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => { const d = rq.result; d.createObjectStore(DATA); d.createObjectStore(META); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
      rq.onblocked = () => res(null);
    } catch (e) { res(null); }
  });
  return dbP;
}

const done = (rq) => new Promise((res) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => res(undefined); });

export async function getModel(key) {
  const d = await openDB();
  if (!d) return undefined;
  try {
    const tx = d.transaction([DATA, META], 'readwrite');
    const v = await done(tx.objectStore(DATA).get(key));
    if (v !== undefined) tx.objectStore(META).put(Date.now(), key);
    return v;
  } catch (e) { return undefined; }
}

export async function putModel(key, value) {
  const d = await openDB();
  if (!d) return false;
  try {
    const tx = d.transaction([DATA, META], 'readwrite');
    tx.objectStore(DATA).put(value, key);
    tx.objectStore(META).put(Date.now(), key);
    await new Promise((res) => { tx.oncomplete = res; tx.onerror = res; tx.onabort = res; });
    return true;
  } catch (e) { return false; } // quota full or private mode: the cache is only a speed-up
}

// remove entries from older engine versions and all but the KEEP most recently used
export async function sweep(version) {
  const d = await openDB();
  if (!d) return;
  try {
    const tx = d.transaction([DATA, META], 'readwrite');
    const meta = tx.objectStore(META);
    const keys = await done(meta.getAllKeys());
    const times = await done(meta.getAll());
    if (!keys) return;
    const cur = [];
    keys.forEach((k, i) => {
      if (!String(k).startsWith(version + '|')) { meta.delete(k); tx.objectStore(DATA).delete(k); } else cur.push([k, times[i] || 0]);
    });
    cur.sort((a, b) => b[1] - a[1]);
    for (const [k] of cur.slice(KEEP)) { meta.delete(k); tx.objectStore(DATA).delete(k); }
  } catch (e) { /* */ }
}
