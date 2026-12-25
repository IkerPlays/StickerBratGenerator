/* Primero la red (así siempre ves la última versión); sin conexión, la copia guardada. */
const CACHE = 'stickerbrat-v4';
const FILES = [
  './', 'index.html', 'css/styles.css', 'js/effects.js', 'js/animation.js', 'js/voice.js', 'js/render.js', 'js/sound.js',
  'js/library.js', 'js/transcribe.js', 'js/whisper-worker.js', 'js/soundui.js', 'js/export.js', 'js/tutorial.js',
  'js/gallery.js', 'js/app.js', 'vendor/gifenc.js',
  'img/tutorial/1-escribe.png', 'img/tutorial/2-estilo.png', 'img/tutorial/3-animar.png', 'img/tutorial/4-sonido.png',
  'img/tutorial/5-exportar.png', 'img/tutorial/6-whatsapp.svg', 'img/tutorial/7-sonido-whatsapp.svg',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('stickerbrat') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !font) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((c) => c.put(request, copy));
        }
        return response;
      })
      .catch(async () => (await caches.match(request)) || Response.error()),
  );
});
