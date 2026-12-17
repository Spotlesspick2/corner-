import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRAPHICS, graphicsMode, qualitySteps } from '../js/core/graphics.js';

test('automatic graphics respects constrained hardware and never picks Ultra', () => {
  assert.equal(graphicsMode('auto', { deviceMemory: 2, hardwareConcurrency: 8 }), 'low');
  assert.equal(graphicsMode('auto', { hardwareConcurrency: 2 }), 'low');
  assert.equal(graphicsMode('auto', { hardwareConcurrency: 4 }), 'medium');
  assert.equal(graphicsMode('auto', { maxTouchPoints: 5 }), 'medium');
  assert.equal(graphicsMode('auto', { hardwareConcurrency: 8, deviceMemory: 8 }), 'high');
  assert.equal(graphicsMode('__proto__', { deviceMemory: 4 }), 'medium');
  assert.equal(graphicsMode(['low'], { deviceMemory: 8 }), 'high');
  for (const mode of Object.keys(GRAPHICS)) assert.equal(graphicsMode(mode, { hardwareConcurrency: 2 }), mode);
});

test('each graphics option caps the adaptive steps including fractional screen densities', () => {
  for (const [key, mode] of Object.entries(GRAPHICS)) {
    for (const ratio of [0.6, 0.75, 1, 1.25, 1.5, 1.6, 1.75, 2, 3]) {
      const steps = qualitySteps(key, ratio);
      assert.equal(steps[0].dpr, Math.min(ratio, mode.dpr));
      assert.equal(steps[0].lite, mode.lite);
      assert.equal(steps.at(-1).dpr, Math.min(ratio, 0.75));
      for (let i = 1; i < steps.length; i++) {
        const prev = steps[i - 1], next = steps[i];
        assert.ok(next.dpr <= prev.dpr && next.sh >= prev.sh && (!prev.lite || next.lite));
        assert.notDeepEqual(next, prev);
      }
    }
  }
});
