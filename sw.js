/* ═══════════════════════════════════════════════════════════════
   Service worker de Vocabulario

   SUBE ESTE NÚMERO CADA VEZ QUE ACTUALICES LA APP.
   Es lo único que hay que tocar aquí: al cambiar, el móvil se entera
   de que hay versión nueva y te avisa para actualizar.
   ═══════════════════════════════════════════════════════════════ */
const VERSION = 'v2';

const CACHE = 'vocabulario-' + VERSION;
const ARCHIVOS = [
  './', './index.html', './manifest.webmanifest', './config.js', './app.js', './nube.js', './agenda.js',
  './palabras-iniciales.js', './icono-192.png', './icono-512.png', './icono-512-maskable.png', './icono-apple.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).catch(() => {}));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* Primero la red y, sin conexión, lo guardado */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok) { const copia = res.clone(); caches.open(CACHE).then(c => c.put(req, copia)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});

self.addEventListener('message', e => { if (e.data === 'actualizar-ya') self.skipWaiting(); });
