import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/core/store.js';

function loadCameraProfile(t, cameraNotice) {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const settings = { trackMode: 'camera', tvMirror: true, cameraNotice, southpaw: true };
  const value = JSON.stringify({ v: 1, settings, progress: { favs: ['ph-roll-fire'] } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => value } });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
    else delete globalThis.localStorage;
    S._reset();
  });
  return S.load().settings;
}

test('profiles from before the camera notice keep their progress and use Automatic until opt-in', t => {
  const settings = loadCameraProfile(t);
  assert.equal(settings.trackMode, 'auto');
  assert.equal(settings.tvMirror, false);
  assert.equal(settings.reviewCamera, true);
  assert.equal(settings.southpaw, true);
  assert.ok(S.isFav('ph-roll-fire'));
});

test('camera and TV choices persist after reviewing the notice locally', t => {
  const settings = loadCameraProfile(t, 1);
  assert.equal(settings.trackMode, 'camera');
  assert.equal(settings.tvMirror, true);
  assert.ok(!settings.reviewCamera);
});
