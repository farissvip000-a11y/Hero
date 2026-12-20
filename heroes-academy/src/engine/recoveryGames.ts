// Recovery games engine (GAMES_SPECS_01 §0–§4, §6.1) — pure logic.
//  - Seeded true shuffle; correct-position balance ≤40% per slot (CI).
//  - Random-player simulation must earn 0 round stars (CI).
//  - Every item carries a non-empty visualPrompt (no-audio completion).
//  - Round star: ≥4/6 first-touch independent (≥2/3 generally).
//  - Ladder L1–L5: 2 consecutive independent → up; 2 first-touch
//    failures → down. Never shown to the child.
//  - Evidence unit = first touch; games never grant mastery (A/B tests do).
//  - Anti-farming: same itemKey counts toward a star at most 3×/day.

export const GAME_ITEMS_PER_ROUND = 6;
export const COUNT_ITEMS_PER_ROUND = 5;
export const STAR_MIN_INDEPENDENT = 4;
export const MAX_SAME_DAY_ITEM_COUNTS = 3;
export const POSITION_BALANCE_MAX = 0.4;

export interface GameOption {
  id: string;
  label: string; // glyph / numeral / emoji visual — always renderable without audio
}

export interface GameItem {
  itemKey: string;
  kind: 'letter' | 'count' | 'sequence' | 'compare';
  level: number; // 1..5
  visualPrompt: string; // what the child sees (emoji/glyph/objects) — never empty
  promptAr: string;
  options: GameOption[];
  correctId: string;
  skillTag: string;
  source: 'due' | 'weak' | 'new';
  count?: number;
  objectEmoji?: string;
  sequence?: (number | null)[];
  compareCounts?: [number, number];
  targetGlyph?: string;
  wordAr?: string;
  wordEmoji?: string;
  showWord?: boolean;
  highlightInitial?: boolean;
  tapCount?: boolean;
}

export interface ItemEvidence {
  itemKey: string;
  skillTag: string;
  firstTapCorrect: boolean;
  retries: number;
  hintTier: number; // 0 none, 1 visual hint, 2 guided
  errorType: string | null;
  source: 'due' | 'weak' | 'new';
  latencyBucket: 'fast' | 'normal' | 'slow';
}

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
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

// --- Letter game (Game A) --------------------------------------------------

export interface LetterWord {
  wordAr: string;
  emoji: string;
  initialGlyph: string;
}

export const BA_FAMILY = ['ب', 'ت', 'ث', 'ن', 'ي'] as const;
export const LETTER_WORDS: LetterWord[] = [
  { wordAr: 'بَابٌ', emoji: '🚪', initialGlyph: 'ب' },
  { wordAr: 'بَطِّيخٌ', emoji: '🍉', initialGlyph: 'ب' },
  { wordAr: 'بَصَلٌ', emoji: '🧅', initialGlyph: 'ب' },
  { wordAr: 'تُفَّاحَةٌ', emoji: '🍎', initialGlyph: 'ت' },
  { wordAr: 'ثَعْلَبٌ', emoji: '🦊', initialGlyph: 'ث' },
  { wordAr: 'نَجْمَةٌ', emoji: '⭐', initialGlyph: 'ن' },
  { wordAr: 'يَدٌ', emoji: '✋', initialGlyph: 'ي' },
];

const DOT_COUNTS: Record<string, number> = { ب: 1, ت: 2, ث: 3, ن: 1, ي: 2 };

export function dotCount(glyph: string): number {
  return DOT_COUNTS[glyph] ?? 0;
}

function letterOptions(
  correct: string,
  rand: () => number,
  sameFamilyOnly: boolean,
): GameOption[] {
  const pool = sameFamilyOnly
    ? BA_FAMILY.filter((g) => g !== correct)
    : BA_FAMILY.filter((g) => g !== correct);
  const distractors = shuffleWith([...pool], rand).slice(0, 2);
  const glyphs = shuffleWith([correct, ...distractors], rand);
  return glyphs.map((g, i) => ({ id: `o${i + 1}`, label: g }));
}

function correctOptionId(options: GameOption[], correctLabel: string): string {
  return options.find((o) => o.label === correctLabel)?.id ?? options[0].id;
}

/**
 * Game A round: 6 items at the child's current ladder level, items 5–6
 * use a fresh word for the same letter (transfer). No itemKey repeats.
 */
export function buildLetterRound(level: number, seed: number): GameItem[] {
  const rand = mulberry32(seed);
  const lvl = Math.max(1, Math.min(5, level));
  const items: GameItem[] = [];
  const usedKeys = new Set<string>();
  const baWords = LETTER_WORDS.filter((w) => w.initialGlyph === 'ب');
  const shuffledBa = shuffleWith(baWords, rand);

  for (let i = 0; i < GAME_ITEMS_PER_ROUND; i++) {
    const transfer = i >= 4;
    const word = shuffledBa[i % shuffledBa.length];
    let item: GameItem;
    if (lvl === 1) {
      const options = letterOptions('ب', rand, false);
      item = {
        itemKey: `letter-L1-match-${i}`,
        kind: 'letter',
        level: lvl,
        visualPrompt: 'ب',
        promptAr: 'المس الحرف المماثل',
        options,
        correctId: correctOptionId(options, 'ب'),
        skillTag: 'ba-recognize',
        source: 'new',
        targetGlyph: 'ب',
      };
    } else if (lvl === 5) {
      const options = letterOptions('ب', rand, true);
      item = {
        itemKey: `letter-L5-dots-${i}`,
        kind: 'letter',
        level: lvl,
        visualPrompt: 'ب',
        promptAr: 'المس حرف الباء — عدّ النقاط',
        options,
        correctId: correctOptionId(options, 'ب'),
        skillTag: 'ba-dots',
        source: 'new',
        targetGlyph: 'ب',
      };
    } else {
      const options = letterOptions('ب', rand, false);
      item = {
        itemKey: `letter-L${lvl}-${word.wordAr}-${i}`,
        kind: 'letter',
        level: lvl,
        visualPrompt: word.emoji,
        promptAr: 'المس الحرف الذي تبدأ به الصورة',
        options,
        correctId: correctOptionId(options, 'ب'),
        skillTag: lvl === 2 ? 'ba-position' : 'ba-word',
        source: transfer ? 'weak' : 'new',
        targetGlyph: 'ب',
        wordAr: word.wordAr,
        wordEmoji: word.emoji,
        showWord: lvl <= 3,
        highlightInitial: lvl === 2,
      };
    }
    if (usedKeys.has(item.itemKey)) item.itemKey = `${item.itemKey}-x${i}`;
    usedKeys.add(item.itemKey);
    items.push(item);
  }
  return items;
}

// --- Count game (Game B) ----------------------------------------------------

const COUNT_OBJECTS = ['⭐', '🍎', '🥭', '🍌', '🧅'] as const;

function numeralOptions(correct: number, rand: () => number): GameOption[] {
  const candidates = [correct - 1, correct + 1, correct - 2, correct + 2].filter(
    (n) => n >= 1 && n <= 10,
  );
  const distractors = shuffleWith(candidates, rand).slice(0, 2);
  const values = shuffleWith([correct, ...distractors], rand);
  return values.map((v, i) => ({ id: `o${i + 1}`, label: String(v) }));
}

/**
 * Game B round: 5 wagons. L1 count 1–5, L2 tap-count, L3 missing
 * sequence, L4 compare, L5 count 6–10. No itemKey repeats; distractors
 * are ±1/±2 neighbours.
 */
export function buildCountRound(level: number, seed: number): GameItem[] {
  const rand = mulberry32(seed);
  const lvl = Math.max(1, Math.min(5, level));
  const items: GameItem[] = [];
  const usedCounts = new Set<number>();

  for (let i = 0; i < COUNT_ITEMS_PER_ROUND; i++) {
    const emoji = COUNT_OBJECTS[Math.floor(rand() * COUNT_OBJECTS.length)];
    if (lvl === 3) {
      const start = 1 + Math.floor(rand() * 6);
      const missingAt = 1 + Math.floor(rand() * 2);
      const seq: (number | null)[] = [start, start + 1, start + 2, start + 3];
      const correct = seq[missingAt] as number;
      seq[missingAt] = null;
      const options = numeralOptions(correct, rand);
      items.push({
        itemKey: `count-L3-seq-${start}-${missingAt}-${i}`,
        kind: 'sequence',
        level: lvl,
        visualPrompt: seq.map((n) => (n === null ? '؟' : String(n))).join(' '),
        promptAr: 'المس الرقم الناقص',
        options,
        correctId: correctOptionId(options, String(correct)),
        skillTag: 'sequence',
        source: 'new',
        sequence: seq,
        objectEmoji: emoji,
      });
      continue;
    }
    if (lvl === 4) {
      const a = 2 + Math.floor(rand() * 7);
      let b = 2 + Math.floor(rand() * 7);
      if (b === a) b = a === 9 ? 8 : a + 1;
      const bigger = Math.max(a, b);
      const options: GameOption[] = shuffleWith(
        [
          { id: 'o1', label: String(a) },
          { id: 'o2', label: String(b) },
        ],
        rand,
      ).map((o, idx) => ({ ...o, id: `o${idx + 1}` }));
      items.push({
        itemKey: `count-L4-cmp-${a}-${b}-${i}`,
        kind: 'compare',
        level: lvl,
        visualPrompt: `${emoji.repeat(a)} | ${emoji.repeat(b)}`,
        promptAr: 'المس الرقم الأكبر — أي مجموعة أكثر؟',
        options,
        correctId: correctOptionId(options, String(bigger)),
        skillTag: 'compare',
        source: 'new',
        compareCounts: [a, b],
        objectEmoji: emoji,
      });
      continue;
    }
    const min = lvl === 5 ? 6 : 1;
    const max = lvl === 5 ? 10 : 5;
    let count = min + Math.floor(rand() * (max - min + 1));
    let guard = 0;
    while (usedCounts.has(count) && guard++ < 20) {
      count = min + Math.floor(rand() * (max - min + 1));
    }
    usedCounts.add(count);
    const options = numeralOptions(count, rand);
    items.push({
      itemKey: `count-L${lvl}-${count}-${i}`,
      kind: 'count',
      level: lvl,
      visualPrompt: emoji.repeat(count),
      promptAr: lvl === 2 ? 'المس كل شيء لعدّه ثم اختر الرقم' : 'عدّ الأشياء والمس الرقم',
      options,
      correctId: correctOptionId(options, String(count)),
      skillTag: 'count-quantity',
      source: 'new',
      count,
      objectEmoji: emoji,
      tapCount: lvl === 2,
    });
  }
  return items;
}

// --- Ladder & scoring --------------------------------------------------------

/**
 * Adaptive ladder: two consecutive independent answers move up, two
 * first-touch failures move down. Bounds 1..5.
 */
export function nextLadderLevel(level: number, recentFirstTouch: boolean[]): number {
  const lvl = Math.max(1, Math.min(5, level));
  const last2 = recentFirstTouch.slice(-2);
  if (last2.length === 2 && last2.every(Boolean)) return Math.min(5, lvl + 1);
  if (last2.length === 2 && last2.every((v) => !v)) return Math.max(1, lvl - 1);
  return lvl;
}

export function latencyBucket(ms: number): 'fast' | 'normal' | 'slow' {
  if (ms < 800) return 'fast';
  if (ms < 5000) return 'normal';
  return 'slow';
}

export function classifyGameError(item: GameItem, chosenId: string): string | null {
  if (chosenId === item.correctId) return null;
  const chosen = item.options.find((o) => o.id === chosenId);
  if (!chosen) return 'unknown';
  if (item.kind === 'letter') {
    return BA_FAMILY.includes(chosen.label as (typeof BA_FAMILY)[number])
      ? 'similar-shape'
      : 'other';
  }
  if (item.kind === 'count' && item.count !== undefined) {
    return Math.abs(Number(chosen.label) - item.count) === 1 ? 'off-by-one' : 'counting';
  }
  if (item.kind === 'compare') return 'compare';
  if (item.kind === 'sequence') return 'sequence';
  return 'other';
}

export function scoreItem(
  item: GameItem,
  firstChosenId: string,
  retries: number,
  hintTier: number,
  latencyMs: number,
): ItemEvidence {
  const firstTapCorrect = firstChosenId === item.correctId && hintTier === 0;
  return {
    itemKey: item.itemKey,
    skillTag: item.skillTag,
    firstTapCorrect,
    retries,
    hintTier,
    errorType: classifyGameError(item, firstChosenId),
    source: item.source,
    latencyBucket: latencyBucket(latencyMs),
  };
}

/**
 * Round star: ≥4/6 first-touch independent (≥2/3 of items generally).
 * Items repeated >3× the same day stop counting toward the star.
 */
export function roundStar(
  evidence: ItemEvidence[],
  sameDayCounts: Record<string, number> = {},
): { star: boolean; independent: number; counted: number } {
  let independent = 0;
  let counted = 0;
  for (const ev of evidence) {
    const repeats = sameDayCounts[ev.itemKey] ?? 0;
    if (repeats > MAX_SAME_DAY_ITEM_COUNTS) continue;
    counted += 1;
    if (ev.firstTapCorrect) independent += 1;
  }
  const threshold = Math.max(STAR_MIN_INDEPENDENT, Math.ceil((evidence.length * 2) / 3));
  return { star: independent >= threshold, independent, counted };
}

// --- CI checks (also used by tests) ------------------------------------------

export function positionBalance(rounds: GameItem[][]): { maxShare: number; shares: number[] } {
  const slots = new Map<number, number>();
  let total = 0;
  for (const round of rounds) {
    for (const item of round) {
      const idx = item.options.findIndex((o) => o.id === item.correctId);
      slots.set(idx, (slots.get(idx) ?? 0) + 1);
      total += 1;
    }
  }
  const maxSlot = Math.max(0, ...slots.keys());
  const shares: number[] = [];
  for (let i = 0; i <= maxSlot; i++) shares.push(total ? (slots.get(i) ?? 0) / total : 0);
  return { maxShare: Math.max(0, ...shares), shares };
}

/**
 * Simulate a random tapper over one day of play: same-day repeat counts
 * accumulate, so farmed items stop counting toward stars after 3 plays
 * (GAMES_SPECS_01 §4.1 anti-farming). Returns the star total.
 */
export function simulateRandomPlayer(
  buildRound: (seed: number) => GameItem[],
  rounds: number,
  seed: number,
): { stars: number; roundsPlayed: number } {
  const rand = mulberry32(seed);
  let stars = 0;
  const dayCounts: Record<string, number> = {};
  for (let r = 0; r < rounds; r++) {
    const items = buildRound(seed + r * 7919);
    const evidence = items.map((item) => {
      const pick = item.options[Math.floor(rand() * item.options.length)];
      return scoreItem(item, pick.id, 0, 0, 1200);
    });
    if (roundStar(evidence, dayCounts).star) stars += 1;
    for (const ev of evidence) dayCounts[ev.itemKey] = (dayCounts[ev.itemKey] ?? 0) + 1;
  }
  return { stars, roundsPlayed: rounds };
}

// --- Game C: Hero Path stones -------------------------------------------------

export interface StonePick {
  game: 'letter' | 'count';
  level: number;
  source: 'due' | 'weak' | 'new';
  skillId: string;
}

export interface SkillGameState {
  skillId: string;
  game: 'letter' | 'count';
  level: number;
  reviewDue: boolean;
  weak: boolean;
  started: boolean;
}

/**
 * Pick 6 path stones: due reviews first, then weak skills, then new
 * practice. Pure with injected state — the child only sees the path.
 */
export function pickReviewStones(states: SkillGameState[], count: number = 6): StonePick[] {
  const ordered = [
    ...states.filter((s) => s.reviewDue),
    ...states.filter((s) => !s.reviewDue && s.weak),
    ...states.filter((s) => !s.reviewDue && !s.weak),
  ];
  const picks: StonePick[] = [];
  let i = 0;
  while (picks.length < count && ordered.length > 0) {
    const s = ordered[i % ordered.length];
    picks.push({
      game: s.game,
      level: s.level,
      source: s.reviewDue ? 'due' : s.weak ? 'weak' : 'new',
      skillId: s.skillId,
    });
    i += 1;
  }
  return picks;
}

export function buildStoneItem(pick: StonePick, seed: number): GameItem {
  const round =
    pick.game === 'letter'
      ? buildLetterRound(pick.level, seed)
      : buildCountRound(pick.level, seed);
  const item = round[0];
  return { ...item, source: pick.source, itemKey: `stone-${pick.skillId}-${item.itemKey}` };
}
