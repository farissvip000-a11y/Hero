// محرك مزامنة الكلمات مع الصوت (karaoke) — خطة نائب المدير CHATGPT-POEM-SYNC-PLAN.md
// التوقيتات تأتي من أحداث WordBoundary أو المحاذاة القسرية على الصوت النهائي،
// لا من تقدير زمني. الكلمة الحالية تُحسب من موضع التشغيل الفعلي فقط.

export interface WordTiming {
  wordId: string;
  text: string;
  startMs: number;
  endMs: number;
  confidence: number;
  lineIndex: number;
  wordIndex: number;
  alignmentStatus: 'approved' | 'needs_review' | 'estimated';
}

export interface ClipTimings {
  audioId: string;
  textVersion: number;
  durationMs: number;
  alignmentMethod: 'edge-boundary' | 'forced';
  alignmentVersion: string;
  reviewStatus: 'approved' | 'needs_review';
  words: WordTiming[];
}

/** بحث ثنائي عن الكلمة المنطوقة عند موضع معين. يعيد -1 أثناء الصمت بين الكلمات. */
export function findActiveWord(words: WordTiming[], positionMs: number): number {
  let low = 0;
  let high = words.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const w = words[mid];
    if (positionMs < w.startMs) high = mid - 1;
    else if (positionMs >= w.endMs) low = mid + 1;
    else return mid;
  }
  return -1;
}

/** البيت/السطر النشط عند موضع معين (آخر سطر بدأت كلماته). */
export function findActiveLine(words: WordTiming[], positionMs: number): number {
  let line = -1;
  for (const w of words) {
    if (w.startMs <= positionMs) line = w.lineIndex;
    else break;
  }
  return line;
}

/** موضع بداية بيت (أول كلمة فيه) ونهايته. */
export function lineRange(words: WordTiming[], lineIndex: number): { startMs: number; endMs: number } | null {
  const ws = words.filter((w) => w.lineIndex === lineIndex);
  if (!ws.length) return null;
  return { startMs: ws[0].startMs, endMs: ws[ws.length - 1].endMs };
}

/** موضع إعادة كلمة مع هامش صوتي قبلها (100–150ms) دون تجاوز بداية المقطع. */
export function wordReplayPosition(word: WordTiming, preRollMs = 120): number {
  return Math.max(0, word.startMs - preRollMs);
}

export interface TimingValidation {
  ok: boolean;
  problems: string[];
  coverage: number; // نسبة الكلمات ذات التوقيت الصالح
}

/** تحقق آلي من سلامة التوقيتات: رتابة، حدود، تغطية، ترتيب مطابق للنص. */
export function validateTimings(t: ClipTimings, expectedWords: string[]): TimingValidation {
  const problems: string[] = [];
  const words = t.words;
  if (words.length !== expectedWords.length) {
    problems.push(`word count ${words.length} != text ${expectedWords.length}`);
  }
  let valid = 0;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    let good = true;
    if (w.startMs < 0 || w.endMs <= w.startMs) { problems.push(`${w.wordId}: bad span`); good = false; }
    if (w.endMs > t.durationMs + 50) { problems.push(`${w.wordId}: beyond duration`); good = false; }
    if (i > 0 && w.startMs < words[i - 1].startMs) { problems.push(`${w.wordId}: not monotonic`); good = false; }
    if (i > 0 && w.startMs < words[i - 1].endMs - 30) { problems.push(`${w.wordId}: overlaps previous`); good = false; }
    if (expectedWords[i] !== undefined && normalizeWord(w.text) !== normalizeWord(expectedWords[i])) {
      problems.push(`${w.wordId}: text mismatch "${w.text}" vs "${expectedWords[i]}"`); good = false;
    }
    if (w.alignmentStatus === 'needs_review' && t.reviewStatus === 'approved') {
      problems.push(`${w.wordId}: low-confidence word in approved clip`); good = false;
    }
    if (good) valid += 1;
  }
  const coverage = words.length ? valid / words.length : 0;
  return { ok: problems.length === 0, problems, coverage };
}

export function normalizeWord(w: string): string {
  return w.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[^\u0621-\u064A\w]/g, '').trim();
}

/** تقسيم نص عربي إلى كلمات للعرض (يحتفظ بالتشكيل). */
export function splitDisplayWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}
