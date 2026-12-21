// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (2255 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-06a6a4e8d1a08632f5ac9fe49cc258c0-06869fe9";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-06a6a4e8d1a08632f5ac9fe49cc258c0.js",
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
  BASE + "/_expo/static/js/web/[id]-554856d95bfdea4d91a3567b25ae8c30.js",
  BASE + "/_expo/static/js/web/[id]-66747950364a33ce8708689ac5416045.js",
  BASE + "/_expo/static/js/web/[id]-ae8e26f4c7b8424568674e9d85270af1.js",
  BASE + "/_expo/static/js/web/[lessonId]-6a23665c50961138040559efa73fc587.js",
  BASE + "/_expo/static/js/web/[subject]-3ffe3e46d6569c96f4a9d110258a883d.js",
  BASE + "/_expo/static/js/web/[subject]-fd517eff8f9c94af54caf9506130e02b.js",
  BASE + "/_expo/static/js/web/_layout-7bd60d7c49057f19ff05d49d438feaec.js",
  BASE + "/_expo/static/js/web/assessment-5726bb9196e854a6098b439f008cd7ff.js",
  BASE + "/_expo/static/js/web/clips-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-15e0282575f3db3ddfc7696db2d47f72.js",
  BASE + "/_expo/static/js/web/count-953d04e1ac5781ff6dfcdad66bf68780.js",
  BASE + "/_expo/static/js/web/curriculum-arabic-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/daily-27e460bf59e1c21434ba91f9e535f622.js",
  BASE + "/_expo/static/js/web/dialogues-7b05f4467e6623672681de3cbfa858f0.js",
  BASE + "/_expo/static/js/web/dictation-7eb7fd86151464a03578f6dda3d42692.js",
  BASE + "/_expo/static/js/web/fluency-b4d83df9ef785f214c2d1d81094aa16c.js",
  BASE + "/_expo/static/js/web/harakat-14ece22ef3f12b715a0abfc6cba049bd.js",
  BASE + "/_expo/static/js/web/home-545e9e96091f1bf0268cd4203c2c3e86.js",
  BASE + "/_expo/static/js/web/index-22bae3b49c281b9f44688b94d7c12411.js",
  BASE + "/_expo/static/js/web/index-22f1ce97ab69d2a720ea2bb932455792.js",
  BASE + "/_expo/static/js/web/index-78e3acdabdce28bc1c9e21ea8d2ca2d1.js",
  BASE + "/_expo/static/js/web/index-9d93bfa636505f5c673125d1c2e7b559.js",
  BASE + "/_expo/static/js/web/index-a9d0195d789fc8b6141b0ceb5fabfb7c.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/index-fc52bb4396a1bef80f47aa9bc9ba4074.js",
  BASE + "/_expo/static/js/web/letter-4d2d55857cfdd47c17f5c22d27c76d38.js",
  BASE + "/_expo/static/js/web/letter-hunter-5c65d101d0dbcd868fd780fc0a4b6d6f.js",
  BASE + "/_expo/static/js/web/maze-dc0bdef1ee9d83e31ecb83ef1122e521.js",
  BASE + "/_expo/static/js/web/memory-5787d52788664d5f228d897daf7916fb.js",
  BASE + "/_expo/static/js/web/number-train-784a70a14a1e5621177fbac05be7af47.js",
  BASE + "/_expo/static/js/web/parent-audio-review-078ed6fc132bc3950a9954d47a1aa8cd.js",
  BASE + "/_expo/static/js/web/parent-fa4adeb9ade94b3738b360257c4a84d9.js",
  BASE + "/_expo/static/js/web/parent-field-test-002aa500f11ea359f2b0795a62a2d5b5.js",
  BASE + "/_expo/static/js/web/parent-studio-6b5067a160f577f6cf4b757ad6bee31e.js",
  BASE + "/_expo/static/js/web/parent-studio-approvals-688f2d930977bb3da49d18e54344e682.js",
  BASE + "/_expo/static/js/web/parent-studio-record-8bcb49c28ade79969175b5bc3b7bc3d7.js",
  BASE + "/_expo/static/js/web/parent-studio-timing-778faef59abbb34a0c300eb6fb0daf53.js",
  BASE + "/_expo/static/js/web/path-e75e5e2b3e871a119878befeb04e5397.js",
  BASE + "/_expo/static/js/web/phonics-057f56bea0b3f30a7b73d467d8f058d4.js",
  BASE + "/_expo/static/js/web/phonics-272ad174f8b84a3c64aeb73350fcd5a9.js",
  BASE + "/_expo/static/js/web/playApprovedClip-130b900a34ab29abcfbbe660ff85fec8.js",
  BASE + "/_expo/static/js/web/profile-408705ceb99555d9aa01f9c62ab02d29.js",
  BASE + "/_expo/static/js/web/progress-4cb71b0f6b3dc2f776d7d270f875f4de.js",
  BASE + "/_expo/static/js/web/reading-d471b7c354b6e863122ca77901484e6b.js",
  BASE + "/_expo/static/js/web/review-50886d2d7c9fdfedfb654af1f96a3300.js",
  BASE + "/_expo/static/js/web/rewards-3eeee709ad7296f3996684fabd989507.js",
  BASE + "/_expo/static/js/web/settings-48acf6d2cc23ac90d8cab3ecc778d5c0.js",
  BASE + "/_expo/static/js/web/shop-48a675395faf2e88fe4a131cc83868eb.js",
  BASE + "/_expo/static/js/web/speak-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/stories-f0973624e0722f4dac0a311811beda21.js",
  BASE + "/_expo/static/js/web/timings-4abe097ff3da049b3ed3932af88b40a2.js",
  BASE + "/_expo/static/js/web/word-builder-9f84d0a2b57139bed691625984572758.js",
  BASE + "/_expo/static/js/web/words-288b9645ec22be3912cbf6887ae1454a.js",
  BASE + "/_expo/static/js/web/write-094369713822acfef7398efee9e2ddaf.js",
  BASE + "/_expo/static/js/web/writing-c74312910217578b424d2a974b45d066.js",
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
