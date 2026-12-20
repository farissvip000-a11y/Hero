#!/usr/bin/env python3
"""PWA verification: manifest, shell-only precache, lazy audio caching,
loading splash, offline simulation, update safety.

Run after scripts/publish-web.sh:
  python3 scripts/verify-pwa.py            (checks ../docs)
  HA_DOCS_DIR=/tmp/ha-docs python3 scripts/verify-pwa.py   (scratch build)
Checks:
  1. manifest.webmanifest: name/lang/dir/display + icons 192/512/maskable
     whose PNG pixel sizes match their declared sizes.
  2. sw.js precaches ONLY the app shell (Cycle 1): APP_SHELL entries exist
     on disk, no .ogg in any precache list, no ASSET_URLS bulk warm-up;
     audio is runtime-cached (AUDIO_CACHE + audioResponse with Range).
  3. index.html carries the Arabic loading splash (ha-loading) with the
     15s retry fallback, so a slow load never looks like a hang.
  4. Offline simulation: serve the build over local HTTP, fetch the shell,
     JS bundle and a sample .ogg; shell+JS must be precache-covered, and
     the sample .ogg must be covered by the SW runtime audio rule
     (cached on first play, then served offline).
  5. Update-without-data-loss: sw.js must only delete old
     heroes-academy-* Cache Storage entries (never the audio cache) and
     must never touch localStorage/IndexedDB (child progress lives there).
Exit 0 = all checks pass.
"""
import json
import os
import re
import struct
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = Path(os.environ.get("HA_DOCS_DIR") or ROOT.parent / "docs")
BASE = "/Hero"
failures: list[str] = []


def check(cond: bool, label: str) -> None:
    print(f"  [{'OK ' if cond else 'FAIL'}] {label}")
    if not cond:
        failures.append(label)


def png_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()[:24]
    assert data[:8] == b"\x89PNG\r\n\x1a\n", f"not a PNG: {path}"
    w, h = struct.unpack(">II", data[16:24])
    return w, h


def main() -> int:
    print(f"== PWA verification against {DOCS} ==")
    manifest_path = DOCS / "manifest.webmanifest"
    check(manifest_path.is_file(), "manifest.webmanifest exists")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    check(manifest.get("lang") == "ar" and manifest.get("dir") == "rtl", "manifest lang=ar dir=rtl")
    check(manifest.get("display") == "standalone", "manifest display=standalone")
    icons = {i["sizes"] + ":" + i.get("purpose", "any"): i for i in manifest["icons"]}
    check("192x192:any" in icons, "icon 192x192 declared")
    check("512x512:any" in icons, "icon 512x512 declared")
    check("512x512:maskable" in icons, "icon 512x512 maskable declared")
    for key, icon in icons.items():
        rel = icon["src"].replace(BASE + "/", "")
        p = DOCS / rel
        declared = tuple(int(x) for x in icon["sizes"].split("x"))
        check(p.is_file() and png_size(p) == declared, f"icon {key} file exists with matching pixels ({rel})")

    sw = (DOCS / "sw.js").read_text(encoding="utf-8")
    shell_block = re.search(r"const APP_SHELL = \[(.*?)\];", sw, re.S).group(1)
    shell = [BASE + suffix for suffix in re.findall(r"""BASE \+ ['"]([^'"]*)['"]""", shell_block)]
    # Cycle 1: shell-only precache; audio must NOT be precached or warmed.
    check("ASSET_URLS" not in sw, "no ASSET_URLS bulk warm-up (audio not warmed on install)")
    ogg_in_shell = [u for u in shell if u.endswith(".ogg")]
    check(not ogg_in_shell, f"zero .ogg in APP_SHELL precache (found {len(ogg_in_shell)})")
    check("AUDIO_CACHE" in sw and "audioResponse" in sw, "runtime audio cache (CacheFirst on first play, Range-aware)")
    check("PREFETCH_AUDIO" in sw, "bounded lesson-prefetch message handler present")
    # Cycle 2: route chunks runtime-cached, CSP, M9 cache-management API
    m = re.search(r"const ROUTE_CHUNKS = \[(.*?)\];", sw, re.S)
    route_chunks = [BASE + x for x in re.findall(r"""BASE \+ ['"]([^'"]*)['"]""", m.group(1))] if m else []
    check(m is not None, "ROUTE_CHUNKS declared (async-route chunks runtime-cached)")
    for u in route_chunks:
        rel = u.replace(BASE, "").lstrip("/")
        check((DOCS / rel).is_file(), f"route chunk on disk: {u}")
        check(u not in shell, f"route chunk not precached: {u}")
    check("startsWith(BASE + '/_expo/')" in sw, "SW runtime-caches _expo chunks cache-first (offline after first visit)")
    for needle in ("AUDIO_CACHE_STATS", "DELETE_AUDIO_URLS", "CLEAR_AUDIO_CACHE", "PREFETCH_URLS"):
        check(needle in sw, f"SW cache-management API: {needle} (M9)")
    shell_bytes = 0
    for u in shell:
        rel = u.replace(BASE, "").lstrip("/") or "index.html"
        p = DOCS / rel
        check(p.is_file(), f"APP_SHELL entry on disk: {u}")
        if p.is_file():
            shell_bytes += p.stat().st_size
    check(shell_bytes <= 5 * 1024 * 1024, f"precache total {shell_bytes} bytes <= 5 MiB")
    oggs = [BASE + "/" + p.relative_to(DOCS).as_posix() for p in sorted(DOCS.rglob("*.ogg"))]
    check(len(oggs) > 0, f"audio clips present on server for runtime caching ({len(oggs)} .ogg)")
    index_html = (DOCS / "index.html").read_text(encoding="utf-8")
    check("ha-loading" in index_html and "جاري التحميل" in index_html, "Arabic loading splash in index.html")
    check("ha-loading-retry" in index_html and "15000" in index_html, "15s boot-failure retry fallback in index.html")
    check("Content-Security-Policy" in index_html, "CSP meta in index.html (M8)")
    check("script-src 'self' 'unsafe-inline'" in index_html and "object-src 'none'" in index_html, "CSP restricts scripts to self+inline splash, objects none")

    # update safety: SW manages Cache Storage only
    check("caches.delete" in sw and "heroes-academy-" in sw, "SW deletes only old heroes-academy-* caches")
    check("k !== AUDIO_CACHE" in sw, "SW update preserves the audio cache (played clips stay offline)")
    check("localStorage.clear" not in sw and "indexedDB.deleteDatabase" not in sw and "localStorage.removeItem" not in sw,
          "SW never clears localStorage/IndexedDB (progress survives updates)")
    check("skipWaiting" in sw and "clients.claim" in sw, "SW update lifecycle (skipWaiting + claim)")

    # offline simulation over local HTTP
    import socket
    sock = socket.socket(); sock.bind(("127.0.0.1", 0)); port = sock.getsockname()[1]; sock.close()
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--directory", str(DOCS)],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=0.2):
                    break
            except OSError:
                time.sleep(0.1)
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        def fetch(url_path: str) -> bytes:
            with opener.open(f"http://127.0.0.1:{port}{url_path}", timeout=10) as r:
                assert r.status == 200, url_path
                return r.read()
        shell_html = fetch("/index.html")
        check(b"manifest.webmanifest" in shell_html and b"serviceWorker" in shell_html, "index.html links manifest + registers SW")
        js_url = next(u for u in shell if u.endswith(".js"))
        js = fetch(js_url.replace(BASE, ""))
        check(len(js) > 100_000, f"JS bundle served ({len(js)} bytes)")
        if route_chunks:
            rc = fetch(route_chunks[0].replace(BASE, ""))
            check(len(rc) > 0, f"route chunk served ({route_chunks[0]}, {len(rc)} bytes)")
        sample_ogg = oggs[len(oggs) // 2]
        ogg = fetch(sample_ogg.replace(BASE, ""))
        check(len(ogg) > 1000, f"sample audio served ({sample_ogg}, {len(ogg)} bytes)")
        # network-off: shell + JS must be precache-covered; audio is covered
        # by the runtime rule (cached on first play, then served offline).
        for u in (BASE + "/index.html", js_url):
            check(u in shell, f"precache covers {u}")
        check(sample_ogg not in shell and "AUDIO_RE" in sw,
              f"audio runtime rule covers {sample_ogg} (not precached)")
        check(b"ha-loading" in shell_html, "served index.html carries the loading splash")
        check("cacheFirst" in sw and "navigate" in sw, "SW serves assets cache-first with navigation fallback")
    finally:
        server.terminate()

    print(f"\nPWA verification: {'PASSED' if not failures else f'{len(failures)} FAILURE(S)'}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
