// Shared core for Scout-Round-6 phonics games (Heroes Academy).
// Patterns adapted from Feed The Monster (curiouslearning/FeedTheMonsterJS):
// audio-only letter hunt, syllable-build feeding, decodable-word streaks.
// Patterns only — all words, art direction and text here are original and
// drawn from Heroes' own decodability-checked lesson lists.
// Pure logic, no React Native imports (same convention as recoveryGames.ts):
// seeded RNG, first-touch evidence, star = >=4/6 first-touch independent,
// correct-position balance <=40% per slot, games never grant mastery.

export const ITEMS_PER_ROUND = 6;
export const STAR_MIN_INDEPENDENT = 4;
export const POSITION_BALANCE_MAX = 0.4;
export const MIN_TAP_TARGET_DP = 48;

export type AudioState = 'approved' | 'recording-pending';

export interface SoundButton {
  clipKey: string;
  audioState: AudioState;
  /** Honest child-facing label when the clip is not approved yet. */
  pendingLabelAr?: string;
  tapTargetDp: number;
}

export interface GameOption {
  id: string;
  label: string; // glyph / syllable / emoji — always renderable without audio
  tapTargetDp: number;
}

export interface ItemEvidence {
  itemKey: string;
  firstTapCorrect: boolean;
  retries: number;
  hintTier: number; // 0 none, 1 visual hint, 2 guided
  latencyBucket: 'fast' | 'normal' | 'slow';
}

export interface RoundResult {
  items: number;
  firstTouchIndependent: number;
  star: boolean;
  evidence: ItemEvidence[];
}

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWith<T>(items: T[], rand: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Place the correct option at a balanced slot (no slot >40% over a round). */
export function balancedOptions<T>(
  correct: T,
  distractors: T[],
  rand: () => number,
  slotCounts: number[],
): { options: T[]; correctIndex: number } {
  const pool = shuffleWith(distractors, rand);
  const n = pool.length + 1;
  let slot = 0;
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    const c = slotCounts[i] ?? 0;
    if (c < best) { best = c; slot = i; }
  }
  const options = [...pool];
  options.splice(slot, 0, correct);
  slotCounts[slot] = (slotCounts[slot] ?? 0) + 1;
  return { options, correctIndex: slot };
}

export function scoreRound(evidence: ItemEvidence[]): RoundResult {
  const independent = evidence.filter((e) => e.firstTapCorrect && e.hintTier === 0).length;
  return {
    items: evidence.length,
    firstTouchIndependent: independent,
    star: evidence.length > 0 && independent >= Math.ceil((evidence.length * 2) / 3)
      && independent >= Math.min(STAR_MIN_INDEPENDENT, evidence.length),
    evidence,
  };
}

/** A sound button may only play when its clip is human-approved. */
export function soundPlayable(btn: SoundButton): boolean {
  return btn.audioState === 'approved';
}

export interface GamesConfig {
  direction: 'rtl';
  minTapTargetDp: number;
  generatedFrom: string;
  letters: LetterEntry[];
  wordsByLevel: Record<string, WordEntry[]>;
}

export interface LetterEntry {
  id: string;
  letter: string;
  nameAr: string;
  sound: SoundButton;
  distractors: string[]; // similar-shape / similar-sound letters
}

export interface WordEntry {
  id: string;
  word: string;
  vocalized: string;
  syllables: string[];
  emoji: string;
  meaningAr: string;
  level: number;
}

export interface ConfigProblem { path: string; problem: string }

/** Static config gate: RTL, tap targets, honest audio, decodable words only. */
export function validateGamesConfig(
  cfg: GamesConfig,
  decodableByLevel: Record<string, string[]>,
  approvedClipKeys: Set<string>,
): ConfigProblem[] {
  const problems: ConfigProblem[] = [];
  if (cfg.direction !== 'rtl') problems.push({ path: 'direction', problem: 'must be rtl' });
  if (cfg.minTapTargetDp < MIN_TAP_TARGET_DP) {
    problems.push({ path: 'minTapTargetDp', problem: `below ${MIN_TAP_TARGET_DP}dp` });
  }
  for (const l of cfg.letters) {
    if (l.sound.tapTargetDp < MIN_TAP_TARGET_DP) {
      problems.push({ path: `letters.${l.id}.sound`, problem: 'tap target below 48dp' });
    }
    const approved = approvedClipKeys.has(l.sound.clipKey);
    if (l.sound.audioState === 'approved' && !approved) {
      problems.push({ path: `letters.${l.id}.sound`, problem: 'claims approved but clip is not human-approved' });
    }
    if (l.sound.audioState === 'recording-pending' && !l.sound.pendingLabelAr) {
      problems.push({ path: `letters.${l.id}.sound`, problem: 'pending clip without honest «قيد التسجيل» label' });
    }
    if (l.distractors.length < 2) {
      problems.push({ path: `letters.${l.id}`, problem: 'needs at least 2 distractor letters' });
    }
  }
  for (const [level, words] of Object.entries(cfg.wordsByLevel)) {
    const allowed = new Set(decodableByLevel[level] ?? []);
    for (const w of words) {
      if (!allowed.has(w.word)) {
        problems.push({ path: `wordsByLevel.${level}.${w.id}`, problem: 'word not in decodability-checked list' });
      }
      if (w.syllables.length < 1) {
        problems.push({ path: `wordsByLevel.${level}.${w.id}`, problem: 'no syllable tiles' });
      }
      if (normalizeSyllableJoin(w.syllables.join('')) !== normalizeSyllableJoin(w.vocalized)) {
        problems.push({ path: `wordsByLevel.${level}.${w.id}`, problem: 'syllable tiles do not rebuild the vocalized word' });
      }
    }
  }
  return problems;
}

/** Content writes shadda split across syllables (بَطْ+طَة); merge Cْ+C → Cّ. */
export function normalizeSyllableJoin(s: string): string {
  const chars = [...s];
  const out: string[] = [];
  for (const ch of chars) {
    const prevBase = out.length >= 2 ? out[out.length - 2] : null;
    const prevMark = out.length >= 1 ? out[out.length - 1] : null;
    if (prevMark === 'ْ' && prevBase === ch) {
      out[out.length - 1] = 'ّ';
    } else {
      out.push(ch);
    }
  }
  // Canonical mark order per grapheme (vowel before shadda) so split-shadda
  // joins compare equal to directly-written shadda forms.
  const rank = (m: string) => (m === 'ّ' ? 2 : m === 'ْ' ? 3 : 1);
  const isMark = (c: string) => /[\u064B-\u0652\u0670]/.test(c);
  const res: string[] = [];
  let run: string[] = [];
  const flush = () => { res.push(...run.sort((a, b) => rank(a) - rank(b))); run = []; };
  for (const ch of out) {
    if (isMark(ch)) run.push(ch);
    else { flush(); res.push(ch); }
  }
  flush();
  return res.join('');
}
