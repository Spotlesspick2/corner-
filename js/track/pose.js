// CAMERA TRACKING · on-device pose tracking with MediaPipe Pose Landmarker (Apache-2.0, vendored in
// vendor/mediapipe and loaded only when camera tracking is switched on). The camera picture never
// leaves the phone: frames go straight from the camera into the model and are thrown away.
import { MoveAnalyser } from './moves.js';
import { lumaOf } from './framing.js';

const BASE = new URL('../../vendor/mediapipe/', import.meta.url).href;
let modelPromise = null;

async function loadModel() {
  if (modelPromise) return modelPromise;
  modelPromise = (async () => {
    const { FilesetResolver, PoseLandmarker } = await import(BASE + 'vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(BASE + 'wasm');
    const make = (delegate) => PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: BASE + 'pose_landmarker_lite.task', delegate },
      runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { return await make('GPU'); } catch (e) { return make('CPU'); }
  })();
  modelPromise.catch(() => { modelPromise = null; });
  return modelPromise;
}

// The pose worker: resolves once its model is loaded, or rejects (no module workers, no ImageBitmap from
// video, or the model would not start there), and then the tracker runs on the main thread as before.
function startWorker() {
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') return Promise.reject(new Error('no worker'));
  return new Promise((resolve, reject) => {
    let w;
    try { w = new Worker(new URL('./poseworker.js', import.meta.url), { type: 'module' }); } catch (e) { reject(e); return; }
    const fail = (e) => { clearTimeout(tm); try { w.terminate(); } catch (x) { /* */ } reject(e instanceof Error ? e : new Error('pose worker failed')); };
    const tm = setTimeout(() => fail(new Error('pose worker timed out')), 60000);
    w.onerror = (e) => { e.preventDefault && e.preventDefault(); fail(new Error(e.message || 'pose worker error')); };
    w.onmessage = (e) => {
      if (e.data.type === 'ready') { clearTimeout(tm); w.onerror = null; resolve(w); }
      else if (e.data.type === 'error') fail(new Error(e.data.message));
    };
    w.postMessage({ type: 'init' });
  });
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [0, 11], [0, 12], [23, 25], [25, 27], [24, 26], [26, 28]];

export class PoseTracker {
  constructor({ southpaw = false, capture = 'upper', onStatus = null } = {}) {
    this.southpaw = southpaw;
    this.capture = capture;
    this.onStatus = onStatus || (() => {});
    this.running = false;
    this.analyser = null;
    this.last = null;
  }

  // Ask for the camera and load the model. Resolves once tracking is running; throws a plain-words error.
  async start(previewParent) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser cannot use the camera.');
    this.onStatus('Starting the camera…');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, max: 60 } } });
    } catch (e) {
      throw new Error(e && e.name === 'NotAllowedError' ? 'Camera permission was refused. Allow the camera for this site in your browser settings to use tracking.' : 'The camera could not be started.');
    }
    const video = document.createElement('video');
    video.setAttribute('playsinline', ''); video.muted = true; video.autoplay = true;
    video.srcObject = this.stream;
    await video.play().catch(() => {});
    this.video = video;
    // small mirrored preview with the tracked skeleton on top, so you can see you are in frame
    this.box = document.createElement('div');
    this.box.className = 'cam-box';
    video.className = 'cam-video';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cam-skel';
    this.dot = document.createElement('div');
    this.dot.className = 'cam-dot';
    this.box.append(video, this.canvas, this.dot);
    if (previewParent) previewParent.append(this.box);
    this.onStatus('Loading the tracker (first time only, about 30 MB: store it in Settings › Use it offline)…');
    // off the main thread where the phone can (the drawing never waits for the tracker), else on it
    this.worker = this.noWorker ? null : await startWorker().catch(() => null);
    if (this.worker) this.worker.onmessage = (e) => this.onWorker(e.data);
    else this.model = await loadModel();
    await new Promise((r) => { if (video.readyState >= 2) r(); else video.onloadeddata = () => r(); });
    const aspect = (video.videoWidth || 640) / (video.videoHeight || 480);
    this.box.style.aspectRatio = String(aspect); // phone held sideways (the TV set-up): a wide picture
    this.analyser = new MoveAnalyser({ southpaw: this.southpaw, aspect, mode: this.capture });
    this.running = true;
    this.lastVideoT = -1;
    this.loop();
    this.onStatus('Stand in your guard where the camera sees you from head to hips.');
  }

  now() { return performance.now() / 1000; }

  // a pose back from the worker, for the frame captured at d.ts
  onWorker(d) {
    if (d.type === 'model') { this.modelFile = d.file; return; }
    if (d.type === 'blank') {
      // this browser can't pass camera frames to a worker: run the tracker here instead
      try { this.worker.terminate(); } catch (e) { /* */ }
      this.worker = null; this.inflight = false;
      loadModel().then((m) => { this.model = m; }).catch(() => this.onStatus('The tracker could not start on this phone.'));
      return;
    }
    if (d.type !== 'pose') return;
    this.inflight = false;
    if (!this.running) return;
    this.ms = this.ms ? this.ms * 0.9 + d.ms * 0.1 : d.ms;
    if (typeof d.luma === 'number') this.luma = d.luma;
    this.last = d.lm || null;
    if (d.lm && d.wl) { this.analyser.push(d.ts / 1000, d.lm, d.wl); this.analyser.arrived = performance.now() / 1000; }
    this.draw(d.lm);
    this.pump(); // a newer frame may already be waiting
  }

  // Send the newest camera frame to the worker, only when the last one is back: no queue, so no lag builds up.
  pump() {
    const v = this.video;
    if (this.inflight && performance.now() - this.sentAt > 1500) this.inflight = false; // a lost reply
    if (this.inflight || !this.running || v.readyState < 2 || v.currentTime === this.lastVideoT) return;
    this.lastVideoT = v.currentTime;
    this.inflight = true;
    const ts = this.sentAt = performance.now();
    createImageBitmap(v).then((bitmap) => {
      if (!this.running || !this.worker) { bitmap.close(); this.inflight = false; return; }
      this.worker.postMessage({ type: 'frame', bitmap, ts }, [bitmap]);
    }).catch(() => { this.inflight = false; });
  }

  loop() {
    if (!this.running) return;
    const v = this.video;
    if (this.worker) this.pump();
    else if (this.model && v.readyState >= 2 && v.currentTime !== this.lastVideoT && this.mainTurn()) {
      this.lastVideoT = v.currentTime;
      const tMs = performance.now();
      try {
        const res = this.model.detectForVideo(v, tMs);
        const lm = res.landmarks && res.landmarks[0];
        const wl = res.worldLandmarks && res.worldLandmarks[0];
        this.last = lm || null;
        if (lm && wl) { this.analyser.push(tMs / 1000, lm, wl); this.analyser.arrived = performance.now() / 1000; }
        this.draw(lm);
      } catch (e) { /* a dropped frame is fine */ }
      const ms = performance.now() - tMs;
      this.ms = this.ms ? this.ms * 0.9 + ms * 0.1 : ms;
      this.detEnd = performance.now();
    }
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => this.loop());
    else requestAnimationFrame(() => this.loop());
  }

  // How bright the camera picture is (0-1, or null): the worker reads it from the frames it already has;
  // without one it is read here, at most once a second (reading the picture back costs the page a moment).
  brightness() {
    if (this.worker && typeof this.luma === 'number') return this.luma;
    const now = performance.now();
    if (!this.lumaT || now - this.lumaT > 1000) { this.lumaT = now; this.luma = lumaOf(this.video); }
    return this.luma ?? null;
  }

  // Tracking on the page itself (no worker on this phone): each reading stalls the page for its whole time,
  // so a slow reading only runs when the screen has had at least as long again to draw since the last one.
  // The picture then keeps an even pace (the tracked body is played back smoothly between readings anyway)
  // instead of stuttering every frame.
  mainTurn() {
    const ms = this.ms || 0;
    if (ms < 9) return true;
    return performance.now() - (this.detEnd || 0) >= Math.min(60, ms * 1.1);
  }

  draw(lm) {
    const c = this.canvas;
    if (!c) return;
    const w = c.clientWidth || 96, h = c.clientHeight || 128;
    if (c.width !== w * 2) { c.width = w * 2; c.height = h * 2; }
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    const ok = !!lm && this.analyser && this.analyser.ready;
    this.dot.style.background = !lm ? '#ff4d4f' : ok ? '#3ccf7a' : '#ffb02e';
    if (!lm) return;
    g.strokeStyle = ok ? 'rgba(60,207,122,0.9)' : 'rgba(255,176,46,0.9)';
    g.lineWidth = 4;
    const X = (p) => (1 - p.x) * c.width, Y = (p) => p.y * c.height; // mirrored, like a mirror
    for (const [a, b] of BONES) {
      if ((lm[a].visibility ?? 1) < 0.4 || (lm[b].visibility ?? 1) < 0.4) continue;
      g.beginPath(); g.moveTo(X(lm[a]), Y(lm[a])); g.lineTo(X(lm[b]), Y(lm[b])); g.stroke();
    }
  }

  stop() {
    this.running = false;
    if (this.worker) { try { this.worker.postMessage({ type: 'close' }); } catch (e) { /* */ } this.worker = null; }
    if (this.stream) for (const tr of this.stream.getTracks()) tr.stop();
    this.stream = null;
    if (this.box) this.box.remove();
    this.box = null;
  }
}
