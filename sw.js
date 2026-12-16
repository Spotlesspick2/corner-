// CORNER service worker: everything is cached so the app works offline.
// VERSION comes from js/core/version.js and FILES from the folders: run node tools/precache.mjs after a change.
const VERSION = 'corner-g47';
const FILES = [
  './',
  './assets/mh/LICENSE.md',
  './assets/mh/human.b64.txt',
  './assets/offline.json',
  './assets/voice/askar/index.json',
  './assets/voice/eli/index.json',
  './assets/voice/ilyas/index.json',
  './assets/voice/mack/index.json',
  './assets/voice/ramon/index.json',
  './css/app.css',
  './data/age.js',
  './data/bots.js',
  './data/coaches.js',
  './data/conditioning.js',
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
  './data/exdemos.js',
  './data/footwork.js',
  './data/gloves.js',
  './data/gym.js',
  './data/mind.js',
  './data/programmes.js',
  './data/rounds.js',
  './data/technique.js',
  './data/today.js',
  './icons/corner-glove2-180.png',
  './icons/corner-glove2-192.png',
  './icons/corner-glove2-512.png',
  './icons/corner-glove2-maskable-512.png',
  './index.html',
  './js/app.js',
  './js/content/combo.js',
  './js/content/form.js',
  './js/content/library.js',
  './js/core/audio.js',
  './js/core/camp.js',
  './js/core/cues.js',
  './js/core/feet.js',
  './js/core/gym.js',
  './js/core/notation.js',
  './js/core/offline.js',
  './js/core/programmes.js',
  './js/core/rng.js',
  './js/core/store.js',
  './js/core/timer.js',
  './js/core/today.js',
  './js/core/version.js',
  './js/core/visemes.js',
  './js/core/voice.js',
  './js/core/wake.js',
  './js/engine/boots.js',
  './js/engine/buildWorker.js',
  './js/engine/choreo.js',
  './js/engine/emblem.js',
  './js/engine/envs.js',
  './js/engine/exercise.js',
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
  './js/engine/spar.js',
  './js/engine/track.js',
  './js/player/player.js',
  './js/player/spar.js',
  './js/player/studio.js',
  './js/player/view.js',
  './js/track/follow.js',
  './js/track/framing.js',
  './js/track/interp.js',
  './js/track/moves.js',
  './js/track/pose.js',
  './js/track/poseworker.js',
  './js/track/puppet.js',
  './js/ui/agenote.js',
  './js/ui/campdemo.js',
  './js/ui/conditioning.js',
  './js/ui/diary.js',
  './js/ui/dom.js',
  './js/ui/footwork.js',
  './js/ui/gym.js',
  './js/ui/mind.js',
  './js/ui/parts.js',
  './js/ui/programmes.js',
  './js/ui/rounds.js',
  './js/ui/timer.js',
  './js/ui/today.js',
  './js/ui/views.js',
  './manifest.webmanifest',
  './vendor/THREE-LICENSE.txt',
  './vendor/three.min.js',
];

self.addEventListener('install', (e) => {
  // one missing file must not stop the update: each file is cached on its own
  // cache: 'reload' skips the browser's own HTTP cache, so the new version never gets yesterday's files
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting()));
});
// Big files that never change at the same URL (voice clips are named by a hash of their text, the
// pose tracker by its version) live in their own cache, so an app update does not download them again.
const STATIC = 'corner-static-1';
const isStatic = (url) => /\/assets\/voice\/[^/]+\/[0-9a-f]+(?:-\d)?\.mp3$|\/vendor\/mediapipe\//.test(url);
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== STATIC).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Cache first (fast and offline), refresh the cache in the background.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (isStatic(req.url)) {
    e.respondWith(caches.open(STATIC).then(async (cache) => (await cache.match(req)) || fetch(req).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; })));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
    return hit || (await net) || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error());
  }));
});
