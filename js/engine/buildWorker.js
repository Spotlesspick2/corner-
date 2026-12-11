// Module worker: sculpts characters, gloves and mitts off the main thread, stores them on the device
// and hands the typed arrays back without copying.
import { runBuild, dropBuilt } from './human.js';
import { putModel } from './modelStore.js';

function buffers(o, set) {
  if (!o || typeof o !== 'object') return set;
  if (ArrayBuffer.isView(o)) { set.add(o.buffer); return set; }
  for (const k in o) buffers(o[k], set);
  return set;
}

self.onmessage = async (e) => {
  const { id, kind, args, key } = e.data;
  try {
    const out = runBuild(kind, args);
    if (key) await putModel(key, out);
    self.postMessage({ id, out }, [...buffers(out, new Set())]);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.stack) || err) });
  }
  dropBuilt(); // the arrays now belong to the page
};
