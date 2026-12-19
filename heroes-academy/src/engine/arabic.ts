// Arabic reading/writing helpers: syllable splitting for blending practice,
// dictation error analysis, and similar-letter confusion classification.
// All pure and offline; diacritics-aware where the input carries them.

const DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;

export function stripDiacritics(text: string): string {
  return text.replace(DIACRITICS, '');
}

type Vowel = 'fatha' | 'damma' | 'kasra' | 'sukoon' | 'tanween' | null;

interface Token {
  letter: string;
  vowel: Vowel;
  vowelMark: string;
  shadda: boolean;
}

const MARKS: Record<string, Vowel> = {
  '\u064E': 'fatha',
  '\u064F': 'damma',
  '\u0650': 'kasra',
  '\u0652': 'sukoon',
  '\u064B': 'tanween',
  '\u064C': 'tanween',
  '\u064D': 'tanween',
};
const SHADDA = '\u0651';
const SUKOON = '\u0652';

function tokenize(word: string): Token[] {
  const tokens: Token[] = [];
  for (const ch of word.replace(/\u0640/g, '')) {
    if (ch === SHADDA) {
      const last = tokens[tokens.length - 1];
      if (last) last.shadda = true;
    } else if (MARKS[ch]) {
      const last = tokens[tokens.length - 1];
      if (last) {
        last.vowel = MARKS[ch];
        last.vowelMark = ch;
      }
    } else if (ch === '\u0670') {
      const last = tokens[tokens.length - 1];
      if (last) last.vowelMark += ch;
    } else {
      tokens.push({ letter: ch, vowel: null, vowelMark: '', shadda: false });
    }
  }
  return tokens;
}

function isMaddFor(letter: string, prevVowel: Vowel, anyVowelKnown: boolean): boolean {
  if (letter === 'ا' || letter === 'ى') return prevVowel === 'fatha' || !anyVowelKnown;
  if (letter === 'و') return prevVowel === 'damma' || !anyVowelKnown;
  if (letter === 'ي') return prevVowel === 'kasra' || !anyVowelKnown;
  return false;
}

/**
 * Splits a word into pronounceable syllables (CV / CVC / CVV), honoring
 * shadda (doubling), sukoon (coda), tanween, and madd letters ا و ي.
 * Works best on diacritized words; undiacritized words use a madd heuristic.
 */
export function splitSyllables(word: string): string[] {
  const clean = word.trim();
  if (!clean) return [];
  const tokens = tokenize(clean);
  const anyVowelKnown = tokens.some((t) => t.vowel !== null);
  const syllables: string[] = [];
  let cur = '';
  let curHasNucleus = false;
  let curVowel: Vowel = null;

  const push = () => {
    if (cur) syllables.push(cur);
    cur = '';
    curHasNucleus = false;
    curVowel = null;
  };

  for (const t of tokens) {
    // Madd letter lengthens the current syllable and closes it.
    if (cur && curHasNucleus && !t.shadda && t.vowel === null && isMaddFor(t.letter, curVowel, anyVowelKnown)) {
      cur += t.letter;
      push();
      continue;
    }
    if (t.shadda) {
      // First half of the doubled letter closes the previous syllable.
      cur += t.letter + SUKOON;
      push();
      cur = t.letter + t.vowelMark;
      curHasNucleus = t.vowel !== null;
      curVowel = t.vowel;
      if (t.vowel === 'tanween') push();
      continue;
    }
    if (t.vowel === 'sukoon') {
      cur += t.letter + SUKOON;
      push();
      continue;
    }
    if (t.vowel !== null) {
      if (curHasNucleus) push();
      cur += t.letter + t.vowelMark;
      curHasNucleus = true;
      curVowel = t.vowel;
      if (t.vowel === 'tanween') push();
      continue;
    }
    // Bare consonant (undiacritized input or word-final letter).
    if (cur && curHasNucleus) push();
    else if (cur && !anyVowelKnown) push();
    cur += t.letter;
  }
  if (cur) {
    // A trailing bare consonant joins the previous syllable (e.g. قَمَر → قَ / مَر).
    if (syllables.length && !curHasNucleus && cur.length <= 2) {
      syllables[syllables.length - 1] += cur;
    } else {
      syllables.push(cur);
    }
  }
  return syllables.length ? syllables : [clean];
}

export interface DictationError {
  type: 'omission' | 'addition' | 'substitution' | 'order';
  index: number;
  expected?: string;
  got?: string;
}

export interface DictationResult {
  correct: boolean;
  errors: DictationError[];
  corrected: string;
}

/**
 * Compares a dictation attempt with the target word (diacritics ignored
 * for comparison). Errors are classified via Levenshtein alignment;
 * adjacent letter swaps are reported as 'order'.
 */
export function checkDictation(target: string, input: string): DictationResult {
  const t = stripDiacritics(target).trim().replace(/\s+/g, ' ');
  const s = stripDiacritics(input).trim().replace(/\s+/g, ' ');
  if (t === s) return { correct: true, errors: [], corrected: target };

  const n = t.length;
  const m = s.length;
  const dp: number[][] = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (t[i - 1] === s[j - 1] ? 0 : 1),
      );
    }
  }
  const raw: DictationError[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && t[i - 1] === s[j - 1] && dp[i][j] === dp[i - 1][j - 1]) {
      i--; j--;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      raw.push({ type: 'substitution', index: i - 1, expected: t[i - 1], got: s[j - 1] });
      i--; j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      raw.push({ type: 'omission', index: i - 1, expected: t[i - 1] });
      i--;
    } else if (j > 0) {
      raw.push({ type: 'addition', index: i, got: s[j - 1] });
      j--;
    } else {
      break;
    }
  }
  raw.reverse();
  // Merge two adjacent swapped substitutions into a single 'order' error.
  const errors: DictationError[] = [];
  for (let k = 0; k < raw.length; k++) {
    const cur = raw[k];
    const next = raw[k + 1];
    if (
      cur.type === 'substitution' &&
      next?.type === 'substitution' &&
      next.index === cur.index + 1 &&
      cur.expected === next.got &&
      next.expected === cur.got
    ) {
      errors.push({ type: 'order', index: cur.index, expected: `${cur.expected}${next.expected}`, got: `${cur.got}${next.got}` });
      k++;
    } else {
      errors.push(cur);
    }
  }
  return { correct: false, errors, corrected: target };
}

const SHAPE_GROUPS = ['بتثني', 'جحخ', 'دذ', 'رز', 'سش', 'صض', 'طظ', 'عغ', 'فق'];
const SOUND_GROUPS = ['سص', 'تط', 'دض', 'ذزظ', 'حه', 'قك', 'ثس'];

function sameGroup(groups: string[], x: string, y: string): boolean {
  return groups.some((g) => g.includes(x) && g.includes(y));
}

/**
 * Classifies a reading slip by the first letter that differs:
 * look-alike letters → 'similar-shape', sound-alike → 'similar-sound'.
 */
export function analyzeReadingAttempt(target: string, chosen: string): 'similar-shape' | 'similar-sound' | 'other' {
  const t = stripDiacritics(target).trim();
  const s = stripDiacritics(chosen).trim();
  const len = Math.min(t.length, s.length);
  for (let i = 0; i < len; i++) {
    if (t[i] !== s[i]) {
      if (sameGroup(SHAPE_GROUPS, t[i], s[i])) return 'similar-shape';
      if (sameGroup(SOUND_GROUPS, t[i], s[i])) return 'similar-sound';
      return 'other';
    }
  }
  return 'other';
}
