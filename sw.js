// CORNER service worker: everything is cached so the app works offline.
// VERSION comes from js/core/version.js and FILES from the folders: run node tools/precache.mjs after a change.
const VERSION = 'corner-g79';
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
  './data/foundations.js',
  './data/gloves.js',
  './data/gym.js',
  './data/iq.js',
  './data/mind.js',
  './data/programmes.js',
  './data/rounds.js',
  './data/technique.js',
  './data/today.js',
  './icons/corner-glove-180.png',
  './icons/corner-glove-192.png',
  './icons/corner-glove-512.png',
  './icons/corner-glove-maskable-512.png',
  './index.html',
  './js/app.js',
  './js/content/combo.js',
  './js/content/form.js',
  './js/content/library.js',
  './js/core/academy.js',
  './js/core/audio.js',
  './js/core/camp.js',
  './js/core/cues.js',
  './js/core/feet.js',
  './js/core/gym.js',
  './js/core/notation.js',
  './js/core/offline.js',
  './js/core/pads.js',
  './js/core/programmes.js',
  './js/core/rng.js',
  './js/core/rounds.js',
  './js/core/stationary.js',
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
  './js/track/window.js',
  './js/ui/academy.js',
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
  './js/ui/reads.js',
  './js/ui/rounds.js',
  './js/ui/stationary.js',
  './js/ui/timer.js',
  './js/ui/today.js',
  './js/ui/views.js',
  './manifest.webmanifest',
  './vendor/THREE-LICENSE.txt',
  './vendor/three.min.js',
];

// Cache Storage is origin-wide. Other apps and other CORNER branches can share this host.
const SCOPE = self.registration.scope;
const PREFIX = 'corner-shell:' + SCOPE + ':';
const SHELL = PREFIX + VERSION;
const STATIC = 'corner-static-1';
const isStatic = (url) => /\/assets\/voice\/[^/]+\/[0-9a-f]+(?:-\d)?\.mp3$|\/vendor\/mediapipe\//.test(url);
const shellUrls = new Set(FILES.map(path => new URL(path, SCOPE).href));

self.addEventListener('install', (event) => {
  // addAll commits atomically. A missing module or quota error must leave the active worker intact.
  event.waitUntil(caches.open(SHELL).then(cache =>
    cache.addAll(FILES.map(path => new Request(path, { cache: 'reload' })))));
});

// Normally activate when the last tab closes. A client can also request an update from Home.
self.addEventListener('message', (event) => {
  if (event.data === 'activate-update') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== SHELL)
      .map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  if (isStatic(req.url)) {
    // The explicit pack downloader writes its own response and reports storage failures.
    if (req.headers.has('X-Corner-Pack')) return;
    const result = caches.match(req, { cacheName: STATIC }).then(async hit => {
      if (hit) return { response: hit };
      const response = await fetch(req);
      if (response.status !== 200) return { response };
      const copy = response.clone();
      return { response, write: caches.open(STATIC).then(cache => cache.put(req, copy)).catch(() => {}) };
    });
    event.waitUntil(result.then(r => r.write));
    event.respondWith(result.then(r => r.response));
    return;
  }
  const url = new URL(req.url);
  url.search = '';
  url.hash = '';
  if (!shellUrls.has(url.href)) return;
  // Keep each version coherent. Only a new installation refreshes the shell.
  event.respondWith(caches.match(url.href, { cacheName: SHELL }).then(hit => hit || fetch(req)));
});
