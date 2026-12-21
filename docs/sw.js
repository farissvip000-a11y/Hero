// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (3684 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-76e3e96fc641363e4135183825d49359-0c63a98f";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-76e3e96fc641363e4135183825d49359.js",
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
  BASE + "/_expo/static/js/web/[id]-37087e3745d6e95727a224a54042153b.js",
  BASE + "/_expo/static/js/web/[id]-bba0f8db692e631195ac42b01cc9b36f.js",
  BASE + "/_expo/static/js/web/[id]-e6179eb65124a4e295cd5d500042287b.js",
  BASE + "/_expo/static/js/web/[lessonId]-854def43cbd687e59a96692553c4a030.js",
  BASE + "/_expo/static/js/web/[subject]-6699165a6f1361ae49c71377994a6412.js",
  BASE + "/_expo/static/js/web/[subject]-717b9099146a42b61fb68caf54874338.js",
  BASE + "/_expo/static/js/web/_layout-5becdaaefc0ad9f00c6eca4bb2ccde0f.js",
  BASE + "/_expo/static/js/web/assessment-e851f5993d3506ff7c120803375f987f.js",
  BASE + "/_expo/static/js/web/clips-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-8038a39177dfbe24891ee27566014822.js",
  BASE + "/_expo/static/js/web/count-b837c328d8bf62d80474631d83a50335.js",
  BASE + "/_expo/static/js/web/curriculum-arabic-b73f0e64cacff124df1c218e65ed4c4c.js",
  BASE + "/_expo/static/js/web/daily-5930d595e258caf9f0e685255284ebd3.js",
  BASE + "/_expo/static/js/web/dialogues-9741679f68dbb480fbc1a86752a91013.js",
  BASE + "/_expo/static/js/web/dictation-ce314e316a75e0e2a298176c1710ad92.js",
  BASE + "/_expo/static/js/web/fluency-27617b9e7f47664256eae17dd22bc7eb.js",
  BASE + "/_expo/static/js/web/harakat-239ea028e51fca97c7f05c3f43eb012f.js",
  BASE + "/_expo/static/js/web/home-7ba248476186afde42f6db68d2e50b1e.js",
  BASE + "/_expo/static/js/web/index-27c9d58c142524619b4d25a683cfe793.js",
  BASE + "/_expo/static/js/web/index-455b922fa36ba29953ab595b5bc88879.js",
  BASE + "/_expo/static/js/web/index-50f6e20e33ae17eedbaccddc7a6b5682.js",
  BASE + "/_expo/static/js/web/index-6fdbc014b9e3725763fee0a4f34049d6.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/index-eb9182d8ab6ff84922e00cced5713bad.js",
  BASE + "/_expo/static/js/web/index-f5706a0803a39b164f3649ae8d100efc.js",
  BASE + "/_expo/static/js/web/letter-adff423f718ae971828983724f427cf1.js",
  BASE + "/_expo/static/js/web/letter-hunter-5bd85fe92f0bae7c1f296204785adb4f.js",
  BASE + "/_expo/static/js/web/loader-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/maze-d44b5d0d4694cd02cfd0e2d13e0a435d.js",
  BASE + "/_expo/static/js/web/memory-e00ced0396909d7883e0979aec433f21.js",
  BASE + "/_expo/static/js/web/number-train-2993d166e6fa0ffd135e5de1a1327dc7.js",
  BASE + "/_expo/static/js/web/parent-59a8dda5de2dc63003af12f5bb63468c.js",
  BASE + "/_expo/static/js/web/parent-audio-review-00acdc59b0142d342275dba36ef7a626.js",
  BASE + "/_expo/static/js/web/parent-field-test-c5002a570ac0153ea1d9aa6aa4777956.js",
  BASE + "/_expo/static/js/web/parent-studio-a398139192fb6251eb06eb568bd9617d.js",
  BASE + "/_expo/static/js/web/parent-studio-approvals-80a8f078ec805d6099bbb44969f4caeb.js",
  BASE + "/_expo/static/js/web/parent-studio-record-7281f8c62dcf0204e42c8e3112392880.js",
  BASE + "/_expo/static/js/web/parent-studio-timing-5ffae67444c96a918463973c3b2fbe9f.js",
  BASE + "/_expo/static/js/web/path-bb6fa26b8aa22b127275175e61ff01cc.js",
  BASE + "/_expo/static/js/web/phonics-ccd21199e790eece2eb8e76d385dbcf5.js",
  BASE + "/_expo/static/js/web/phonics-e348ebee18e1da9120e9ac6467b557a7.js",
  BASE + "/_expo/static/js/web/phonics-feed-b882c67afe6c17328c7dcbb804a8aad8.js",
  BASE + "/_expo/static/js/web/profile-fc091106d9d00d4cb164c7bf0ade7806.js",
  BASE + "/_expo/static/js/web/progress-41af53534f09ce1836e8fefcb1f5a00f.js",
  BASE + "/_expo/static/js/web/reading-37f3b004a936f240cb5524034ee9e853.js",
  BASE + "/_expo/static/js/web/review-386bd361a95eca78ebe0d4dc2fed37ee.js",
  BASE + "/_expo/static/js/web/rewards-e676392ff1e75ab5ac51c94c9ca17db2.js",
  BASE + "/_expo/static/js/web/settings-ba721f84a638d135e1fbcb2e539d14e2.js",
  BASE + "/_expo/static/js/web/shop-d76b25629a3daabed4d5bb06f0c180f6.js",
  BASE + "/_expo/static/js/web/stories-726f0bbf5a5412cc66fd56a029006138.js",
  BASE + "/_expo/static/js/web/timings-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/word-builder-ab46ca0551b6abb4ac9c186622ef4444.js",
  BASE + "/_expo/static/js/web/words-7665c1972f3d275dc5271782cf70fe27.js",
  BASE + "/_expo/static/js/web/write-e953d4cb6eaf087e5bab3cd7c526d4f8.js",
  BASE + "/_expo/static/js/web/writing-2bb865408dc41afe204ce4195f150ad2.js",
];
// Core audio precached at install into AUDIO_CACHE (best-effort).
const CORE_AUDIO = [
  BASE + "/assets/assets/audio/ar_phrase_success.106beb082195f541a72f5807c767c115.ogg",
  BASE + "/assets/assets/audio/ar_phrase_gentle.25fa6d3fc49efb8e545ba493bfe3c5be.ogg",
  BASE + "/assets/assets/audio/ar_phrase_welcome.ebd0822743ee58a6a4e57a7554b18995.ogg",
  BASE + "/assets/assets/audio/ar_phrase_encourage.c41d44d529ce217e842124c69861334b.ogg",
  BASE + "/assets/assets/audio/ar_phrase_celebrate.47c37e52f786a6289985d87ad0ddb440.ogg",
  BASE + "/assets/assets/audio/ar_name_01.e8d7962b89c9e27f74dc0bcdca93a9a2.ogg",
  BASE + "/assets/assets/audio/ar_name_02.e72ef7b880ec5b0fbfd052538276b31e.ogg",
  BASE + "/assets/assets/audio/ar_name_03.c78afd1b9b19d589a72b0c02eca80be9.ogg",
  BASE + "/assets/assets/audio/ar_name_04.d6ff08970512922618ce5a6ebd767144.ogg",
  BASE + "/assets/assets/audio/ar_name_05.626a3e5a7276d6e30de330ff96d4511a.ogg",
  BASE + "/assets/assets/audio/ar_name_06.0575cc8099bd50d1a3874c16cba06fd1.ogg",
  BASE + "/assets/assets/audio/ar_name_07.8d35d3f62bd084c5947061c63cda0c40.ogg",
  BASE + "/assets/assets/audio/ar_name_08.bbc407bb7c6103b89911fecf0ae22d61.ogg",
  BASE + "/assets/assets/audio/ar_name_09.f1843f6afaa7aad1f335ae59f497c3c3.ogg",
  BASE + "/assets/assets/audio/ar_name_10.c5dfa499077b112faec67a7e15002dbc.ogg",
  BASE + "/assets/assets/audio/ar_name_11.4085794548da4b13ece17e20f73cab8a.ogg",
  BASE + "/assets/assets/audio/ar_name_12.1f6e0a8d9211b00430d0ec639c8ca698.ogg",
  BASE + "/assets/assets/audio/ar_name_13.2faf0cf859d175e324bc62b2ac8376cd.ogg",
  BASE + "/assets/assets/audio/ar_name_14.5f4ded67fcbcb40cbfe2a8898b6a9b7f.ogg",
  BASE + "/assets/assets/audio/ar_name_15.f597bfb0c3660aba9fef75f23c7af3b6.ogg",
  BASE + "/assets/assets/audio/ar_name_16.739656a4910a768ffc95f124d510b54f.ogg",
  BASE + "/assets/assets/audio/ar_name_17.5deeca2fca2ccbe5fec9e3353e465e8a.ogg",
  BASE + "/assets/assets/audio/ar_name_18.ef7d81f401132f6fc3158411ba049783.ogg",
  BASE + "/assets/assets/audio/ar_name_19.a320499b49e392a72c2a3758b15be7e0.ogg",
  BASE + "/assets/assets/audio/ar_name_20.c93b40d9bda7be748f040c7bf5258fca.ogg",
  BASE + "/assets/assets/audio/ar_name_21.78680675399fca2f8ce509a39835a884.ogg",
  BASE + "/assets/assets/audio/ar_name_22.19a6f1c53825a3559e898145728fa582.ogg",
  BASE + "/assets/assets/audio/ar_name_23.93d2b3793f6d1a32409c1a016cd3f466.ogg",
  BASE + "/assets/assets/audio/ar_name_24.08f382efa4022a88be592ce895a95ce9.ogg",
  BASE + "/assets/assets/audio/ar_name_25.cf78e83e3dd77ed357071a6618cd57cc.ogg",
  BASE + "/assets/assets/audio/ar_name_26.58460aded1d8c3a709c9528028f211fe.ogg",
  BASE + "/assets/assets/audio/ar_name_27.976a69ea8e5201964f52cfbd83fdd62e.ogg",
  BASE + "/assets/assets/audio/ar_name_28.0270c32c919dfc1a7847fec1c82c6986.ogg",
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // cache:'reload' bypasses the HTTP cache (GitHub Pages serves
    // max-age=600) so a new shell is never precached from stale bytes.
    await c.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'reload' })));
    try {
      const ac = await caches.open(AUDIO_CACHE);
      await Promise.allSettled(CORE_AUDIO.map(async (u) => {
        if (await ac.match(u, { ignoreVary: true })) return;
        const r = await fetch(u);
        if (r && r.status === 200) await ac.put(u, r);
      }));
    } catch (e) { /* core audio precache is best-effort */ }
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
