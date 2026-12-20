#!/usr/bin/env python3
"""Bundle/precache budget guard (Cycle 1 performance fix).

Fails (exit 1) if a web build regresses to the heavy first load that made
the app look hung on Fariss's phone:
  - entry JS raw size          <= 4.5 MiB
  - SW precache (APP_SHELL)    <= 5 MiB total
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
    check(len(entries) == 1, f"exactly one entry JS in precache ({entries})")
    entry_bytes = disk_size(docs, entries[0]) if entries else 0
    entry_gz = 0
    if entries:
        rel = entries[0].replace(BASE, "").lstrip("/")
        entry_gz = len(gzip.compress((docs / rel).read_bytes(), 9))
    check(entry_bytes <= ENTRY_JS_MAX,
          f"entry JS {entry_bytes} bytes ({entry_bytes / MIB:.2f} MiB raw, {entry_gz} gzip) <= 4.5 MiB")

    precache_bytes = sum(disk_size(docs, u) for u in shell)
    check(precache_bytes <= PRECACHE_MAX,
          f"precache {len(shell)} URLs, {precache_bytes} bytes ({precache_bytes / MIB:.2f} MiB) <= 5 MiB")

    ogg_in_shell = [u for u in shell if u.endswith(".ogg")]
    check(not ogg_in_shell, f"warmed audio on install = 0 (found {len(ogg_in_shell)} .ogg in APP_SHELL)")
    check("ASSET_URLS" not in sw, "no ASSET_URLS bulk warm-up in sw.js")
    check("AUDIO_CACHE" in sw and "audioResponse" in sw, "runtime audio cache present (CacheFirst on first play)")

    html = (docs / "index.html").read_text(encoding="utf-8") if (docs / "index.html").is_file() else ""
    check("ha-loading" in html and "جاري التحميل" in html, "Arabic loading splash in index.html")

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
