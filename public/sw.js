/* CuidaGo service worker — Web Push fora do app.
   Pedido novo (cuidador) e SOS (familia) chegam como notificacao do celular
   mesmo com o app fechado/minimizado; tocar abre o app na tela certa.
   Limite do navegador: nao abre tela sozinho por cima de outros apps nem
   fura silencioso/nao perturbe (isso so app instalado da Play Store). */
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) { data = { body: e.data ? e.data.text() : '' }; }
  const isSos = data.kind === 'sos';
  const title = data.title || 'CuidaGo';
  const options = {
    body: data.body || 'Toque para abrir o CuidaGo.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || 'cuidago',
    renotify: true,
    // SOS e pedido: fica na tela ate a pessoa tocar/dispensar (Android).
    requireInteraction: isSos || data.kind === 'order' || !!data.requireInteraction,
    vibrate: isSos ? [400, 150, 400, 150, 400, 150, 800] : [300, 120, 300, 120, 500],
    timestamp: Date.now(),
    data: { url: data.url || '/', kind: data.kind || '', orderId: data.orderId || null },
    actions: [{ action: 'open', title: isSos ? 'Abrir emergencia' : 'Abrir CuidaGo' }],
  };
  e.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) {
        try { await w.navigate(url); } catch (err) { /* foca mesmo assim */ }
        return w.focus();
      }
    }
    return self.clients.openWindow(url);
  })());
});

// Inscricao expirou/foi trocada pelo navegador: reinscreve com a mesma chave.
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    try {
      const key = e.oldSubscription && e.oldSubscription.options && e.oldSubscription.options.applicationServerKey;
      if (!key) return;
      const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      wins.forEach(w => w.postMessage({ type: 'push-resubscribe', subscription: sub.toJSON() }));
    } catch (err) { /* app reinscreve ao abrir */ }
  })());
});
