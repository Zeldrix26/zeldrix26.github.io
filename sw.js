// Ancien cache hors connexion installé à la racine : il se supprime lui-même.
// Le jeu (et son cache) vit maintenant dans /loup-garou/.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter(k => k.startsWith('loup-garou-')).map(k => caches.delete(k)));
    await self.registration.unregister();
    const cs = await self.clients.matchAll({type: 'window'});
    cs.forEach(c => c.navigate(c.url));
  })());
});
