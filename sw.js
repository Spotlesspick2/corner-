// CORNER service worker: everything is cached so the app works offline.
// Bump VERSION when content changes; tools/precache.mjs refreshes FILES.
const VERSION = 'corner-g8';
const FILES = [
  './',
  './assets/mh/LICENSE.md',
  './assets/mh/human.b64.txt',
  './assets/voice/askar/index.json',
  './assets/voice/eli/index.json',
  './assets/voice/ilyas/index.json',
  './assets/voice/mack/index.json',
  './assets/voice/ramon/index.json',
  './css/app.css',
  './data/bots.js',
  './data/coaches.js',
  './data/counters.js',
  './data/course.js',
  './data/cues.js',
  './data/defence.js',
  './data/drills/counterjab.js',
  './data/drills/course.js',
  './data/drills/cuban.js',
  './data/drills/highguard.js',
  './data/drills/inside.js',
  './data/drills/philly.js',
  './data/drills/soviet.js',
  './data/drills/technique.js',
  './data/gloves.js',
  './data/technique.js',
  './icons/apple-touch-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon.svg',
  './icons/maskable-512.png',
  './index.html',
  './js/app.js',
  './js/content/combo.js',
  './js/content/form.js',
  './js/content/library.js',
  './js/core/audio.js',
  './js/core/cues.js',
  './js/core/notation.js',
  './js/core/rng.js',
  './js/core/store.js',
  './js/core/timer.js',
  './js/core/voice.js',
  './js/engine/buildWorker.js',
  './js/engine/choreo.js',
  './js/engine/envs.js',
  './js/engine/human.js',
  './js/engine/loader.js',
  './js/engine/mhbase.js',
  './js/engine/mhchar.js',
  './js/engine/modelStore.js',
  './js/engine/poses.js',
  './js/engine/post.js',
  './js/engine/render.js',
  './js/engine/render3d.js',
  './js/engine/rig.js',
  './js/engine/sdf.js',
  './js/engine/track.js',
  './js/player/player.js',
  './js/player/studio.js',
  './js/player/view.js',
  './js/ui/dom.js',
  './js/ui/timer.js',
  './js/ui/views.js',
  './manifest.webmanifest',
  './vendor/THREE-LICENSE.txt',
  './vendor/three.min.js',
];

self.addEventListener('install', (e) => {
  // one missing file must not stop the update: each file is cached on its own
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(FILES.map((f) => c.add(f).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Cache first (fast and offline), refresh the cache in the background.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
    return hit || (await net) || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error());
  }));
});
