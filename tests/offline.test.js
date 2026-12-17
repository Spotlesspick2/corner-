// Use it offline: the pack list matches what is on disk, and the service worker keeps every clip.
import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;

test('offline pack: every coach voice and the tracker files are listed and exist', () => {
  const list = JSON.parse(readFileSync(root + 'assets/offline.json', 'utf8'));
  const coaches = readdirSync(root + 'assets/voice', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  assert.deepEqual(Object.keys(list.voices).sort(), coaches);
  for (const id of coaches) {
    const idx = Object.keys(JSON.parse(readFileSync(root + `assets/voice/${id}/index.json`, 'utf8')));
    assert.equal(list.voices[id].n, readdirSync(root + 'assets/voice/' + id).filter((f) => f.endsWith('.mp3')).length, id);
    const clips = readdirSync(root + 'assets/voice/' + id).filter(f => f.endsWith('.mp3'));
    assert.deepEqual(idx.map(h => h + '.mp3').sort(), clips.sort(), id);
  }
  assert.ok(list.tracker.files.some((f) => f.endsWith('.wasm')) && list.tracker.files.some((f) => f.endsWith('.task')));
  for (const f of list.tracker.files) assert.ok(existsSync(root + f), f);
});

test('service worker: every voice clip, second takes included, goes to the long-lived cache', () => {
  const sw = readFileSync(root + 'sw.js', 'utf8');
  const re = new RegExp(sw.match(/const isStatic = \(url\) => \/(.+)\/\.test\(url\);/)[1]);
  assert.ok(re.test('https://x/corner/assets/voice/eli/0018fb7f.mp3'));
  assert.ok(re.test('https://x/corner/assets/voice/eli/0018fb7f-2.mp3'));
  assert.ok(re.test('https://x/corner/vendor/mediapipe/wasm/vision_wasm_internal.wasm'));
  assert.ok(!re.test('https://x/corner/js/app.js'));
  assert.ok(sw.includes("const STATIC = 'corner-static-1'") && readFileSync(root + 'js/core/offline.js', 'utf8').includes("const STATIC = 'corner-static-1'"), 'same cache name in both');
});

test('every repair digest matches the exact bytes of the installed shell', () => {
  const sw = readFileSync(root + 'sw.js', 'utf8');
  const entries = name => sw.split('const ' + name + ' = [')[1].split('];')[0].split("'").filter((_, i) => i % 2);
  const files = entries('FILES');
  const hashes = entries('REPAIR_HASHES');
  assert.ok(files.length > 100);
  assert.equal(files.length, new Set(files).size);
  assert.equal(files.length, hashes.length);
  files.forEach((path, i) => {
    const bytes = readFileSync(root + (path === './' ? 'index.html' : path));
    assert.equal(hashes[i], 'sha256-' + createHash('sha256').update(bytes).digest('base64'), path);
  });
});
