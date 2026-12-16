// CAMERA TRACKING · the pose model runs here, off the main thread, so the 3D picture keeps its frame rate
// while the tracker works (on the main thread every camera frame stalled the drawing for 20-40 ms).
// The page sends the newest camera frame as an ImageBitmap whenever the last one is done (never a queue,
// so there is no backlog to lag behind), and gets the landmarks back with that frame's time.
// Frames are thrown away as soon as they are read: nothing is kept or sent anywhere.
const BASE = new URL('../../vendor/mediapipe/', import.meta.url).href;
// The model's wasm loader is a classic script. A module worker cannot importScripts it, and the bundle
// then asks self.import: run it at global scope, where it defines ModuleFactory.
self.import = async (url) => { const src = await (await fetch(url)).text(); (0, eval)(src); };

let vision = null;
async function make(file, delegate) {
  if (!vision) {
    const { FilesetResolver, PoseLandmarker } = await import(BASE + 'vision_bundle.mjs');
    vision = { PoseLandmarker, files: await FilesetResolver.forVisionTasks(BASE + 'wasm') };
  }
  return vision.PoseLandmarker.createFromOptions(vision.files, {
    baseOptions: { modelAssetPath: BASE + file, delegate },
    runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
}
async function load(file, cpuOk = true) {
  try { return { m: await make(file, 'GPU'), gpu: true, file }; } catch (e) {
    if (!cpuOk) throw e;
    return { m: await make(file, 'CPU'), gpu: false, file };
  }
}

let cur = null, lastTs = 0, times = [], upgrading = false, allowFull = true, checks = 0, blanks = 0;
// How the page's 3D picture is coping (sent every 2 s): the tracker and the picture share the phone's GPU,
// so the tracker only takes more of it while the picture keeps its full frame rate, and gives some back
// when the picture slows down.
const render = { good: 0, bad: 0 };
let gpuMed = null, triedCpu = false;
// Some browsers hand a worker an empty picture for a video frame. The first frames are checked: if every
// one is fully transparent the page goes back to running the tracker itself.
function blank(bmp) {
  try {
    const c = new OffscreenCanvas(8, 8), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, 8, 8);
    const px = g.getImageData(0, 0, 8, 8).data;
    for (let i = 3; i < px.length; i += 4) if (px[i] !== 0) return false;
    return true;
  } catch (e) { return false; }
}
// How bright the picture is (0-1), read from a 16 x 12 copy of the frame every half second, here in the
// worker so the page never has to read the camera picture back (that stalls the drawing on a phone).
let lumaC = null, lumaT = -1e9;
function luma(bmp, ts) {
  if (ts - lumaT < 500 || typeof OffscreenCanvas === 'undefined') return undefined;
  lumaT = ts;
  try {
    if (!lumaC) lumaC = new OffscreenCanvas(16, 12);
    const g = lumaC.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, 16, 12);
    const d = g.getImageData(0, 0, 16, 12).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return s / (d.length / 4) / 255;
  } catch (e) { return undefined; }
}
// The full model finds fast, blurred fists and crossed arms better than the lite one but costs about
// twice the time. Once the lite one has shown how fast this phone is, a fast phone moves up to it.
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
async function swap(file, delegate) {
  upgrading = true;
  try {
    const next = delegate === 'CPU' ? { m: await make(file, 'CPU'), gpu: false, file } : await load(file, false);
    const old = cur; cur = next; lastTs = 0; times = [];
    try { old.m.close(); } catch (e) { /* */ }
    self.postMessage({ type: 'model', file: cur.file, gpu: cur.gpu });
    upgrading = false;
    return true;
  } catch (e) { upgrading = false; return false; }
}
async function maybeUpgrade() {
  if (upgrading || !cur || times.length < 60) return;
  const med = median(times.slice(20));
  const lite = cur.file === 'pose_landmarker_lite.task';
  if (lite && cur.gpu) gpuMed = med;
  // the full model on a fast phone, only while the 3D picture keeps its frame rate
  if (allowFull && lite && cur.gpu && times.length >= 90) {
    if (med > 12) allowFull = false;
    else if (render.good >= 2) { if (!(await swap('pose_landmarker_full.task', 'GPU'))) allowFull = false; return; }
  }
  // the picture is struggling: the full model goes back to the lite one for good
  if (!lite && render.bad >= 2) { allowFull = false; render.bad = 0; await swap('pose_landmarker_lite.task', 'GPU'); return; }
  // still struggling on the lite one: try reading on the CPU, leaving the GPU to the picture (once)
  if (lite && cur.gpu && render.bad >= 3 && !triedCpu) { triedCpu = true; allowFull = false; render.bad = 0; await swap('pose_landmarker_lite.task', 'CPU'); return; }
  // on the CPU: too slow to keep up with the camera, or no help to the picture while much slower: back to the GPU
  if (lite && !cur.gpu && triedCpu && gpuMed !== null && (med > 28 || (render.bad >= 3 && med > gpuMed * 1.5))) { gpuMed = null; await swap('pose_landmarker_lite.task', 'GPU'); }
}

self.onmessage = async (e) => {
  const d = e.data;
  if (d.type === 'init') {
    allowFull = d.full !== false;
    try {
      cur = await load('pose_landmarker_lite.task');
      self.postMessage({ type: 'ready', gpu: cur.gpu, file: cur.file });
    } catch (err) {
      self.postMessage({ type: 'error', message: String((err && err.message) || err) });
    }
    return;
  }
  if (d.type === 'frame') {
    const bmp = d.bitmap;
    if (!cur) { bmp.close(); self.postMessage({ type: 'pose', ts: d.ts, lm: null, wl: null, ms: 0 }); return; }
    // VIDEO mode needs rising timestamps (ms)
    if (checks < 3) {
      checks++;
      if (blank(bmp)) blanks++;
      if (checks === 3 && blanks === 3) { bmp.close(); self.postMessage({ type: 'blank' }); return; }
    }
    const ts = Math.max(Math.round(d.ts), lastTs + 1);
    lastTs = ts;
    const t0 = performance.now();
    let lm = null, wl = null;
    try {
      const r = cur.m.detectForVideo(bmp, ts);
      lm = (r.landmarks && r.landmarks[0]) || null;
      wl = (r.worldLandmarks && r.worldLandmarks[0]) || null;
    } catch (err) { /* a dropped frame is fine */ }
    const ms = performance.now() - t0;
    const lu = luma(bmp, d.ts);
    const bw = bmp.width, bh = bmp.height;
    bmp.close();
    times.push(ms);
    if (times.length > 200) times.shift();
    self.postMessage({ type: 'pose', ts: d.ts, lm, wl, ms, luma: lu, w: bw, h: bh });
    maybeUpgrade();
  }
  if (d.type === 'load') {
    const r = d.ratio;
    if (r > 1.3) { render.bad++; render.good = 0; } else if (r < 1.12) { render.good++; render.bad = 0; } else { render.good = 0; }
  }
  if (d.type === 'close') { try { cur && cur.m.close(); } catch (err) { /* */ } cur = null; self.close(); }
};
