// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (2255 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-e9794f5102bf2d8608751731fd42e8e7-11ecc0d7";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-e9794f5102bf2d8608751731fd42e8e7.js",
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
  BASE + "/_expo/static/js/web/[id]-1b838787ab222270cf8d08ba93432f57.js",
  BASE + "/_expo/static/js/web/[id]-40d753da7cfd5636cae3a14c735162eb.js",
  BASE + "/_expo/static/js/web/[id]-8632617e8244ee9ddf499fdc3d6e7081.js",
  BASE + "/_expo/static/js/web/[lessonId]-7e14f67cb887f7a405f2ed45ca1a894f.js",
  BASE + "/_expo/static/js/web/[subject]-0e4741effe0fe96128f429660a9d0211.js",
  BASE + "/_expo/static/js/web/[subject]-4dd9b467cb0a6a7c147896b01f306f5f.js",
  BASE + "/_expo/static/js/web/_layout-87a328551a874df99b7aac75bccccf14.js",
  BASE + "/_expo/static/js/web/assessment-f7bfe11894c7e52aa48418742b7424e4.js",
  BASE + "/_expo/static/js/web/clips-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-001a9bf8dc90eadd904d2b80426eead7.js",
  BASE + "/_expo/static/js/web/count-c921f4ea3bf3c59b44ecc2c3c8a7be27.js",
  BASE + "/_expo/static/js/web/curriculum-arabic-4158c5f4322d811bc5db63d4af59b422.js",
  BASE + "/_expo/static/js/web/daily-a60e885bd843f51a926880c6fed6365e.js",
  BASE + "/_expo/static/js/web/dialogues-94794ccbd7538b027a9dbe9f175e5316.js",
  BASE + "/_expo/static/js/web/dictation-f96ff21a7e19f3e68514c09a8da9ca1e.js",
  BASE + "/_expo/static/js/web/fluency-aec7d1baaffe0d427c2f36e6baf2c230.js",
  BASE + "/_expo/static/js/web/harakat-7aebf5dfe3fa2b52ba036784ca7a26e4.js",
  BASE + "/_expo/static/js/web/home-c792d59b836705df2c61971ccd1c7a29.js",
  BASE + "/_expo/static/js/web/index-19b4c5e1984a78179d25ac229187be90.js",
  BASE + "/_expo/static/js/web/index-34efa1738fb8c25ca35756352b4bbcac.js",
  BASE + "/_expo/static/js/web/index-42f230ab7451e5ed86b1d40d9b47dea0.js",
  BASE + "/_expo/static/js/web/index-5e64771efdd7632fd8b8e13e9d8a108e.js",
  BASE + "/_expo/static/js/web/index-a10aba0903b5e5491ad02ea2b095910f.js",
  BASE + "/_expo/static/js/web/index-bea4426cbd3c472c4b19ab3e46ae74bd.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/letter-2b6b3b655c05b6f87a2e2bcae90572f4.js",
  BASE + "/_expo/static/js/web/letter-hunter-96aa2de1a7793d3f8993a1f85dd8bdda.js",
  BASE + "/_expo/static/js/web/loader-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/maze-2335106afa225a92ddd3a8578d9b30cd.js",
  BASE + "/_expo/static/js/web/memory-dd95dabf04da1ecedb82e921f826d52f.js",
  BASE + "/_expo/static/js/web/number-train-036f2638fd55eddd972e667e8903c8ff.js",
  BASE + "/_expo/static/js/web/parent-audio-review-03cc4a6f3cb69b2544704aa0837f5707.js",
  BASE + "/_expo/static/js/web/parent-f4fff46f897bb6cef8f74208af7074b9.js",
  BASE + "/_expo/static/js/web/parent-field-test-f3e36ac1c863b9838fb087202326b2b9.js",
  BASE + "/_expo/static/js/web/parent-studio-123ae453fa6c7c8712d5fc82e2b69e23.js",
  BASE + "/_expo/static/js/web/parent-studio-approvals-3e9fd1faf53870b5a85abba5826c8708.js",
  BASE + "/_expo/static/js/web/parent-studio-record-cdf3f278f28669adb0036cc40c4a529c.js",
  BASE + "/_expo/static/js/web/parent-studio-timing-d787ffacdcae89a574e9126a06e8d0e5.js",
  BASE + "/_expo/static/js/web/path-f771ede8e903b543ca8ebe6627d3ad27.js",
  BASE + "/_expo/static/js/web/phonics-15f533e7178c170d2efeb05f0fd6372a.js",
  BASE + "/_expo/static/js/web/phonics-3f2ce0406abbc7f4f0c4db44a3ef7ba0.js",
  BASE + "/_expo/static/js/web/playApprovedClip-5f453573427abe8b36d5a9ca9aab72f4.js",
  BASE + "/_expo/static/js/web/profile-2c7d8b864b98c30c6587cbdc87126a09.js",
  BASE + "/_expo/static/js/web/progress-e2e52aca06766deea1a0785c5c009a65.js",
  BASE + "/_expo/static/js/web/reading-9d94f48f45edb6950ceaebcdd5bf18b5.js",
  BASE + "/_expo/static/js/web/review-47803512f48a2862db2ece9d7520798e.js",
  BASE + "/_expo/static/js/web/rewards-c365a382245eae31b6c5e5b3a1350dff.js",
  BASE + "/_expo/static/js/web/settings-2af6ed1408fe2ab63f3ab2acf8d2810d.js",
  BASE + "/_expo/static/js/web/shop-37679f807825c839880d1070754388f4.js",
  BASE + "/_expo/static/js/web/speak-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/stories-ee3a4fc05c66355b8f0c71399a0b1701.js",
  BASE + "/_expo/static/js/web/timings-7c8cc0218e02f16f2890b4853050509b.js",
  BASE + "/_expo/static/js/web/word-builder-e3fca00d109b578f4447858edf965177.js",
  BASE + "/_expo/static/js/web/words-4f9daabfc1b6378be497f2d4b9df2108.js",
  BASE + "/_expo/static/js/web/write-596a31d26c59aac947f6fca761609b4a.js",
  BASE + "/_expo/static/js/web/writing-2ac483083b4a504ce26e4b56fa7b0261.js",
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
