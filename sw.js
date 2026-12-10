/* PWA-F1-02 — Service Worker MTGI (scope /)
   Strategi:
   - Kerangka + aset inti: precache saat install (versi cache bernama; naik tiap rilis shell).
   - Navigasi & modul LMS: network-first, salinan terakhir tersimpan -> bisa dibuka ulang offline.
   - lowongan.json: network-first (online selalu segar); offline memakai salinan terakhir
     yang di dalamnya sudah tercetak label "terakhir diperbarui" (snapshotLabel).
   - Aset statis se-origin lain: stale-while-revalidate.
   - Lintas origin (mis. Supabase untuk /status/): tidak dicache sama sekali.
   - Halaman yang belum pernah dibuka saat offline -> /offline.html.
   Tanpa push notification, tanpa cache gambar penuh. */
var CACHE = 'mtgi-shell-v1-f102';
var CORE = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon-32.png',
  '/icon-192.png',
  '/icon-512.png',
  '/lms/',
  '/lms/index.html',
  '/status/',
  '/status/index.html'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(CORE.map(function (url) {
        return cache.add(url).catch(function () { /* aset tunggal gagal tidak menggagalkan install */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function putCopy(cache, req, res) {
  if (res && res.ok) { var copy = res.clone(); cache.put(req, copy); }
  return res;
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // data lintas origin selalu segar dari jaringan

  var isModule = url.pathname.indexOf('/lms/modul/') === 0;
  var isJobs = url.pathname === '/lms/lowongan.json';

  if (req.mode === 'navigate' || isModule || isJobs) {
    // network-first: online selalu segar; offline memakai salinan terakhir yang pernah dibuka
    event.respondWith(
      fetch(req).then(function (res) {
        return caches.open(CACHE).then(function (cache) { return putCopy(cache, req, res); });
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          if (req.mode === 'navigate') return caches.match('/offline.html');
          return Response.error();
        });
      })
    );
    return;
  }

  // aset statis lain: stale-while-revalidate
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var network = fetch(req).then(function (res) {
        return caches.open(CACHE).then(function (cache) { return putCopy(cache, req, res); });
      }).catch(function () { return hit; });
      return hit || network;
    })
  );
});
