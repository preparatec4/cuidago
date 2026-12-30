/* CuidaGo service worker — Web Push fora do app.
   Pedido novo (cuidador) e SOS (familia) chegam como notificacao do celular
   mesmo com o app fechado/minimizado; tocar abre o app na tela certa.
   Limite do navegador: nao abre tela sozinho por cima de outros apps nem
   fura silencioso/nao perturbe (isso so app instalado da Play Store). */
// Cache da casca do app (abertura rápida, Bruno 2026-12-15): index/app/style
// versionados abrem do aparelho na hora e atualizam atrás. API nunca entra
// no cache (pedido/pagamento/SOS sempre frescos do servidor).
const SHELL_CACHE = 'cuidago-shell-20261230-missoes-sem-taxa-rota-1';
const SHELL_URLS = [
  '/',
  '/index.html',
  '/app.js?v=20261230-missoes-sem-taxa-rota-1',
  '/style.css?v=20261225-mapa-presenca-1',
  '/vendor/leaflet.js?v=1.9.4',
  '/vendor/leaflet.css?v=1.9.4',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL_URLS)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== SHELL_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // So a home do app e shell: /baixar e paginas SEO nunca sobrescrevem o
  // cache de '/' (offline abriria a pagina de baixar em vez do app).
  const isAppHome = url.pathname === '/' || url.pathname === '/index.html';
  const isShell = (req.mode === 'navigate' && isAppHome) || SHELL_URLS.includes(url.pathname + url.search) || SHELL_URLS.includes(url.pathname);
  if (!isShell) return;
  e.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    const network = fetch(req).then(async (res) => {
      if (res && res.ok) { try { await cache.put(req.mode === 'navigate' ? '/' : req, res.clone()); } catch (err) {} }
      return res;
    }).catch(() => null);
    // Navegação e app.js: rede primeiro, para uma correção publicada aparecer
    // já na próxima abertura (antes o celular abria a versão antiga do cache
    // e só na abertura seguinte via a nova — Bruno não viu "Mensagens").
    const fresh = await network;
    if (fresh) return fresh;
    if (cached) return cached;
    return (await cache.match('/')) || Response.error();
  })());
});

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
    requireInteraction: isSos || data.kind === 'password_provisional' || data.kind === 'password_reset_code' || data.kind === 'order' || data.kind === 'shop_sale' || data.kind === 'medication' || data.kind === 'registration' || !!data.requireInteraction,
    vibrate: Array.isArray(data.vibrate) ? data.vibrate : (isSos ? [400, 150, 400, 150, 400, 150, 800] : [300, 120, 300, 120, 500]),
    timestamp: Date.now(),
    data: { url: data.url || '/', kind: data.kind || '', orderId: data.orderId || null, shopOrderId: data.shopOrderId || null, userId: data.userId || null, campaignId: data.campaignId || null },
    actions: data.kind === 'distribui'
      ? [{ action: 'entrar', title: '✅ Entrar' }, { action: 'ignorar', title: 'Ignorar' }]
      : [{ action: 'open', title: isSos ? 'Abrir emergencia' : data.kind === 'shop_sale' ? 'Abrir compra' : data.kind === 'medication' ? 'Abrir plantao' : data.kind === 'registration' ? 'Abrir cadastro' : (data.kind === 'password_provisional' || data.kind === 'password_reset_code') ? 'Copiar e entrar' : 'Abrir CuidaGo' }],
  };
  e.waitUntil((async () => {
    await self.registration.showNotification(title, options);
    // DISTRIBUI: confirma recebimento real no aparelho (contador da Gestora).
    if (data.kind === 'distribui' && data.campaignId) {
      try {
        const sub = await self.registration.pushManager.getSubscription();
        await fetch('/api/distribui/event', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ campaignId: data.campaignId, event: 'received', endpoint: sub ? sub.endpoint : '' }) });
      } catch (err) {}
    }
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  // DISTRIBUI: Ignorar registra e nao abre nada; Entrar abre /alertas da campanha.
  if (e.notification.data && e.notification.data.kind === 'distribui' && e.action === 'ignorar') {
    e.waitUntil((async () => {
      try {
        const sub = await self.registration.pushManager.getSubscription();
        await fetch('/api/distribui/event', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ campaignId: e.notification.data.campaignId, event: 'ignore', endpoint: sub ? sub.endpoint : '' }) });
      } catch (err) {}
    })());
    return;
  }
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
