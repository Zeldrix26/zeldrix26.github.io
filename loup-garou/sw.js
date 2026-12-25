// Cache hors connexion du Loup-garou. Changer V à chaque mise à jour importante.
const V = 'loup-garou-v11';
// Sons, phrases enregistrées et narratrice : fichiers qui ne changent pas (nouveau nom à chaque nouvelle version), gardés à part.
const M = 'loup-garou-medias-1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  './sons/loup.mp3', './sons/meute.mp3', './sons/coq.mp3', './sons/glas.mp3', './sons/cloches.mp3', './sons/coeur.mp3', './sons/grillons.mp3',
  'https://fonts.googleapis.com/css2?family=Grenze+Gotisch:wght@600;800&family=Nunito:wght@400;600;800&display=swap'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== M).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // La page : on prend la version en ligne si possible (mises à jour), sinon celle du cache.
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put('./index.html', cp)); return res; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  // Listes qui changent (voix enregistrées, phrases du studio) : d'abord en ligne, sinon le cache.
  if (u.origin === location.origin && u.pathname.endsWith('.json')) {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); if (res.ok) caches.open(V).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r)));
    return;
  }
  if (u.origin === location.origin && /\/(narratrice|voix|sons)\//.test(u.pathname)) {
    e.respondWith(caches.open(M).then(c => c.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; }))));
    return;
  }
  const ok = u.origin === location.origin || /(^|\.)fonts\.(googleapis|gstatic)\.com$|^cdn\.jsdelivr\.net$|^unpkg\.com$/.test(u.hostname);
  if (!ok) return;
  e.respondWith(caches.match(r).then(hit => {
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => hit);
    return hit || net;
  }));
});
