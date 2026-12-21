// Game 2 — أطعم البطل بالمقاطع (syllable-build feeding game).
// Pattern: build the word from syllable tiles to feed the hero (Feed The
// Monster "build the word" levels). Words and syllable tiles come only
// from the decodability-checked lesson lists; tile order is RTL (first
// syllable on the right). Wrong tile = gentle retry, never a lock-out.
import {
  GamesConfig, ItemEvidence, WordEntry,
  mulberry32, normalizeSyllableJoin, shuffleWith, ITEMS_PER_ROUND,
} from './phonicsGamesShared';

export interface FeedItem {
  itemKey: string;
  word: WordEntry;
  /** Tiles in display order (shuffled); child taps them in word order. */
  tiles: { id: string; syllable: string; tapTargetDp: number }[];
  /** Tile ids in the correct tapping order. */
  solution: string[];
  /** Hero food reward shown on completion (original Heroes art slot). */
  rewardEmoji: string;
}

export function buildFeedRound(cfg: GamesConfig, seed: number, level: number): FeedItem[] {
  const rand = mulberry32(seed);
  const words = (cfg.wordsByLevel[String(level)] ?? []).filter((w) => w.syllables.length >= 2);
  const picked = shuffleWith(words, rand).slice(0, ITEMS_PER_ROUND);
  const allSyllables = words.flatMap((w) => w.syllables);
  return picked.map((w) => {
    const correctTiles = w.syllables.map((s, i) => ({
      id: `s${i}`, syllable: s, tapTargetDp: cfg.minTapTargetDp,
    }));
    const distractPool = shuffleWith(
      allSyllables.filter((s) => !w.syllables.includes(s)), rand,
    ).slice(0, 2).map((s, i) => ({ id: `x${i}`, syllable: s, tapTargetDp: cfg.minTapTargetDp }));
    return {
      itemKey: `feed:${w.id}`,
      word: w,
      tiles: shuffleWith([...correctTiles, ...distractPool], rand),
      solution: correctTiles.map((t) => t.id),
      rewardEmoji: w.emoji,
    };
  });
}

export interface FeedState {
  item: FeedItem;
  placed: string[]; // tile ids placed so far, in tap order
  mistakes: number;
  hintTier: number;
  done: boolean;
}

export function newFeedState(item: FeedItem): FeedState {
  return { item, placed: [], mistakes: 0, hintTier: 0, done: false };
}

/** The word built so far, for the RTL build strip (first syllable right). */
export function builtSoFar(state: FeedState): string {
  const byId = new Map(state.item.tiles.map((t) => [t.id, t.syllable]));
  return state.placed.map((id) => byId.get(id) ?? '').join('');
}

/** Tap a tile. Returns evidence when the word is complete, else null. */
export function tapTile(state: FeedState, tileId: string): ItemEvidence | null {
  if (state.done || state.placed.includes(tileId)) return null;
  const expected = state.item.solution[state.placed.length];
  if (tileId !== expected) {
    state.mistakes += 1;
    if (state.mistakes >= 2 && state.hintTier < 1) state.hintTier = 1;
    return null;
  }
  state.placed.push(tileId);
  if (state.placed.length < state.item.solution.length) return null;
  state.done = true;
  const built = normalizeSyllableJoin(builtSoFar(state));
  const target = normalizeSyllableJoin(state.item.word.vocalized);
  return {
    itemKey: state.item.itemKey,
    firstTapCorrect: state.mistakes === 0 && built === target,
    retries: state.mistakes,
    hintTier: state.hintTier,
    latencyBucket: 'normal',
  };
}
