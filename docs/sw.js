// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (2255 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-24675736487beaa050c96071c9efe9d1-e35a573a";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-24675736487beaa050c96071c9efe9d1.js",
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
  BASE + "/_expo/static/js/web/[id]-13dba69820eadf748842ac0024315d97.js",
  BASE + "/_expo/static/js/web/[id]-4cbe96091a3d8b50348fba0393a21572.js",
  BASE + "/_expo/static/js/web/[id]-683fdd4c12c351f7fc9a279db1674eb4.js",
  BASE + "/_expo/static/js/web/[lessonId]-5878ee5a5a5f77e4d3bd1d0d58832c07.js",
  BASE + "/_expo/static/js/web/[subject]-5bed9bd79de9fb3ff21c3b672a0dbc33.js",
  BASE + "/_expo/static/js/web/[subject]-9795306677893e79ecde3a5756d2594f.js",
  BASE + "/_expo/static/js/web/_layout-c922ffaa33b2dfe696698648b71b95d8.js",
  BASE + "/_expo/static/js/web/assessment-73ddb3a1902b686133e995cf23531236.js",
  BASE + "/_expo/static/js/web/clips-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-e442ccf5ad01c899505e0873bffa25d5.js",
  BASE + "/_expo/static/js/web/count-b7083de0349bc382cb2808e936c8d59f.js",
  BASE + "/_expo/static/js/web/curriculum-arabic-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/daily-b0ebeb9d6a8a32a7a396ba9cf94f940a.js",
  BASE + "/_expo/static/js/web/dialogues-057a7b0376a5705b72e8ca7a71efb4ca.js",
  BASE + "/_expo/static/js/web/dictation-b96768a1ea2bc9d683fcc26b27b8f006.js",
  BASE + "/_expo/static/js/web/fluency-e6d2004ae1d3518cdaa754d819830050.js",
  BASE + "/_expo/static/js/web/harakat-19d5819dae554a10371c651e21170f72.js",
  BASE + "/_expo/static/js/web/home-c90ff31af5715497863ec51b8223ffb5.js",
  BASE + "/_expo/static/js/web/index-0b15feace277e8491180fd4a662c79c1.js",
  BASE + "/_expo/static/js/web/index-37dcd9481d34baaa0bc1aa9fb8437d4f.js",
  BASE + "/_expo/static/js/web/index-b87609b22bfa4941269ee5a6e1f9a125.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/index-d67adb700dc8e21041337268fcb9c9fa.js",
  BASE + "/_expo/static/js/web/index-e14909a884d6cd93fcb7abf8404b2466.js",
  BASE + "/_expo/static/js/web/index-e377d887ec00b718accc1a21e32ee43f.js",
  BASE + "/_expo/static/js/web/letter-49d75530a5d7f867ad910eed332fbdf3.js",
  BASE + "/_expo/static/js/web/letter-hunter-7f16aa008f17d2518ab0aea1c366ea16.js",
  BASE + "/_expo/static/js/web/maze-13eb19cd4486282c5a6d5d7e0d5f501b.js",
  BASE + "/_expo/static/js/web/memory-22a24a5f95a4269a1f3cf94c0cc229c3.js",
  BASE + "/_expo/static/js/web/number-train-2a3a965ba1932e81ed76cf2c536a94c0.js",
  BASE + "/_expo/static/js/web/parent-93bc948c21a103de10205b0a11060e5e.js",
  BASE + "/_expo/static/js/web/parent-audio-review-34f23c828f0639840f8ecafbc3e09135.js",
  BASE + "/_expo/static/js/web/parent-field-test-b69bca7bee66b0431531655267ca864d.js",
  BASE + "/_expo/static/js/web/parent-studio-approvals-5dc4ca21156ec35601f1d9d15bdfab60.js",
  BASE + "/_expo/static/js/web/parent-studio-f3545fd8e1176b7374d0716c8688f033.js",
  BASE + "/_expo/static/js/web/parent-studio-record-f96492753046f3b36b97c738930a84c5.js",
  BASE + "/_expo/static/js/web/parent-studio-timing-76f85ad3935d5bfeb213f82e9c45f8b4.js",
  BASE + "/_expo/static/js/web/path-1565fe92d1c626475bdac28c3571d789.js",
  BASE + "/_expo/static/js/web/phonics-3c940c1f28cc764a69ba8bf7188340f6.js",
  BASE + "/_expo/static/js/web/phonics-429724e9148910ca5ac2e27192404f1e.js",
  BASE + "/_expo/static/js/web/playApprovedClip-a22cd26e9f63ca2953d5653c2b08c0bf.js",
  BASE + "/_expo/static/js/web/profile-561b91773efe85d6696c886c080076c8.js",
  BASE + "/_expo/static/js/web/progress-9c95b997e7a7808a03d9dafd57fbcccd.js",
  BASE + "/_expo/static/js/web/reading-7b06b1fa785895daa00b9b05dbc8ec39.js",
  BASE + "/_expo/static/js/web/review-2538e2a4bcbeacb5f267fe85d7ced3bd.js",
  BASE + "/_expo/static/js/web/rewards-fb26f87ba9ccf6be21f6761effe9364e.js",
  BASE + "/_expo/static/js/web/settings-51a705abd75ac8f7de67d134397d129b.js",
  BASE + "/_expo/static/js/web/shop-2ad0842920b447025fac7abb8b910049.js",
  BASE + "/_expo/static/js/web/speak-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/stories-b62ad1a9ddd6bdbb81887139cc3522e7.js",
  BASE + "/_expo/static/js/web/timings-c2fd9007fd40e9dceb0eb7992e9efa2b.js",
  BASE + "/_expo/static/js/web/word-builder-803ea1e90bc29c35c2c97aa7073f11ae.js",
  BASE + "/_expo/static/js/web/words-a023562cde85778e1c0f59086f712212.js",
  BASE + "/_expo/static/js/web/write-082d4af2bbbd5e1053ff4a5f33c86130.js",
  BASE + "/_expo/static/js/web/writing-186485dde03a2c394f20ace3c7da3e01.js",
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
