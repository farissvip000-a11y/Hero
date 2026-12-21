// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (2255 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-6fed937fefe6e7ff6b808e4bd70eb5b0-c0bb46b6";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-6fed937fefe6e7ff6b808e4bd70eb5b0.js",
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
  BASE + "/_expo/static/js/web/[id]-34d58815c6911c93b9de8b7aee5db121.js",
  BASE + "/_expo/static/js/web/[id]-83f49c3c9858faf396429da97f59166f.js",
  BASE + "/_expo/static/js/web/[id]-c75fd0e1d21111bbac8e318bbeba4832.js",
  BASE + "/_expo/static/js/web/[lessonId]-98741239205776633861ecf1b668f3ae.js",
  BASE + "/_expo/static/js/web/[subject]-215ea90bfad927bba96b689bd16d6830.js",
  BASE + "/_expo/static/js/web/[subject]-f6dc09f467c6258a9077af7578e170ab.js",
  BASE + "/_expo/static/js/web/_layout-05edeb7a778edee6239a12c56eb72e91.js",
  BASE + "/_expo/static/js/web/assessment-15c32333d64d2710f9616a0639eddc05.js",
  BASE + "/_expo/static/js/web/clips-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-f13e65b1dc541d4b15b1a6ce50396903.js",
  BASE + "/_expo/static/js/web/count-fe4e8b72f789534be16e4c3917e38655.js",
  BASE + "/_expo/static/js/web/curriculum-arabic-05dcb77c596b6c1af829dc43316c330a.js",
  BASE + "/_expo/static/js/web/daily-d9208fab3dae50c61552380bb609b5fc.js",
  BASE + "/_expo/static/js/web/dialogues-fd4868f8bf027e338eaff3e35d89435b.js",
  BASE + "/_expo/static/js/web/dictation-20c63880080b86f490d8186177f6fa2e.js",
  BASE + "/_expo/static/js/web/fluency-d25b92cc2348c25a358416ea650dbd36.js",
  BASE + "/_expo/static/js/web/harakat-b54bf1aa50226123cd9ca108a99c84e3.js",
  BASE + "/_expo/static/js/web/home-dbdcfb85d381352773e01caed0c6e134.js",
  BASE + "/_expo/static/js/web/index-00e6f03690ffcd77fc3bc62140eccf19.js",
  BASE + "/_expo/static/js/web/index-06921663163d6ecd33e867fafb396179.js",
  BASE + "/_expo/static/js/web/index-091decc5c6652c8f4de22e8f9e0fa963.js",
  BASE + "/_expo/static/js/web/index-202955b3568be94b37bde65c9489cdfc.js",
  BASE + "/_expo/static/js/web/index-3267fcd145f02bc366ffb1ae819af1a0.js",
  BASE + "/_expo/static/js/web/index-9374a80821df790db834553edda2a2df.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/letter-281ef893f44f9cc23d50bb7d79aa55c0.js",
  BASE + "/_expo/static/js/web/letter-hunter-59d370ef30a5719ed1efa0316e6ff2ec.js",
  BASE + "/_expo/static/js/web/loader-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/maze-c10b139929117b10329b8cba96c73c4b.js",
  BASE + "/_expo/static/js/web/memory-cdaffdf603a609d2955b81a0fd8c9b11.js",
  BASE + "/_expo/static/js/web/number-train-9cce93a141e499bccdba5a8929084cfa.js",
  BASE + "/_expo/static/js/web/parent-53a9231d5a09886e9807446fee42ca58.js",
  BASE + "/_expo/static/js/web/parent-audio-review-06a31590d5010d0a67da3d963141edf0.js",
  BASE + "/_expo/static/js/web/parent-field-test-1664396ab56730d101c3bd9cf224e3e4.js",
  BASE + "/_expo/static/js/web/parent-studio-3516c2f244e32c316ad45c955100ac7a.js",
  BASE + "/_expo/static/js/web/parent-studio-approvals-fd206d051687cb09b6e4d26e58a9e0ea.js",
  BASE + "/_expo/static/js/web/parent-studio-record-be1575a3ccc47c977f27eff56fed5d5e.js",
  BASE + "/_expo/static/js/web/parent-studio-timing-8f8d49bdedced9bfa326d185aa490e2b.js",
  BASE + "/_expo/static/js/web/path-18a67277a5297a1a3ff0352b74a081d5.js",
  BASE + "/_expo/static/js/web/phonics-40cc95ff07cb1e616eab1baff406f865.js",
  BASE + "/_expo/static/js/web/phonics-f9895070637b6f78eeac161f2f58be50.js",
  BASE + "/_expo/static/js/web/profile-d1aff86245df58c563730b9f1d0657a7.js",
  BASE + "/_expo/static/js/web/progress-c8ae0cf460b6819146c23a88d48d84c4.js",
  BASE + "/_expo/static/js/web/reading-865e2341e8e04e835bf083f9056819fe.js",
  BASE + "/_expo/static/js/web/review-e9655741e737529daba8416b10daa889.js",
  BASE + "/_expo/static/js/web/rewards-b098c9d4aa11528ba63d797da1c9fb96.js",
  BASE + "/_expo/static/js/web/settings-4be9cecc909987dd4d823a2e79564e4a.js",
  BASE + "/_expo/static/js/web/shop-cf7e0e35c2575be4f34bc3ac8fadaea2.js",
  BASE + "/_expo/static/js/web/stories-d6874da5c84149a7dba769444f6d3d4d.js",
  BASE + "/_expo/static/js/web/timings-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/word-builder-35b7f5f929ea9d19439198053e9ab5bf.js",
  BASE + "/_expo/static/js/web/words-ba445b120157f34bb07eae469fbd2ac0.js",
  BASE + "/_expo/static/js/web/write-56657d736c5c72df293a146c00fe011d.js",
  BASE + "/_expo/static/js/web/writing-b06a86a6b60033d4aa38d2edd140b77d.js",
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
