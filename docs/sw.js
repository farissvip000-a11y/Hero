// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (2255 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-3ce6d16c7c464d9c2fe919c010011e0e-a01541fd";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-3ce6d16c7c464d9c2fe919c010011e0e.js",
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
  BASE + "/_expo/static/js/web/[id]-281c77ba5723f42fa13015082b2e64e6.js",
  BASE + "/_expo/static/js/web/[id]-482bfd9b526ceba06416b35acac0e8bf.js",
  BASE + "/_expo/static/js/web/[id]-e2c98323ada16183f8223fb6d1446124.js",
  BASE + "/_expo/static/js/web/[lessonId]-dcce8fc81e274d66395baf95f3554f41.js",
  BASE + "/_expo/static/js/web/[subject]-25d022630c6b5474c01c7c33c8cf0db0.js",
  BASE + "/_expo/static/js/web/[subject]-a1ab502d24107418746f7347e763ef24.js",
  BASE + "/_expo/static/js/web/_layout-ca45bca8960577efa4e08e187a224368.js",
  BASE + "/_expo/static/js/web/assessment-d39bd488ec4ebe8e95bbb4f302e4c639.js",
  BASE + "/_expo/static/js/web/clips-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-aad943e199539e58bcdb53beb42ea7ca.js",
  BASE + "/_expo/static/js/web/count-17ef8c920b3e60d3c948989cba4b4391.js",
  BASE + "/_expo/static/js/web/curriculum-arabic-0a5c37d0f4b51084ef6f70837b8e0c2c.js",
  BASE + "/_expo/static/js/web/daily-d2cfa81845371cf9d22d6f28b1891ebe.js",
  BASE + "/_expo/static/js/web/dialogues-2178f3872ab96ef8be2c8e81a8cca24a.js",
  BASE + "/_expo/static/js/web/dictation-7fb9e4d6251dc4f1409ff17ce7ee9e89.js",
  BASE + "/_expo/static/js/web/fluency-cae27c6aba0cbbee0529744c80b575f6.js",
  BASE + "/_expo/static/js/web/harakat-a700f442e189be60825e9ecc5df142bf.js",
  BASE + "/_expo/static/js/web/home-a179521af4219daac95e5288223047e3.js",
  BASE + "/_expo/static/js/web/index-216da293b1d775b6fdb3db0cecbeece8.js",
  BASE + "/_expo/static/js/web/index-690214cd3c75c9dcea885eeac498d393.js",
  BASE + "/_expo/static/js/web/index-7f7723520e3b92e70ca0c7f4a743f0ea.js",
  BASE + "/_expo/static/js/web/index-a81a6fb16e7be29bf03b6380365b86c5.js",
  BASE + "/_expo/static/js/web/index-b6d67f8436d6a6b1854901a3bc435edb.js",
  BASE + "/_expo/static/js/web/index-c4dd8947b7a428181c609532caa23e4d.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/letter-4d7195d2afb62e03a67593899b250cae.js",
  BASE + "/_expo/static/js/web/letter-hunter-c600e66771f9eec72848da841dd540ce.js",
  BASE + "/_expo/static/js/web/loader-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/maze-42ba5060eeff9e3a8d1d3a79af4e6370.js",
  BASE + "/_expo/static/js/web/memory-939ecfde8754a3965ad0d2dc6e94a822.js",
  BASE + "/_expo/static/js/web/number-train-8e17f5c5c2229afeda31d7aefa041662.js",
  BASE + "/_expo/static/js/web/parent-66b3dda895cd5aea837a9f92d3077443.js",
  BASE + "/_expo/static/js/web/parent-audio-review-4f685a0bbe20f73a7e7a49f916c5fb69.js",
  BASE + "/_expo/static/js/web/parent-field-test-c23152438c109242468de673ce7f0f68.js",
  BASE + "/_expo/static/js/web/parent-studio-7717e967da3ec1bcc909726254d28f5e.js",
  BASE + "/_expo/static/js/web/parent-studio-approvals-6091169b170b32dabf98ec7ec17f324a.js",
  BASE + "/_expo/static/js/web/parent-studio-record-4e1b852c065baf749d28757afd72c74c.js",
  BASE + "/_expo/static/js/web/parent-studio-timing-9f36f9c9ab8fd0b1785dc0ba67c58f68.js",
  BASE + "/_expo/static/js/web/path-dd253cd1fe7e4407d76a89333953f031.js",
  BASE + "/_expo/static/js/web/phonics-d5c2babe7502aaec2751121eada7593f.js",
  BASE + "/_expo/static/js/web/phonics-e659f86e975b805b5f8f2d4eb1732a91.js",
  BASE + "/_expo/static/js/web/playApprovedClip-40097bcb316bde22f4b54f4feab55dab.js",
  BASE + "/_expo/static/js/web/profile-6dc37c9c220b4d2bb3d3e7a07a17e24b.js",
  BASE + "/_expo/static/js/web/progress-2ebaacfbe4167b77ce268a67392bd082.js",
  BASE + "/_expo/static/js/web/reading-97e755a9761b7be4e329b91a9d4ddf47.js",
  BASE + "/_expo/static/js/web/review-f6e39dcd65ac47b2be43796f1fcf410e.js",
  BASE + "/_expo/static/js/web/rewards-bf73a092420a0fb104220dc08a369283.js",
  BASE + "/_expo/static/js/web/settings-60b2499fb4b8f0292a4cd986d2457822.js",
  BASE + "/_expo/static/js/web/shop-b785ea88ed70f7d6591c08ef9d2416af.js",
  BASE + "/_expo/static/js/web/speak-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/stories-5ce1444538adce8da0b6325d5ff515d0.js",
  BASE + "/_expo/static/js/web/timings-a14ea958326318accccb92db304c9d12.js",
  BASE + "/_expo/static/js/web/word-builder-cacf4af9ab10046e0af97bbe36761642.js",
  BASE + "/_expo/static/js/web/words-7ca7e2f78c219dff7207f6866195ed1b.js",
  BASE + "/_expo/static/js/web/write-4120a9fd9f3a30b49060026301e1b759.js",
  BASE + "/_expo/static/js/web/writing-f33ccef7e6d14be84b5b2766d6244ac1.js",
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
