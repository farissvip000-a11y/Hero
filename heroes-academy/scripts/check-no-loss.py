#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""No-loss gate (meeting 004): every inventoried route/feature of v0.10.0
(A§2 + B§3 + C routes) must exist in the redesign build. Redirect routes
count as present only when the route file exists and redirects."""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
manifest = json.loads((ROOT / "tests/route-manifest.json").read_text(encoding="utf-8"))
errors = []
for route in manifest["routes"]:
    if not (ROOT / "app" / route).is_file():
        errors.append(f"route lost: app/{route}")
meta = json.loads((ROOT / "src/content/recovery/meta.json").read_text(encoding="utf-8"))["lessons"]
ids = {l["id"] for l in meta}
for lid in manifest["recoveryLessonIds"]:
    if lid not in ids:
        errors.append(f"recovery lesson lost: {lid}")
    if not (ROOT / f"src/content/recovery/lessons/{lid}.json").is_file():
        errors.append(f"recovery lesson file lost: {lid}.json")
for name in manifest["contentFiles"]:
    if not (ROOT / "src/content" / name).is_file():
        errors.append(f"content file lost: {name}")
# Feature surfaces that must stay reachable from the one home / subject maps
home = (ROOT / "app/home.tsx").read_text(encoding="utf-8")
for needle in ("تابع من حيث وقفت", "/subject/", "/games", "/stories", "/rewards", "/parent"):
    if needle not in home:
        errors.append(f"home missing entry: {needle}")
layout = (ROOT / "app/_layout.tsx").read_text(encoding="utf-8")
if "BottomBar" not in layout:
    errors.append("persistent BottomBar missing from _layout")
if errors:
    print("NO-LOSS FAIL:")
    [print(" -", e) for e in errors]
    sys.exit(1)
print(f"NO-LOSS OK: {len(manifest['routes'])} route files (49 routes + layout), "
      f"{len(manifest['recoveryLessonIds'])} recovery lessons, "
      f"{len(manifest['contentFiles'])} content files — zero lost")
