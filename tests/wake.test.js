import test from 'node:test';
import assert from 'node:assert/strict';

test('screen wake requests are shared and cannot outlive a session', async t => {
  let resolve, reject, requests = 0, releases = 0, playing = false, visible;
  const sentinel = () => ({ async release() { releases++; } });
  const video = { style: {}, setAttribute() {}, async play() { playing = true; }, pause() { playing = false; } };
  const doc = {
    hidden: false, visibilityState: 'visible', body: { append() {} }, createElement: () => video,
    addEventListener(name, fn) { if (name === 'visibilitychange') visible = fn; },
  };
  const api = { request() {
    requests++;
    return new Promise((ok, fail) => { resolve = ok; reject = fail; });
  } };
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: api });
  globalThis.document = doc;
  t.after(() => { delete globalThis.document; delete navigator.wakeLock; });
  const { holdAwake, awakeHolders } = await import('../js/core/wake.js');
  const a = holdAwake(), b = holdAwake();
  assert.equal(requests, 1);
  await a.release();
  await a.release();
  assert.equal(awakeHolders(), 1);
  await b.release();
  reject(new Error('late refusal'));
  await Promise.resolve();
  assert.equal(playing, false);

  const c = holdAwake();
  await c.release();
  resolve(sentinel());
  await Promise.resolve();
  assert.equal(releases, 1);

  const d = holdAwake();
  reject(new Error('refused'));
  await Promise.resolve();
  assert.equal(playing, true);
  visible();
  resolve(sentinel());
  await Promise.resolve();
  assert.equal(playing, false);
  await d.release();
  assert.equal(releases, 2);

  const e = holdAwake();
  doc.hidden = true;
  reject(new Error('hidden'));
  await Promise.resolve();
  assert.equal(playing, false);
  doc.hidden = false;
  visible();
  resolve(sentinel());
  await e.release();
  assert.equal(releases, 3);
  assert.equal(awakeHolders(), 0);
});
