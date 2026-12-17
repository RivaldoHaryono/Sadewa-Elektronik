const CACHE_NAME = 'sadewa-admin-v1';

const STATIC_ASSETS = [
  '/admin/',
  '/admin/index.html',
  '/admin/manifest.json',
  '/admin/css/admin.css',
  '/admin/js/app.js',
  '/admin/js/auth.js',
  '/admin/js/ui.js',
  '/admin/js/products.js',
  '/admin/js/orders.js',
  '/admin/js/settings.js',
  '/admin/js/chat.js',
  '/admin/js/invoice.js',
  '/admin/icons/icon-192.png',
  '/admin/icons/icon-512.png',
  '/js/firebase-config.js'
];

function isFirebaseOrExternalRequest(url) {
  if (url.origin !== self.location.origin) return true;
  const host = url.hostname.toLowerCase();
  if (
    host.includes('firebase') ||
    host.includes('googleapis.com') ||
    host.includes('gstatic.com') ||
    host.includes('cloudfunctions.net')
  ) {
    return true;
  }
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('sadewa-admin-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  // Jangan pernah men-cache request Firebase / eksternal
  if (isFirebaseOrExternalRequest(url)) return;

  // Hanya cache aset dalam scope /admin/ dan /js/firebase-config.js
  const isCacheablePath =
    url.pathname.startsWith('/admin/') || url.pathname === '/js/firebase-config.js';
  if (!isCacheablePath) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
