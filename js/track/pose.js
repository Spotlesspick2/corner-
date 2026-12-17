// CAMERA TRACKING · on-device pose tracking with MediaPipe Pose Landmarker (Apache-2.0, vendored in
// vendor/mediapipe and loaded only when camera tracking is switched on). The camera picture never
// leaves the phone: frames go straight from the camera into the model and are thrown away.
import { MoveAnalyser } from './moves.js';
import { lumaOf } from './framing.js';

// A frozen image cannot demonstrate a held gesture. Use the timestamp
// immediately before bitmap transfer (or main-thread inference).
const FRESH_MS = 400;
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
function startWorker(signal) {
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') return Promise.reject(new Error('no worker'));
  return new Promise((resolve, reject) => {
    let w;
    try { w = new Worker(new URL('./poseworker.js', import.meta.url), { type: 'module' }); } catch (e) { reject(e); return; }
    const cancel = () => fail(signal.reason);
    const cleanup = () => { clearTimeout(tm); signal.removeEventListener('abort', cancel); };
    const fail = (e) => { cleanup(); try { w.terminate(); } catch (x) { /* */ } reject(e instanceof Error ? e : new Error('pose worker failed')); };
    const tm = setTimeout(() => fail(new Error('pose worker timed out')), 60000);
    signal.addEventListener('abort', cancel, { once: true });
    w.onerror = (e) => { e.preventDefault && e.preventDefault(); fail(new Error(e.message || 'pose worker error')); };
    w.onmessage = (e) => {
      if (e.data.type === 'ready') { cleanup(); w.onerror = null; w.info = { file: e.data.file, gpu: e.data.gpu }; resolve(w); }
      else if (e.data.type === 'error') fail(new Error(e.data.message));
    };
    try { w.postMessage({ type: 'init' }); } catch (e) { fail(e); }
  });
}

// A permission prompt can outlive the session. Once permission is granted,
// do not leave a stalled camera open while waiting for the first frame.
function previewReady(video, signal) {
  return new Promise((resolve, reject) => {
    const finish = (error) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      video.onloadeddata = video.onerror = null;
      if (error) reject(error); else resolve();
    };
    const cancel = () => finish(signal.reason);
    const fail = () => finish(new Error('No camera picture. Check your camera and try again.'));
    const timer = setTimeout(fail, 15000);
    signal.addEventListener('abort', cancel, { once: true });
    video.onerror = fail;
    video.play().then(() => {
      if (signal.aborted) return;
      if (video.readyState >= 2) finish();
      else video.onloadeddata = () => finish();
    }, fail);
  });
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [0, 11], [0, 12], [23, 25], [25, 27], [24, 26], [26, 28]];

export class PoseTracker {
  constructor({ southpaw = false, capture = 'upper', onStatus = null, onFailure = null } = {}) {
    this.southpaw = southpaw;
    this.capture = capture;
    this.onStatus = onStatus || (() => {});
    this.onFailure = onFailure || (() => {});
    this.running = false;
    this.analyser = null;
    this.landmarks = null;
    this.timings = new Float32Array(120);
    this.samples = 0;
  }

  get last() {
    return this.landmarks && performance.now() - this.lastFrame < FRESH_MS ? this.landmarks : null;
  }

  // Milliseconds from submitting a frame to receiving a result. This excludes
  // exposure, camera buffering and display. Keep timings only, no frame history.
  acceptFrame(ts, lm) {
    const age = performance.now() - ts;
    if (!Number.isFinite(age) || age < 0) return false;
    this.timings[this.samples++ % this.timings.length] = age;
    this.lastFrame = ts;
    this.landmarks = age < FRESH_MS ? lm || null : null;
    return age < FRESH_MS;
  }

  timingStats() {
    const n = Math.min(this.samples, this.timings.length);
    if (n < 20) return null;
    const sorted = this.timings.slice(0, n).sort();
    const percentile = p => Math.round(sorted[Math.ceil(n * p) - 1]);
    return { n, median: percentile(0.5), p95: percentile(0.95) };
  }

  // Ask for the camera and load the model. Resolves once tracking is running; throws a plain-words error.
  async start(previewParent) {
    if (this.controller) throw new Error('Camera already in use.');
    const controller = this.controller = new AbortController();
    try {
      await this.openCamera(previewParent, controller.signal);
    } catch (error) {
      if (this.controller === controller) this.stop();
      throw error;
    }
  }

  async openCamera(previewParent, signal) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser cannot use the camera.');
    this.onStatus('Starting the camera…');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, max: 60 } } });
    } catch (e) {
      throw new Error(e && e.name === 'NotAllowedError' ? 'Camera permission was refused. Allow the camera for this site in your browser settings to use tracking.' : 'The camera could not be started.');
    }
    if (signal.aborted) {
      for (const track of stream.getTracks()) track.stop();
      throw signal.reason;
    }
    this.stream = stream;
    for (const track of stream.getTracks()) {
      const ended = () => this.fail(signal, 'Camera disconnected.');
      track.addEventListener('ended', ended, { once: true, signal });
      if (track.readyState === 'ended') {
        ended();
        throw signal.reason;
      }
    }
    const video = document.createElement('video');
    video.setAttribute('playsinline', ''); video.muted = true; video.autoplay = true;
    video.srcObject = this.stream;
    this.video = video;
    // Small mirrored preview with the tracked skeleton on top, so you can see you are in frame. The picture
    // is drawn on the canvas from the very frames the tracker reads, with the skeleton in the same mirror:
    // a <video> on show is turned and mirrored by the browser its own way (iPhone Safari mirrors a front
    // camera itself), and then the skeleton lands on the wrong side of you. The video stays in the page,
    // all but invisible, so the phone keeps it playing.
    this.box = document.createElement('div');
    this.box.className = 'cam-box';
    video.className = 'cam-video';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cam-skel';
    this.dot = document.createElement('div');
    this.dot.className = 'cam-dot';
    this.box.append(video, this.canvas, this.dot);
    if (previewParent) previewParent.append(this.box);
    await previewReady(video, signal);
    if (signal.aborted) throw signal.reason;
    this.onStatus('Loading the tracker (first time only, about 30 MB: store it in Settings › Use it offline)…');
    // off the main thread where the phone can (the drawing never waits for the tracker), else on it
    const worker = this.noWorker ? null : await startWorker(signal).catch(() => null);
    if (signal.aborted) {
      if (worker) worker.terminate();
      throw signal.reason;
    }
    this.worker = worker;
    if (worker) {
      worker.onmessage = e => { if (worker === this.worker) this.onWorker(e.data); };
      worker.onerror = e => { e.preventDefault(); this.fallback(worker); };
      worker.onmessageerror = () => this.fallback(worker);
      this.modelFile = worker.info.file;
      this.gpu = worker.info.gpu;
    } else {
      const model = await loadModel();
      if (signal.aborted) throw signal.reason;
      this.model = model;
    }
    const aspect = (video.videoWidth || 640) / (video.videoHeight || 480);
    this.box.style.aspectRatio = String(aspect); // phone held sideways (the TV set-up): a wide picture
    this.aspect = aspect;
    this.analyser = new MoveAnalyser({ southpaw: this.southpaw, aspect, mode: this.capture });
    this.running = true;
    this.lastVideoT = -1;
    this.transferErrors = this.detectErrors = 0;
    this.loop();
    this.onStatus('Stand in your guard where the camera sees you from head to hips.');
  }

  fail(signal, message) {
    if (signal.aborted) return;
    const notify = this.running;
    const error = new Error(message);
    this.stop(error);
    if (notify) this.onFailure(error); // startup errors go back through start()
  }

  async fallback(worker) {
    if (!worker || worker !== this.worker) return;
    worker.terminate();
    this.worker = null;
    this.inflight = false;
    this.landmarks = null;
    const { signal } = this.controller;
    this.onStatus('Restarting the tracker on this device…');
    try {
      const model = await loadModel();
      if (!signal.aborted) {
        this.model = model;
        this.modelFile = 'pose_landmarker_lite.task';
      }
    } catch {
      this.fail(signal, 'Tracking could not restart.');
    }
  }

  now() { return performance.now() / 1000; }

  // how the page's 3D picture is coping ({ avg, base } frame times in ms): the worker gives the picture
  // GPU time back when it slows down (a lighter model, or reading on the CPU)
  renderHealth(h) {
    if (!h || !h.base) return;
    this.lastHealth = h;
    if (this.worker) try { this.worker.postMessage({ type: 'load', ratio: h.avg / h.base, base: h.base }); } catch (e) { /* */ }
  }
  // what the tracker is doing, for Settings (so a problem on a phone can be read off a screenshot)
  stats() {
    const now = performance.now();
    const S = this.statT || (this.statT = { t: now, n: this.nRead || 0, rate: 0 });
    if (now - S.t > 1500) { S.rate = ((this.nRead || 0) - S.n) / ((now - S.t) / 1000); S.t = now; S.n = this.nRead || 0; }
    const v = this.video;
    return {
      model: /full/.test(this.modelFile || '') ? 'full' : 'lite', gpu: this.worker ? this.gpu !== false : 'page',
      ms: Math.round(this.ms || 0), rate: Math.round(S.rate), cam: v ? v.videoWidth + 'x' + v.videoHeight : '',
    };
  }

  // Keep fresh landmarks for the hands-up resume gesture. Paused frames
  // must never train the guard baseline or enter a later scoring window.
  pauseScoring(paused) {
    this.scoringFrom = paused ? Infinity : performance.now();
    if (paused) this.analyser?.resetMotion();
  }

  observe(ts, lm, wl) {
    // Worker results can arrive after Resume with an older capture time.
    if (ts < this.scoringFrom) {
      this.draw(this.landmarks);
      return;
    }
    if (!lm || !wl || this.analyser.push(ts / 1000, lm, wl) === false) {
      this.landmarks = null;
    } else this.analyser.arrived = performance.now() / 1000;
    this.draw(this.landmarks);
  }

  // a pose back from the worker, for the frame captured at d.ts
  onWorker(d) {
    if (!this.running) return;
    if (d.type === 'model') { this.modelFile = d.file; this.gpu = d.gpu; return; }
    if (d.type === 'blank' || d.type === 'error') return this.fallback(this.worker);
    if (d.type !== 'pose') return;
    this.inflight = false;
    this.nRead = (this.nRead || 0) + 1;
    this.ms = this.ms ? this.ms * 0.9 + d.ms * 0.1 : d.ms;
    if (typeof d.luma === 'number') this.luma = d.luma;
    // After suspension or a long inference, skip stale landmarks and request a fresh frame.
    if (!this.acceptFrame(d.ts, d.lm)) {
      this.pump();
      return;
    }
    if (d.w && d.h) this.sizeIs(d.w, d.h);
    this.observe(d.ts, d.lm, d.wl);
    this.pump(); // a newer frame may already be waiting
  }

  // Send the newest camera frame to the worker, only when the last one is back: no queue, so no lag builds up.
  async pump() {
    const v = this.video, worker = this.worker;
    if (!worker) return;
    if (this.inflight && performance.now() - this.sentAt > 5000) return this.fallback(worker);
    if (this.inflight || !this.running || v.readyState < 2 || v.currentTime === this.lastVideoT) return;
    this.lastVideoT = v.currentTime;
    this.inflight = true;
    const ts = this.sentAt = performance.now();
    let bitmap;
    try {
      bitmap = await createImageBitmap(v);
      if (this.worker !== worker) { bitmap.close(); return; }
      worker.postMessage({ type: 'frame', bitmap, ts }, [bitmap]);
      this.transferErrors = 0;
    } catch {
      bitmap?.close();
      if (this.worker !== worker) return;
      this.inflight = false;
      if (++this.transferErrors >= 3) this.fallback(worker);
    }
  }

  loop() {
    if (!this.running) return;
    const v = this.video;
    if (this.worker) this.pump();
    else if (this.model && v.readyState >= 2 && v.currentTime !== this.lastVideoT && this.mainTurn()) {
      this.lastVideoT = v.currentTime;
      const tMs = performance.now();
      try {
        this.sizeIs(v.videoWidth, v.videoHeight);
        const res = this.model.detectForVideo(v, tMs);
        this.nRead = (this.nRead || 0) + 1;
        this.detectErrors = 0;
        const lm = res.landmarks && res.landmarks[0];
        const wl = res.worldLandmarks && res.worldLandmarks[0];
        if (this.acceptFrame(tMs, lm)) {
          this.observe(tMs, lm, wl);
        }
      } catch {
        if (++this.detectErrors >= 5) return this.fail(this.controller.signal, 'Tracking stopped on this device.');
      }
      const ms = performance.now() - tMs;
      this.ms = this.ms ? this.ms * 0.9 + ms * 0.1 : ms;
      this.detEnd = performance.now();
    }
    // the picture in the preview keeps the camera's pace even when the tracker reads fewer frames
    if (performance.now() - (this.drawnAt || 0) > 30) this.draw(this.last);
    this.scheduleFrame(v);
  }

  scheduleFrame(v) {
    const next = () => { if (this.video === v) this.loop(); };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(next);
    else requestAnimationFrame(next);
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

  // the size of the frames the tracker reads (the only true one: a phone can report the camera's size
  // before it has turned the picture upright, or turn it later)
  sizeIs(w, h) {
    if (!(w > 0 && h > 0)) return;
    const a = w / h;
    if (this.aspect && Math.abs(a / this.aspect - 1) < 0.02) return;
    this.aspect = a;
    if (this.box) this.box.style.aspectRatio = String(a);
    if (this.analyser && this.analyser.setAspect(a)) this.onStatus('Stand in your guard where the camera sees you from head to hips.');
  }

  draw(lm) {
    const c = this.canvas;
    if (!c) return;
    this.drawnAt = performance.now();
    const w = c.clientWidth || 96, h = c.clientHeight || 128;
    if (c.width !== w * 2) { c.width = w * 2; c.height = h * 2; }
    const g = c.getContext('2d');
    const v = this.video;
    if (v && v.readyState >= 2 && !this.noPicture) {
      // the camera frame, mirrored like a mirror (the same flip as the skeleton below)
      try {
        g.setTransform(-1, 0, 0, 1, c.width, 0);
        g.globalAlpha = 0.6;
        g.drawImage(v, 0, 0, c.width, c.height);
        // a browser that draws camera frames as black: show the plain video underneath instead
        this.nDrawn = (this.nDrawn || 0) + 1;
        if (this.nDrawn === 20 || this.nDrawn === 60) {
          const px = g.getImageData(c.width / 2 - 8, c.height / 2 - 8, 16, 16).data;
          let sum = 0;
          for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
          if (sum === 0) this.blackN = (this.blackN || 0) + 1;
          if (this.blackN === 2) this.noPicture = true;
        }
      } catch (e) { this.noPicture = true; } // fall back to the plain video underneath
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      if (this.noPicture) { v.style.opacity = '0.55'; g.clearRect(0, 0, c.width, c.height); }
    } else g.clearRect(0, 0, c.width, c.height);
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

  stop(reason) {
    this.running = false;
    this.controller?.abort(reason);
    this.controller = null;
    if (this.worker) { this.worker.terminate(); this.worker = null; }
    if (this.video) { this.video.srcObject = null; this.video = null; }
    if (this.stream) for (const tr of this.stream.getTracks()) tr.stop();
    this.stream = null;
    if (this.box) this.box.remove();
    this.box = this.canvas = this.dot = null;
    this.analyser = this.landmarks = this.model = null;
    this.samples = 0;
    this.timings.fill(0);
    this.inflight = false;
    this.luma = this.lumaT = this.statT = this.ms = null;
    this.nRead = this.nDrawn = this.blackN = 0;
    this.noPicture = false;
  }
}
