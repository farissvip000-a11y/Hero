// Tap-to-mark word timing editor — pure logic (AUDIO_STUDIO_DESIGN §7).
//
// Input is a machine alignment (MMS forced alignment in timings.json) or
// a proportional seed from the exact clip text. Fariss taps a word while
// the clip plays to pin its start at the playhead, nudges boundaries by
// ±50ms, and saves an override. Honest labels throughout:
//  - machine/proportional seeds are alignmentStatus 'estimated'
//  - any manual edit becomes 'needs_review' (never silently 'approved')
//  - 'approved' requires an explicit listened=true approval action
//  - saving refuses (loudly) when the word count differs from the exact
//    clip text — the count-mismatch lesson from the anasheed fix.

import {
  normalizeWord,
  splitDisplayWords,
  validateTimings,
  type ClipTimings,
  type WordTiming,
} from './wordSync';

export const MIN_WORD_MS = 60;
export const NUDGE_MS = 50;

/**
 * expo-audio 0.3.5 reports AudioStatus.currentTime in seconds on
 * native but milliseconds on web (observed headless: 2164.9 for a 4.1s
 * clip at ~2.2s). Normalize against the reported duration so
 * tap-to-set lands on the real playhead on both.
 */
export function normalizePositionMs(currentTime: number, durationSec: number): number {
  if (!Number.isFinite(currentTime) || currentTime < 0) return 0;
  if (durationSec > 0 && currentTime > durationSec * 2) return Math.round(currentTime);
  return Math.round(currentTime * 1000);
}

export type TimingSource = 'machine-alignment' | 'proportional-seed' | 'manual-tap';

/** Proportional seed from the exact text — always labeled 'estimated'. */
export function seedTimings(
  audioId: string,
  exactText: string,
  durationMs: number,
  textVersion = 1,
): ClipTimings {
  const display = splitDisplayWords(exactText);
  const dur = Math.max(durationMs, display.length * MIN_WORD_MS);
  const totalChars = display.reduce((n, w) => n + Math.max(1, normalizeWord(w).length), 0) || 1;
  let cursor = 0;
  const words: WordTiming[] = display.map((text, i) => {
    const share = Math.max(1, normalizeWord(text).length) / totalChars;
    const startMs = Math.round(cursor);
    const endMs = i === display.length - 1 ? dur : Math.round(cursor + share * dur);
    cursor += share * dur;
    return {
      wordId: `${audioId}-w${i}`,
      text,
      startMs,
      endMs: Math.max(endMs, startMs + MIN_WORD_MS),
      confidence: 0,
      lineIndex: 0,
      wordIndex: i,
      alignmentStatus: 'estimated',
    };
  });
  return {
    audioId,
    textVersion,
    durationMs: dur,
    alignmentMethod: 'forced',
    alignmentVersion: 'proportional-seed-v1',
    reviewStatus: 'needs_review',
    words,
  };
}

function cloneWords(words: WordTiming[]): WordTiming[] {
  return words.map((w) => ({ ...w }));
}

/**
 * Pin word `index`'s start to the current playhead. The previous word's
 * end follows (never overlaps), the word keeps at least MIN_WORD_MS, and
 * the edit is labeled needs_review. Returns null on an invalid index.
 */
export function tapSetWordStart(
  timings: ClipTimings,
  index: number,
  positionMs: number,
): ClipTimings | null {
  if (index < 0 || index >= timings.words.length) return null;
  const words = cloneWords(timings.words);
  const pos = Math.round(Math.min(Math.max(0, positionMs), timings.durationMs - MIN_WORD_MS));
  const w = words[index];
  const prevEnd = index > 0 ? words[index - 1].startMs + MIN_WORD_MS : 0;
  w.startMs = Math.max(pos, prevEnd);
  if (w.endMs < w.startMs + MIN_WORD_MS) w.endMs = Math.min(timings.durationMs, w.startMs + MIN_WORD_MS);
  if (index > 0 && words[index - 1].endMs > w.startMs) words[index - 1].endMs = w.startMs;
  if (index + 1 < words.length && words[index + 1].startMs < w.endMs) {
    words[index + 1].startMs = w.endMs;
    if (words[index + 1].endMs < words[index + 1].startMs + MIN_WORD_MS) {
      words[index + 1].endMs = Math.min(timings.durationMs, words[index + 1].startMs + MIN_WORD_MS);
    }
  }
  w.alignmentStatus = 'needs_review';
  return { ...timings, words, reviewStatus: 'needs_review', alignmentVersion: 'manual-tap-v1' };
}

/** Nudge one boundary by ±NUDGE_MS steps, clamped to keep order valid. */
export function nudgeBoundary(
  timings: ClipTimings,
  index: number,
  edge: 'start' | 'end',
  deltaMs: number,
): ClipTimings | null {
  if (index < 0 || index >= timings.words.length) return null;
  const words = cloneWords(timings.words);
  const w = words[index];
  if (edge === 'start') {
    const min = index > 0 ? words[index - 1].startMs + MIN_WORD_MS : 0;
    const max = w.endMs - MIN_WORD_MS;
    w.startMs = Math.min(max, Math.max(min, w.startMs + deltaMs));
    if (index > 0 && words[index - 1].endMs > w.startMs) words[index - 1].endMs = w.startMs;
  } else {
    const min = w.startMs + MIN_WORD_MS;
    const max = index + 1 < words.length ? words[index + 1].endMs - MIN_WORD_MS : timings.durationMs;
    w.endMs = Math.min(max, Math.max(min, w.endMs + deltaMs));
    if (index + 1 < words.length && words[index + 1].startMs < w.endMs) words[index + 1].startMs = w.endMs;
  }
  w.alignmentStatus = 'needs_review';
  return { ...timings, words, reviewStatus: 'needs_review', alignmentVersion: 'manual-tap-v1' };
}

export interface TimingSaveResult {
  ok: boolean;
  /** Arabic, user-facing problems; empty when ok. */
  problemsAr: string[];
  /** Machine problems from validateTimings (for logs/tests). */
  problems: string[];
}

/**
 * Gate for saving/exporting an override: word count must equal the exact
 * clip text word count, boundaries monotonic and inside the duration.
 * Fails loudly — a mismatched timing must never reach the child.
 */
export function checkTimingSave(timings: ClipTimings, exactText: string): TimingSaveResult {
  const expected = splitDisplayWords(exactText);
  const v = validateTimings(timings, expected);
  const problemsAr: string[] = [];
  if (timings.words.length !== expected.length) {
    problemsAr.push(
      `عدد الكلمات في التوقيت (${timings.words.length}) لا يساوي نص المقطع (${expected.length}) — راجع النص قبل الحفظ`,
    );
  }
  for (const p of v.problems) {
    if (p.includes('word count')) continue;
    if (p.includes('bad span')) problemsAr.push('حدّ كلمة غير صالح (النهاية قبل البداية)');
    else if (p.includes('beyond duration')) problemsAr.push('كلمة تتجاوز مدة المقطع');
    else if (p.includes('not monotonic')) problemsAr.push('ترتيب الكلمات غير متزايد زمنيًا');
    else if (p.includes('overlaps')) problemsAr.push('تداخل بين كلمتين متتاليتين');
    else if (p.includes('text mismatch')) problemsAr.push('كلمة في التوقيت لا تطابق نص المقطع');
    else if (p.includes('low-confidence')) problemsAr.push('كلمة تحتاج مراجعة داخل مقطع معتمد');
    else problemsAr.push(p);
  }
  return { ok: v.ok, problemsAr: [...new Set(problemsAr)], problems: v.problems };
}

export interface TimingApprovalResult {
  timings: ClipTimings;
  ok: boolean;
  errorAr: string | null;
}

/** Approve timings only after Fariss listened through the clip. */
export function approveTimings(
  timings: ClipTimings,
  exactText: string,
  opts: { listened: boolean },
): TimingApprovalResult {
  if (!opts.listened) {
    return { timings, ok: false, errorAr: 'استمع للمقطع كاملًا مع التظليل أولًا ثم اعتمد التوقيت' };
  }
  const check = checkTimingSave(
    { ...timings, words: timings.words.map((w) => ({ ...w, alignmentStatus: 'approved' as const })), reviewStatus: 'approved' },
    exactText,
  );
  if (!check.ok) {
    return { timings, ok: false, errorAr: check.problemsAr[0] ?? 'التوقيت غير صالح للاعتماد' };
  }
  return {
    timings: {
      ...timings,
      reviewStatus: 'approved',
      words: timings.words.map((w) => ({ ...w, alignmentStatus: 'approved' as const })),
    },
    ok: true,
    errorAr: null,
  };
}

/** Human label for a timing's evidence level — shown in the editor UI. */
export function timingEvidenceLabelAr(t: ClipTimings): string {
  if (t.reviewStatus === 'approved') return 'توقيت معتمد بسماع فارس';
  if (t.alignmentVersion === 'manual-tap-v1') return 'توقيت معدّل يدويًا — بانتظار اعتماد فارس بالسماع';
  if (t.alignmentVersion === 'proportional-seed-v1') return 'توقيت تقديري أولي — لم يُراجع بعد';
  return 'محاذاة آلية — بانتظار مراجعة فارس بالسماع';
}

// ---------------------------------------------------------------------------
// Overrides persistence shape (ha.timingsOverride.v1)
// ---------------------------------------------------------------------------

export interface TimingOverride {
  audioId: string;
  exactText: string;
  timings: ClipTimings;
  updatedAt: string;
}

export type TimingOverrides = Record<string, TimingOverride>;

export function serializeTimingOverrides(o: TimingOverrides): string {
  return JSON.stringify({ version: 1, overrides: o });
}

export function deserializeTimingOverrides(raw: string | null): TimingOverrides {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as { overrides?: unknown };
    if (!parsed || typeof parsed !== 'object' || !parsed.overrides || typeof parsed.overrides !== 'object') return {};
    const out: TimingOverrides = {};
    for (const [k, v] of Object.entries(parsed.overrides as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const o = v as Partial<TimingOverride>;
      if (typeof o.audioId !== 'string' || typeof o.exactText !== 'string' || !o.timings || typeof o.timings !== 'object') continue;
      const t = o.timings as ClipTimings;
      if (!Array.isArray(t.words)) continue;
      out[k] = {
        audioId: o.audioId,
        exactText: o.exactText,
        timings: t,
        updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : '',
      };
    }
    return out;
  } catch {
    return {};
  }
}

/** Export payload merged into src/audio/timings.json by the intake script. */
export function buildTimingExport(o: TimingOverride): { ok: boolean; json: string; problemsAr: string[] } {
  const check = checkTimingSave(o.timings, o.exactText);
  if (!check.ok) return { ok: false, json: '', problemsAr: check.problemsAr };
  return {
    ok: true,
    json: JSON.stringify({ [o.audioId]: o.timings }, null, 1),
    problemsAr: [],
  };
}
