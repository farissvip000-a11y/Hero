#!/usr/bin/env python3
"""Bundle/precache budget guard (Cycle 1 + Cycle 2 performance).

Fails (exit 1) if a web build regresses to the heavy first load that made
the app look hung on Fariss's phone:
  - initial JS (entry + initial chunks in APP_SHELL) raw <= 4.5 MiB
  - initial JS gzip            <= INITIAL_JS_GZIP_MAX (tightened per cycle)
  - SW precache (APP_SHELL)    <= 5 MiB total
  - route chunks exist on disk and stay OUT of the precache
  - audio warmed on install    == 0 clips (no .ogg in any precache list,
                                   no ASSET_URLS bulk warm-up in sw.js)
  - loading splash present in index.html (id="ha-loading")

Usage:
  python3 scripts/check-bundle-budget.py [--docs DIR]
DIR defaults to $HA_DOCS_DIR or ../docs (the GitHub Pages output).
Sizes use MiB (1024*1024). Run after scripts/publish-web.sh.
"""
import argparse
import gzip
import json
import os
import re
import sys
from pathlib import Path

MIB = 1024 * 1024
ENTRY_JS_MAX = 4.5 * MIB
# Cycle 2: initial-JS gzip ceiling (entry + initial chunks). Cycle 1
# measured 751,328 gzip for the single entry; deputy target is 250,000.
# Tightened after each measured cycle — never loosened to pass.
INITIAL_JS_GZIP_MAX = 560_000  # 2026-12-21 audio-outage fix measured 556,492: speak+clips+expo-audio moved into the entry bundle (static imports) after Metro emitted speak-*.js unreferenced from entry and asyncRequire silently killed ALL audio. Raised from 540,000 by the measured delta only (+23,652 gzip vs 532,840 pre-fix); deputy target 250,000 unchanged. Never loosened beyond a measured, reported delta.
PRECACHE_MAX = 5 * MIB
BASE = "/Hero"

ROOT = Path(__file__).resolve().parent.parent


def shell_urls(sw: str) -> list[str]:
    block = re.search(r"const APP_SHELL = \[(.*?)\];", sw, re.S).group(1)
    return [BASE + s for s in re.findall(r"""BASE \+ ['"]([^'"]*)['"]""", block)]


def disk_size(docs: Path, url: str) -> int:
    rel = url.replace(BASE, "").lstrip("/") or "index.html"
    p = docs / rel
    return p.stat().st_size if p.is_file() else 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--docs", default=os.environ.get("HA_DOCS_DIR") or str(ROOT.parent / "docs"))
    args = ap.parse_args()
    docs = Path(args.docs)
    failures: list[str] = []

    def check(cond: bool, label: str) -> None:
        print(f"  [{'OK ' if cond else 'FAIL'}] {label}")
        if not cond:
            failures.append(label)

    print(f"== Bundle budget against {docs} ==")
    sw_path = docs / "sw.js"
    check(sw_path.is_file(), "sw.js exists")
    if not sw_path.is_file():
        return 1
    sw = sw_path.read_text(encoding="utf-8")
    shell = shell_urls(sw)

    entries = [u for u in shell if u.endswith(".js")]
    check(len(entries) >= 1, f"initial JS in precache ({entries})")
    entry_bytes = sum(disk_size(docs, u) for u in entries)
    entry_gz = 0
    for u in entries:
        rel = u.replace(BASE, "").lstrip("/")
        entry_gz += len(gzip.compress((docs / rel).read_bytes(), 9))
    check(entry_bytes <= ENTRY_JS_MAX,
          f"initial JS {entry_bytes} bytes ({entry_bytes / MIB:.2f} MiB raw) <= 4.5 MiB")
    check(entry_gz <= INITIAL_JS_GZIP_MAX,
          f"initial JS gzip {entry_gz} <= {INITIAL_JS_GZIP_MAX} (deputy target 250000)")

    # Cycle 2 (A1): route chunks must exist and stay out of the precache.
    m = re.search(r"const ROUTE_CHUNKS = \[(.*?)\];", sw, re.S)
    route_chunks = [BASE + x for x in re.findall(r"""BASE \+ ['"]([^'"]*)['"]""", m.group(1))] if m else []
    check(m is not None, "ROUTE_CHUNKS declared in sw.js")
    missing = [u for u in route_chunks if not (docs / u.replace(BASE, "").lstrip("/")).is_file()]
    check(not missing, f"all {len(route_chunks)} route chunks on disk (missing: {missing[:3]})")
    leaked = [u for u in route_chunks if u in shell]
    check(not leaked, f"route chunks not precached (leaked: {leaked[:3]})")
    route_gz = 0
    for u in route_chunks:
        rel = u.replace(BASE, "").lstrip("/")
        route_gz += len(gzip.compress((docs / rel).read_bytes(), 9))
    print(f"  [info] route chunks: {len(route_chunks)} files, {route_gz} gzip total (runtime-cached)")

    precache_bytes = sum(disk_size(docs, u) for u in shell)
    check(precache_bytes <= PRECACHE_MAX,
          f"precache {len(shell)} URLs, {precache_bytes} bytes ({precache_bytes / MIB:.2f} MiB) <= 5 MiB")

    ogg_in_shell = [u for u in shell if u.endswith(".ogg")]
    check(not ogg_in_shell, f"warmed audio on install = 0 (found {len(ogg_in_shell)} .ogg in APP_SHELL)")
    check("ASSET_URLS" not in sw, "no ASSET_URLS bulk warm-up in sw.js")
    check("AUDIO_CACHE" in sw and "audioResponse" in sw, "runtime audio cache present (CacheFirst on first play)")

    html = (docs / "index.html").read_text(encoding="utf-8") if (docs / "index.html").is_file() else ""
    check("ha-loading" in html and "جاري التحميل" in html, "Arabic loading splash in index.html")
    check("Content-Security-Policy" in html, "CSP meta in index.html (M8)")
    for needle in ("AUDIO_CACHE_STATS", "DELETE_AUDIO_URLS", "CLEAR_AUDIO_CACHE", "PREFETCH_URLS"):
        check(needle in sw, f"SW cache-management API: {needle} (M9)")

    # Cycle 3: content packs ship as fetched assets; every manifest pack
    # must exist on disk, and bootstrap-fetched pack bytes count toward
    # honest first-load reporting (precache + packs).
    packs_dir = docs / "content"
    pack_files = sorted(packs_dir.glob("*.json")) if packs_dir.is_dir() else []
    check(len(pack_files) >= 6, f"content packs on disk ({len(pack_files)} files)")
    packs_bytes = sum(p.stat().st_size for p in pack_files)
    packs_gz = sum(len(gzip.compress(p.read_bytes(), 9)) for p in pack_files)
    print(f"  [info] content packs: {len(pack_files)} files, {packs_bytes} raw, {packs_gz} gzip (fetched at bootstrap, SW runtime-cached)")
    print(f"  [info] first-load incl. packs ≈ {precache_bytes + packs_bytes} raw ({precache_bytes} precache + {packs_bytes} packs)")

    oggs_on_disk = list(docs.rglob("*.ogg"))
    print(f"  [info] .ogg clips on server (runtime-cached, not precached): {len(oggs_on_disk)}")
    print(f"  [info] first-load bytes ≈ precache = {precache_bytes} ({precache_bytes / MIB:.2f} MiB)")

    if failures:
        print(f"\nBUDGET FAIL: {len(failures)} violation(s)")
        return 1
    print("\nBUDGET OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
