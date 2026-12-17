import test from 'node:test';
import assert from 'node:assert/strict';
import { PoseTracker } from '../js/track/pose.js';

function fixture(t) {
  const calls = { stopped: 0, removed: 0, terminated: 0 };
  const track = new EventTarget();
  track.stop = () => calls.stopped++;
  const stream = { getTracks: () => [track] };
  const mediaDevices = { getUserMedia: async () => stream };
  const video = { requestVideoFrameCallback() {}, setAttribute() {}, play: async () => {}, readyState: 2 };
  const document = { createElement: tag => tag === 'video' ? video : { style: {}, append() {}, remove: () => calls.removed++ } };
  const replace = (obj, key, value) => {
    const desc = Object.getOwnPropertyDescriptor(obj, key);
    Object.defineProperty(obj, key, { value, configurable: true });
    t.after(() => { if (desc) Object.defineProperty(obj, key, desc); else delete obj[key]; });
  };
  replace(globalThis, 'navigator', { mediaDevices });
  replace(globalThis, 'document', document);
  replace(globalThis, 'createImageBitmap', () => {});
  replace(globalThis, 'Worker', class {
    postMessage(d) {
      if (d.type === 'init' && video.loaded) queueMicrotask(() => this.onmessage({ data: { type: 'ready' } }));
    }
    terminate() { calls.terminated++; }
  });
  const failures = [], tracker = new PoseTracker({ onFailure: err => failures.push(err.message) });
  tracker.draw = () => {};
  video.currentTime = 0;
  return { tracker, mediaDevices, calls, video, stream, failures, track, replace };
}

test('denied permission leaves the camera off and gives a recovery message', async t => {
  const { tracker, mediaDevices } = fixture(t);
  mediaDevices.getUserMedia = async () => { throw new DOMException('', 'NotAllowedError'); };
  await assert.rejects(tracker.start(), /permission was refused/);
  assert.equal(tracker.running, false);
  assert.equal(tracker.stream, null);
});

test('permission granted after Back releases the late stream without opening a preview', async t => {
  const { tracker, mediaDevices, calls, stream } = fixture(t);
  let grant;
  mediaDevices.getUserMedia = () => new Promise(resolve => { grant = resolve; });
  const pending = tracker.start();
  tracker.stop();
  grant(stream);
  await assert.rejects(pending, { name: 'AbortError' });
  assert.deepEqual(calls, { stopped: 1, removed: 0, terminated: 0 });
});

test('failed preview stops capture even without caller cleanup', async t => {
  const { tracker, video, calls } = fixture(t);
  video.play = async () => { throw new Error('blocked'); };
  await assert.rejects(tracker.start(), /No camera picture/);
  assert.equal(video.srcObject, null);
  assert.equal(calls.stopped, 1);
  assert.equal(calls.removed, 1);
});

for (const stage of ['preview', 'worker']) {
  test('leaving during ' + stage + ' startup releases resources exactly once', async t => {
    const { tracker, video, calls } = fixture(t);
    if (stage === 'preview') video.play = () => new Promise(() => {});
    const pending = tracker.start();
    await new Promise(resolve => setImmediate(resolve));
    tracker.stop();
    tracker.stop();
    await assert.rejects(pending, { name: 'AbortError' });
    assert.deepEqual(calls, { stopped: 1, removed: 1, terminated: stage === 'worker' ? 1 : 0 });
    assert.equal(video.srcObject, null);
    assert.equal(tracker.running, false);
  });
}

test('disconnect during worker startup rejects once without reporting a second runtime failure', async t => {
  const { tracker, failures, track, calls } = fixture(t);
  const pending = tracker.start();
  await new Promise(resolve => setImmediate(resolve));
  track.dispatchEvent(new Event('ended'));
  await assert.rejects(pending, /disconnected/);
  assert.deepEqual(failures, []);
  assert.deepEqual(calls, { stopped: 1, removed: 1, terminated: 1 });
});

test('revoked capture stops inference, clears tracking and notifies once', async t => {
  const { tracker, track, failures, calls, video, replace } = fixture(t);
  video.loaded = true;
  let complete;
  replace(globalThis, 'createImageBitmap', () => new Promise(resolve => { complete = resolve; }));
  await tracker.start();
  const oldWorker = tracker.worker;
  track.dispatchEvent(new Event('ended'));
  track.dispatchEvent(new Event('ended'));
  assert.deepEqual(failures, ['Camera disconnected.']);
  assert.equal(tracker.running, false);
  assert.equal(tracker.analyser, null);
  assert.deepEqual(calls, { stopped: 1, removed: 1, terminated: 1 });
  let closed = false;
  const late = complete;
  await tracker.start();
  oldWorker.onmessage({ data: { type: 'pose', ts: performance.now(), ms: 1 } });
  late({ close: () => { closed = true; } });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(closed);
  assert.equal(tracker.nRead, 0);
  assert.ok(tracker.inflight);
  tracker.stop();
});

test('stale poses count towards processing diagnostics but never update the skeleton', async t => {
  const { tracker, video, replace } = fixture(t);
  replace(globalThis, 'createImageBitmap', async () => ({}));
  video.loaded = true;
  await tracker.start();
  tracker.onWorker({ type: 'pose', ts: performance.now() - 600, lm: [1], wl: [1] });
  assert.equal(tracker.last, null);
  assert.equal(tracker.nRead, 1);
  assert.equal(tracker.analyser.frames.length, 0);
  assert.equal(tracker.inflight, false);
  tracker.stop();
});

test('a broken bitmap transfer retries transient errors, then switches away from the worker', async t => {
  const { tracker, video, calls, replace } = fixture(t);
  replace(globalThis, 'createImageBitmap', async () => { throw Error('unsupported'); });
  video.loaded = true;
  await tracker.start();
  video.currentTime++;
  await tracker.pump();
  assert.equal(calls.terminated, 0);
  video.currentTime++;
  await tracker.pump();
  assert.equal(calls.terminated, 1);
  tracker.stop();
});

test('a stalled frame expires without another camera callback and timings are bounded', t => {
  const { tracker, replace } = fixture(t);
  let now = 1000;
  replace(globalThis, 'performance', { now: () => now });
  const hand = [{ x: 1 }];
  assert.equal(tracker.timingStats(), null);
  assert.ok(tracker.acceptFrame(950, hand));
  assert.equal(tracker.last, hand);
  now += 350;
  assert.equal(tracker.last, null);
  for (let ms = 1; ms <= 120; ms++) tracker.acceptFrame(now - ms, null);
  assert.deepEqual(tracker.timingStats(), { n: 120, median: 60, p95: 114 });
  for (let i = 0; i < 7; i++) assert.equal(tracker.acceptFrame(now - 450, hand), false);
  assert.equal(tracker.last, null);
  assert.equal(tracker.timingStats().p95, 450);
  tracker.stop();
  assert.equal(tracker.timingStats(), null);
});

test('a malformed worker result clears the preview and does not strand the next request', async t => {
  const { tracker, video, replace } = fixture(t);
  replace(globalThis, 'createImageBitmap', async () => ({}));
  video.loaded = true;
  await tracker.start();
  tracker.onWorker({ type: 'pose', ts: performance.now(), lm: [null], wl: [null] });
  assert.equal(tracker.last, null);
  assert.equal(tracker.inflight, false);
  assert.equal(tracker.analyser.frames.length, 0);
  tracker.stop();
});

test('pause keeps the resume gesture live and excludes delayed frames from scoring', t => {
  const { tracker } = fixture(t);
  const seen = [];
  let resets = 0;
  tracker.analyser = { push: ts => seen.push(ts), resetMotion: () => resets++ };
  tracker.pauseScoring(true);
  const paused = performance.now() - 1;
  const hands = [{ y: 0.25 }];
  tracker.acceptFrame(paused, hands);
  tracker.observe(paused, hands, hands);
  assert.equal(tracker.last, hands);
  assert.equal(resets, 1);
  tracker.pauseScoring(false);
  tracker.observe(paused, hands, hands);
  assert.deepEqual(seen, []);
  const resume = performance.now();
  tracker.observe(resume, hands, hands);
  assert.deepEqual(seen, [resume / 1000]);
});
