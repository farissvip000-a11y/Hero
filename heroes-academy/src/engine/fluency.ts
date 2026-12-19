// Reading fluency measurement — HUMAN-OBSERVED only. A parent (or the child
// self-timing with a stopwatch) counts correct words and errors while the
// child reads aloud; this module never claims automated speech scoring.
// Speed (WCPM), accuracy, and comprehension are always reported separately,
// and speed alone can never satisfy the mastery gate.

export type ReadingLanguage = 'arabic' | 'english';
export type ReadingMode = 'independent' | 'assisted' | 'listening';

export interface FluencyErrors {
  omission: number;
  substitution: number;
  misread: number;
  selfCorrected: number;
}

export interface FluencyObservationInput {
  language: ReadingLanguage;
  level: 1 | 2 | 3;
  textId: string;
  totalWords: number;
  correctWords: number;
  errors: FluencyErrors;
  seconds: number;
  comprehensionCorrect: number;
  comprehensionTotal: number;
  mode: ReadingMode;
  observedBy: 'parent' | 'self-timed';
  at?: string;
}

export interface FluencyResult {
  wcpm: number;
  accuracy: number;
  comprehension: number;
  valid: boolean;
  issues: string[];
  method: 'human-observed';
}

export interface FluencyRecord extends FluencyObservationInput {
  result: FluencyResult;
  at: string;
}

export function computeFluency(input: FluencyObservationInput): FluencyResult {
  const issues: string[] = [];
  const { totalWords, correctWords, seconds, comprehensionCorrect, comprehensionTotal } = input;
  const errors = input.errors ?? { omission: 0, substitution: 0, misread: 0, selfCorrected: 0 };
  if (!(seconds > 0)) issues.push('seconds must be > 0');
  if (!(totalWords > 0)) issues.push('totalWords must be > 0');
  if (correctWords < 0) issues.push('correctWords must be >= 0');
  if (correctWords > totalWords) issues.push('correctWords exceeds totalWords');
  for (const k of ['omission', 'substitution', 'misread', 'selfCorrected'] as const) {
    if (errors[k] < 0 || !Number.isInteger(errors[k])) issues.push(`errors.${k} must be a non-negative integer`);
  }
  // Omitted / substituted / misread words can never count as correct.
  // Self-corrections are NOT subtracted: the child fixed the word, so it may
  // legitimately count as correct (tracked separately as a positive signal).
  const maxCorrect = totalWords - errors.omission - errors.substitution - errors.misread;
  if (correctWords > maxCorrect) {
    issues.push('correctWords inconsistent with errors: omitted/substituted/misread words cannot be correct');
  }
  if (comprehensionTotal < 0 || comprehensionCorrect < 0 || comprehensionCorrect > comprehensionTotal) {
    issues.push('comprehension counts inconsistent');
  }
  const minutes = seconds / 60;
  const wcpm = minutes > 0 ? correctWords / minutes : 0;
  const accuracy = totalWords > 0 ? correctWords / totalWords : 0;
  const comprehension = comprehensionTotal > 0 ? comprehensionCorrect / comprehensionTotal : 0;
  return { wcpm, accuracy, comprehension, valid: issues.length === 0, issues, method: 'human-observed' };
}

export function makeFluencyRecord(input: FluencyObservationInput): FluencyRecord {
  return { ...input, at: input.at ?? new Date().toISOString(), result: computeFluency(input) };
}

export interface FluencySummary {
  language: ReadingLanguage;
  level: 1 | 2 | 3;
  count: number;
  latest: FluencyRecord | null;
  best: FluencyRecord | null;
  trend: 'improving' | 'flat' | 'declining';
}

/** Per language+level summary over valid READING records (listening excluded). */
export function summarizeFluency(records: FluencyRecord[]): FluencySummary[] {
  const valid = records.filter((r) => r.result.valid && r.mode !== 'listening');
  const keys = new Map<string, FluencyRecord[]>();
  for (const r of valid) {
    const k = `${r.language}:${r.level}`;
    if (!keys.has(k)) keys.set(k, []);
    keys.get(k)!.push(r);
  }
  const out: FluencySummary[] = [];
  for (const [k, list] of keys) {
    const sorted = [...list].sort((a, b) => a.at.localeCompare(b.at));
    const [language, levelStr] = k.split(':');
    const best = sorted.reduce((b, r) => (r.result.wcpm > b.result.wcpm ? r : b), sorted[0]);
    let trend: FluencySummary['trend'] = 'flat';
    if (sorted.length >= 2) {
      const half = Math.floor(sorted.length / 2);
      const first = sorted.slice(0, half || 1);
      const last = sorted.slice(sorted.length - (half || 1));
      const avg = (xs: FluencyRecord[]) => xs.reduce((s, r) => s + r.result.wcpm, 0) / xs.length;
      const diff = avg(last) - avg(first);
      trend = diff > 1 ? 'improving' : diff < -1 ? 'declining' : 'flat';
    }
    out.push({
      language: language as ReadingLanguage,
      level: Number(levelStr) as 1 | 2 | 3,
      count: sorted.length,
      latest: sorted[sorted.length - 1],
      best,
      trend,
    });
  }
  return out.sort((a, b) => a.language.localeCompare(b.language) || a.level - b.level);
}

export interface FluencyGateResult {
  mastered: boolean;
  reasons: string[];
}

/**
 * Fluency mastery requires accuracy AND comprehension on at least two
 * different days (independent reading). Speed alone never masters.
 */
export function fluencyMasteryGate(records: FluencyRecord[]): FluencyGateResult {
  const reasons: string[] = [];
  const eligible = records.filter((r) => r.result.valid && r.mode === 'independent');
  const qualifying = eligible.filter((r) => r.result.accuracy >= 0.9 && r.result.comprehension >= 0.8);
  const days = new Set(qualifying.map((r) => r.at.slice(0, 10)));
  if (!eligible.length) reasons.push('no valid independent reading records');
  if (!qualifying.length) reasons.push('no record with accuracy>=0.9 and comprehension>=0.8');
  if (days.size < 2) reasons.push('needs qualifying records on at least 2 different days');
  return { mastered: days.size >= 2, reasons };
}

// ---------------------------------------------------------------------------
// Unseen-word decoding: build decodable words ONLY from taught sounds /
// syllables, guaranteed absent from the child's known-word list. This proves
// decoding skill rather than memorized sight reading.
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export interface UnseenDecodeItem {
  word: string;
  syllables: string[];
  isPseudoword: boolean;
}

/**
 * @param taughtSyllables syllables/grapheme chunks the child has been taught
 *   (e.g. Arabic ['بَ','مَ','تَ','نُ'] or English ['ca','t','su','n']).
 * @param knownWords words the child already knows (must be excluded).
 * Generates 2–3 syllable combinations; every item is composed exclusively of
 * taught syllables and is verified absent from knownWords.
 */
export function buildUnseenDecodeSet(
  taughtSyllables: string[],
  knownWords: string[],
  seed: number,
  count: number,
): UnseenDecodeItem[] {
  const rng = mulberry32(seed);
  const known = new Set(knownWords.map((w) => w.trim()));
  const pool = [...new Set(taughtSyllables.filter(Boolean))];
  const out: UnseenDecodeItem[] = [];
  const seen = new Set<string>();
  let guard = 0;
  while (out.length < count && guard < count * 200 + 100) {
    guard++;
    const n = 2 + Math.floor(rng() * 2); // 2 or 3 syllables
    const syllables = Array.from({ length: n }, () => pool[Math.floor(rng() * pool.length)]);
    const word = syllables.join('');
    if (!word || seen.has(word) || known.has(word)) continue;
    seen.add(word);
    out.push({ word, syllables, isPseudoword: true });
  }
  return out;
}

/** True when every grapheme chunk of `word` (given as syllables) was taught. */
export function isDecodableFromTaught(syllables: string[], taughtSyllables: string[]): boolean {
  const taught = new Set(taughtSyllables);
  return syllables.length > 0 && syllables.every((s) => taught.has(s));
}

// ---------------------------------------------------------------------------
// Delayed reading tests: re-check a passed skill after 7 and 30 days so
// "mastered" means retained, not just performed once.
// ---------------------------------------------------------------------------

export interface DelayedReadingSchedule {
  skillId: string;
  passedAt: string;
  due7d: string;
  due30d: string;
}

export function scheduleDelayedReading(skillId: string, passedAtISO: string): DelayedReadingSchedule {
  const base = new Date(passedAtISO);
  const add = (days: number) => new Date(base.getTime() + days * 86400000).toISOString();
  return { skillId, passedAt: base.toISOString(), due7d: add(7), due30d: add(30) };
}

export interface DelayedReadingRecord {
  skillId: string;
  stage: 7 | 30;
  dueAt: string;
  completedAt?: string;
  passed?: boolean;
}

export function isDelayedDue(record: DelayedReadingRecord, now: Date | string): boolean {
  if (record.completedAt) return false;
  const t = typeof now === 'string' ? new Date(now).getTime() : now.getTime();
  return t >= new Date(record.dueAt).getTime();
}
