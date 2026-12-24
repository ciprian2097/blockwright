// Change VERSION with every release: phones then download the new files.
const VERSION = 'blockwright-17';
const VOICES = ['great', 'awesome', 'excellent', 'amazing', 'incredible', 'unbelievable', 'perfect'];
const FILES = ['./', './style.css', './fonts/fredoka.woff2',
  ...VOICES.map((w) => `./voice/${w}.mp3`), './manifest.webmanifest', './js/main.js', './js/core.js', './js/praise.js', './js/materials.js', './js/audio.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('blockwright-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(VERSION).then((c) => c.match(key, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
