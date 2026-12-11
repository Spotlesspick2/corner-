// CAMERA TRACKING · on-device pose tracking with MediaPipe Pose Landmarker (Apache-2.0, vendored in
// vendor/mediapipe and loaded only when camera tracking is switched on). The camera picture never
// leaves the phone: frames go straight from the camera into the model and are thrown away.
import { MoveAnalyser } from './moves.js';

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
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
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
    this.onStatus('Loading the tracker (first time only: about 20 MB)…');
    this.model = await loadModel();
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

  loop() {
    if (!this.running) return;
    const v = this.video;
    if (v.readyState >= 2 && v.currentTime !== this.lastVideoT) {
      this.lastVideoT = v.currentTime;
      const tMs = performance.now();
      try {
        const res = this.model.detectForVideo(v, tMs);
        const lm = res.landmarks && res.landmarks[0];
        const wl = res.worldLandmarks && res.worldLandmarks[0];
        this.last = lm || null;
        if (lm && wl) this.analyser.push(tMs / 1000, lm, wl);
        this.draw(lm);
      } catch (e) { /* a dropped frame is fine */ }
    }
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => this.loop());
    else requestAnimationFrame(() => this.loop());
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
    if (this.stream) for (const tr of this.stream.getTracks()) tr.stop();
    this.stream = null;
    if (this.box) this.box.remove();
    this.box = null;
  }
}
