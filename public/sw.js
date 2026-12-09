/* Mesa Viva — guarda o site no aparelho pra abrir rápido. Nunca guarda dados das mesas (/api). */
const CACHE = 'mesa-viva-v7';
const BASE = ['/', '/app.js', '/trilha.js', '/midi.js', '/qrcode.js', '/app.css', '/favicon.svg', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/audio/')) return;
  if (u.pathname.startsWith('/img/') || u.pathname.startsWith('/sons/')) {
    // imagens e instrumentos nunca mudam: pode usar a cópia guardada
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
      return res;
    })));
    return;
  }
  // o resto: tenta a rede primeiro (pra pegar atualizações) e usa a cópia se estiver sem internet
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok && !u.search) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return res;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('/'))));
});
