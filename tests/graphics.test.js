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

import { renderBudget, DrawClock } from '../js/core/graphics.js';
import { gymLife } from '../js/engine/gym-life.js';
import { Post } from '../js/engine/post.js';
import * as THREE from '../vendor/three.min.js';

test('graphics controls cap hardware work and preserve saved preferences', () => {
  const s = { graphics: 'ultra', gymActivity: 2, shadowDetail: 1, renderScale: 95, frameTarget: 60 };
  assert.equal(renderBudget(s).shadow, 512);
  assert.equal(renderBudget(s, {}, true).activity, 0);
  assert.equal(renderBudget({ ...s, graphics: 'medium' }).activity, 1);
  assert.equal(renderBudget({ ...s, graphics: 'low' }).shadow, 0);
  assert.equal(renderBudget({ renderScale: -10 }).scale, 0.55);
  assert.equal(renderBudget({}).activity, 0);
  assert.deepEqual(renderBudget({ ...s, batterySaver: true }), {
    mode: 'low', scale: 0.85, fps: 30, shadow: 0, activity: 0, reduced: false, texture: 512,
  });
  assert.equal(renderBudget(s).scale, 0.95);
});

test('draw cap compensates for display cadence without a backlog after stalls', () => {
  for (const hz of [60, 90, 120]) for (const fps of [30, 60]) {
    const clock = new DrawClock(fps);
    let count = 0;
    for (let i = 0; i < hz * 10; i++) if (clock.due(i * 1000 / hz)) count++;
    assert.equal(count, fps * 10);
    assert.ok(clock.due(30000));
    assert.ok(!clock.due(30001));
  }
});

test('colour grading skips unused targets and can switch effects at the same size', () => {
  let draws = 0;
  const post = new Post({ getContext: () => null, getDrawingBufferSize: size => size.set(320, 160),
    setRenderTarget() {}, render() { draws++; } });
  const render = () => { draws = 0; post.render({}, { near: 1, far: 100 }); return draws; };
  assert.equal(render(), 2);
  assert.equal(post.lv.length, 0);
  assert.equal(post.dof, null);
  post.set({ bloom: 1, dof: 1 });
  assert.equal(render(), 17);
  assert.ok(post.rtScene.depthTexture);
  post.lite = true;
  assert.equal(render(), 8);
  assert.equal(post.dof, null);
  post.set({});
  assert.equal(render(), 2);
  assert.equal(post.mComp.uniforms.tB1.value, null);
  post.dispose();
});

test('gym activity batches both partners and stops when frame budget drops', () => {
  const group = new THREE.Group();
  const bags = [-1, 1].map(dir => ({ x: dir * 200, z: -620, dir, offset: 0, pivot: new THREE.Group() }));
  const tick = gymLife(group, bags, 0);
  const mesh = group.children[0];
  tick(0, false);
  assert.equal(mesh.visible, false);
  tick(0.8, true);
  assert.equal(mesh.count, 40);
  assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  assert.ok(bags[0].pivot.rotation.z < 0);
  const version = mesh.instanceMatrix.version;
  tick(0.81, true);
  assert.equal(mesh.instanceMatrix.version, version);
  tick(0.82, false);
  assert.equal(mesh.visible, false);
  assert.equal(bags[0].pivot.rotation.z, 0);
});

import { Stage3D } from '../js/engine/render3d.js';

test('only full untracked Ultra has multisampling, even when density is unchanged', () => {
  for (const mode of Object.keys(GRAPHICS)) {
    for (const ratio of [0.75, 1, 1.5, 2]) {
      for (const tracking of [true, false]) {
        const steps = qualitySteps(mode, ratio, tracking);
        assert.equal(steps[0].samples, mode === 'ultra' && !tracking ? 4 : 0);
        assert.ok(steps.slice(1).every(s => s.samples === 0));
      }
    }
  }
});

test('Ultra sheds edge smoothing under sustained pressure, then recovers after healthy windows', () => {
  const stage = Object.create(Stage3D.prototype);
  stage.ft = { last: 0, acc: 0, n: 0, good: 0, need: 3, base: 1e9, lastUp: -1e9 };
  stage.ladder = qualitySteps('ultra', 1);
  stage.post = {};
  stage.budget = { fps: 60 };
  stage.setDpr = d => { stage.dpr = d; };
  stage.setQuality(0);
  let t = 100;
  stage._pace(t);
  const step = (count, dt) => { for (let i = 0; i < count; i++) stage._pace(t += dt); };
  step(5, 45);
  step(1, 3000); // suspended, reset the consecutive draw count
  step(5, 45);
  assert.equal(stage.post.samples, 4);
  step(1, 45);
  assert.equal(stage.post.samples, 0);
  const q = stage.q;
  assert.ok(q > 0);
  step(89, 16);
  assert.equal(stage.q, q);
  step(1, 16);
  assert.equal(stage.q, q - 1);
  step((q - 1) * 90, 16);
  assert.equal(stage.post.samples, 4);
  stage.budget.fps = 30;
  step(6, 45);
  assert.equal(stage.post.samples, 4);
});

test('a sample count change disposes the old target even at a fixed resolution', () => {
  const previous = globalThis.WebGL2RenderingContext;
  class MockGL {}
  globalThis.WebGL2RenderingContext = MockGL;
  const gl = new MockGL();
  const post = new Post({ getContext: () => gl });
  try {
    post.samples = 4;
    post._alloc(390, 844);
    const target = post.rtScene;
    let disposed = 0;
    target.addEventListener('dispose', () => disposed++);
    post._alloc(390, 844);
    assert.equal(target, post.rtScene);
    assert.equal(target.samples, 4);
    post.samples = 0;
    post._alloc(390, 844);
    assert.equal(disposed, 1);
    assert.equal(post.rtScene.samples, 0);
    assert.notEqual(target, post.rtScene);
    post.samples = 4;
    post._alloc(390, 844);
    assert.equal(post.rtScene.samples, 4);
  } finally {
    post.dispose();
    if (previous === undefined) delete globalThis.WebGL2RenderingContext;
    else globalThis.WebGL2RenderingContext = previous;
  }
});
