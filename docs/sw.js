// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// (8821 .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = "/Hero";
const CACHE = "heroes-academy-8700428ec56a938b141f2bef964e0945-22d5d8c7";
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + "/_expo/static/js/web/entry-8700428ec56a938b141f2bef964e0945.js",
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
  BASE + "/_expo/static/js/web/[id]-d3f2093f0762369d3c9dbf0fc422aacf.js",
  BASE + "/_expo/static/js/web/[id]-e069c0beca03161e0c3bbeee81234d8f.js",
  BASE + "/_expo/static/js/web/[id]-e6da3d12bd2d158df708d88205e2b455.js",
  BASE + "/_expo/static/js/web/[lessonId]-3bb16dc49ff6aaee03af0f08856055cd.js",
  BASE + "/_expo/static/js/web/[subject]-95faa71d55e61c13974da8a59c047a14.js",
  BASE + "/_expo/static/js/web/[subject]-c4699d05ee175b1e81a33ca31a88d0a0.js",
  BASE + "/_expo/static/js/web/[subject]-d54f627a123027ba5df235102534df7c.js",
  BASE + "/_expo/static/js/web/_layout-66555312ac205692804b312ef684b353.js",
  BASE + "/_expo/static/js/web/ar-f01-1fe6dda5f129be1de65793cedb8d4c08.js",
  BASE + "/_expo/static/js/web/ar-f01-95d8f8e4e5538c52e2a53210cba339a1.js",
  BASE + "/_expo/static/js/web/ar-f02-760a693c0465da63c1fb09e2ec7a12c0.js",
  BASE + "/_expo/static/js/web/ar-f02-cb35a3fbf04cbd1fe392358337eb76e0.js",
  BASE + "/_expo/static/js/web/ar-f03-blending-2144ae409442a83d0eec157c74f758f4.js",
  BASE + "/_expo/static/js/web/ar-f03-blending-3875045f987a0008113f7870107bcc5c.js",
  BASE + "/_expo/static/js/web/ar-f04-words-8d54140601efb6c3055d7c1f73fd3727.js",
  BASE + "/_expo/static/js/web/ar-f04-words-a78432aee7a32d561bb355e7155625ce.js",
  BASE + "/_expo/static/js/web/ar-f05-sentences-a125e69c7b5c70189fe4e1d8f72f4df6.js",
  BASE + "/_expo/static/js/web/ar-f05-sentences-ccbdb7e029f1c4b11d18d5df5b512b27.js",
  BASE + "/_expo/static/js/web/ar-f06-dictation-c86afcffa4540aca7f29f35f85d27115.js",
  BASE + "/_expo/static/js/web/ar-f06-dictation-fd7d0cc37ebb5feec29fab39a6b5a26a.js",
  BASE + "/_expo/static/js/web/ar-hamza-forms-006af9ad9cd6a4a7210d6731974404c7.js",
  BASE + "/_expo/static/js/web/ar-hamza-forms-e0aee99586dd8a38212dfbfd66cbdf56.js",
  BASE + "/_expo/static/js/web/ar-ta-marbuta-23f0448c6567cb717ea02a88c097600f.js",
  BASE + "/_expo/static/js/web/ar-ta-marbuta-95c43d26c037b07f825d764b412f42eb.js",
  BASE + "/_expo/static/js/web/assessment-603f99eee67becc300859c510c63fc03.js",
  BASE + "/_expo/static/js/web/clipSource-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/connection-391f9ede347b09b0bdf6ab47064bd429.js",
  BASE + "/_expo/static/js/web/contentHeavy-00bcfc9e28dc5e5e199bba9e0e3b30c2.js",
  BASE + "/_expo/static/js/web/count-bfe6f268f7a39c5942385bb8c3de5b2c.js",
  BASE + "/_expo/static/js/web/curriculum-arabic-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/curriculumContent-853ef44d2e97c5b2c5380aea6579cb74.js",
  BASE + "/_expo/static/js/web/daily-a9b5735888a78c23d04aea712ada88ab.js",
  BASE + "/_expo/static/js/web/dialogues-eea9ec2d2d42070fe31d1e5e94ecb484.js",
  BASE + "/_expo/static/js/web/dictation-8e0f9295e3c3a3b916342b65bc8feaf0.js",
  BASE + "/_expo/static/js/web/en-f01-letters-ccb1727b27583f0b95cd9ce93981ffd8.js",
  BASE + "/_expo/static/js/web/en-f01-letters-dda8ab348892309a4891fff56dc21db1.js",
  BASE + "/_expo/static/js/web/en-f02-cvc-52db70b8cc418df1a40da7eef123c226.js",
  BASE + "/_expo/static/js/web/en-f02-cvc-ecc2a9149fb73a8faa33d4b050861a87.js",
  BASE + "/_expo/static/js/web/fluency-c67cc1d2116b2e2d8031858560b5f1c5.js",
  BASE + "/_expo/static/js/web/harakat-263eb75bfa62821a562705d15c555241.js",
  BASE + "/_expo/static/js/web/home-c4971892e3aab733beb5e1f74143eaac.js",
  BASE + "/_expo/static/js/web/ict-1-1-231af3b3c96c12ffaf83196f809dd196.js",
  BASE + "/_expo/static/js/web/ict-1-1-8529234943e0583354636ece87a71b61.js",
  BASE + "/_expo/static/js/web/ict-3-2-75280b82599d0bd41c68517157bbeb71.js",
  BASE + "/_expo/static/js/web/ict-3-2-c18ae49506bd22bd5e233f6eb4593e88.js",
  BASE + "/_expo/static/js/web/index-67f90fb4c115d26c7360d94f615f9fd9.js",
  BASE + "/_expo/static/js/web/index-69f57c689b77864b4cd8cf930df223df.js",
  BASE + "/_expo/static/js/web/index-9c9b4fc5b32c22f74e1f222a7fd88f09.js",
  BASE + "/_expo/static/js/web/index-b610d5b979594df994aafbccbce9a27f.js",
  BASE + "/_expo/static/js/web/index-c522de7d50ce5512fc2fb20a7e4a4b92.js",
  BASE + "/_expo/static/js/web/index-cbfacb6472a5b418268b198180329f97.js",
  BASE + "/_expo/static/js/web/index-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/is-1-h1-2b33bef212ff65160e55972fe95c1ff2.js",
  BASE + "/_expo/static/js/web/is-1-h1-6b1769b4b9641e2387e9191f02e8eb8b.js",
  BASE + "/_expo/static/js/web/is-1-h2-051c5bd082da524cfa74f85023643a3a.js",
  BASE + "/_expo/static/js/web/is-1-h2-de76d287f6e9e32d1aaa554295bdf40d.js",
  BASE + "/_expo/static/js/web/is-1-h3-37a3c4ef533291d3f88077132727ccb1.js",
  BASE + "/_expo/static/js/web/is-1-h3-94304e277dbb80dc957cacdc11b77b4a.js",
  BASE + "/_expo/static/js/web/is-1-h4-38421a04b2185c8419ebda2a6fe89d3e.js",
  BASE + "/_expo/static/js/web/is-1-h4-ab60e3e2ee3c82c6dd45f476831f0962.js",
  BASE + "/_expo/static/js/web/is-1-h5-086629eb18dc76837d760ddabed57abd.js",
  BASE + "/_expo/static/js/web/is-1-h5-9aa196a229c47fcbd2c36b675f845df1.js",
  BASE + "/_expo/static/js/web/is-1-t1-0b89880dff9014e3ddc531a8d1ed287b.js",
  BASE + "/_expo/static/js/web/is-1-t1-4c70fba7bda3596206803d1d6776d449.js",
  BASE + "/_expo/static/js/web/is-1-t2-23f00cdd60457f7d82c5bf6b2b7f2b7a.js",
  BASE + "/_expo/static/js/web/is-1-t2-cbbf4b50bbc6b23c47c6221197faa29e.js",
  BASE + "/_expo/static/js/web/is-1-t3-134a2909716622bfc673e2661906b120.js",
  BASE + "/_expo/static/js/web/is-1-t3-bcb23dce5fab06c0be9a32d22c430f22.js",
  BASE + "/_expo/static/js/web/is-2-3-1a55832af4dde404df05419b78c1364b.js",
  BASE + "/_expo/static/js/web/is-2-3-98b06ba892f149c2ad114adc91ea3efa.js",
  BASE + "/_expo/static/js/web/lessons-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/letter-323ad0b3263fd7f04feffa11206b61d9.js",
  BASE + "/_expo/static/js/web/letter-hunter-30be7bade4b3a7604e14762a3a9ff7af.js",
  BASE + "/_expo/static/js/web/ma-f01-640c07b31b794cae381a69870f881613.js",
  BASE + "/_expo/static/js/web/ma-f01-83c309b27ff64067e233c0b4270f7a91.js",
  BASE + "/_expo/static/js/web/ma-f02-8297b873b0657f3d40fa22c966d0fd7f.js",
  BASE + "/_expo/static/js/web/ma-f02-f9d7f019fa32c14d52607dece6b8f9b4.js",
  BASE + "/_expo/static/js/web/ma-f03-6374940a32820396c07c6a8821ab780b.js",
  BASE + "/_expo/static/js/web/ma-f03-fd0515e86535061556c5c4f27a795bda.js",
  BASE + "/_expo/static/js/web/ma-f04-even-odd-1011c6e6caa78a78fb5dfc7f3cde7de8.js",
  BASE + "/_expo/static/js/web/ma-f04-even-odd-3d8a1593e7288164b6382970bda6c6a4.js",
  BASE + "/_expo/static/js/web/ma-f05-compare-100-0f390c2572340c74df9e47e3caa8ae2f.js",
  BASE + "/_expo/static/js/web/ma-f05-compare-100-cf816ff7ccdd218342ca6b7f4e6524a1.js",
  BASE + "/_expo/static/js/web/ma-f06-place-value-70ecfc63e81f03b893e6a81a6f5620e1.js",
  BASE + "/_expo/static/js/web/ma-f06-place-value-7cfd35b7f94dc5e51b39a03774defa52.js",
  BASE + "/_expo/static/js/web/ma-f07-shapes-4d93ce2f3e27ac28c7c4321fc98888c4.js",
  BASE + "/_expo/static/js/web/ma-f07-shapes-e622a907e6ef5903e398a21d6b810d91.js",
  BASE + "/_expo/static/js/web/maze-0e5e1b93aa2d7bc3c357de8722c31b8b.js",
  BASE + "/_expo/static/js/web/memory-85cc42d93bcc06cf5c0bd14473e52d7f.js",
  BASE + "/_expo/static/js/web/number-train-90c20a8cd2ba58947bef016ecac904fc.js",
  BASE + "/_expo/static/js/web/parent-28fb7b029ea34a4eaf6dcd8929386755.js",
  BASE + "/_expo/static/js/web/parent-audio-review-7151c653c262e1ff62533f37c7347221.js",
  BASE + "/_expo/static/js/web/parent-field-test-38389a5e684f085f517d8c229ff8f454.js",
  BASE + "/_expo/static/js/web/parent-studio-85a59ad01e261e7740c8deada5216674.js",
  BASE + "/_expo/static/js/web/parent-studio-approvals-a901b57f25a0309c10c702a0305d617c.js",
  BASE + "/_expo/static/js/web/parent-studio-lesson-f9bee3f0bb41dafe0cbef41f56422b07.js",
  BASE + "/_expo/static/js/web/parent-studio-record-a665aa31f83f4a9d6ab3acb7cdef35ef.js",
  BASE + "/_expo/static/js/web/parent-studio-timing-0ddf95adb0f909a3630682414345580f.js",
  BASE + "/_expo/static/js/web/path-592518487f3d8dccc8efe530a68252e1.js",
  BASE + "/_expo/static/js/web/phonics-c5df706f2c328e6bb1b2e7d8426d093a.js",
  BASE + "/_expo/static/js/web/phonics-e393a354c9c401c77704ee293a173545.js",
  BASE + "/_expo/static/js/web/playApprovedClip-f4bc34c5f0766dd0ae5b7a0fadd99d7e.js",
  BASE + "/_expo/static/js/web/profile-6fda48c65da3c21c19de5c797256053e.js",
  BASE + "/_expo/static/js/web/progress-da6ac8ad1b8b89df9716d5405b54cb64.js",
  BASE + "/_expo/static/js/web/questionBank-e924839f4aad696e5690536d3930aff4.js",
  BASE + "/_expo/static/js/web/quranParentReview-20969b2befefa82be58672de0588ec08.js",
  BASE + "/_expo/static/js/web/quranQueue-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/reading-36eaae71c072282b7041f5b8a9489dba.js",
  BASE + "/_expo/static/js/web/review-af8e2b1a9650b4dca0f6a4087c9021f3.js",
  BASE + "/_expo/static/js/web/rewards-77696ca83bc02cbe5a02001475ea70bc.js",
  BASE + "/_expo/static/js/web/sc-1-1-34cf9d450a11adadcfaafebbf440ce5a.js",
  BASE + "/_expo/static/js/web/sc-1-1-cd38a3606aede5366ab6c93b663c9132.js",
  BASE + "/_expo/static/js/web/sc-1-2-11897204f417aebd5b6c0afa314e7a60.js",
  BASE + "/_expo/static/js/web/sc-1-2-450c68b6b28664670a5c3b7babd9a2b1.js",
  BASE + "/_expo/static/js/web/sc-1-3-6e694d0604e7335bc037cc128d0b14db.js",
  BASE + "/_expo/static/js/web/sc-1-3-fbf3f4c844bafef19a552ef952b0b6ce.js",
  BASE + "/_expo/static/js/web/sc-1-4-38a9a187ac487ee25e6b8fee38fb96ca.js",
  BASE + "/_expo/static/js/web/sc-1-4-92b6f10333370e5bd55e5f43709f8021.js",
  BASE + "/_expo/static/js/web/sc-2-1-57c340ee67e7de05342c79299542096e.js",
  BASE + "/_expo/static/js/web/sc-2-1-efb8a66223df9740c259187f6c82d965.js",
  BASE + "/_expo/static/js/web/sc-2-2-c04a988ed1c49b84d6e0d1508f99a107.js",
  BASE + "/_expo/static/js/web/sc-2-2-de89588c7ad8e955c52efb0e9247b42e.js",
  BASE + "/_expo/static/js/web/settings-85f01efeb040211773bf93cc1f45d3e8.js",
  BASE + "/_expo/static/js/web/shop-c2e8102ad565a00c1ae30c6a5960ad77.js",
  BASE + "/_expo/static/js/web/speak-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/stories-b74329b2d1b5ebb9a59fbc40bd28ff69.js",
  BASE + "/_expo/static/js/web/studioOverlay-d41d8cd98f00b204e9800998ecf8427e.js",
  BASE + "/_expo/static/js/web/timings-78bb0e6e7fcf0dddf7f6cad04bbd5023.js",
  BASE + "/_expo/static/js/web/word-builder-2644f061a20d0d477c41704cb76fde93.js",
  BASE + "/_expo/static/js/web/words-3926e050c7e2e049c5cd5bd5b14051f0.js",
  BASE + "/_expo/static/js/web/write-6e44715ec983530232e5ab47f41b450e.js",
  BASE + "/_expo/static/js/web/writing-4809ef87a671947d463b0b664cfcd8ae.js",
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
      const urls = data.urls.slice(0, 64).filter((u) => typeof u === 'string' && (u.includes('/assets/') || u.includes('/audio/')));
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
