// Copyright (c) 2023-2026 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later

const CACHE_NAME = 'goldweb-static-v1796607143000';
const ASSETS = ['/', '/index.html', '/app.js', '/style.css', '/manifest.json', '/forward.js', '/mob_menu_fix.js', '/about_guard.js'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => Promise.all(ASSETS.map(u => cache.add(u))))
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

//self.addEventListener('fetch', e => {
//  const url = new URL(e.request.url);
//  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
//
//  e.respondWith(
//    fetch(e.request)
//      .then(res => {
//        if (res && res.ok) {
//          const copy = res.clone();
//          caches.open(CACHE_NAME).then(cache => cache.put(e.request, copy)).catch(() => {});
//        }
//        return res;
//      })
//      .catch(async () => {
//        const cached = await caches.match(e.request, { ignoreSearch: true });
//        if (cached) return cached;
//        if (e.request.mode === 'navigate') {
//          return (await caches.match('/')) || (await caches.match('/index.html'));
//        }
//        return Response.error();
//      })
//  );
//});

// new function AddEventListener
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;

  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(cached => {
      const fetchPromise = fetch(e.request).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(e.request, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
// end new function AddEventListener
