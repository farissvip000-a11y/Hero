#!/usr/bin/env python3
"""
Generate Heroes Academy app/PWA icons (round 2, prompt 6).

Draws a gold hero star on the app's purple (#8B5CF6) with PIL at 4x and
downscales for smooth edges. Outputs:
  assets/icon-192.png          PWA icon (rounded corners, transparent outside)
  assets/icon-512.png          PWA + Expo icon (rounded corners)
  assets/icon-maskable-512.png maskable PWA icon / Android adaptive foreground
                               (full-bleed purple, glyph inside the safe zone)

Run: python3 scripts/generate-icons.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"

PURPLE = (139, 92, 246, 255)       # #8B5CF6 (app theme color)
PURPLE_DARK = (109, 64, 217, 255)  # backdrop disc
GOLD = (245, 183, 49, 255)         # hero star
WHITE = (255, 255, 255, 255)


def star_points(cx, cy, r_outer, r_inner, rotation=-math.pi / 2):
    pts = []
    for i in range(10):
        r = r_outer if i % 2 == 0 else r_inner
        a = rotation + i * math.pi / 5
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def draw_icon(size, maskable=False):
    ss = 4  # supersampling factor
    s = size * ss
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, s, s], fill=PURPLE)
        star_r = s * 0.30  # inside the maskable safe zone (central ~60%)
    else:
        radius = int(s * 0.22)
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=radius, fill=PURPLE)
        star_r = s * 0.36
    cx = cy = s / 2
    disc_r = star_r * 1.28
    d.ellipse([cx - disc_r, cy - disc_r, cx + disc_r, cy + disc_r], fill=PURPLE_DARK)
    d.polygon(star_points(cx, cy, star_r, star_r * 0.46), fill=GOLD)
    d.polygon(star_points(cx, cy, star_r * 0.42, star_r * 0.20), fill=WHITE)
    return img.resize((size, size), Image.LANCZOS)


def main():
    ASSETS.mkdir(parents=True, exist_ok=True)
    for name, size, maskable in [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-512.png", 512, True),
    ]:
        path = ASSETS / name
        draw_icon(size, maskable).save(path, "PNG")
        print(f"wrote {path.relative_to(ROOT)} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
