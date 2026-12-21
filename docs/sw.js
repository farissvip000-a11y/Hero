// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (2255 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-bde06236182c62f1e423e3771e2a0ab1-406d4b28";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-bde06236182c62f1e423e3771e2a0ab1.js",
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
  BASE + "/_expo/static/js/web/[id]-439080bde3abcf29716248ed4abdc7b0.js",
  BASE + "/_expo/static/js/web/[id]-6b09de2b93d23da879b9d439ee05f1c0.js",
  BASE + "/_expo/static/js/web/[id]-cbd0c7f672f62268baa3a590cafeb12a.js",
  BASE + "/_expo/static/js/web/[lessonId]-de753745afbc6f0cdd19effb91c58a52.js",
  BASE + "/_expo/static/js/web/[subject]-849ec5cd0ed2acd19880eec1da7c14d5.js",
  BASE + "/_expo/static/js/web/[subject]-c8ac0334e90b5e5e9c8eaf999a81f6f2.js",
  BASE + "/_expo/static/js/web/_layout-1075311763f7c8800fe05831f6de74ac.js",
  BASE + "/_expo/static/js/web/assessment-f500201affc9b0a5c3b0f8eaab8a1330.js",
  BASE + "/_expo/static/js/web/clips-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-394598e988a8c8308f6c49731067cf8f.js",
  BASE + "/_expo/static/js/web/count-74f51ad1dd845a4130f10d02685c37d5.js",
  BASE + "/_expo/static/js/web/daily-ffff93f70a2ad5be167a850502da7157.js",
  BASE + "/_expo/static/js/web/dialogues-6a4782698e97ba424c06aed8e7ba2fa7.js",
  BASE + "/_expo/static/js/web/dictation-c8ed6836345fd23118c245a8ab452970.js",
  BASE + "/_expo/static/js/web/fluency-b85e008007a406068bede25b743c7c78.js",
  BASE + "/_expo/static/js/web/harakat-8fa07182f9da3f9e53acd3cace358961.js",
  BASE + "/_expo/static/js/web/home-37d74adb34002bb13ca70e617c1030dc.js",
  BASE + "/_expo/static/js/web/index-4967f12e6543439f3a9d4cf4c95534be.js",
  BASE + "/_expo/static/js/web/index-6bcd599e199940eb514a31c955d96ad9.js",
  BASE + "/_expo/static/js/web/index-7e0a330a0f003d0bb4e1c7897ed3d580.js",
  BASE + "/_expo/static/js/web/index-89f11bc3d2ea2804915152457d678b1e.js",
  BASE + "/_expo/static/js/web/index-d191ac0d9cf79ffd764e3c9ac32e3a7d.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/index-fd3cb1bf73a8d3861e7ac83f3d20061b.js",
  BASE + "/_expo/static/js/web/letter-ca2e0f4417bf5981fbcf1f790d408a17.js",
  BASE + "/_expo/static/js/web/letter-hunter-ea975612d5407c416ba87b36fb08fc66.js",
  BASE + "/_expo/static/js/web/maze-f0c4ca08b50450e1437ad150c65bbe78.js",
  BASE + "/_expo/static/js/web/memory-5fcb7a084bdd129203c755968509947c.js",
  BASE + "/_expo/static/js/web/number-train-9a60ce76b356eca8af4429091c6ec59a.js",
  BASE + "/_expo/static/js/web/parent-09689aa4446b7aeb24c1a9732a15f592.js",
  BASE + "/_expo/static/js/web/parent-audio-review-8f7a8bff4f82bff5d32f413d13846227.js",
  BASE + "/_expo/static/js/web/parent-field-test-0ea590e616c033802362ffad636356e4.js",
  BASE + "/_expo/static/js/web/path-b637d4c0f1f75a973c2ceeffd5192b5b.js",
  BASE + "/_expo/static/js/web/phonics-a535de485b680842f6f201c13ab29659.js",
  BASE + "/_expo/static/js/web/phonics-a95affd3c4ba995dfef426843ce6616a.js",
  BASE + "/_expo/static/js/web/playApprovedClip-2a5e83a0b297529d3d1519a95013a9f0.js",
  BASE + "/_expo/static/js/web/profile-0ca92849a57da12fb5216a62b623109a.js",
  BASE + "/_expo/static/js/web/progress-d30ca5320e6323f0b59608d07d7b9592.js",
  BASE + "/_expo/static/js/web/reading-7c7d4e1a765fcf76f82ed01be18bbabe.js",
  BASE + "/_expo/static/js/web/review-629f6bf5a6fad79f311072b2bc637607.js",
  BASE + "/_expo/static/js/web/rewards-f019eec745b39db92c61c5d14505b7d1.js",
  BASE + "/_expo/static/js/web/settings-14dd553b28521ce29cca7efdee03fbe3.js",
  BASE + "/_expo/static/js/web/shop-019243aadfc1a891ec954db29080c792.js",
  BASE + "/_expo/static/js/web/speak-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/stories-2eda0c93ae1940077f252fc97d5f1784.js",
  BASE + "/_expo/static/js/web/timings-0b9558cee6855239e5dd175d1ae40f10.js",
  BASE + "/_expo/static/js/web/word-builder-3a49c334081f0549ee74cbd447f279d5.js",
  BASE + "/_expo/static/js/web/words-c9ba3cdc64eeb9b0c0a85aa08fcd45e3.js",
  BASE + "/_expo/static/js/web/write-38a24770651dfee2acc11c348c7799e1.js",
  BASE + "/_expo/static/js/web/writing-29b183d3c9372a1f74d270ba9cb0ed86.js",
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
