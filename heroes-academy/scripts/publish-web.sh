#!/usr/bin/env bash
# نشر نسخة الويب PWA محليًا إلى ../docs (GitHub Pages) — دون أي git push.
# PWA icons (192/512/maskable) + versioned service worker.
# Cycle 1 performance fix: the SW precaches ONLY the app shell (HTML/JS/
# manifest/icons). Audio clips are runtime-cached on first play into a
# stable audio cache (offline after first play / lesson prefetch) — the
# old bulk warm-up of all 2255 clips made first load ~14MB and the app
# looked hung on slow mobile data. A lightweight Arabic loading screen
# with a 15s retry fallback is injected into the shell HTML.
# Updates never touch localStorage/AsyncStorage/IndexedDB, so child
# progress survives app updates (the SW only manages Cache Storage).
set -euo pipefail
cd "$(dirname "$0")/.."
APP_DIR="$(pwd)"
# HA_DOCS_DIR override lets verification builds write to a scratch folder
# without touching the live ../docs (used by Cycle 1 performance work).
DOCS_DIR="${HA_DOCS_DIR:-$(cd .. && pwd)/docs}"
BASE="/Hero"

echo "==> بوابة هوية النسخة (مصدر واحد: src/version.ts)"
APP_VERSION="$(sed -n "s/.*APP_VERSION = '\([^']*\)'.*/\1/p" src/version.ts | head -1)"
JSON_VERSION="$(python3 -c "import json; print(json.load(open('app.json'))['expo']['version'])")"
if [ "$APP_VERSION" != "$JSON_VERSION" ]; then
  echo "انحراف نسخة: src/version.ts=$APP_VERSION مقابل app.json=$JSON_VERSION — أصلح قبل النشر" >&2; exit 1
fi
echo "    النسخة: $APP_VERSION"

echo "==> بوابة قابلية الفك (جولة 7: تفشل النشر تحت 99.5٪)"
DECOD_PY="${HA_CAMEL_PYTHON:-$HOME/workspace/.camel-venv/bin/python}"
[ -x "$DECOD_PY" ] || DECOD_PY=python3
"$DECOD_PY" scripts/check-decodability.py --gate

echo "==> بوابات إعادة التصميم (اجتماع 004): ترتيب الكتاب + عدم الفقدان + صحة المحتوى"
python3 scripts/build-book-index.py
python3 scripts/check-book-order.py
python3 scripts/check-no-loss.py
python3 scripts/validate-content.py > /dev/null && echo "    validate-content OK"

echo "==> بوابة بيان أندرويد (M-H) وتحديث فهرس الدروس الخفيف"
python3 scripts/check-android-manifest.py
python3 scripts/build-recovery-meta.py

echo "==> تصدير نسخة الويب (expo export)"
# Cycle 2 (A2): SDK 52 experimental tree-shaking, env-flagged.
# HA_TREESHAKE=0 disables it (rollback) without code changes.
if [ "${HA_TREESHAKE:-1}" = "1" ]; then
  EXPO_UNSTABLE_TREE_SHAKING=1 EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH=1 npx expo export --platform web
else
  npx expo export --platform web
fi

echo "==> نسخ ملفات dist إلى docs/"
mkdir -p "$DOCS_DIR"
# إزالة مخرجات Expo القديمة فقط (نحافظ على أي ملفات أخرى في docs)
rm -rf "$DOCS_DIR/_expo" "$DOCS_DIR/assets" "$DOCS_DIR/icons" "$DOCS_DIR/audio" "$DOCS_DIR/index.html" "$DOCS_DIR/404.html" "$DOCS_DIR/metadata.json" "$DOCS_DIR/sw.js" "$DOCS_DIR/manifest.webmanifest" "$DOCS_DIR/audio-manifest.json" "$DOCS_DIR/audio-text-manifest.json"
cp "$APP_DIR/dist/index.html" "$DOCS_DIR/index.html"
cp "$APP_DIR/dist/index.html" "$DOCS_DIR/404.html"
cp -r "$APP_DIR/dist/_expo" "$DOCS_DIR/_expo"
[ -f "$APP_DIR/dist/metadata.json" ] && cp "$APP_DIR/dist/metadata.json" "$DOCS_DIR/metadata.json" || true
[ -d "$APP_DIR/dist/assets" ] && cp -r "$APP_DIR/dist/assets" "$DOCS_DIR/assets" || true
[ -f "$APP_DIR/dist/favicon.ico" ] && cp "$APP_DIR/dist/favicon.ico" "$DOCS_DIR/favicon.ico" || true
touch "$DOCS_DIR/.nojekyll"

echo "==> صوت ثابت خارج Metro (اجتماع 005): docs/audio + مانيفستات كسولة"
# clips.ts (9074 require) killed expo export (EMFILE/OOM) and bloated
# first load. Web now serves clip files statically and resolves keys
# via lazy JSON manifests fetched on first audio use (SW-cached).
# Native keeps bundled clips.ts via src/audio/clipSource.ts.
mkdir -p "$DOCS_DIR/audio"
cp "$APP_DIR"/assets/audio/*.ogg "$APP_DIR"/assets/audio/*.mp3 "$DOCS_DIR/audio/"
python3 scripts/build-audio-manifest.py "$DOCS_DIR"
echo "    ملفات صوت ثابتة: $(ls "$DOCS_DIR/audio" | wc -l)"

echo "==> نسخ أيقونات PWA إلى docs/icons/"
mkdir -p "$DOCS_DIR/icons"
for icon in icon-192.png icon-512.png icon-maskable-512.png; do
  if [ ! -f "$APP_DIR/assets/$icon" ]; then
    echo "أيقونة مفقودة: assets/$icon — شغّل: python3 scripts/generate-icons.py" >&2
    exit 1
  fi
  cp "$APP_DIR/assets/$icon" "$DOCS_DIR/icons/$icon"
done

# اكتشاف مسار حزمة JS وإصدار ذاكرة التخزين المؤقت من بصمتها
JS_BUNDLE="$(find "$DOCS_DIR/_expo" -name 'entry-*.js' | head -1 | sed "s#^$DOCS_DIR##")"
if [ -z "$JS_BUNDLE" ]; then echo "لم يتم العثور على حزمة JS" >&2; exit 1; fi
# Cycle 2 (A1): async routes emit extra chunks next to the entry. The
# shell precaches only the scripts index.html loads initially; route
# chunks are runtime-cached on first navigation (and can be prefetched
# per lesson via the SW PREFETCH_URLS message). Cache version hashes
# entry+chunk names so any chunk change busts the shell cache.
CHUNK_LIST="$(cd "$DOCS_DIR" && find _expo/static/js/web -name '*.js' | sort | tr '\n' ' ')"
CACHE_VERSION="$(basename "$JS_BUNDLE" .js | sed 's/^entry-//')-$(printf '%s' "$CHUNK_LIST" | python3 -c 'import sys,hashlib; print(hashlib.sha256(sys.stdin.read().encode()).hexdigest()[:8])')"
echo "==> حزمة JS: $BASE$JS_BUNDLE (cache: heroes-academy-$CACHE_VERSION)"

echo "==> توليد manifest.webmanifest"
cat > "$DOCS_DIR/manifest.webmanifest" <<EOF
{
  "name": "أكاديمية الأبطال",
  "short_name": "الأبطال",
  "description": "تطبيق تعليمي عربي للأطفال: قراءة وحساب وإنجليزية، يعمل دون إنترنت",
  "lang": "ar",
  "dir": "rtl",
  "display": "standalone",
  "start_url": "$BASE/",
  "scope": "$BASE/",
  "theme_color": "#8B5CF6",
  "background_color": "#FFF7E6",
  "icons": [
    { "src": "$BASE/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "$BASE/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "$BASE/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
EOF

echo "==> توليد sw.js (Service Worker)"
BASE="$BASE" JS_BUNDLE="$JS_BUNDLE" CACHE_VERSION="$CACHE_VERSION" CHUNK_LIST="$CHUNK_LIST" DOCS_DIR="$DOCS_DIR" APP_VERSION="$APP_VERSION" python3 <<'PYEOF'
import json, os
from pathlib import Path

base = os.environ["BASE"]
js_bundle = os.environ["JS_BUNDLE"]
cache = "heroes-academy-" + os.environ["CACHE_VERSION"]
docs = Path(os.environ["DOCS_DIR"])

# Cycle 1 performance fix: precache ONLY the app shell. Audio clips are
# runtime-cached on first play (separate stable cache), never warmed on
# install — warming all 2255 clips made first load ~14MB and the app
# looked hung on slow mobile data.
ogg_count = sum(1 for p in docs.rglob("*.ogg") if p.is_file())

# Initial scripts = every local .js referenced by index.html (entry +
# any shared/home chunks the first paint needs). Everything else under
# _expo/static/js/web is a route chunk: runtime-cached, not precached.
import re as _re
_html = (docs / "index.html").read_text(encoding="utf-8")
_initial = []
for _src in _re.findall(r'src="([^"]+\.js)"', _html):
    _rel = _src.replace(base, "", 1) if _src.startswith(base) else _src
    if _rel.startswith("/") and _rel not in _initial:
        _initial.append(_rel)
if js_bundle not in _initial:
    _initial.append(js_bundle)
_all_chunks = ["/" + c for c in os.environ.get("CHUNK_LIST", "").split() if c]
_route_chunks = [c for c in _all_chunks if c not in _initial]
_shell_js = "\n".join(f"  BASE + {json.dumps(c)}," for c in _initial)
_route_js = "\n".join(f"  BASE + {json.dumps(c)}," for c in _route_chunks)

sw = f"""// أكاديمية الأبطال — Service Worker (Cycle 1 performance fix).
// Shell-only precache on install (HTML/JS/manifest/icons). Audio clips
// ({ogg_count} .ogg files on the server) are cached at runtime on first
// play into a stable audio cache that survives app updates, so a clip
// works offline after it has been played (or lesson-prefetched) once.
// Updates replace the shell cache only — localStorage / AsyncStorage /
// IndexedDB (child progress, PIN, settings) are never touched.
const BASE = {json.dumps(base)};
const CACHE = {json.dumps(cache)};
const AUDIO_CACHE = 'heroes-academy-audio-v1';
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
{_shell_js}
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
{_route_js}
];

self.addEventListener('install', (event) => {{
  event.waitUntil((async () => {{
    const c = await caches.open(CACHE);
    // cache:'reload' bypasses the HTTP cache (GitHub Pages serves
    // max-age=600) so a new shell is never precached from stale bytes.
    await c.addAll(APP_SHELL.map((u) => new Request(u, {{ cache: 'reload' }})));
    await self.skipWaiting();
  }})());
}});

self.addEventListener('activate', (event) => {{
  event.waitUntil((async () => {{
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k.startsWith('heroes-academy-') && k !== CACHE && k !== AUDIO_CACHE)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  }})());
}});

function reply(event, payload) {{
  if (event.ports && event.ports[0]) event.ports[0].postMessage(payload);
}}

self.addEventListener('message', (event) => {{
  const data = event.data || {{}};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  // Bounded lesson prefetch: the page may ask to cache a small set of
  // clip URLs (current lesson). Hard cap: 64 URLs per message.
  if (data.type === 'PREFETCH_AUDIO' && Array.isArray(data.urls)) {{
    event.waitUntil((async () => {{
      const c = await caches.open(AUDIO_CACHE);
      const urls = data.urls.slice(0, 64).filter((u) => typeof u === 'string' && (u.includes('/assets/') || u.includes('/audio/')));
      await Promise.allSettled(urls.map(async (u) => {{
        if (await c.match(u, {{ ignoreVary: true }})) return;
        // audioResponse handles the .b64 decode fallback and caches.
        await audioResponse(new Request(u));
      }}));
    }})());
  }}
  // M9: prefetch route/content chunk URLs (per-lesson offline packs).
  // Same-origin app paths only, hard cap 64. Replies {{cached: n}}.
  if (data.type === 'PREFETCH_URLS' && Array.isArray(data.urls)) {{
    event.waitUntil((async () => {{
      const c = await caches.open(CACHE);
      const urls = data.urls.slice(0, 64).filter((u) => typeof u === 'string' && u.startsWith(BASE + '/'));
      let cached = 0;
      await Promise.allSettled(urls.map(async (u) => {{
        if (await c.match(u, {{ ignoreVary: true }})) {{ cached += 1; return; }}
        const res = await fetch(u);
        if (res && res.status === 200) {{ await c.put(u, res); cached += 1; }}
      }}));
      reply(event, {{ cached }});
    }})());
  }}
  // M9: audio-cache size accounting for the parent dashboard.
  // Replies {{entries, bytes}} measured from stored response bodies.
  if (data.type === 'AUDIO_CACHE_STATS') {{
    event.waitUntil((async () => {{
      const c = await caches.open(AUDIO_CACHE);
      const keys = await c.keys();
      let bytes = 0;
      for (const k of keys) {{
        const res = await c.match(k, {{ ignoreVary: true }});
        if (res) bytes += (await res.clone().blob()).size;
      }}
      reply(event, {{ entries: keys.length, bytes }});
    }})());
  }}
  // M9: delete specific cached clips (per-lesson cleanup).
  if (data.type === 'DELETE_AUDIO_URLS' && Array.isArray(data.urls)) {{
    event.waitUntil((async () => {{
      const c = await caches.open(AUDIO_CACHE);
      let deleted = 0;
      for (const u of data.urls.slice(0, 512)) {{
        if (typeof u === 'string' && await c.delete(u, {{ ignoreVary: true }})) deleted += 1;
      }}
      reply(event, {{ deleted }});
    }})());
  }}
  // M9: clear the whole audio cache (parent "free space" action).
  if (data.type === 'CLEAR_AUDIO_CACHE') {{
    event.waitUntil((async () => {{
      const cleared = await caches.delete(AUDIO_CACHE);
      reply(event, {{ cleared }});
    }})());
  }}
}});

const AUDIO_RE = /\\.(?:ogg|mp3|m4a|wav)$/i;
const ASSET_RE = /\\.(?:png|jpe?g|gif|svg|webp|ico|woff2?|ttf|otf|css|js|json)$/i;

async function cacheFirst(req, cacheName) {{
  const c = await caches.open(cacheName);
  const cached = await c.match(req, {{ ignoreVary: true }});
  if (cached) return cached;
  const res = await fetch(req);
  if (res && res.status === 200) await c.put(req, res.clone());
  return res;
}}

// Audio with Range support: media elements send Range requests. Serve
// slices from the cached full file; fetch+cache the full file on miss.
async function audioResponse(req) {{
  const c = await caches.open(AUDIO_CACHE);
  let res = await c.match(req.url, {{ ignoreVary: true }});
  if (!res) {{
    let full = await fetch(req.url);
    if (!full || full.status !== 200) {{
      // Binary-safe publish route: clips shipped as base64 text
      // (<url>.b64) decode here and cache as the real .ogg.
      const b64res = await fetch(req.url + '.b64');
      if (!b64res || b64res.status !== 200) return full;
      const bin = atob((await b64res.text()).replace(/\s+/g, ''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      full = new Response(bytes, {{ status: 200, headers: {{ 'Content-Type': 'audio/ogg' }} }});
    }}
    await c.put(req.url, full.clone());
    res = full;
  }}
  const range = req.headers.get('range');
  if (!range) return res;
  const buf = await res.arrayBuffer();
  const m = /bytes=(\\d+)-(\\d*)/.exec(range);
  if (!m) return new Response(buf, {{ status: 200, headers: res.headers }});
  const start = parseInt(m[1], 10);
  const end = m[2] ? Math.min(parseInt(m[2], 10), buf.byteLength - 1) : buf.byteLength - 1;
  if (start > end) return new Response(null, {{ status: 416, headers: {{ 'Content-Range': 'bytes */' + buf.byteLength }} }});
  const slice = buf.slice(start, end + 1);
  return new Response(slice, {{
    status: 206,
    headers: {{
      'Content-Range': 'bytes ' + start + '-' + end + '/' + buf.byteLength,
      'Accept-Ranges': 'bytes',
      'Content-Type': res.headers.get('Content-Type') || 'audio/ogg',
      'Content-Length': String(slice.byteLength),
    }},
  }});
}}

async function staleWhileRevalidate(req) {{
  const cached = await caches.match(req, {{ ignoreVary: true }});
  const network = fetch(req).then(async (res) => {{
    if (res && res.status === 200) {{
      const copy = res.clone();
      const c = await caches.open(CACHE);
      await c.put(req, copy);
    }}
    return res;
  }}).catch(() => cached);
  return cached || network;
}}

self.addEventListener('fetch', (event) => {{
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(BASE + '/')) return;

  // Navigations: network-first (revalidated, never HTTP-cache-stale),
  // offline fallback to the cached app shell.
  if (req.mode === 'navigate') {{
    event.respondWith((async () => {{
      try {{
        const res = await fetch(req.url, {{ cache: 'no-cache' }});
        if (res && res.status === 200) {{
          const copy = res.clone();
          const c = await caches.open(CACHE);
          await c.put(BASE + '/index.html', copy);
        }}
        return res;
      }} catch (e) {{
        return (await caches.match(BASE + '/index.html')) ||
          (await caches.match(BASE + '/'));
      }}
    }})());
    return;
  }}

  // Audio: runtime CacheFirst on first play (never precached/warmed).
  if (AUDIO_RE.test(url.pathname)) {{
    event.respondWith(audioResponse(req));
    return;
  }}

  // Other app assets (JS/CSS/fonts/images): cache-first, runtime-cached.
  if (url.pathname.startsWith(BASE + '/assets/') ||
      url.pathname.startsWith(BASE + '/_expo/') ||
      url.pathname.startsWith(BASE + '/icons/') ||
      ASSET_RE.test(url.pathname)) {{
    event.respondWith(cacheFirst(req, CACHE).catch(() => caches.match(req, {{ ignoreVary: true }})));
    return;
  }}

  event.respondWith(staleWhileRevalidate(req));
}});
"""
(docs / "sw.js").write_text(sw, encoding="utf-8")
print(f"sw.js: cache={cache} shell={7 + len(_initial)} initial_js={len(_initial)} route_chunks={len(_route_chunks)} precached_audio=0 ogg_on_server={ogg_count}")
PYEOF

echo "==> حقن تسجيل Service Worker وروابط manifest/الأيقونات في index.html و404.html"
for f in "$DOCS_DIR/index.html" "$DOCS_DIR/404.html"; do
  APP_VERSION="$APP_VERSION" python3 - "$f" "$BASE" "$CACHE_VERSION" <<'PYEOF'
import os, sys
path, base = sys.argv[1], sys.argv[2]
build = sys.argv[3] if len(sys.argv) > 3 else ""
html = open(path, encoding='utf-8').read()
# M8: Content-Security-Policy (meta-delivered; GitHub Pages cannot set
# headers). 'unsafe-inline' is required by the inline splash/SW-register
# scripts and RN Web's injected styles; everything else is same-origin.
# frame-ancestors is ignored in meta CSP and therefore omitted.
csp = (
    "default-src 'self'; script-src 'self' 'unsafe-inline'; "
    "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
    "media-src 'self' blob: data:; font-src 'self' data:; "
    "connect-src 'self'; worker-src 'self'; manifest-src 'self'; "
    "object-src 'none'; base-uri 'self'; form-action 'self'"
)
inject = (
    f'<meta http-equiv="Content-Security-Policy" content="{csp}" />'
    f'<link rel="manifest" href="{base}/manifest.webmanifest" />'
    f'<meta name="theme-color" content="#8B5CF6" />'
    f'<link rel="icon" type="image/png" sizes="192x192" href="{base}/icons/icon-192.png" />'
    f'<link rel="apple-touch-icon" href="{base}/icons/icon-192.png" />'
    # Auto-update (2026-12-21 fix: Fariss's device kept serving the old
    # build after publish). updateViaCache:'none' makes the browser
    # revalidate sw.js itself; registration.update() runs on load, on
    # return-to-foreground, and every 30 min; when a new SW takes
    # control the page reloads once so the new bundle actually runs.
    f'<script>window.__HA_BUILD__="{build}";window.__HA_BASE__="{base}";if("serviceWorker" in navigator){{'
    f'var haHadController=!!navigator.serviceWorker.controller;'
    f'navigator.serviceWorker.addEventListener("controllerchange",function(){{'
    f'if(!haHadController)return;'
    f'try{{if(sessionStorage.getItem("ha-sw-reloaded")==="{build}")return;sessionStorage.setItem("ha-sw-reloaded","{build}")}}catch(e){{}}'
    f'location.reload()}});'
    f'window.addEventListener("load",function(){{'
    f'navigator.serviceWorker.register("{base}/sw.js",{{scope:"{base}/",updateViaCache:"none"}}).then(function(reg){{'
    f'function haCheck(){{reg.update().catch(function(){{}})}}'
    f'haCheck();setInterval(haCheck,1800000);'
    f'document.addEventListener("visibilitychange",function(){{if(document.visibilityState==="visible")haCheck()}});'
    f'}}).catch(function(e){{console.warn("SW",e)}})}})}}</script>'
)
if 'manifest.webmanifest' not in html:
    html = html.replace('</head>', inject + '</head>', 1)

# Cycle 1: immediate lightweight loading screen (inline CSS, no external
# assets) so a slow first load never looks like a hang, plus an Arabic
# retry fallback if the JS bundle has not booted within 15 seconds.
if 'ha-loading' not in html:
    splash = (
        '<style>#ha-loading{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#FFF7E6;color:#4C1D95;font-family:system-ui,sans-serif;text-align:center;padding:24px;z-index:9999}'
        '#ha-loading .ha-star{font-size:64px;animation:ha-pulse 1.2s ease-in-out infinite}'
        '@keyframes ha-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}'
        '#ha-loading .ha-title{font-size:26px;font-weight:800}'
        '#ha-loading .ha-msg{font-size:18px;color:#6D28D9}'
        '#ha-loading button{font-size:18px;font-weight:700;padding:12px 28px;border:0;border-radius:999px;background:#8B5CF6;color:#fff}</style>'
        '<div id="ha-loading" dir="rtl" lang="ar"><div class="ha-star">⭐</div>'
        '<div class="ha-title">أكاديمية الأبطال</div>'
        '<div class="ha-msg" id="ha-loading-msg">جاري التحميل… استعد يا بطل 🦸</div>'
        f'<div style="font-size:12px;color:#9CA3AF">إصدار {os.environ.get("APP_VERSION","")} (تجريبي) — بناء {build[:8]}</div>'
        '<div id="ha-loading-retry" style="display:none"><div class="ha-msg">يبدو أن التحميل بطيء. تأكد من الإنترنت ثم حاول مرة أخرى.</div>'
        '<p><button onclick="location.reload()">حاول مرة أخرى</button></p></div></div>'
        '<noscript><div dir="rtl" lang="ar" style="text-align:center;padding:24px">هذا التطبيق يحتاج تفعيل JavaScript ليعمل.</div></noscript>'
        '<script>(function(){var splash=document.getElementById("ha-loading");var root=document.getElementById("root");'
        'function done(){if(splash&&root&&root.children.length>0){splash.remove();return true}return false}'
        'var obs=new MutationObserver(function(){if(done())obs.disconnect()});'
        'if(root)obs.observe(root,{childList:true});'
        'var iv=setInterval(function(){if(done()){clearInterval(iv);obs.disconnect()}},300);'
        'setTimeout(function(){if(!done()){var r=document.getElementById("ha-loading-retry");var m=document.getElementById("ha-loading-msg");if(r)r.style.display="block";if(m)m.textContent="ما زال التحميل جاريًا…"}},15000);})()</script>'
    )
    html = html.replace('</body>', splash + '</body>', 1)
open(path, 'w', encoding='utf-8').write(html)
print('injected:', path)
PYEOF
done

echo "==> تحقق سريع من مخرجات PWA"
python3 - "$DOCS_DIR" <<'PYEOF'
import json, sys
from pathlib import Path
docs = Path(sys.argv[1])
manifest = json.loads((docs / "manifest.webmanifest").read_text(encoding="utf-8"))
assert len(manifest["icons"]) == 3, manifest["icons"]
assert any(i["purpose"] == "maskable" for i in manifest["icons"])
sw = (docs / "sw.js").read_text(encoding="utf-8")
for needle in ("heroes-academy-", "cacheFirst", "navigate", "AUDIO_CACHE", "audioResponse", "localStorage"):
    assert needle in sw, needle
assert "ASSET_URLS" not in sw, "bulk asset warming must stay removed (Cycle 1)"
shell_block = sw.split("const APP_SHELL = [")[1].split("];")[0]
assert ".ogg" not in shell_block, "audio must not be precached"
oggs = list(docs.rglob("*.ogg"))
assert oggs, "no .ogg assets in docs"
# Meeting 005: static audio + lazy manifests must be complete — every
# manifest clip file present under docs/audio, counts matching clips.ts.
aman = json.loads((docs / "audio-manifest.json").read_text(encoding="utf-8"))
tman = json.loads((docs / "audio-text-manifest.json").read_text(encoding="utf-8"))
assert len(aman["clips"]) >= 9000, len(aman["clips"])
missing = [k for k in aman["clips"]
           if not (docs / "audio" / aman["files"].get(k, k + ".ogg")).is_file()]
assert not missing, f"manifest clips missing files: {missing[:5]}"
assert len(tman["ar"]) + len(tman["en"]) >= 8000
assert "__HA_BASE__" in (docs / "index.html").read_text(encoding="utf-8")
print(f"audio manifest OK: clips={len(aman['clips'])} text={len(tman['ar'])+len(tman['en'])} static-audio-files={len(list((docs/'audio').glob('*')))}")
html = (docs / "index.html").read_text(encoding="utf-8")
assert "ha-loading" in html and "جاري التحميل" in html, "loading splash missing"
for needle in ("updateViaCache", "controllerchange", "reg.update()", "__HA_BUILD__"):
    assert needle in html, f"SW auto-update missing: {needle}"
for needle in ("cache: 'reload'", "cache: 'no-cache'"):
    assert needle in sw, f"SW cache-bypass missing: {needle}"
assert "Content-Security-Policy" in html, "CSP meta missing (M8)"
for needle in ("AUDIO_CACHE_STATS", "DELETE_AUDIO_URLS", "CLEAR_AUDIO_CACHE", "PREFETCH_URLS", "ROUTE_CHUNKS"):
    assert needle in sw, f"SW M9/chunk API missing: {needle}"
for chunk in [c for c in sw.split("const ROUTE_CHUNKS = [")[1].split("];")[0].split("'") if c.startswith("/_expo/")]:
    assert (docs / chunk.lstrip("/")).is_file(), f"route chunk missing on disk: {chunk}"
print(f"PWA OK: icons=3 (incl. maskable), ogg assets={len(oggs)} (runtime-cached, not precached), sw.js={len(sw)} bytes")
PYEOF

echo "==> بوابة اختبار اللمس (اجتماع 005: لا زر صوت مفعّل صامت)"
# Headless taps on the built docs (baa, recovery, math, basmala,
# Ash-Shams, parent PIN, instruction-no-TTS). Any enabled-but-silent
# sound button fails the publish — the v0.10.0/v0.11.0 silent-audio
# regression must never ship again. HA_SKIP_TAP_TEST=1 is an explicit
# scratch-build escape only; never use it for a real publish.
if [ "${HA_SKIP_TAP_TEST:-0}" = "1" ]; then
  echo "    تحذير: تم تخطي اختبار اللمس صراحة (HA_SKIP_TAP_TEST=1) — لا تنشر هكذا" >&2
else
  node scripts/tap-test.mjs "$DOCS_DIR"
fi

echo "==> تم. الملفات في $DOCS_DIR (لم يتم تنفيذ git push)"
ls "$DOCS_DIR"
