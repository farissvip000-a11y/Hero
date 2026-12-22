// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (2258 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-3ef901c92a8eebaf2a892354f4560e58-6b9fa83a";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-3ef901c92a8eebaf2a892354f4560e58.js",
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
  BASE + "/_expo/static/js/web/[id]-13c87cd2c55dc531805f7e6a66e6ea5e.js",
  BASE + "/_expo/static/js/web/[id]-7c49bf243ae42d818958943a27388035.js",
  BASE + "/_expo/static/js/web/[id]-bf180b4d0cfdf22799e2ff62164cc3ba.js",
  BASE + "/_expo/static/js/web/[lessonId]-675b5a402ffeea24b2677015538c2561.js",
  BASE + "/_expo/static/js/web/[subject]-538150842f709fe8053795c5501ebbbe.js",
  BASE + "/_expo/static/js/web/[subject]-aebd572c3f155eb585720a5d6b969c1c.js",
  BASE + "/_expo/static/js/web/[subject]-c31d1b6c9e21af526a23744855db0f2c.js",
  BASE + "/_expo/static/js/web/_layout-8d74f593977a097617c98a60a7dc85ca.js",
  BASE + "/_expo/static/js/web/ar-f01-3684cde463a55e3fa357502c5cdedf8e.js",
  BASE + "/_expo/static/js/web/ar-f01-4aeef9b63af725f049dc732e007edcb8.js",
  BASE + "/_expo/static/js/web/ar-f02-5781e67fd974340c113db78f73c55ccd.js",
  BASE + "/_expo/static/js/web/ar-f02-d13fe6e448f728befc70bb748114e17b.js",
  BASE + "/_expo/static/js/web/ar-f03-blending-5ca7ebbf82fb7c022d66c202138509d2.js",
  BASE + "/_expo/static/js/web/ar-f03-blending-b633e2f2ca67f20f0c5f74a312f3aced.js",
  BASE + "/_expo/static/js/web/ar-f04-words-107ad237585b1cf01a26f0b16af4d1a7.js",
  BASE + "/_expo/static/js/web/ar-f04-words-db5148e6582c301cb778310677fede68.js",
  BASE + "/_expo/static/js/web/ar-f05-sentences-69ec8fc92ed996aec9edd354399eee30.js",
  BASE + "/_expo/static/js/web/ar-f05-sentences-b2ae4cc054aeed9fcd00c3a1b7cc8c29.js",
  BASE + "/_expo/static/js/web/ar-f06-dictation-23f38310849c9a95f93b54862fdbf83d.js",
  BASE + "/_expo/static/js/web/ar-f06-dictation-691ad4b84be9e8ba56a409218a37f7fd.js",
  BASE + "/_expo/static/js/web/ar-hamza-forms-68b4d3d28dfc143cc0975200cf0bc07d.js",
  BASE + "/_expo/static/js/web/ar-hamza-forms-79722706f340389d6618ad8766a66550.js",
  BASE + "/_expo/static/js/web/ar-ta-marbuta-16a122e51499775def7d4aabee2cbda5.js",
  BASE + "/_expo/static/js/web/ar-ta-marbuta-ad46b6e6174f6a596e10e75fec8268c8.js",
  BASE + "/_expo/static/js/web/assessment-f4c835abc177c35bc9c8043095e6f9e1.js",
  BASE + "/_expo/static/js/web/clips-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-84fc94cafb6f1721ada42be799f3ebee.js",
  BASE + "/_expo/static/js/web/contentHeavy-f9fa877711b73c623a797b6fa28ba8d8.js",
  BASE + "/_expo/static/js/web/count-e73566e495213ca1e6388bd36b0ab70e.js",
  BASE + "/_expo/static/js/web/curriculum-arabic-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/curriculumContent-92d67068e74bf489eed4402057ffe044.js",
  BASE + "/_expo/static/js/web/daily-10664e1704a3002d95bb0b77f9389b4e.js",
  BASE + "/_expo/static/js/web/dialogues-8f606af33d2487d94733c8c1f26bdece.js",
  BASE + "/_expo/static/js/web/dictation-d5694c4b314fe11b79f9501ac6ad3137.js",
  BASE + "/_expo/static/js/web/en-f01-letters-b437df727b86ebfb2d3ceec77e224f02.js",
  BASE + "/_expo/static/js/web/en-f01-letters-d4a0175d97299fa55039c9d3a8763266.js",
  BASE + "/_expo/static/js/web/en-f02-cvc-4f58ced4d795cfdb3e7a14399506c0c1.js",
  BASE + "/_expo/static/js/web/en-f02-cvc-a1437aea78d75e4653f726b7bcd406a7.js",
  BASE + "/_expo/static/js/web/fluency-26806fb0864ad4ba32558b24ea37066c.js",
  BASE + "/_expo/static/js/web/harakat-a4d5ebab04ca18c5972914e51b972361.js",
  BASE + "/_expo/static/js/web/home-77115dea8496436de3e029fcc3244803.js",
  BASE + "/_expo/static/js/web/ict-1-1-a422fc285e1467ee1008096ae0a4f297.js",
  BASE + "/_expo/static/js/web/ict-1-1-e43adf004257444b80cdf2aa44001bd7.js",
  BASE + "/_expo/static/js/web/ict-3-2-b566d453c0f6b1a23fa0f13645029f6f.js",
  BASE + "/_expo/static/js/web/ict-3-2-ca84c0ec3de10f83c492fa6db289fa97.js",
  BASE + "/_expo/static/js/web/index-0ebfbbb24c3885b6ba8d4f5c4fed3437.js",
  BASE + "/_expo/static/js/web/index-684964cb9e8eec14e8fcf38511037a69.js",
  BASE + "/_expo/static/js/web/index-935ec96ff1085acdef788d6dea23dd78.js",
  BASE + "/_expo/static/js/web/index-952c2dd516f336e9d49a76df1ad7869d.js",
  BASE + "/_expo/static/js/web/index-9eaeabf576938e3587ba185dd13a96f5.js",
  BASE + "/_expo/static/js/web/index-a02ee1e3c5a07441f2528c45e7dda343.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/is-1-h1-d04843aab959203378aee734a1982009.js",
  BASE + "/_expo/static/js/web/is-1-h1-e1327d74b55327e58651374c43acabf6.js",
  BASE + "/_expo/static/js/web/is-2-3-4a8cd94874f06afe328c97fcc6c5cc88.js",
  BASE + "/_expo/static/js/web/is-2-3-4ca33d0046227fc12df56497db6ad3c5.js",
  BASE + "/_expo/static/js/web/lessons-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/letter-327d1b9a2375d7ffbe37b371ce6f2da0.js",
  BASE + "/_expo/static/js/web/letter-hunter-c8519140cb4ab9fcf7dc31b3ea88853a.js",
  BASE + "/_expo/static/js/web/ma-f01-85d557c279dc9df7a8012425819c4f84.js",
  BASE + "/_expo/static/js/web/ma-f01-c2502a352656b9774a93a1dd42e1e010.js",
  BASE + "/_expo/static/js/web/ma-f02-b90243bf4a2d65949583904295cd445d.js",
  BASE + "/_expo/static/js/web/ma-f02-fa4f5ea6c528838256b9456f141d273b.js",
  BASE + "/_expo/static/js/web/ma-f03-027f8e782d4b58e5b75990fd21a177b0.js",
  BASE + "/_expo/static/js/web/ma-f03-da755ba60a2c39a38368f7e3233d6558.js",
  BASE + "/_expo/static/js/web/ma-f04-even-odd-130d2ce2c88099936ab900a1a7a2cf31.js",
  BASE + "/_expo/static/js/web/ma-f04-even-odd-f0c661bddafed87b12a6f4a5b32cc7d9.js",
  BASE + "/_expo/static/js/web/ma-f05-compare-100-a3ceff62fe3f5ba3f39de15f9d9b750e.js",
  BASE + "/_expo/static/js/web/ma-f05-compare-100-ab1f35420a67984e563e1bb64442c91f.js",
  BASE + "/_expo/static/js/web/ma-f06-place-value-1821a9e31cb2c31f964b28dd72c502c6.js",
  BASE + "/_expo/static/js/web/ma-f06-place-value-c929d7576bc42aff4a2aeac1ee9474ed.js",
  BASE + "/_expo/static/js/web/ma-f07-shapes-997538591de772bc284f762b61ffa3f9.js",
  BASE + "/_expo/static/js/web/ma-f07-shapes-f6a0747aa2112e055542bc6f34412c12.js",
  BASE + "/_expo/static/js/web/maze-b8baa0f7e71d75543f0987313da72fd8.js",
  BASE + "/_expo/static/js/web/memory-566bf8aee890635a03d3170c00b27659.js",
  BASE + "/_expo/static/js/web/number-train-67f49e1cc3dda30fe71991fba265f6da.js",
  BASE + "/_expo/static/js/web/parent-2da2cd5c62ab790f2adf4c143991f651.js",
  BASE + "/_expo/static/js/web/parent-audio-review-b71ef2240d8b0b59a35ed3a77cdfaad5.js",
  BASE + "/_expo/static/js/web/parent-field-test-ced8c35e4c2ce11291545d9c3572435c.js",
  BASE + "/_expo/static/js/web/parent-studio-6210fc3c49e1d475a9458cce592c2c8f.js",
  BASE + "/_expo/static/js/web/parent-studio-approvals-8a4f76191948f5594b87939bfba4e4db.js",
  BASE + "/_expo/static/js/web/parent-studio-record-48144314461d5c091c6ed64da9a06aa7.js",
  BASE + "/_expo/static/js/web/parent-studio-timing-5548351294ecde1d3511348a1480e1ed.js",
  BASE + "/_expo/static/js/web/path-e046da02ce3e3455450e4a8fe757a3e5.js",
  BASE + "/_expo/static/js/web/phonics-0984d43b64c11790ffb186b48a9eb4e1.js",
  BASE + "/_expo/static/js/web/phonics-28e8aec252d64456f628792579668ae5.js",
  BASE + "/_expo/static/js/web/playApprovedClip-284f73e25ef2bbbaf8fb2f2bf4dc2957.js",
  BASE + "/_expo/static/js/web/profile-fc2b2f3f2a2764e83c00c4cce088eb6c.js",
  BASE + "/_expo/static/js/web/progress-cf92487f5f4bf25476744da11f1cdbc4.js",
  BASE + "/_expo/static/js/web/questionBank-09f00cee84f779dd8d0dbfc0e2c0eec5.js",
  BASE + "/_expo/static/js/web/reading-3b38c5e0980971348ef170f9a37f31f2.js",
  BASE + "/_expo/static/js/web/review-3d7249c931166c983a29689836347c15.js",
  BASE + "/_expo/static/js/web/rewards-4d8910b688dae63e10295c0f766af374.js",
  BASE + "/_expo/static/js/web/sc-1-1-d7e09b827c41171021a63156fdbcf29a.js",
  BASE + "/_expo/static/js/web/sc-1-1-d99b42ab0cbca6de6fd5405aebfbf4e9.js",
  BASE + "/_expo/static/js/web/sc-1-2-bd71e35b56270bc37f4d7e267b6030e3.js",
  BASE + "/_expo/static/js/web/sc-1-2-c2d12209cbc9414c48154655b44b2bf3.js",
  BASE + "/_expo/static/js/web/sc-1-3-23b6fa2a15e33207631b447e50a1b437.js",
  BASE + "/_expo/static/js/web/sc-1-3-99fb3a4e511add855bf1933ebfa791e3.js",
  BASE + "/_expo/static/js/web/sc-1-4-a40b0e13a5d2e2ddb992bb1c374b3128.js",
  BASE + "/_expo/static/js/web/sc-1-4-b3de341110854ce072f8a20b85b15e82.js",
  BASE + "/_expo/static/js/web/sc-2-1-8591f4fb5e247c0959cb366bc825e341.js",
  BASE + "/_expo/static/js/web/sc-2-1-b888671f00deafc9a2fb2e347e176903.js",
  BASE + "/_expo/static/js/web/sc-2-2-463d89ff262c679e8455d25e24b2abea.js",
  BASE + "/_expo/static/js/web/sc-2-2-6bdbd4e9dffeb1b4284a61243e7fe5d4.js",
  BASE + "/_expo/static/js/web/settings-d8bcbd3377544b0576e3783304b8b206.js",
  BASE + "/_expo/static/js/web/shop-53f7bc28c036acb7fee9302d30f5d546.js",
  BASE + "/_expo/static/js/web/speak-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/stories-32c7dc99ced7b258cedf6b520357c23b.js",
  BASE + "/_expo/static/js/web/studioOverlay-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/timings-96be17878d9fde6a8d6939177db353c5.js",
  BASE + "/_expo/static/js/web/word-builder-960e49565a3473c01122f25a2d2bf283.js",
  BASE + "/_expo/static/js/web/words-f6933c290e0cb571af1682b4490ef1d8.js",
  BASE + "/_expo/static/js/web/write-fb9575bfaaf95ce15bc65ebebdddd495.js",
  BASE + "/_expo/static/js/web/writing-f053c9bc3dd7c1f81a0bfb1a92464ea6.js",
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
