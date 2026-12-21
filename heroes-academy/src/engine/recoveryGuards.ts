// Pure playability guards for Recovery lesson items (QA Round 2 fixes).
// A child must NEVER be trapped: every practice/bank item either renders
// a completable interaction or is treated as invalid and skipped.
// These helpers are shared by the UI normalization layer and the test
// suite (tests/run-tests.cjs) so the guard logic is verified headlessly.

export interface GuardOption {
  id?: string;
  glyph?: string;
  labelAr?: string;
  value?: number;
  imageKey?: string;
  emoji?: string;
  visual?: unknown;
}

export interface GuardPair {
  id?: string;
  glyph?: string;
  labelAr?: string;
  value?: number;
  imageKey?: string;
  emoji?: string;
  visual?: unknown;
}

export interface GuardItem {
  kind?: string;
  options?: GuardOption[];
  correctId?: string;
  pairs?: GuardPair[];
  target?: number;
}

function pairRenderable(p: GuardPair): boolean {
  return (
    typeof p.id === 'string' &&
    p.id.length > 0 &&
    (typeof p.glyph === 'string' ||
      typeof p.labelAr === 'string' ||
      typeof p.value === 'number' ||
      typeof p.imageKey === 'string' ||
      typeof p.emoji === 'string' ||
      p.visual !== undefined)
  );
}

/** A match-pairs item is only a real matching game with ≥2 renderable pairs. */
export function hasValidPairs(pairs: GuardPair[] | undefined): boolean {
  if (!Array.isArray(pairs) || pairs.length < 2) return false;
  const ids = pairs.map((p) => p.id);
  if (new Set(ids).size !== ids.length) return false;
  return pairs.every(pairRenderable);
}

export function hasValidOptions(item: GuardItem): boolean {
  const opts = item.options;
  if (!Array.isArray(opts) || opts.length < 2) return false;
  const ids = opts.map((o) => o.id);
  if (ids.some((id) => typeof id !== 'string' || id.length === 0)) return false;
  if (new Set(ids).size !== ids.length) return false;
  return typeof item.correctId === 'string' && ids.includes(item.correctId);
}

export type PracticeRenderMode = 'pairs' | 'options' | 'produce' | 'invalid';

/**
 * How an item may be rendered. QA-012: a 'match-pairs' item whose pairs
 * are absent/empty must fall back to its authored options (when valid),
 * never render an empty matching board. Anything with no completable
 * interaction is 'invalid' and must be skipped, not shown.
 */
export function practiceRenderMode(item: GuardItem): PracticeRenderMode {
  if (item.kind === 'produce-quantity') {
    return typeof item.target === 'number' && item.target >= 1 ? 'produce' : 'invalid';
  }
  if (item.kind === 'match-pairs' && hasValidPairs(item.pairs)) return 'pairs';
  if (hasValidOptions(item)) return 'options';
  return 'invalid';
}

export function isPlayableItem(item: GuardItem): boolean {
  return practiceRenderMode(item) !== 'invalid';
}

// ---------------------------------------------------------------------
// QA-014: visual.target must be rendered, not dropped.
// harakat-cards: target names the haraka the prompt lights up
// («ٱلْمِسْ مِثْلَ ٱلْحَرَكَةِ ٱلْمُضَاءَةِ»). big-letter: target=true marks
// the model letter to match.

export interface GuardVisual {
  kind?: string;
  target?: string | boolean;
  harakat?: string[];
  forms?: string[];
  glyph?: string;
}

const HARAKA_MARKS: Record<string, string> = { fatha: 'َ', kasra: 'ِ', damma: 'ُ' };

/** Index of the lit harakat card, or -1 when the visual has no target. */
export function harakaTargetIndex(visual: GuardVisual): number {
  if (visual.kind !== 'harakat-cards' || typeof visual.target !== 'string') return -1;
  const harakat = visual.harakat ?? [];
  const byName = harakat.indexOf(visual.target);
  if (byName >= 0) return byName;
  const mark = HARAKA_MARKS[visual.target];
  const forms = visual.forms ?? [];
  if (mark) {
    const byForm = forms.findIndex((f) => f.includes(mark));
    if (byForm >= 0) return byForm;
  }
  return -1;
}

export function bigLetterIsTarget(visual: GuardVisual): boolean {
  return visual.kind === 'big-letter' && visual.target === true;
}

// ---------------------------------------------------------------------
// QA-013: scattered count-objects geometry. The scatter box has a FIXED
// pixel size (never shrink-wraps inside a centred option card), cells
// are positioned from the data fractions scaled into (box - cell) so a
// cell can never overflow, and the cell size keeps the separation ratio
// C/(W-C) ≤ 0.13 — the minimum max(dx,dy) across the authored data
// (F9: pairwise distance ≥0.15, span ≤0.85) — so no two rendered cells
// overlap. Verified against every scattered visual in the test suite.

export interface ScatterRect {
  left: number;
  top: number;
  size: number;
}

export function scatterCellSize(boxW: number): number {
  // Ratio C/(W-C) stays ≤0.128 at every box width ≥240 (the UI minimum);
  // a larger floor would break the separation guarantee on small boxes.
  return Math.max(24, Math.floor(boxW * 0.1125));
}

export function scatterRects(positions: [number, number][], boxW: number, boxH: number): ScatterRect[] {
  const size = scatterCellSize(boxW);
  return positions.map(([x, y]) => ({
    left: Math.round(x * (boxW - size)),
    top: Math.round(y * (boxH - size)),
    size,
  }));
}

export function countRectOverlaps(rects: ScatterRect[]): number {
  let n = 0;
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      if (Math.abs(a.left - b.left) < a.size && Math.abs(a.top - b.top) < a.size) n++;
    }
  }
  return n;
}
