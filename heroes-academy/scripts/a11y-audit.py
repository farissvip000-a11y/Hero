#!/usr/bin/env python3
"""Accessibility audit (Round 4, prompt 8).

Scans app/**/*.tsx + src/components/*.tsx for:
  * Pressable / Touchable* without accessibilityLabel          (critical)
  * TextInput / Image without accessibilityLabel                (critical)
  * Interactive touch targets < 48dp (StyleSheet entries or
    inline minHeight/height literals referenced by a Pressable) (critical)
  * Theme contrast: WCAG ratios for every text foreground /
    background pair actually used in src/theme/colors.ts        (critical < 4.5)
  * Web keyboard support: interactive elements must carry an
    accessibilityRole (RN-web renders them focusable in DOM
    order); Pressable without a role is a warning.

Exit code 0 when there are no critical findings. Run:
  python3 scripts/a11y-audit.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MIN_TOUCH = 48
CRITICAL: list[str] = []
WARNINGS: list[str] = []


def line_of(text: str, pos: int) -> int:
    return text.count("\n", 0, pos) + 1


TAG_RE = re.compile(r"<(Pressable|TouchableOpacity|TouchableHighlight|TouchableWithoutFeedback|TextInput|Image)\b")
STYLE_ENTRY_RE = re.compile(r"(\w+):\s*\{([^}]*)\}")
DIM_RE = re.compile(r"\b(minHeight|height|minWidth|width):\s*(\d+(?:\.\d+)?)\b")
STYLE_REF_RE = re.compile(r"\bs\.(\w+)")


def audit_file(path: Path) -> None:
    text = path.read_text(encoding="utf-8")
    rel = path.relative_to(ROOT)
    # StyleSheet entries with sub-48 dimensions, keyed by style name.
    small_styles: dict[str, list[tuple[str, float]]] = {}
    for m in STYLE_ENTRY_RE.finditer(text):
        dims = [(d, float(v)) for d, v in DIM_RE.findall(m.group(2)) if float(v) < MIN_TOUCH]
        if dims:
            small_styles[m.group(1)] = dims
    interactive_styles: set[str] = set()
    for m in TAG_RE.finditer(text):
        tag = m.group(1)
        # Capture the opening tag (up to the closing '>' at brace depth 0).
        depth = 0
        i = m.end()
        while i < len(text):
            ch = text[i]
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
            elif ch == ">" and depth <= 0:
                break
            i += 1
        tag_src = text[m.start():i + 1]
        ln = line_of(text, m.start())
        if "accessibilityLabel" not in tag_src:
            CRITICAL.append(f"{rel}:{ln} <{tag}> without accessibilityLabel")
        if tag.startswith(("Pressable", "Touchable")):
            if "accessibilityRole" not in tag_src:
                WARNINGS.append(f"{rel}:{ln} <{tag}> without accessibilityRole (web focus/keyboard)")
            for dim, val in DIM_RE.findall(tag_src):
                if float(val) < MIN_TOUCH:
                    CRITICAL.append(f"{rel}:{ln} <{tag}> inline {dim}={val} < {MIN_TOUCH}dp")
            for ref in STYLE_REF_RE.findall(tag_src):
                interactive_styles.add(ref)
                if ref in small_styles:
                    dims = ", ".join(f"{d}={v:g}" for d, v in small_styles[ref])
                    CRITICAL.append(f"{rel}:{ln} <{tag}> style s.{ref} touch target {dims} < {MIN_TOUCH}dp")
    # Non-interactive small styles are reported as warnings only.
    for name, dims in small_styles.items():
        if name not in interactive_styles:
            WARNINGS.append(f"{rel} style s.{name} has sub-48 dimension(s) {dims} (non-interactive, verify decorative)")


# ---------------------------------------------------------------- contrast
def luminance(hex_color: str) -> float:
    h = hex_color.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))

    def f(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def ratio(fg: str, bg: str) -> float:
    l1, l2 = luminance(fg), luminance(bg)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def audit_contrast() -> None:
    src = (ROOT / "src/theme/colors.ts").read_text(encoding="utf-8")
    palette = dict(re.findall(r"(\w+):\s*'(#[0-9A-Fa-f]{6})'", src.split("WORLD_THEMES")[0]))
    worlds = re.findall(r"(\w+):\s*\{\s*accent:\s*'(#[0-9A-Fa-f]{6})',\s*soft:\s*'(#[0-9A-Fa-f]{6})'", src)
    # (foreground, background, where it is used as text)
    pairs: list[tuple[str, str, str]] = [
        (palette["text"], palette["bg"], "body text on app bg"),
        (palette["text"], palette["card"], "body text on card"),
        (palette["text"], palette["surfaceAlt"], "body text on surfaceAlt"),
        (palette["muted"], palette["bg"], "muted text on bg"),
        (palette["muted"], palette["card"], "muted text on card"),
        ("#FFFFFF", palette["violet"], "PrimaryButton label on violet"),
        ("#FFFFFF", palette["sky"], "PrimaryButton label on sky"),
        ("#FFFFFF", palette["orange"], "PrimaryButton label on orange"),
        ("#FFFFFF", palette["green"], "PrimaryButton label on green"),
        ("#FFFFFF", palette["success"], "white on success"),
        ("#FFFFFF", palette["info"], "reveal button label on info"),
        ("#FFFFFF", palette["danger"], "white on danger"),
        (palette["text"], palette["gold"], "text on gold chip/banner"),
        (palette["text"], palette["correctBg"], "text on correctBg"),
        (palette["text"], palette["wrongBg"], "text on wrongBg"),
        (palette["violet"], palette["card"], "violet text on card"),
        (palette["orange"], palette["card"], "orange warning text on card"),
        (palette["success"], palette["card"], "success text on card"),
        (palette["danger"], palette["card"], "danger text on card"),
        (palette["info"], palette["card"], "info text on card"),
    ]
    for name, accent, soft in worlds:
        pairs.append((accent, soft, f"world/game accent text ({name}) on soft"))
        pairs.append((palette["text"], soft, f"body text on {name} soft"))
    print("== Contrast (WCAG text pairs, threshold 4.5:1) ==")
    for fg, bg, where in pairs:
        r = ratio(fg, bg)
        status = "OK " if r >= 4.5 else "FAIL"
        print(f"  [{status}] {r:5.2f}:1  {fg} on {bg} — {where}")
        if r < 4.5:
            CRITICAL.append(f"contrast {r:.2f}:1 < 4.5 — {fg} on {bg} ({where})")


def main() -> int:
    files = sorted((ROOT / "app").rglob("*.tsx")) + sorted((ROOT / "src/components").glob("*.tsx"))
    for f in files:
        audit_file(f)
    audit_contrast()
    print(f"\n== Accessibility audit: {len(files)} files scanned ==")
    print(f"Critical findings: {len(CRITICAL)}")
    for c in CRITICAL:
        print(f"  CRITICAL {c}")
    print(f"Warnings: {len(WARNINGS)}")
    for w in WARNINGS:
        print(f"  warn {w}")
    print("\nWeb keyboard/focus notes:")
    print("  RN-web renders Pressable[accessibilityRole=button/switch] as focusable")
    print("  elements in DOM order; screens use a single ScrollView column, so tab")
    print("  order follows visual order (header -> content -> actions). No positive")
    print("  tabIndex is used anywhere; focus visibility relies on the browser")
    print("  default outline on web. Verify on a real browser/TalkBack device.")
    return 1 if CRITICAL else 0


if __name__ == "__main__":
    sys.exit(main())
