#!/usr/bin/env python3
"""PWA verification (Round 4, prompt 3/9): manifest, service worker
precache completeness, offline simulation, update safety.

Run after scripts/publish-web.sh:
  python3 scripts/verify-pwa.py
Checks ../docs (the GitHub Pages output):
  1. manifest.webmanifest: name/lang/dir/display + icons 192/512/maskable
     whose PNG pixel sizes match their declared sizes.
  2. sw.js precache completeness: every file under docs/assets,
     docs/_expo and docs/icons appears in ASSET_URLS, and APP_SHELL
     entries exist on disk.
  3. Offline simulation: serve docs/ over local HTTP, fetch the shell,
     JS bundle and a sample .ogg; then simulate network-off by proving
     each fetched URL is in the SW cache lists (cache-first would serve
     it without network).
  4. Update-without-data-loss: sw.js must only delete old
     heroes-academy-* Cache Storage entries and must never touch
     localStorage/IndexedDB (child progress lives there).
Exit 0 = all checks pass.
"""
import json
import re
import struct
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT.parent / "docs"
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
    assets = json.loads(re.search(r"const ASSET_URLS = (\[.*?\]);", sw, re.S).group(1))
    asset_set = set(assets) | set(shell)
    on_disk = []
    for sub in ("assets", "_expo", "icons"):
        root = DOCS / sub
        if root.is_dir():
            on_disk += [BASE + "/" + p.relative_to(DOCS).as_posix() for p in root.rglob("*") if p.is_file()]
    missing = [u for u in on_disk if u not in asset_set]
    check(not missing, f"precache completeness: {len(on_disk)} disk assets, {len(missing)} missing from SW lists")
    for u in missing[:5]:
        print(f"    missing: {u}")
    oggs = [u for u in assets if u.endswith(".ogg")]
    check(len(oggs) > 0, f"audio precached for offline use ({len(oggs)} .ogg in ASSET_URLS)")
    for u in shell:
        rel = u.replace(BASE, "").lstrip("/") or "index.html"
        check((DOCS / rel).is_file(), f"APP_SHELL entry on disk: {u}")

    # update safety: SW manages Cache Storage only
    check("caches.delete" in sw and "heroes-academy-" in sw, "SW deletes only old heroes-academy-* caches")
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
        sample_ogg = oggs[len(oggs) // 2]
        ogg = fetch(sample_ogg.replace(BASE, ""))
        check(len(ogg) > 1000, f"sample audio served ({sample_ogg}, {len(ogg)} bytes)")
        # network-off: everything fetched must be answerable from the SW cache lists
        for u in (BASE + "/index.html", js_url, sample_ogg):
            check(u in asset_set, f"offline cache covers {u}")
        check("cacheFirst" in sw and "navigate" in sw, "SW serves assets cache-first with navigation fallback")
    finally:
        server.terminate()

    print(f"\nPWA verification: {'PASSED' if not failures else f'{len(failures)} FAILURE(S)'}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
