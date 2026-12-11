// Module worker: sculpts characters, gloves and mitts off the main thread, stores them on the device
// and hands the typed arrays back without copying.
import { runBuild, dropBuilt } from './human.js';
import { putModel } from './modelStore.js';
import { loadBase } from './mhbase.js';

// the human base mesh, fetched once per worker; without it bodies fall back to the old sculpt
let baseOk = null;
const base = () => (baseOk ||= loadBase().then(() => true, (e) => { console.warn('human base mesh failed to load', e); return false; }));

function buffers(o, set) {
  if (!o || typeof o !== 'object') return set;
  if (ArrayBuffer.isView(o)) { set.add(o.buffer); return set; }
  for (const k in o) buffers(o[k], set);
  return set;
}

self.onmessage = async (e) => {
  const { id, kind, args, key } = e.data;
  try {
    const ok = kind === 'human' ? await base() : true;
    const out = runBuild(kind, args);
    if (key && ok) await putModel(key, out); // never cache a fallback body under the real one's key
    self.postMessage({ id, out }, [...buffers(out, new Set())]);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.stack) || err) });
  }
  dropBuilt(); // the arrays now belong to the page
};
