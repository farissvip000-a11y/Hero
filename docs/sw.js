// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (2255 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-b3823a17c3ebde90a36cc9d41d8446e8-41e5f272";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-b3823a17c3ebde90a36cc9d41d8446e8.js",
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
  BASE + "/_expo/static/js/web/[id]-0e59412a2cc5752b9ca344af5eb5a15a.js",
  BASE + "/_expo/static/js/web/[id]-18bca0157627937555c312fd18f83b46.js",
  BASE + "/_expo/static/js/web/[id]-bb1442d32421afde04fa51fd962920b4.js",
  BASE + "/_expo/static/js/web/[lessonId]-a13ee4a36d67b022c68956db8192e16f.js",
  BASE + "/_expo/static/js/web/[subject]-3c87a4fe92fc275487458c9f8294eaed.js",
  BASE + "/_expo/static/js/web/[subject]-fcb53203857fc2b1f5b73593a66ac4b0.js",
  BASE + "/_expo/static/js/web/_layout-d81806e24a268fb94ae411fd4f954791.js",
  BASE + "/_expo/static/js/web/assessment-860c3dcea94ded0198d84509e976129d.js",
  BASE + "/_expo/static/js/web/clips-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-499107c1383d90e3e4977760bb82ad2a.js",
  BASE + "/_expo/static/js/web/count-af421ef6a218af4b8dd9f24d80dcb23b.js",
  BASE + "/_expo/static/js/web/daily-00e7a6ffbd80fbc7b933bde82869d562.js",
  BASE + "/_expo/static/js/web/dialogues-5561cae856e99ca58ab8ada6cd63c0ce.js",
  BASE + "/_expo/static/js/web/dictation-2fc1a097bc1a50a26dcdb994f98a122b.js",
  BASE + "/_expo/static/js/web/fluency-4ffb8c7f24487ffd43ab285c8d6d92ef.js",
  BASE + "/_expo/static/js/web/harakat-fd6639da2671cf29cfa46a44d630a3e0.js",
  BASE + "/_expo/static/js/web/home-95a510abc8444621d1594076c8992ced.js",
  BASE + "/_expo/static/js/web/index-094b7d371bae434acf1b52c2bf4fb833.js",
  BASE + "/_expo/static/js/web/index-0b401d5c2dced8e1d952423578e660c0.js",
  BASE + "/_expo/static/js/web/index-0c518ffd3cb8ec093bcd5f01fa84967c.js",
  BASE + "/_expo/static/js/web/index-18dea3094aec886956beb8a898f694fe.js",
  BASE + "/_expo/static/js/web/index-9e2545830b2905e4009accecd6a44e8a.js",
  BASE + "/_expo/static/js/web/index-cc39a1b3f979a824b44a2960d759552b.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/letter-2c565130360e5f3c7445a24c68c70fe4.js",
  BASE + "/_expo/static/js/web/letter-hunter-0cf951ff922f5d343ecee61d7d438690.js",
  BASE + "/_expo/static/js/web/maze-432650bd67b3e082e75d112782707195.js",
  BASE + "/_expo/static/js/web/memory-a2531327afd3cb9e3134c53f1f527e24.js",
  BASE + "/_expo/static/js/web/number-train-4142313a54d6526cb42cb42c7c12a5b5.js",
  BASE + "/_expo/static/js/web/parent-879df49d3a56ea87462bb1be457138f2.js",
  BASE + "/_expo/static/js/web/parent-audio-review-82ed5472cf2945f40e0f90de21de6885.js",
  BASE + "/_expo/static/js/web/parent-field-test-b5cf01b3e2a8dc0be0fe9718e9a2f689.js",
  BASE + "/_expo/static/js/web/path-fceb9e40529d5de28f48577783d44645.js",
  BASE + "/_expo/static/js/web/phonics-4727d48d60c47d5d9fb57807fc81430d.js",
  BASE + "/_expo/static/js/web/phonics-d23b9ca3eea1218957f4459d252c20b9.js",
  BASE + "/_expo/static/js/web/playApprovedClip-d6724b990635b3335faf7eb558d31c85.js",
  BASE + "/_expo/static/js/web/profile-c5995f18c6c074894f2223cd08420732.js",
  BASE + "/_expo/static/js/web/progress-b5e5e09a5ce4fb2d2dd49ed3277ab4be.js",
  BASE + "/_expo/static/js/web/reading-f7ba29a1f59d767de1fe59825e01a213.js",
  BASE + "/_expo/static/js/web/review-b58932dda6f4e52b493c1a6edf2e4963.js",
  BASE + "/_expo/static/js/web/rewards-20ea4df7746a565aa167fde82f13afda.js",
  BASE + "/_expo/static/js/web/settings-8181882b8b095d4eb9d44770909e358f.js",
  BASE + "/_expo/static/js/web/shop-230bc4b597aa0adfb5f5aca92d8c7fac.js",
  BASE + "/_expo/static/js/web/speak-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/stories-c9b29682641bb743d17d1e7d63a2c329.js",
  BASE + "/_expo/static/js/web/timings-bc0c18a1fe59de5937aba57b15e4c0d5.js",
  BASE + "/_expo/static/js/web/word-builder-f6292646f849d3491d74d383f20419c9.js",
  BASE + "/_expo/static/js/web/words-22b0e26fdc2eb4eb0dfc94b4f72da3ce.js",
  BASE + "/_expo/static/js/web/write-ec1de68999314f4275067ad5b157a975.js",
  BASE + "/_expo/static/js/web/writing-dd64720cbc64052c53c9093967873efe.js",
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(APP_SHELL);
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

  // Navigations: network-first, offline fallback to the cached app shell.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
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
