// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (2255 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-4042827e7ba2675beeae55a24d9b518a-cfa1ad0f";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-4042827e7ba2675beeae55a24d9b518a.js",
  BASE + '/manifest.webmanifest',
  BASE + '/favicon.ico',
  BASE + '/icons/icon-192.png',
  BASE + '/icons/icon-512.png',
  BASE + '/icons/icon-maskable-512.png',
];
// Route chunks (async routes): NOT precached — runtime-cached on first
// navigation into CACHE, or prefetched per lesson via PREFETCH_URLS.
// A route never visited online is unavailable offline until downloaded;
// the app shell itself always loads offline.
const ROUTE_CHUNKS = [
  BASE + "/_expo/static/js/web/[id]-3fd73c85bfdc580a6c97727a9967ebe4.js",
  BASE + "/_expo/static/js/web/[id]-c6fcfbe64722b0deaa3fcf6f6a290013.js",
  BASE + "/_expo/static/js/web/[id]-f0507ee603cd32b008fc3cb9ee7320ec.js",
  BASE + "/_expo/static/js/web/[lessonId]-1ec846721e5cf4613f95a3c8fc2e845f.js",
  BASE + "/_expo/static/js/web/[subject]-3bd17159f5bd8d463ab2e06caa1cecdc.js",
  BASE + "/_expo/static/js/web/[subject]-785d56d22d83c6cf6b24122e875c4651.js",
  BASE + "/_expo/static/js/web/_layout-3c77cdbcd4524745e40746bae19775e9.js",
  BASE + "/_expo/static/js/web/assessment-fb67518c9cffdb4413e21bf5589caaed.js",
  BASE + "/_expo/static/js/web/clips-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-633a2cb04d914650fb2b204b81587b04.js",
  BASE + "/_expo/static/js/web/count-89ba09413a46e66e559683f05ff371ad.js",
  BASE + "/_expo/static/js/web/curriculum-arabic-57b1f18806dd7a613ca780931acf096e.js",
  BASE + "/_expo/static/js/web/daily-8cb4dc3a4fe696b85557bb825cf8899f.js",
  BASE + "/_expo/static/js/web/dialogues-1e7d6cdb70fd1c9e818d1ef463e86269.js",
  BASE + "/_expo/static/js/web/dictation-d7bd342d7e331fcbad62f6988fcee844.js",
  BASE + "/_expo/static/js/web/fluency-8cbcf22a79dd7175ca59828b5d63cd79.js",
  BASE + "/_expo/static/js/web/harakat-bbb8b9fa8a6bca4efa9764e88d4e0127.js",
  BASE + "/_expo/static/js/web/home-96476f0168046ca907c6431b580cbc8e.js",
  BASE + "/_expo/static/js/web/index-1d6a5d118f95a8a8aa5a99d515902b5b.js",
  BASE + "/_expo/static/js/web/index-2b7cd4bd766d2f9ad6808f1b0dd69f24.js",
  BASE + "/_expo/static/js/web/index-3c45a252bb658f5370490fd3d528032e.js",
  BASE + "/_expo/static/js/web/index-6a6c7533886e931bbb90890c3a3606dc.js",
  BASE + "/_expo/static/js/web/index-a24f9c62235eaf8e0cd0cd3a2a188c7a.js",
  BASE + "/_expo/static/js/web/index-b89bb90b4f2823c9f9a1d43deceb60f7.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/letter-d29857c91a9b05d8d33cfa7681cbda49.js",
  BASE + "/_expo/static/js/web/letter-hunter-5e4cb86c9cff12c5f79429ed62e2a556.js",
  BASE + "/_expo/static/js/web/loader-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/maze-f54229a0aba4e52b02556bef16359d73.js",
  BASE + "/_expo/static/js/web/memory-919c3eab5ba5b52296cc18234429853d.js",
  BASE + "/_expo/static/js/web/number-train-1dd1c0917e3f4613b34598c5bdc7bf39.js",
  BASE + "/_expo/static/js/web/parent-981edd97c3009d00601bf8160370782c.js",
  BASE + "/_expo/static/js/web/parent-audio-review-c767d26908da58b5de39e98e543ebfab.js",
  BASE + "/_expo/static/js/web/parent-field-test-97692f1caf725ff12251de358e74bc48.js",
  BASE + "/_expo/static/js/web/parent-studio-approvals-9cef6cd35562bc767999938eaba05ddd.js",
  BASE + "/_expo/static/js/web/parent-studio-f325a52eec7426d779f77a6a1cbc2208.js",
  BASE + "/_expo/static/js/web/parent-studio-record-590dbde7e22f63ac7f04165b0f5766cf.js",
  BASE + "/_expo/static/js/web/parent-studio-timing-90e89bbf3c7603b6231a075d7744cc84.js",
  BASE + "/_expo/static/js/web/path-9d3eeebe0db0312c16e4566179e13d2d.js",
  BASE + "/_expo/static/js/web/phonics-34b831a2c283cde8824609216e8ddec4.js",
  BASE + "/_expo/static/js/web/phonics-40fcefc4b612aa049f148d44771173e2.js",
  BASE + "/_expo/static/js/web/profile-6d7469a7063148724e239f14884c2db4.js",
  BASE + "/_expo/static/js/web/progress-de539bc094681dc9d312f8b04d559b0d.js",
  BASE + "/_expo/static/js/web/reading-aab9c325d5720ca1d2533d2429221321.js",
  BASE + "/_expo/static/js/web/review-55405550e9687926fc421260b940a9a5.js",
  BASE + "/_expo/static/js/web/rewards-9a57c2cf5b28987cc960e84346e24d2c.js",
  BASE + "/_expo/static/js/web/settings-0b2609ce7ff3568d80be3ab763ca61f5.js",
  BASE + "/_expo/static/js/web/shop-9136c4dfa182b8df6f4e6e72e1638b62.js",
  BASE + "/_expo/static/js/web/stories-b07a84fd0197bd7d1d8afa192d75fb6d.js",
  BASE + "/_expo/static/js/web/timings-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/word-builder-55a0429d37fb61619e0681f110a863c5.js",
  BASE + "/_expo/static/js/web/words-d87dc381649596468590997795cf6643.js",
  BASE + "/_expo/static/js/web/write-20b913d1aee558761c4b7a746a8ad675.js",
  BASE + "/_expo/static/js/web/writing-21ae9bc4d95a89e21ffd2a92bb19df7e.js",
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // cache:'reload' bypasses the HTTP cache (GitHub Pages serves
    // max-age=600) so a new shell is never precached from stale bytes.
    await c.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k.startsWith('heroes-academy-') && k !== CACHE && k !== AUDIO_CACHE)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function reply(event, payload) {
  if (event.ports && event.ports[0]) event.ports[0].postMessage(payload);
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  // Bounded lesson prefetch: the page may ask to cache a small set of
  // clip URLs (current lesson). Hard cap: 64 URLs per message.
  if (data.type === 'PREFETCH_AUDIO' && Array.isArray(data.urls)) {
    event.waitUntil((async () => {
      const c = await caches.open(AUDIO_CACHE);
      const urls = data.urls.slice(0, 64).filter((u) => typeof u === 'string' && u.includes('/assets/'));
      await Promise.allSettled(urls.map(async (u) => {
        if (await c.match(u, { ignoreVary: true })) return;
        // audioResponse handles the .b64 decode fallback and caches.
        await audioResponse(new Request(u));
      }));
    })());
  }
  // M9: prefetch route/content chunk URLs (per-lesson offline packs).
  // Same-origin app paths only, hard cap 64. Replies {cached: n}.
  if (data.type === 'PREFETCH_URLS' && Array.isArray(data.urls)) {
    event.waitUntil((async () => {
      const c = await caches.open(CACHE);
      const urls = data.urls.slice(0, 64).filter((u) => typeof u === 'string' && u.startsWith(BASE + '/'));
      let cached = 0;
      await Promise.allSettled(urls.map(async (u) => {
        if (await c.match(u, { ignoreVary: true })) { cached += 1; return; }
        const res = await fetch(u);
        if (res && res.status === 200) { await c.put(u, res); cached += 1; }
      }));
      reply(event, { cached });
    })());
  }
  // M9: audio-cache size accounting for the parent dashboard.
  // Replies {entries, bytes} measured from stored response bodies.
  if (data.type === 'AUDIO_CACHE_STATS') {
    event.waitUntil((async () => {
      const c = await caches.open(AUDIO_CACHE);
      const keys = await c.keys();
      let bytes = 0;
      for (const k of keys) {
        const res = await c.match(k, { ignoreVary: true });
        if (res) bytes += (await res.clone().blob()).size;
      }
      reply(event, { entries: keys.length, bytes });
    })());
  }
  // M9: delete specific cached clips (per-lesson cleanup).
  if (data.type === 'DELETE_AUDIO_URLS' && Array.isArray(data.urls)) {
    event.waitUntil((async () => {
      const c = await caches.open(AUDIO_CACHE);
      let deleted = 0;
      for (const u of data.urls.slice(0, 512)) {
        if (typeof u === 'string' && await c.delete(u, { ignoreVary: true })) deleted += 1;
      }
      reply(event, { deleted });
    })());
  }
  // M9: clear the whole audio cache (parent "free space" action).
  if (data.type === 'CLEAR_AUDIO_CACHE') {
    event.waitUntil((async () => {
      const cleared = await caches.delete(AUDIO_CACHE);
      reply(event, { cleared });
    })());
  }
});

const AUDIO_RE = /\.(?:ogg|mp3|m4a|wav)$/i;
const ASSET_RE = /\.(?:png|jpe?g|gif|svg|webp|ico|woff2?|ttf|otf|css|js|json)$/i;

async function cacheFirst(req, cacheName) {
  const c = await caches.open(cacheName);
  const cached = await c.match(req, { ignoreVary: true });
  if (cached) return cached;
  const res = await fetch(req);
  if (res && res.status === 200) await c.put(req, res.clone());
  return res;
}

// Audio with Range support: media elements send Range requests. Serve
// slices from the cached full file; fetch+cache the full file on miss.
async function audioResponse(req) {
  const c = await caches.open(AUDIO_CACHE);
  let res = await c.match(req.url, { ignoreVary: true });
  if (!res) {
    let full = await fetch(req.url);
    if (!full || full.status !== 200) {
      // Binary-safe publish route: clips shipped as base64 text
      // (<url>.b64) decode here and cache as the real .ogg.
      const b64res = await fetch(req.url + '.b64');
      if (!b64res || b64res.status !== 200) return full;
      const bin = atob((await b64res.text()).replace(/\s+/g, ''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      full = new Response(bytes, { status: 200, headers: { 'Content-Type': 'audio/ogg' } });
    }
    await c.put(req.url, full.clone());
    res = full;
  }
  const range = req.headers.get('range');
  if (!range) return res;
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d+)-(\d*)/.exec(range);
  if (!m) return new Response(buf, { status: 200, headers: res.headers });
  const start = parseInt(m[1], 10);
  const end = m[2] ? Math.min(parseInt(m[2], 10), buf.byteLength - 1) : buf.byteLength - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + buf.byteLength } });
  const slice = buf.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    headers: {
      'Content-Range': 'bytes ' + start + '-' + end + '/' + buf.byteLength,
      'Accept-Ranges': 'bytes',
      'Content-Type': res.headers.get('Content-Type') || 'audio/ogg',
      'Content-Length': String(slice.byteLength),
    },
  });
}

async function staleWhileRevalidate(req) {
  const cached = await caches.match(req, { ignoreVary: true });
  const network = fetch(req).then(async (res) => {
    if (res && res.status === 200) {
      const copy = res.clone();
      const c = await caches.open(CACHE);
      await c.put(req, copy);
    }
    return res;
  }).catch(() => cached);
  return cached || network;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(BASE + '/')) return;

  // Navigations: network-first (revalidated, never HTTP-cache-stale),
  // offline fallback to the cached app shell.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req.url, { cache: 'no-cache' });
        if (res && res.status === 200) {
          const copy = res.clone();
          const c = await caches.open(CACHE);
          await c.put(BASE + '/index.html', copy);
        }
        return res;
      } catch (e) {
        return (await caches.match(BASE + '/index.html')) ||
          (await caches.match(BASE + '/'));
      }
    })());
    return;
  }

  // Audio: runtime CacheFirst on first play (never precached/warmed).
  if (AUDIO_RE.test(url.pathname)) {
    event.respondWith(audioResponse(req));
    return;
  }

  // Other app assets (JS/CSS/fonts/images): cache-first, runtime-cached.
  if (url.pathname.startsWith(BASE + '/assets/') ||
      url.pathname.startsWith(BASE + '/_expo/') ||
      url.pathname.startsWith(BASE + '/icons/') ||
      ASSET_RE.test(url.pathname)) {
    event.respondWith(cacheFirst(req, CACHE).catch(() => caches.match(req, { ignoreVary: true })));
    return;
  }

  event.respondWith(staleWhileRevalidate(req));
});
