// Game transfer audit (round 2, prompt: "measure whether game learning
// transfers"). Playing a game is not evidence of learning by itself, so
// every game is bound to measurable skills and gets equivalent pre/post
// transfer tests: different items, same skill, taken outside the game.
// Gains are counted in independent correct answers — never in points —
// and a delayed test (+7 days) checks retention. Distractor balance and
// anti-farming checks make sure rewards cannot be earned by random
// clicking or by exploiting lopsided answer positions.
//
// Item builders are self-contained pure logic (seeded, offline) so the
// transfer tests stay independent of the game's own question bank.

import { computeReward } from './rewards';

export type GameId = 'letter-hunter' | 'word-builder' | 'memory' | 'number-train' | 'shop' | 'maze' | 'daily' | 'phonics-feed';
export type TransferFamily = 'letter-sound' | 'word-build' | 'memory-pairs' | 'number-order' | 'money-change' | 'review-gate' | 'daily-mix';

export interface GameSkillBinding {
  gameId: GameId;
  titleAr: string;
  /** Skills this game trains (real skill ids from the catalog). */
  skillIds: string[];
  /** Primary skill measured by the transfer test unless overridden. */
  transferSkillId: string;
  family: TransferFamily;
  /** Independent correct answers in a round required before mastery XP may be earned. */
  minIndependentCorrect: number;
}

/** Independent correct answers a game round must show before mastery rewards apply. */
export const GAME_MIN_INDEPENDENT_CORRECT = 3;
/** Delay before the delayed retention transfer test. */
export const GAME_DELAYED_TEST_DAYS = 7;

export const GAME_SKILLS: Record<GameId, GameSkillBinding> = {
  'letter-hunter': {
    gameId: 'letter-hunter', titleAr: 'صائد الحروف',
    skillIds: ['ar-letter-sounds', 'ar-similar-letters', 'ar-letter-names'],
    transferSkillId: 'ar-letter-sounds', family: 'letter-sound', minIndependentCorrect: GAME_MIN_INDEPENDENT_CORRECT,
  },
  'word-builder': {
    gameId: 'word-builder', titleAr: 'تركيب الكلمات',
    skillIds: ['ar-blending', 'ar-syllables', 'ar-words-easy'],
    transferSkillId: 'ar-blending', family: 'word-build', minIndependentCorrect: GAME_MIN_INDEPENDENT_CORRECT,
  },
  memory: {
    gameId: 'memory', titleAr: 'لعبة الذاكرة',
    skillIds: ['ar-letter-sounds', 'ar-words-easy', 'math-add-concrete'],
    transferSkillId: 'ar-letter-sounds', family: 'memory-pairs', minIndependentCorrect: GAME_MIN_INDEPENDENT_CORRECT,
  },
  'number-train': {
    gameId: 'number-train', titleAr: 'قطار الأرقام',
    skillIds: ['math-compare-order', 'math-counting', 'math-place-value', 'math-fractions'],
    transferSkillId: 'math-compare-order', family: 'number-order', minIndependentCorrect: GAME_MIN_INDEPENDENT_CORRECT,
  },
  shop: {
    gameId: 'shop', titleAr: 'متجر الأرقام',
    skillIds: ['math-money', 'math-add-carry', 'math-sub-borrow'],
    transferSkillId: 'math-money', family: 'money-change', minIndependentCorrect: GAME_MIN_INDEPENDENT_CORRECT,
  },
  maze: {
    gameId: 'maze', titleAr: 'متاهة الأبطال',
    skillIds: ['ar-letter-names', 'math-add-concrete', 'en-letter-names'],
    transferSkillId: 'ar-letter-names', family: 'review-gate', minIndependentCorrect: GAME_MIN_INDEPENDENT_CORRECT,
  },
  daily: {
    gameId: 'daily', titleAr: 'التحدي اليومي',
    skillIds: ['ar-blending', 'ar-letter-sounds', 'math-compare-order', 'math-place-value', 'math-money'],
    transferSkillId: 'ar-blending', family: 'daily-mix', minIndependentCorrect: GAME_MIN_INDEPENDENT_CORRECT,
  },
  'phonics-feed': {
    gameId: 'phonics-feed', titleAr: 'أطعم البطل بالمقاطع',
    skillIds: ['ar-blending', 'ar-syllables', 'ar-letter-sounds'],
    transferSkillId: 'ar-blending', family: 'word-build', minIndependentCorrect: GAME_MIN_INDEPENDENT_CORRECT,
  },
};

export const GAME_IDS = Object.keys(GAME_SKILLS) as GameId[];

// ---------------------------------------------------------------------------
// Seeded item builders (one per transfer family)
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
const ri = (rng: () => number, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));
function shuffled<T>(rng: () => number, arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface TransferItem {
  id: string;
  gameId: GameId;
  skillId: string;
  family: TransferFamily;
  phase: 'pre' | 'post' | 'delayed';
  promptAr: string;
  options: string[];
  answer: string;
  correctIndex: number;
  /** Content identity; pre/post/delayed sets must never share an itemKey. */
  itemKey: string;
}

interface Draft { promptAr: string; answer: string; distractors: string[]; itemKey: string; skillId?: string }

const LETTERS: { letter: string; word: string; similar: string[] }[] = [
  { letter: 'ا', word: 'أسد', similar: ['ب', 'ت', 'ن'] },
  { letter: 'ب', word: 'باب', similar: ['ت', 'ث', 'ن'] },
  { letter: 'ت', word: 'تمر', similar: ['ب', 'ث', 'ي'] },
  { letter: 'ث', word: 'ثعلب', similar: ['ب', 'ت', 'ن'] },
  { letter: 'ج', word: 'جمل', similar: ['ح', 'خ', 'ع'] },
  { letter: 'ح', word: 'حصان', similar: ['ج', 'خ', 'ه'] },
  { letter: 'خ', word: 'خبز', similar: ['ج', 'ح', 'غ'] },
  { letter: 'د', word: 'دار', similar: ['ذ', 'ر', 'ز'] },
  { letter: 'ذ', word: 'ذئب', similar: ['د', 'ز', 'ر'] },
  { letter: 'ر', word: 'رجل', similar: ['ز', 'د', 'ذ'] },
  { letter: 'ز', word: 'زهرة', similar: ['ر', 'ذ', 'د'] },
  { letter: 'س', word: 'سمك', similar: ['ش', 'ص', 'ز'] },
  { letter: 'ش', word: 'شمس', similar: ['س', 'ص', 'ض'] },
  { letter: 'ص', word: 'صابون', similar: ['ض', 'س', 'ش'] },
  { letter: 'ض', word: 'ضفدع', similar: ['ص', 'د', 'ط'] },
  { letter: 'ط', word: 'طائرة', similar: ['ظ', 'ت', 'ض'] },
  { letter: 'ظ', word: 'ظبي', similar: ['ط', 'ض', 'ذ'] },
  { letter: 'ع', word: 'عين', similar: ['غ', 'ح', 'خ'] },
  { letter: 'غ', word: 'غيمة', similar: ['ع', 'خ', 'ح'] },
  { letter: 'ف', word: 'فيل', similar: ['ق', 'ب', 'ت'] },
  { letter: 'ق', word: 'قمر', similar: ['ف', 'ك', 'ع'] },
  { letter: 'ك', word: 'كتاب', similar: ['ق', 'ل', 'ف'] },
  { letter: 'ل', word: 'ليمون', similar: ['ك', 'ا', 'م'] },
  { letter: 'م', word: 'ماء', similar: ['ن', 'ه', 'و'] },
  { letter: 'ن', word: 'نجم', similar: ['ب', 'ي', 'م'] },
  { letter: 'ه', word: 'هلال', similar: ['ح', 'م', 'و'] },
  { letter: 'و', word: 'وردة', similar: ['م', 'ه', 'ر'] },
  { letter: 'ي', word: 'يد', similar: ['ب', 'ن', 'ت'] },
];

const WORDS: { word: string; syllables: string[]; emoji: string }[] = [
  { word: 'كتاب', syllables: ['كِ', 'تاب'], emoji: '📖' },
  { word: 'باب', syllables: ['با', 'ب'], emoji: '🚪' },
  { word: 'قمر', syllables: ['قَ', 'مر'], emoji: '🌙' },
  { word: 'سمك', syllables: ['سَ', 'مك'], emoji: '🐟' },
  { word: 'شمس', syllables: ['شم', 'س'], emoji: '☀️' },
  { word: 'مدرسة', syllables: ['مد', 'رسة'], emoji: '🏫' },
  { word: 'نجم', syllables: ['نج', 'م'], emoji: '⭐' },
  { word: 'فيل', syllables: ['في', 'ل'], emoji: '🐘' },
  { word: 'دار', syllables: ['دا', 'ر'], emoji: '🏠' },
  { word: 'تمر', syllables: ['تم', 'ر'], emoji: '🌴' },
  { word: 'عين', syllables: ['عي', 'ن'], emoji: '👁️' },
  { word: 'رجل', syllables: ['رَ', 'جل'], emoji: '🚶' },
  { word: 'أسد', syllables: ['أَ', 'سد'], emoji: '🦁' },
  { word: 'جمل', syllables: ['جَ', 'مل'], emoji: '🐪' },
  { word: 'خبز', syllables: ['خب', 'ز'], emoji: '🍞' },
  { word: 'زهرة', syllables: ['زه', 'رة'], emoji: '🌸' },
  { word: 'طائرة', syllables: ['طا', 'ئرة'], emoji: '✈️' },
  { word: 'غيمة', syllables: ['غي', 'مة'], emoji: '☁️' },
  { word: 'ليمون', syllables: ['لي', 'مون'], emoji: '🍋' },
  { word: 'هلال', syllables: ['هِ', 'لال'], emoji: '🌙' },
  { word: 'وردة', syllables: ['ور', 'دة'], emoji: '🌹' },
  { word: 'حصان', syllables: ['حِ', 'صان'], emoji: '🐴' },
  { word: 'ضفدع', syllables: ['ضف', 'دع'], emoji: '🐸' },
  { word: 'ثعلب', syllables: ['ثع', 'لب'], emoji: '🦊' },
];

function letterSoundDraft(rng: () => number, used: Set<string>): Draft {
  const pool = LETTERS.filter((l) => !used.has(`letter-${l.letter}`));
  const pick = pool[Math.floor(rng() * pool.length)] ?? LETTERS[0];
  used.add(`letter-${pick.letter}`);
  return {
    promptAr: `اختر الحرف الذي تبدأ به كلمة «${pick.word}»`,
    answer: pick.letter,
    distractors: pick.similar,
    itemKey: `letter-${pick.letter}`,
    skillId: 'ar-letter-sounds',
  };
}

function wordBuildDraft(rng: () => number, used: Set<string>): Draft {
  const pool = WORDS.filter((w) => !used.has(`word-${w.word}`));
  const pick = pool[Math.floor(rng() * pool.length)] ?? WORDS[0];
  used.add(`word-${pick.word}`);
  const others = shuffled(rng, WORDS.filter((w) => w.word !== pick.word)).slice(0, 3).map((w) => w.word);
  return {
    promptAr: `ركّب الكلمة من المقاطع: ${pick.syllables.join(' - ')} ${pick.emoji}`,
    answer: pick.word,
    distractors: others,
    itemKey: `word-${pick.word}`,
    skillId: 'ar-blending',
  };
}

function memoryPairDraft(rng: () => number, used: Set<string>, index: number): Draft {
  if (index % 2 === 0) {
    const d = letterSoundDraft(rng, used);
    return { ...d, promptAr: `طابق الحرف مع كلمته: أي كلمة تبدأ بالحرف «${d.answer}»؟`, answer: LETTERS.find((l) => l.letter === d.answer)?.word ?? d.answer, distractors: shuffled(rng, LETTERS.filter((l) => l.letter !== d.answer)).slice(0, 3).map((l) => l.word), itemKey: `pair-${d.itemKey}` };
  }
  let a = ri(rng, 2, 9);
  let b = ri(rng, 2, 9);
  let key = `pair-add-${a}-${b}`;
  let guard = 0;
  while (used.has(key) && guard < 20) { a = ri(rng, 2, 9); b = ri(rng, 2, 9); key = `pair-add-${a}-${b}`; guard++; }
  used.add(key);
  const ans = a + b;
  return { promptAr: `طابق العملية مع ناتجها: ${a} + ${b} = ؟`, answer: String(ans), distractors: [String(ans + 1), String(ans - 1), String(a * b === ans ? ans + 2 : a * b)], itemKey: key, skillId: 'math-add-concrete' };
}

function numberOrderDraft(rng: () => number, used: Set<string>, index: number): Draft {
  let n = ri(rng, 3, 48);
  let kind = index % 3;
  let key = `num-${kind}-${n}`;
  let guard = 0;
  while (used.has(key) && guard < 30) { n = ri(rng, 3, 48); kind = (kind + 1) % 3; key = `num-${kind}-${n}`; guard++; }
  used.add(key);
  if (kind === 0) {
    return { promptAr: `ما العدد الذي يأتي بعد ${n} مباشرة؟`, answer: String(n + 1), distractors: [String(n - 1), String(n + 2), String(n + 10)], itemKey: key, skillId: 'math-compare-order' };
  }
  if (kind === 1) {
    const nums = [n, n + ri(rng, 2, 9), n + ri(rng, 11, 20)];
    const shown = shuffled(rng, [...nums, nums[2] + 3]);
    return { promptAr: `ما أصغر عدد بين هذه الأعداد: ${shown.join('، ')}؟`, answer: String(nums[0]), distractors: [String(nums[1]), String(nums[2]), String(nums[2] + 3)], itemKey: key, skillId: 'math-compare-order' };
  }
  const tens = Math.floor(n / 10);
  return { promptAr: `كم عشرة في العدد ${n}؟`, answer: String(tens), distractors: [String(tens + 1), String(n % 10), String(tens + 2)], itemKey: key, skillId: 'math-place-value' };
}

function moneyChangeDraft(rng: () => number, used: Set<string>): Draft {
  let price = ri(rng, 3, 18);
  let paid = [20, 50][ri(rng, 0, 1)];
  let key = `money-${paid}-${price}`;
  let guard = 0;
  while (used.has(key) && guard < 30) { price = ri(rng, 3, 18); paid = [20, 50][ri(rng, 0, 1)]; key = `money-${paid}-${price}`; guard++; }
  used.add(key);
  const change = paid - price;
  return {
    promptAr: `اشتريت شيئًا بـ${price} ودفعت ${paid}. كم الباقي؟`,
    answer: String(change),
    distractors: [String(change + 1), String(change - 1), String(price)],
    itemKey: key,
    skillId: 'math-money',
  };
}

const EN_LETTERS: { letter: string; word: string; others: string[] }[] = [
  { letter: 'C', word: 'cat', others: ['dog', 'sun', 'fish'] },
  { letter: 'D', word: 'dog', others: ['cat', 'pig', 'hen'] },
  { letter: 'S', word: 'sun', others: ['moon', 'star', 'egg'] },
  { letter: 'B', word: 'ball', others: ['book', 'cup', 'bed'] },
  { letter: 'F', word: 'fish', others: ['frog', 'fox', 'fan'] },
  { letter: 'H', word: 'hen', others: ['hat', 'hand', 'horse'] },
];

function reviewGateDraft(rng: () => number, used: Set<string>, index: number): Draft {
  const slot = index % 3;
  if (slot === 0) return { ...letterSoundDraft(rng, used), skillId: 'ar-letter-names' };
  if (slot === 1) {
    const d = numberOrderDraft(rng, used, index);
    return { ...d, promptAr: `بوابة مراجعة: ${d.promptAr}`, skillId: 'math-add-concrete' };
  }
  const pool = EN_LETTERS.filter((l) => !used.has(`en-${l.letter}`));
  const pick = pool[Math.floor(rng() * pool.length)] ?? EN_LETTERS[0];
  used.add(`en-${pick.letter}`);
  return { promptAr: `بوابة مراجعة: Which word starts with ${pick.letter}?`, answer: pick.word, distractors: pick.others, itemKey: `en-${pick.letter}`, skillId: 'en-letter-names' };
}

function draftFor(family: TransferFamily, rng: () => number, used: Set<string>, index: number): Draft {
  switch (family) {
    case 'letter-sound': return letterSoundDraft(rng, used);
    case 'word-build': return wordBuildDraft(rng, used);
    case 'memory-pairs': return memoryPairDraft(rng, used, index);
    case 'number-order': return numberOrderDraft(rng, used, index);
    case 'money-change': return moneyChangeDraft(rng, used);
    case 'review-gate': return reviewGateDraft(rng, used, index);
    case 'daily-mix': {
      const sub: TransferFamily[] = ['letter-sound', 'number-order', 'word-build', 'money-change'];
      return draftFor(sub[index % sub.length], rng, used, index);
    }
  }
}

function buildSet(gameId: GameId, skillId: string, family: TransferFamily, phase: TransferItem['phase'], seed: number, count: number, used: Set<string>): TransferItem[] {
  const rng = mulberry32(seed);
  // Balanced correct-answer positions: cycle 0..3, then shuffle the cycle.
  const positions = shuffled(rng, Array.from({ length: count }, (_, i) => i % 4));
  const items: TransferItem[] = [];
  for (let i = 0; i < count; i++) {
    const draft = draftFor(family, rng, used, i);
    const distractors = [...new Set(draft.distractors.filter((d) => d !== draft.answer))].slice(0, 3);
    while (distractors.length < 3) distractors.push(`${draft.answer}${distractors.length + 1}`);
    const correctIndex = positions[i];
    const options = [...distractors];
    options.splice(correctIndex, 0, draft.answer);
    items.push({
      id: `${gameId}-${phase}-${seed}-${i}`,
      gameId,
      skillId: draft.skillId ?? skillId,
      family,
      phase,
      promptAr: draft.promptAr,
      options,
      answer: draft.answer,
      correctIndex,
      itemKey: draft.itemKey,
    });
  }
  return items;
}

export interface TransferTest {
  gameId: GameId;
  skillId: string;
  family: TransferFamily;
  pre: TransferItem[];
  post: TransferItem[];
  delayed: TransferItem[];
}

/**
 * Builds equivalent pre/post/delayed transfer tests for a game: same
 * skill and item count, but disjoint itemKeys (no question repeats
 * across phases), with balanced correct-answer positions.
 */
export function buildTransferTest(gameId: GameId, seed = 1, opts: { skillId?: string; count?: number } = {}): TransferTest {
  const binding = GAME_SKILLS[gameId];
  const skillId = opts.skillId ?? binding.transferSkillId;
  const count = Math.min(12, Math.max(4, Math.floor(opts.count ?? 8) || 8));
  const used = new Set<string>();
  const pre = buildSet(gameId, skillId, binding.family, 'pre', seed * 7919 + 11, count, used);
  const post = buildSet(gameId, skillId, binding.family, 'post', seed * 7919 + 1013, count, used);
  const delayed = buildSet(gameId, skillId, binding.family, 'delayed', seed * 7919 + 2027, count, used);
  const test: TransferTest = { gameId, skillId, family: binding.family, pre, post, delayed };
  const disjoint = checkTransferDisjointness(test);
  if (!disjoint.ok) {
    throw new Error(`transfer sets overlap for ${gameId}: ${[...disjoint.overlaps, ...disjoint.promptOverlaps].join('; ')}`);
  }
  return test;
}

/** Schedules the delayed (+7d) transfer test for a game round. */
export function scheduleGameDelayedTest(gameId: GameId, atISO: string): { gameId: GameId; skillId: string; dueAt: string; delayDays: number } {
  const at = new Date(atISO).getTime();
  const due = new Date((Number.isFinite(at) ? at : Date.now()) + GAME_DELAYED_TEST_DAYS * 24 * 60 * 60 * 1000);
  return { gameId, skillId: GAME_SKILLS[gameId].transferSkillId, dueAt: due.toISOString(), delayDays: GAME_DELAYED_TEST_DAYS };
}

// ---------------------------------------------------------------------------
// Scoring: independent-correct gain, never points
// ---------------------------------------------------------------------------

export interface TransferSetScore {
  independentCorrect: number;
  independentTotal: number;
  hintedCorrect: number;
  total: number;
  accuracy: number | null;
}

/** Scores one answered transfer set; hinted answers never count as independent. */
export function scoreTransferSet(items: TransferItem[], chosen: (string | null)[], hintedFlags: boolean[] = []): TransferSetScore {
  let independentCorrect = 0;
  let independentTotal = 0;
  let hintedCorrect = 0;
  items.forEach((item, i) => {
    const hinted = hintedFlags[i] === true;
    const correct = chosen[i] === item.answer;
    if (hinted) {
      if (correct) hintedCorrect += 1;
    } else {
      independentTotal += 1;
      if (correct) independentCorrect += 1;
    }
  });
  return {
    independentCorrect,
    independentTotal,
    hintedCorrect,
    total: items.length,
    accuracy: independentTotal > 0 ? independentCorrect / independentTotal : null,
  };
}

export interface TransferGain {
  preAccuracy: number | null;
  postAccuracy: number | null;
  /** Post minus pre independent accuracy (the transfer gain). */
  gain: number | null;
  independentGainCount: number;
  delayedAccuracy: number | null;
  /** Delayed minus pre: what survived a week later. */
  retentionGain: number | null;
  improved: boolean;
  retained: boolean | null;
  verdictAr: string;
}

/** Computes transfer gain from pre/post (and optional delayed) set scores. */
export function scoreTransfer(pre: TransferSetScore, post: TransferSetScore, delayed?: TransferSetScore): TransferGain {
  const gain = pre.accuracy !== null && post.accuracy !== null ? post.accuracy - pre.accuracy : null;
  const retentionGain = delayed && pre.accuracy !== null && delayed.accuracy !== null ? delayed.accuracy - pre.accuracy : null;
  const improved = gain !== null && gain > 0;
  const retained = retentionGain === null ? null : retentionGain > 0;
  const verdictAr = improved
    ? retained === false
      ? 'تحسّن الأداء بعد اللعب، لكنه تراجع بعد أسبوع — يحتاج مراجعة قصيرة لتثبيت المهارة.'
      : 'انتقل التعلم من اللعبة إلى أسئلة مستقلة جديدة — هذا دليل حقيقي على التقدم. 🌟'
    : 'لم يظهر بعد انتقال واضح للتعلم؛ جرّب درسًا قصيرًا للمهارة ثم أعد الاختبار.';
  return {
    preAccuracy: pre.accuracy,
    postAccuracy: post.accuracy,
    gain,
    independentGainCount: post.independentCorrect - pre.independentCorrect,
    delayedAccuracy: delayed?.accuracy ?? null,
    retentionGain,
    improved,
    retained,
    verdictAr,
  };
}

// ---------------------------------------------------------------------------
// Fairness checks: distractor balance + anti-farming
// ---------------------------------------------------------------------------

export interface DistractorBalance {
  ok: boolean;
  issues: string[];
  correctPositionCounts: number[];
  duplicateOptions: boolean;
  repeatedQuestions: boolean;
}

/**
 * Checks a question set for fairness: every item has unique options with
 * the answer present, no question repeats, and correct answers are
 * spread across positions (a set with the answer always first fails).
 */
export function distractorBalanceCheck(items: TransferItem[]): DistractorBalance {
  const issues: string[] = [];
  const maxOptions = items.reduce((m, i) => Math.max(m, i.options.length), 0);
  const correctPositionCounts = new Array(Math.max(4, maxOptions)).fill(0) as number[];
  let duplicateOptions = false;
  const seenKeys = new Set<string>();
  const seenPrompts = new Set<string>();
  let repeatedQuestions = false;
  for (const item of items) {
    if (new Set(item.options).size !== item.options.length) { duplicateOptions = true; issues.push(`duplicate-options:${item.id}`); }
    if (!item.options.includes(item.answer)) issues.push(`answer-missing:${item.id}`);
    if (item.options.length < 3) issues.push(`too-few-options:${item.id}`);
    if (item.correctIndex < 0 || item.correctIndex >= correctPositionCounts.length || item.options[item.correctIndex] !== item.answer) {
      issues.push(`bad-correct-index:${item.id}`);
    } else {
      correctPositionCounts[item.correctIndex] += 1;
    }
    if (seenKeys.has(item.itemKey) || seenPrompts.has(item.promptAr)) { repeatedQuestions = true; issues.push(`repeated-question:${item.id}`); }
    seenKeys.add(item.itemKey);
    seenPrompts.add(item.promptAr);
  }
  if (items.length >= 4) {
    const positions = Math.max(4, maxOptions);
    const expected = items.length / positions;
    const tolerance = Math.max(1, Math.ceil(expected));
    correctPositionCounts.slice(0, positions).forEach((count, pos) => {
      if (Math.abs(count - expected) > tolerance) issues.push(`position-imbalance:${pos}:${count}`);
    });
  }
  return { ok: issues.length === 0, issues, correctPositionCounts, duplicateOptions, repeatedQuestions };
}

export interface GameRound {
  gameId: GameId;
  independentCorrect: number;
  attempts: number;
  hintedCorrect?: number;
  rewardXp?: number;
  at?: string;
  preAccuracy?: number | null;
  postAccuracy?: number | null;
  delayedAccuracy?: number | null;
}

export interface AntiFarmingResult {
  ok: boolean;
  issues: string[];
  /** Mastery XP the rounds may legitimately earn (gated on independent correct). */
  masteryRewardXp: number;
  participationXp: number;
  /** Mastery XP a random clicker would earn on the same attempts (must stay 0/low). */
  randomClickMasteryXp: number;
  randomClickTotalXp: number;
  genuineTotalXp: number;
}

/** Simulates random clicking: expected independent correct ≈ attempts/options, seeded. */
export function simulateRandomClicking(attempts: number, optionsPerItem = 4, seed = 7): { independentCorrect: number; attempts: number } {
  const rng = mulberry32(seed);
  let independentCorrect = 0;
  for (let i = 0; i < Math.max(0, attempts); i++) if (rng() < 1 / Math.max(2, optionsPerItem)) independentCorrect += 1;
  return { independentCorrect, attempts };
}

/**
 * Verifies that game rewards require real skill: mastery XP is paid only
 * when a round shows >= GAME_MIN_INDEPENDENT_CORRECT independent correct
 * answers on the target skill, and a simulated random clicker earns no
 * mastery XP and only diminished participation XP.
 */
export function antiFarmingCheck(rounds: GameRound[]): AntiFarmingResult {
  const issues: string[] = [];
  let masteryRewardXp = 0;
  let participationXp = 0;
  let genuineTotalXp = 0;
  let randomClickMasteryXp = 0;
  let randomClickTotalXp = 0;
  rounds.forEach((round, idx) => {
    const binding = GAME_SKILLS[round.gameId];
    const minIndependent = binding?.minIndependentCorrect ?? GAME_MIN_INDEPENDENT_CORRECT;
    const base = 10;
    const reward = computeReward({
      base,
      independent: round.independentCorrect >= minIndependent,
      hintLevel: round.independentCorrect >= minIndependent ? 0 : 2,
      sameDayRepeats: idx,
    });
    const gatedMastery = round.independentCorrect >= minIndependent ? reward.masteryXp : 0;
    if (round.independentCorrect < minIndependent && (round.rewardXp ?? 0) > reward.participationXp + gatedMastery) {
      issues.push(`reward-without-evidence:${round.gameId}:${idx}`);
    }
    masteryRewardXp += gatedMastery;
    participationXp += reward.participationXp;
    genuineTotalXp += reward.participationXp + gatedMastery;

    const sim = simulateRandomClicking(round.attempts, 4, 100 + idx);
    const simReward = computeReward({ base, independent: sim.independentCorrect >= minIndependent, hintLevel: sim.independentCorrect >= minIndependent ? 0 : 2, sameDayRepeats: idx });
    const simMastery = sim.independentCorrect >= minIndependent ? simReward.masteryXp : 0;
    randomClickMasteryXp += simMastery;
    randomClickTotalXp += simReward.participationXp + simMastery;
  });
  if (randomClickMasteryXp > 0 && rounds.length > 0 && randomClickTotalXp >= genuineTotalXp && genuineTotalXp > 0) {
    issues.push('random-clicking-rivals-genuine');
  }
  return {
    ok: issues.length === 0,
    issues,
    masteryRewardXp,
    participationXp,
    randomClickMasteryXp,
    randomClickTotalXp,
    genuineTotalXp,
  };
}

// ---------------------------------------------------------------------------
// Contribution log: which games actually improved which skills
// ---------------------------------------------------------------------------

export interface GameContribution {
  gameId: GameId;
  titleAr: string;
  skillIds: string[];
  rounds: number;
  totalIndependentCorrect: number;
  /** Mean post-minus-pre independent accuracy across measured rounds. */
  independentGain: number | null;
  /** Mean delayed accuracy across rounds that have one. */
  delayedRetention: number | null;
  verdictAr: string;
}

/** Aggregates game rounds into a per-game contribution report (learning, not play counts). */
export function gameContributionLog(rounds: GameRound[]): GameContribution[] {
  return GAME_IDS.map((gameId) => {
    const mine = rounds.filter((r) => r.gameId === gameId);
    const gains = mine
      .filter((r) => typeof r.preAccuracy === 'number' && typeof r.postAccuracy === 'number')
      .map((r) => (r.postAccuracy as number) - (r.preAccuracy as number));
    const delayed = mine.filter((r) => typeof r.delayedAccuracy === 'number').map((r) => r.delayedAccuracy as number);
    const independentGain = gains.length ? gains.reduce((s, g) => s + g, 0) / gains.length : null;
    const delayedRetention = delayed.length ? delayed.reduce((s, d) => s + d, 0) / delayed.length : null;
    const verdictAr =
      mine.length === 0
        ? 'لم تُلعب بعد.'
        : independentGain === null
          ? 'لُعبت دون قياس انتقال بعد؛ شغّل اختبار ما قبل/بعد اللعب لقياس الأثر.'
          : independentGain > 0
            ? 'ساهمت في تحسين المهارة المستهدفة بأسئلة مستقلة جديدة.'
            : 'لا دليل بعد على تحسين المهارة؛ قد تحتاج المهارة درسًا قبل اللعب.';
    return {
      gameId,
      titleAr: GAME_SKILLS[gameId].titleAr,
      skillIds: [...GAME_SKILLS[gameId].skillIds],
      rounds: mine.length,
      totalIndependentCorrect: mine.reduce((s, r) => s + Math.max(0, r.independentCorrect || 0), 0),
      independentGain,
      delayedRetention,
      verdictAr,
    };
  });
}

// ---------------------------------------------------------------------------
// Round 4 (prompt 11): disjointness assertion + parent-friendly report
// ---------------------------------------------------------------------------

export interface DisjointnessResult {
  ok: boolean;
  /** itemKeys appearing in more than one phase (must be empty). */
  overlaps: string[];
  /** Prompts appearing in more than one phase (must be empty). */
  promptOverlaps: string[];
}

/**
 * Asserts that pre/post/delayed transfer sets share no item: the same
 * question must never appear in two phases, or the "gain" would just
 * measure memorization of the pre-test. Returns every overlap found.
 */
export function checkTransferDisjointness(test: TransferTest): DisjointnessResult {
  const phases: [string, TransferItem[]][] = [['pre', test.pre], ['post', test.post], ['delayed', test.delayed]];
  const seenKeys = new Map<string, string>();
  const seenPrompts = new Map<string, string>();
  const overlaps: string[] = [];
  const promptOverlaps: string[] = [];
  for (const [phase, items] of phases) {
    for (const item of items) {
      const prevKey = seenKeys.get(item.itemKey);
      if (prevKey && prevKey !== phase) overlaps.push(`${item.itemKey} (${prevKey}/${phase})`);
      seenKeys.set(item.itemKey, phase);
      const prevPrompt = seenPrompts.get(item.promptAr);
      if (prevPrompt && prevPrompt !== phase) promptOverlaps.push(`${item.promptAr} (${prevPrompt}/${phase})`);
      seenPrompts.set(item.promptAr, phase);
    }
  }
  return { ok: overlaps.length === 0 && promptOverlaps.length === 0, overlaps, promptOverlaps };
}

export interface GameTransferReportEntry {
  gameId: GameId;
  titleAr: string;
  skillIds: string[];
  roundsPlayed: number;
  /** Rounds with both a pre and a post independent measurement. */
  roundsMeasured: number;
  meanPreAccuracy: number | null;
  meanPostAccuracy: number | null;
  /** Mean post-minus-pre independent accuracy (the transfer gain). */
  meanGain: number | null;
  meanDelayedAccuracy: number | null;
  /** Parent-friendly Arabic summary with sample sizes and uncertainty. */
  summaryAr: string;
}

export interface TransferReport {
  entries: GameTransferReportEntry[];
  /** Games with measured positive transfer gain. */
  gamesWithGain: GameId[];
  overallAr: string;
}

/**
 * Parent-friendly transfer report: per game, what the independent
 * pre/post/delayed measurements actually show — with round counts, so
 * a gain from a single round is never presented as settled fact.
 */
export function transferReport(rounds: GameRound[]): TransferReport {
  const entries: GameTransferReportEntry[] = GAME_IDS.map((gameId) => {
    const binding = GAME_SKILLS[gameId];
    const mine = rounds.filter((r) => r.gameId === gameId);
    const measured = mine.filter((r) => typeof r.preAccuracy === 'number' && typeof r.postAccuracy === 'number');
    const delayed = mine.filter((r) => typeof r.delayedAccuracy === 'number');
    const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    const meanPreAccuracy = mean(measured.map((r) => r.preAccuracy as number));
    const meanPostAccuracy = mean(measured.map((r) => r.postAccuracy as number));
    const meanGain = meanPreAccuracy !== null && meanPostAccuracy !== null ? meanPostAccuracy - meanPreAccuracy : null;
    const meanDelayedAccuracy = mean(delayed.map((r) => r.delayedAccuracy as number));
    const pctAr = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)}%`);
    let summaryAr: string;
    if (mine.length === 0) {
      summaryAr = `«${binding.titleAr}» لم تُلعب بعد.`;
    } else if (measured.length === 0) {
      summaryAr = `«${binding.titleAr}» لُعبت ${mine.length} مرة دون قياس قبل/بعد بعد، فلا نستطيع الحكم على أثرها. شغّل قياس الانتقال لمعرفة الأثر الحقيقي.`;
    } else {
      const gainPts = Math.round((meanGain as number) * 100);
      const direction = gainPts > 0 ? `تحسّن بمقدار ${gainPts} نقطة` : gainPts < 0 ? `تراجع بمقدار ${Math.abs(gainPts)} نقطة` : 'بقي كما هو';
      const delayedPart = meanDelayedAccuracy !== null
        ? ` وبعد أسبوع بقي الأداء عند ${pctAr(meanDelayedAccuracy)} (${delayed.length} قياس مؤجل).`
        : ' لم يحن قياس التذكّر بعد أسبوع بعد.';
      const uncertainty = measured.length < 2
        ? ' هذه نتيجة جولة واحدة فقط، فاعتبرها إشارة أولية لا حكمًا نهائيًا.'
        : '';
      summaryAr = `«${binding.titleAr}»: قبل اللعب ${pctAr(meanPreAccuracy)} وبعده ${pctAr(meanPostAccuracy)} — ${direction} في أسئلة مستقلة جديدة (${measured.length} جولة مقاسة).${delayedPart}${uncertainty}`;
    }
    return {
      gameId, titleAr: binding.titleAr, skillIds: [...binding.skillIds],
      roundsPlayed: mine.length, roundsMeasured: measured.length,
      meanPreAccuracy, meanPostAccuracy, meanGain, meanDelayedAccuracy, summaryAr,
    };
  });
  const gamesWithGain = entries.filter((e) => e.meanGain !== null && e.meanGain > 0).map((e) => e.gameId);
  const measuredGames = entries.filter((e) => e.roundsMeasured > 0);
  const overallAr = measuredGames.length === 0
    ? 'لا توجد قياسات انتقال بعد. اللعب وحده لا يثبت التعلم؛ قياس قبل/بعد بأسئلة جديدة هو الدليل.'
    : gamesWithGain.length > 0
      ? `أظهرت ${gamesWithGain.length} من ${measuredGames.length} ألعاب مقاسة تحسّنًا في أسئلة مستقلة خارج اللعبة — هذا انتقال تعلم حقيقي.`
      : 'الألعاب المقاسة لم تُظهر تحسّنًا بعد في الأسئلة المستقلة. جرّب درسًا قصيرًا للمهارة قبل اللعب ثم أعد القياس.';
  return { entries, gamesWithGain, overallAr };
}
