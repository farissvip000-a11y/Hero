#!/usr/bin/env bash
# نشر نسخة الويب PWA محليًا إلى ../docs (GitHub Pages) — دون أي git push.
# Round 2 (prompt 6): PWA icons (192/512/maskable), versioned service worker
# that precaches the app shell + icons and warms the full asset cache
# (JS/CSS/fonts/images AND all .ogg audio) so the installed PWA works fully
# offline. Updates never touch localStorage/AsyncStorage/IndexedDB, so child
# progress survives app updates (the SW only manages Cache Storage).
set -euo pipefail
cd "$(dirname "$0")/.."
APP_DIR="$(pwd)"
DOCS_DIR="$(cd .. && pwd)/docs"
BASE="/Hero"

echo "==> تصدير نسخة الويب (expo export)"
npx expo export --platform web

echo "==> نسخ ملفات dist إلى docs/"
mkdir -p "$DOCS_DIR"
# إزالة مخرجات Expo القديمة فقط (نحافظ على أي ملفات أخرى في docs)
rm -rf "$DOCS_DIR/_expo" "$DOCS_DIR/assets" "$DOCS_DIR/icons" "$DOCS_DIR/index.html" "$DOCS_DIR/404.html" "$DOCS_DIR/metadata.json" "$DOCS_DIR/sw.js" "$DOCS_DIR/manifest.webmanifest"
cp "$APP_DIR/dist/index.html" "$DOCS_DIR/index.html"
cp "$APP_DIR/dist/index.html" "$DOCS_DIR/404.html"
cp -r "$APP_DIR/dist/_expo" "$DOCS_DIR/_expo"
[ -f "$APP_DIR/dist/metadata.json" ] && cp "$APP_DIR/dist/metadata.json" "$DOCS_DIR/metadata.json" || true
[ -d "$APP_DIR/dist/assets" ] && cp -r "$APP_DIR/dist/assets" "$DOCS_DIR/assets" || true
[ -f "$APP_DIR/dist/favicon.ico" ] && cp "$APP_DIR/dist/favicon.ico" "$DOCS_DIR/favicon.ico" || true
touch "$DOCS_DIR/.nojekyll"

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
CACHE_VERSION="$(basename "$JS_BUNDLE" .js | sed 's/^entry-//')"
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
BASE="$BASE" JS_BUNDLE="$JS_BUNDLE" CACHE_VERSION="$CACHE_VERSION" DOCS_DIR="$DOCS_DIR" python3 <<'PYEOF'
import json, os
from pathlib import Path

base = os.environ["BASE"]
js_bundle = os.environ["JS_BUNDLE"]
cache = "heroes-academy-" + os.environ["CACHE_VERSION"]
docs = Path(os.environ["DOCS_DIR"])

# Full asset list (audio, images, fonts, JS/CSS) for offline warm-up.
asset_urls = []
for sub in ("assets", "_expo", "icons"):
    root = docs / sub
    if root.is_dir():
        for p in sorted(root.rglob("*")):
            if p.is_file():
                asset_urls.append(base + "/" + p.relative_to(docs).as_posix())
ogg_count = sum(1 for u in asset_urls if u.endswith(".ogg"))

sw = f"""// أكاديمية الأبطال — Service Worker (round 2).
// Offline-first: app shell precached on install; every asset (incl. all
// {ogg_count} .ogg audio clips) warmed into the same versioned cache, then
// served cache-first. Updates replace Cache Storage only — localStorage /
// AsyncStorage / IndexedDB (child progress, PIN, settings) are never touched,
// so progress survives PWA updates.
const BASE = {json.dumps(base)};
const CACHE = {json.dumps(cache)};
const APP_SHELL = [
  BASE + '/',
  BASE + '/index.html',
  BASE + {json.dumps(js_bundle)},
  BASE + '/manifest.webmanifest',
  BASE + '/favicon.ico',
  BASE + '/icons/icon-192.png',
  BASE + '/icons/icon-512.png',
  BASE + '/icons/icon-maskable-512.png',
];
const ASSET_URLS = {json.dumps(asset_urls)};

self.addEventListener('install', (event) => {{
  event.waitUntil((async () => {{
    const c = await caches.open(CACHE);
    await c.addAll(APP_SHELL);
    // Warm the full asset cache (audio included) in chunks; a single failed
    // asset must not abort the install — it will be cached on first use.
    for (let i = 0; i < ASSET_URLS.length; i += 50) {{
      await Promise.allSettled(ASSET_URLS.slice(i, i + 50).map((u) => c.add(u)));
    }}
    await self.skipWaiting();
  }})());
}});

self.addEventListener('activate', (event) => {{
  event.waitUntil((async () => {{
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k.startsWith('heroes-academy-') && k !== CACHE)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  }})());
}});

self.addEventListener('message', (event) => {{
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
}});

const ASSET_RE = /\\.(?:ogg|mp3|m4a|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|otf|css|js|json)$/i;

async function cacheFirst(req) {{
  const cached = await caches.match(req, {{ ignoreVary: true }});
  if (cached) return cached;
  const res = await fetch(req);
  // Cache only full 200 responses (never 206 range fragments).
  if (res && res.status === 200) {{
    const copy = res.clone();
    const c = await caches.open(CACHE);
    await c.put(req, copy);
  }}
  return res;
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

  // Navigations: network-first, offline fallback to the cached app shell.
  if (req.mode === 'navigate') {{
    event.respondWith((async () => {{
      try {{
        const res = await fetch(req);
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

  // App assets (JS/CSS/fonts/images/audio): cache-first, runtime-cached.
  if (url.pathname.startsWith(BASE + '/assets/') ||
      url.pathname.startsWith(BASE + '/_expo/') ||
      url.pathname.startsWith(BASE + '/icons/') ||
      ASSET_RE.test(url.pathname)) {{
    event.respondWith(cacheFirst(req).catch(() => caches.match(req, {{ ignoreVary: true }})));
    return;
  }}

  event.respondWith(staleWhileRevalidate(req));
}});
"""
(docs / "sw.js").write_text(sw, encoding="utf-8")
print(f"sw.js: cache={cache} shell=8 assets={len(asset_urls)} ogg={ogg_count}")
PYEOF

echo "==> حقن تسجيل Service Worker وروابط manifest/الأيقونات في index.html و404.html"
for f in "$DOCS_DIR/index.html" "$DOCS_DIR/404.html"; do
  python3 - "$f" "$BASE" <<'PYEOF'
import sys
path, base = sys.argv[1], sys.argv[2]
html = open(path, encoding='utf-8').read()
inject = (
    f'<link rel="manifest" href="{base}/manifest.webmanifest" />'
    f'<meta name="theme-color" content="#8B5CF6" />'
    f'<link rel="icon" type="image/png" sizes="192x192" href="{base}/icons/icon-192.png" />'
    f'<link rel="apple-touch-icon" href="{base}/icons/icon-192.png" />'
    f'<script>if("serviceWorker" in navigator){{window.addEventListener("load",function(){{navigator.serviceWorker.register("{base}/sw.js",{{scope:"{base}/"}}).catch(function(e){{console.warn("SW",e)}})}})}}</script>'
)
if 'manifest.webmanifest' not in html:
    html = html.replace('</head>', inject + '</head>', 1)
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
for needle in ("heroes-academy-", "cacheFirst", "navigate", "ASSET_URLS", "localStorage"):
    assert needle in sw, needle
oggs = list(docs.rglob("*.ogg"))
assert oggs, "no .ogg assets in docs"
print(f"PWA OK: icons=3 (incl. maskable), ogg assets={len(oggs)}, sw.js={len(sw)} bytes")
PYEOF

echo "==> تم. الملفات في $DOCS_DIR (لم يتم تنفيذ git push)"
ls "$DOCS_DIR"
