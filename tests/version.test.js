// The version shown in Settings must be the one the offline copy is stored under.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSION } from '../js/core/version.js';

test('Settings shows the same version the service worker caches under', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.equal(sw.match(/const VERSION = '([^']+)'/)[1], VERSION, 'run node tools/precache.mjs');
  assert.ok(sw.includes("cache: 'reload'"), 'installs skip the HTTP cache');
});
