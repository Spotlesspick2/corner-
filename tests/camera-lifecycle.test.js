import test from 'node:test';
import assert from 'node:assert/strict';
import { PoseTracker } from '../js/track/pose.js';

function fixture(t) {
  const calls = { stopped: 0, removed: 0, terminated: 0 };
  const stream = { getTracks: () => [{ stop: () => calls.stopped++ }] };
  const mediaDevices = { getUserMedia: async () => stream };
  const video = { setAttribute() {}, play: async () => {}, readyState: 2 };
  const document = { createElement: tag => tag === 'video' ? video : { append() {}, remove: () => calls.removed++ } };
  const replace = (obj, key, value) => {
    const desc = Object.getOwnPropertyDescriptor(obj, key);
    Object.defineProperty(obj, key, { value, configurable: true });
    t.after(() => { if (desc) Object.defineProperty(obj, key, desc); else delete obj[key]; });
  };
  replace(globalThis, 'navigator', { mediaDevices });
  replace(globalThis, 'document', document);
  replace(globalThis, 'createImageBitmap', () => {});
  replace(globalThis, 'Worker', class {
    postMessage() {}
    terminate() { calls.terminated++; }
  });
  return { tracker: new PoseTracker(), mediaDevices, calls, video, stream };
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
