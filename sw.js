// كاش بسيط لملفات التطبيق فقط. طلبات Supabase (بيانات/دخول/صور) مش بتتكاش.
const CACHE = 'dawwen-handyman-v1';
const ASSETS = ['./', './index.html', './styles.css', './manifest.webmanifest',
  './js/app.js', './js/api.js', './js/state.js', './js/ui.js',
  './js/screens-auth.js', './js/screens-customer.js', './js/screens-tech.js', './js/screens-admin.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin !== location.origin) return; // Supabase / fonts: من الشبكة
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
