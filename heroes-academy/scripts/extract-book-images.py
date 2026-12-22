#!/usr/bin/env python3
"""Extract textbook illustrations for every built lesson (meeting 005).

Fariss order: lessons use images from the children's own textbooks.
For each of the 75 built lessons (src/content/book/subjects.json):
  1. Native embedded images via `pdfimages` from the lesson's own pages
     (smask merged on white; decorative repeats, shading/gradient
     fragments and blank plates rejected by pixel statistics).
  2. If fewer than 3, diagram crops from the rendered lesson pages
     (math diagrams are mostly vector art with no embedded raster):
     colored/long-line component clustering, header/footer and
     text-box rejection. Still the book's own page, never stock.
  3. WebP, width <= 480, per-lesson total targeted <= 40KB, lazy-loaded
     by the lesson screen and runtime-cached by the SW like audio.

Outputs:
  assets/book-img/<lessonId>-<n>.webp
  src/content/book/lesson-images.json   (lesson -> [{book,page,image}])
  src/content/book/lessonImageAssets.ts (generated Metro requires)

Lessons with no suitable book image stay honestly empty and are listed
in the mapping's `empty` array + this script's report. No substitution.

Books are Fariss's own curriculum PDFs (not in the repo). Default
paths match his workspace; override with HA_BOOKS_DIR / HA_USER_FILES.
Page offsets (PDF page = printed page + offset) were verified against
printed folios: arabic 0, math +5, science +6, islamic +5, ict +6.

Usage: python3 scripts/extract-book-images.py [--cache DIR]
Requires: poppler (pdfimages/pdftoppm), Pillow, numpy, scipy.
"""
import argparse
import hashlib
import io
import json
import os
import subprocess
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
HOME = Path.home()
BOOKS_DIR = Path(os.environ.get(
    "HA_BOOKS_DIR", HOME / "workspace/goals/fariss/hidden_files/sources/books-g4"))
USER_FILES = Path(os.environ.get("HA_USER_FILES", HOME / "workspace/user/files"))

# subject -> (pdf path, printed->pdf offset, book label)
BOOKS = {
    "arabic": (USER_FILES / "arb4.pdf", 0, "arb4.pdf (اللغة العربية رابع)"),
    "math": (USER_FILES / "math4.pdf", 5, "math4.pdf (الرياضيات رابع)"),
    "science": (BOOKS_DIR / "g4-science.pdf", 6, "g4-science.pdf (العلوم رابع)"),
    "islamic": (BOOKS_DIR / "g4-islamic.pdf", 5, "g4-islamic.pdf (التربية الإسلامية رابع)"),
    "ict": (BOOKS_DIR / "g4-ict.pdf", 6, "g4-ict.pdf (تكنولوجيا المعلومات رابع)"),
}

MAX_PER_LESSON = 4
TARGET_BYTES = 40 * 1024
MAX_WIDTH = 480


def pdfimages_list(pdf: Path):
    out = subprocess.run(["pdfimages", "-list", str(pdf)],
                         capture_output=True, text=True, check=True).stdout.splitlines()[2:]
    imgs = []
    for line in out:
        p = line.split()
        if len(p) < 11:
            continue
        imgs.append(dict(page=int(p[0]), num=int(p[1]), type=p[2],
                         w=int(p[3]), h=int(p[4]), obj=p[10]))
    return imgs


def extract_ranges(pdf: Path, cache: Path, subject: str, ranges, imgs):
    """Extract embedded images only for built-lesson page ranges.

    Whole-book extraction of the CMYK publisher PDFs takes ~15 min;
    lesson ranges take seconds. Returns {(page, full_num): Path}.
    Reuses whole-book cache files when they already exist.
    """
    file_map = {}
    # Whole-book cache reuse (earlier runs).
    whole_prefix = cache / subject
    for i in imgs:
        cand = Path(f"{whole_prefix}-{i['page']:03d}-{i['num']:03d}.png")
        if cand.exists() and cand.stat().st_size > 0:
            file_map[(i["page"], i["num"])] = cand
    for (a, b) in ranges:
        entries = [i for i in imgs if a <= i["page"] <= b]
        if all((i["page"], i["num"]) in file_map for i in entries):
            continue
        prefix = cache / f"{subject}r{a}"
        marker = cache / f"{subject}-{a}-{b}.done"
        if not marker.exists():
            subprocess.run(["pdfimages", "-png", "-p", "-f", str(a), "-l", str(b),
                            str(pdf), str(prefix)], check=True, capture_output=True)
            marker.write_text("ok")
        # Range extraction renumbers sequentially from 0 in list order.
        for local, i in enumerate(entries):
            cand = Path(f"{prefix}-{i['page']:03d}-{local:03d}.png")
            if cand.exists():
                file_map[(i["page"], i["num"])] = cand
    return file_map


def load_embedded(file_map: dict, img: dict, by_page_num: dict):
    """Load one embedded image, merging its smask (alpha) on white."""
    path = file_map.get((img["page"], img["num"]))
    if path is None or not path.exists():
        return None
    try:
        im = Image.open(path)
        im.load()
    except Exception:
        return None
    if im.mode == "CMYK":
        im = im.convert("RGB")
    elif im.mode in ("P", "L", "LA", "PA"):
        im = im.convert("RGBA" if "A" in im.mode or im.mode == "P" else "RGB")
    # Pair smask: next entry on the page with type smask and same dims.
    smask = by_page_num.get((img["page"], img["num"] + 1))
    if smask and smask["type"] == "smask" and smask["w"] == img["w"] and smask["h"] == img["h"]:
        spath = file_map.get((smask["page"], smask["num"]))
        if spath is not None and spath.exists():
            try:
                alpha = Image.open(spath).convert("L")
                if alpha.size == im.size:
                    rgba = im.convert("RGBA")
                    rgba.putalpha(alpha)
                    im = rgba
            except Exception:
                pass
    if im.mode == "RGBA":
        bg = Image.new("RGB", im.size, "white")
        bg.paste(im, mask=im.split()[3])
        im = bg
    elif im.mode != "RGB":
        im = im.convert("RGB")
    return im


def image_stats_ok(im: Image.Image) -> bool:
    """Reject shading fragments, gradients, blank plates, silhouettes."""
    small = im.copy()
    small.thumbnail((160, 160))
    a = np.asarray(small).astype(int)
    mx = a.max(2)
    sat = mx - a.min(2)
    darkfrac = float((mx < 40).mean())
    nonwhite = float((mx < 245).mean())
    colfrac = float(((sat > 55) & (mx < 252)).mean())
    if darkfrac > 0.40 or (darkfrac > 0.25 and colfrac < 0.01):
        return False  # black shading box / unmerged-mask silhouette
    if nonwhite < 0.08:            # blank plate / thin shading fragment
        return False
    gray = a.mean(2)
    edge = float(((np.abs(np.diff(gray, axis=1)) > 25).mean()
                  + (np.abs(np.diff(gray, axis=0)) > 25).mean()) / 2)
    if edge < 0.002:               # smooth gradient/shading component
        return False
    if float(sat.mean()) < 7 and float(a.std()) < 26:  # gray gradient
        return False
    return True


def ahash(im: Image.Image) -> int:
    g = im.convert("L").resize((8, 8))
    px = list(g.getdata())
    avg = sum(px) / len(px)
    bits = 0
    for v in px:
        bits = (bits << 1) | (1 if v > avg else 0)
    return bits


def hamming(x: int, y: int) -> int:
    return bin(x ^ y).count("1")


def color_hist(im: Image.Image):
    """Non-white color histogram; embedded-vs-crop duplicates of the
    same illustration correlate >0.93 even with captions/margins."""
    a = np.asarray(im.convert("RGB").resize((96, 96))).reshape(-1, 3).astype(int)
    a = a[a.max(1) < 245]
    if len(a) == 0:
        return np.zeros(64)
    a = a // 64
    h = np.zeros(64)
    for r, g, b in a:
        h[r * 16 + g * 4 + b] += 1
    return h / h.sum()


def is_duplicate(im: Image.Image, seen) -> bool:
    h = ahash(im)
    hist = color_hist(im)
    for (sh, shist) in seen:
        if hamming(h, sh) <= 10:
            return True
        if hist.std() > 0 and shist.std() > 0:
            if float(np.corrcoef(hist, shist)[0, 1]) > 0.93:
                return True
    seen.append((h, hist))
    return False


# ---------------------------------------------------------------------------
# Diagram crops from rendered pages (vector art: mostly math)
# ---------------------------------------------------------------------------

def render_page(pdf: Path, page: int, cache: Path, subject: str, dpi=120):
    out = cache / f"page-{subject}-{page}"
    png = Path(f"{out}.png")
    if not png.exists() or png.stat().st_size == 0:
        subprocess.run(["pdftoppm", "-png", "-singlefile", "-r", str(dpi),
                        "-f", str(page), "-l", str(page), str(pdf), str(out)],
                       check=True, capture_output=True)
    return Image.open(png).convert("RGB")


def diagram_regions(im: Image.Image):
    # Detect on a downscaled copy (CPU is shared); boxes scale back up.
    scale = 1.0
    if im.width > 660:
        scale = 660 / im.width
        im = im.resize((660, max(1, round(im.height * scale))), Image.BILINEAR)
    a = np.asarray(im).astype(int)
    H, W, _ = a.shape
    mx = a.max(2)
    sat = mx - a.min(2)
    colored = (sat > 55) & (mx < 252)
    dark = mx < 115
    top, bot = int(H * 0.185), int(H * 0.915)  # title banner / folio band
    colored[:top] = False
    colored[bot:] = False
    dark_m = dark.copy()
    dark_m[:top] = False
    dark_m[bot:] = False

    boxes = []
    lab, _ = ndimage.label(colored)
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if sl is None:
            continue
        area = int((lab[sl] == i).sum())
        w, h = sl[1].stop - sl[1].start, sl[0].stop - sl[0].start
        if area > 40 and w > 11 and h > 6:
            boxes.append([sl[1].start, sl[0].start, sl[1].stop, sl[0].stop, area])
    lab, _ = ndimage.label(dark_m)
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if sl is None:
            continue
        area = int((lab[sl] == i).sum())
        w, h = sl[1].stop - sl[1].start, sl[0].stop - sl[0].start
        if (w > 60 or h > 60) and area > 45:
            boxes.append([sl[1].start, sl[0].start, sl[1].stop, sl[0].stop, 0])

    # Glyph-sized dark components (text), centers only, for text-box test.
    glyph_boxes = []
    lab, _ = ndimage.label(dark_m)
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if sl is None:
            continue
        gw, gh = sl[1].stop - sl[1].start, sl[0].stop - sl[0].start
        if 5 < gw < 50 and 6 < gh < 34 and int((lab[sl] == i).sum()) > 28:
            glyph_boxes.append(((sl[1].start + sl[1].stop) // 2,
                                (sl[0].start + sl[0].stop) // 2))

    parent = list(range(len(boxes)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for i in range(len(boxes)):
        for j in range(i + 1, len(boxes)):
            A, B = boxes[i], boxes[j]
            if A[0] - 88 < B[2] and B[0] - 88 < A[2] and A[1] - 36 < B[3] and B[1] - 36 < A[3]:
                parent[find(i)] = find(j)
    groups = {}
    for i, b in enumerate(boxes):
        groups.setdefault(find(i), []).append(b)

    out = []
    for g in groups.values():
        x0 = min(b[0] for b in g); y0 = min(b[1] for b in g)
        x1 = max(b[2] for b in g); y1 = max(b[3] for b in g)
        w, h = x1 - x0, y1 - y0
        carea = sum(b[4] for b in g)
        if w < W * 0.15 or h < 9:
            continue
        if h <= 30 and w < W * 0.35:      # heading strip, not a diagram
            continue
        if w > W * 0.97 and h > H * 0.45:
            continue
        colfrac = carea / (w * h)
        # Text-box rejection: many glyph-sized dark components inside
        # (precomputed once per page in glyph_boxes).
        glyphs = sum(1 for (gx, gy) in glyph_boxes if x0 <= gx < x1 and y0 <= gy < y1)
        darkfrac_r = float(dark[y0:y1, x0:x1].mean())
        # Definition/note boxes have a colored frame/fill; black-grid
        # tables and worked-figure arrows (colfrac~0, dense dark lines)
        # are genuine book diagrams and stay.
        if glyphs > 10 and 0.01 <= colfrac < 0.09:
            continue
        if glyphs > 26 and colfrac < 0.01 and darkfrac_r < 0.03:
            continue
        out.append((x0, y0, x1, y1))
    out.sort(key=lambda r: (r[1], r[0]))
    if scale != 1.0:
        out = [(round(x0 / scale), round(y0 / scale),
                round(x1 / scale), round(y1 / scale)) for (x0, y0, x1, y1) in out]
    return out


def encode_webp(im: Image.Image, quality: int, max_width: int) -> bytes:
    img = im
    if img.width > max_width:
        img = img.resize((max_width, max(1, round(img.height * max_width / img.width))),
                         Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=quality, method=6)
    return buf.getvalue()


def encode_lesson(images):
    """Encode a lesson's images within the byte target (shrink if needed)."""
    quality, width = 70, MAX_WIDTH
    while True:
        encoded = [encode_webp(im, quality, width) for im in images]
        total = sum(len(e) for e in encoded)
        if total <= TARGET_BYTES or quality <= 38:
            return encoded, quality, width
        quality -= 9
        width = int(width * 0.86)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.environ.get("HA_BOOK_IMG_CACHE", str(HOME / "workspace/.ha-book-cache")))
    args = ap.parse_args()
    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)
    out_dir = ROOT / "assets/book-img"
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*.webp"):
        old.unlink()

    subjects = json.loads((ROOT / "src/content/book/subjects.json").read_text(encoding="utf-8"))
    mapping = {}
    empty = []
    report = []

    for subject in subjects["subjects"]:
        sid = subject["id"]
        if sid not in BOOKS:
            continue
        pdf, offset, book_label = BOOKS[sid]
        if not pdf.exists():
            print(f"!! missing book for {sid}: {pdf}", file=sys.stderr)
            continue
        imgs = pdfimages_list(pdf)
        by_page_num = {(i["page"], i["num"]): i for i in imgs}
        obj_pages = Counter()
        seen = set()
        for i in imgs:
            if i["type"] == "image" and (i["obj"], i["page"]) not in seen:
                seen.add((i["obj"], i["page"]))
                obj_pages[i["obj"]] += 1

        lessons = sorted(
            [l for u in subject["units"] for l in u["lessons"]],
            key=lambda l: (l["page"], l["bookOrder"]))
        unit_pages = sorted(u["page"] for u in subject["units"])

        def lesson_range(idx, lesson):
            start = lesson["page"]
            ends = [l["page"] for l in lessons[idx + 1:] if l["page"] > start]
            ends += [p for p in unit_pages if p > start]
            end = (min(ends) - 1) if ends else start + 3
            return start, end

        ranges = []
        for idx, lesson in enumerate(lessons):
            if lesson["status"] != "built" or lesson["id"].startswith("is-1-"):
                continue
            a, b = lesson_range(idx, lesson)
            ranges.append((a + offset, b + offset))
        ranges.sort()
        merged = []
        for a, b in ranges:
            if merged and a <= merged[-1][1] + 1:
                merged[-1] = (merged[-1][0], max(merged[-1][1], b))
            else:
                merged.append((a, b))
        file_map = extract_ranges(pdf, cache, sid, merged, imgs)

        for idx, lesson in enumerate(lessons):
            if lesson["status"] != "built":
                continue
            start_printed, end_printed = lesson_range(idx, lesson)
            if lesson["id"].startswith("is-1-"):  # Quran unit (hifz+tilawa)
                # Quran memorization pages: no illustration extraction
                # from Quran text pages — honestly empty (reciter audio
                # is Team 3; decorative frames are not lesson images).
                mapping[lesson["id"]] = {
                    "subject": sid, "titleAr": lesson["titleAsPrinted"],
                    "route": lesson.get("route"), "aliases": lesson.get("aliases", []),
                    "book": book_label, "printedPages": [start_printed, end_printed],
                    "images": [], "emptyReasonAr": "صفحات سور الحفظ — لا رسوم درس فيها، ولا تُقصّ صفحات القرآن",
                }
                empty.append(lesson["id"])
                report.append((lesson["id"], 0, 0, "quran-pages"))
                continue
            start_pdf, end_pdf = start_printed + offset, end_printed + offset

            # 1) Embedded candidates.
            cand = [i for i in imgs
                    if i["type"] == "image" and start_pdf <= i["page"] <= end_pdf
                    and i["w"] >= 160 and i["h"] >= 120 and i["w"] * i["h"] >= 30000
                    and 0.3 <= i["w"] / i["h"] <= 3.2 and obj_pages[i["obj"]] <= 3]
            cand.sort(key=lambda i: (i["page"], -(i["w"] * i["h"])))
            picked = []  # (image, pdf_page, kind)
            hashes = []
            seen_obj = set()
            per_page = Counter()
            for c in cand:
                if len(picked) >= MAX_PER_LESSON:
                    break
                if c["obj"] in seen_obj or per_page[c["page"]] >= 3:
                    continue
                im = load_embedded(file_map, c, by_page_num)
                if im is None or not image_stats_ok(im):
                    continue
                if is_duplicate(im, hashes):
                    continue
                seen_obj.add(c["obj"])
                per_page[c["page"]] += 1
                picked.append((im, c["page"], "embedded"))

            # 2) Diagram crops to reach a useful set (vector-art books).
            if len(picked) < 2:
                for page in range(start_pdf, min(end_pdf, start_pdf + 2) + 1):
                    if len(picked) >= MAX_PER_LESSON:
                        break
                    try:
                        page_im = render_page(pdf, page, cache, sid)
                    except Exception:
                        continue
                    for (x0, y0, x1, y1) in diagram_regions(page_im):
                        if len(picked) >= MAX_PER_LESSON:
                            break
                        pad = 14
                        crop = page_im.crop((max(0, x0 - pad), max(0, y0 - pad),
                                             min(page_im.width, x1 + pad),
                                             min(page_im.height, y1 + pad)))
                        if crop.width < 120 or crop.height < 64:
                            continue
                        # Reject heading/text strips: a diagram crop has
                        # substantial non-white graphics, not one text line.
                        ca = np.asarray(crop).astype(int)
                        cmx = ca.max(2)
                        csat = cmx - ca.min(2)
                        nonwhite = float((cmx < 245).mean())
                        colfrac = float(((csat > 55) & (cmx < 252)).mean())
                        darkfrac = float((cmx < 115).mean())
                        if nonwhite < 0.03 or (colfrac < 0.03 and darkfrac < 0.008):
                            continue
                        if is_duplicate(crop, hashes):
                            continue
                        picked.append((crop, page, "crop"))

            # 3) Encode within budget + write.
            entries = []
            total = 0
            if picked:
                encoded, quality, width = encode_lesson([p[0] for p in picked])
                for n, ((im, page, kind), data) in enumerate(zip(picked, encoded), 1):
                    name = f"{lesson['id']}-{n}.webp"
                    (out_dir / name).write_bytes(data)
                    w = min(im.width, width)
                    h = max(1, round(im.height * w / im.width))
                    entries.append({
                        "file": name, "book": book_label,
                        "page": page, "printedPage": page - offset,
                        "kind": kind, "w": w, "h": h, "bytes": len(data),
                    })
                    total += len(data)
            mapping[lesson["id"]] = {
                "subject": sid, "titleAr": lesson["titleAsPrinted"],
                "route": lesson.get("route"), "aliases": lesson.get("aliases", []),
                "book": book_label, "printedPages": [start_printed, end_printed],
                "images": entries,
            }
            if not entries:
                empty.append(lesson["id"])
            report.append((lesson["id"], len(entries), total,
                           ",".join(e["kind"] for e in entries)))

    with_images = [r for r in report if r[1] > 0]
    doc = {
        "generatedFrom": "scripts/extract-book-images.py — صور من كتب فارس نفسها (pdfimages + قصّ رسوم)، لا صور خارجية",
        "noteAr": "كل صورة موثقة بكتابها وصفحتها. الدرس بلا صورة كتاب مناسبة يبقى فارغًا بصدق.",
        "stats": {
            "builtLessons": len(report),
            "lessonsWithImages": len(with_images),
            "totalImages": sum(r[1] for r in report),
            "totalBytes": sum(r[2] for r in report),
            "maxLessonBytes": max((r[2] for r in report), default=0),
        },
        "empty": empty,
        "lessons": mapping,
    }
    (ROOT / "src/content/book/lesson-images.json").write_text(
        json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")

    lines = [
        "// GENERATED by scripts/extract-book-images.py — do not edit manually.",
        "// Textbook illustration assets (WebP, lazy: fetched only when a",
        "// lesson renders them; SW runtime-caches like audio).",
        "export const BOOK_IMAGE_ASSETS: Record<string, number> = {",
    ]
    for lesson_id in sorted(mapping):
        for e in mapping[lesson_id]["images"]:
            lines.append(f"  '{e['file']}': require('../../../assets/book-img/{e['file']}'),")
    lines.append("};")
    lines.append("")
    (ROOT / "src/content/book/lessonImageAssets.ts").write_text("\n".join(lines), encoding="utf-8")

    for lid, count, total, kinds in report:
        print(f"{lid}: {count} images {total/1024:.1f}KB [{kinds}]")
    print(f"\nlessons with images: {len(with_images)}/{len(report)}  "
          f"total {sum(r[2] for r in report)/1024:.0f}KB  "
          f"max/lesson {max((r[2] for r in report), default=0)/1024:.1f}KB")
    print(f"empty (honest): {empty}")


if __name__ == "__main__":
    main()
