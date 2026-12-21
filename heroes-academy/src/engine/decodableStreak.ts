// Game 3 — سلسلة القراءة (decodable-word streak).
// Pattern: read a fully-vocalized decodable word and tap its picture /
// meaning; consecutive first-touch reads build a streak with milestone
// stars (Feed The Monster fluency ladder). Words come only from the
// decodability-checked list at the child's level, so every word shown is
// readable with what has been taught. Self-read confirm is offered after
// two misses (guided tier) — evidence stays honest about the hint tier.
import {
  GameOption, GamesConfig, ItemEvidence,
  balancedOptions, mulberry32, shuffleWith, ITEMS_PER_ROUND,
} from './phonicsGamesShared';

export interface StreakItem {
  itemKey: string;
  /** Fully vocalized word the child reads. */
  vocalized: string;
  plain: string;
  options: GameOption[]; // emoji+meaning choices
  correctId: string;
}

export interface StreakState {
  items: StreakItem[];
  index: number;
  streak: number;
  bestStreak: number;
  milestones: number[]; // streak lengths that earned a star burst
  evidence: ItemEvidence[];
  attemptsOnItem: number;
  hintTier: number;
}

export const STREAK_MILESTONES = [3, 5, 6];

export function buildStreakRound(cfg: GamesConfig, seed: number, level: number): StreakItem[] {
  const rand = mulberry32(seed);
  const words = cfg.wordsByLevel[String(level)] ?? [];
  const picked = shuffleWith(words, rand).slice(0, ITEMS_PER_ROUND);
  const slotCounts: number[] = [];
  return picked.map((w) => {
    const distractors = shuffleWith(words.filter((x) => x.id !== w.id), rand)
      .slice(0, 2)
      .map((x, i) => ({
        id: `d${i}`, label: `${x.emoji} ${x.meaningAr}`, tapTargetDp: cfg.minTapTargetDp,
      }));
    const correct: GameOption = {
      id: 'c', label: `${w.emoji} ${w.meaningAr}`, tapTargetDp: cfg.minTapTargetDp,
    };
    const { options } = balancedOptions(correct, distractors, rand, slotCounts);
    return {
      itemKey: `streak:${w.id}`,
      vocalized: w.vocalized,
      plain: w.word,
      options,
      correctId: 'c',
    };
  });
}

export function newStreakState(items: StreakItem[]): StreakState {
  return {
    items, index: 0, streak: 0, bestStreak: 0, milestones: [],
    evidence: [], attemptsOnItem: 0, hintTier: 0,
  };
}

/** Tap an answer. Advances on correct; wrong tap breaks the streak. */
export function tapStreak(state: StreakState, optionId: string): boolean {
  const item = state.items[state.index];
  if (!item) return false;
  state.attemptsOnItem += 1;
  if (optionId !== item.correctId) {
    state.streak = 0;
    if (state.attemptsOnItem >= 2 && state.hintTier < 2) state.hintTier = 2;
    return false;
  }
  const firstTouch = state.attemptsOnItem === 1;
  if (firstTouch && state.hintTier === 0) {
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    if (STREAK_MILESTONES.includes(state.streak)) state.milestones.push(state.streak);
  } else {
    state.streak = 0;
  }
  state.evidence.push({
    itemKey: item.itemKey,
    firstTapCorrect: firstTouch,
    retries: state.attemptsOnItem - 1,
    hintTier: state.hintTier,
    latencyBucket: 'normal',
  });
  state.index += 1;
  state.attemptsOnItem = 0;
  state.hintTier = 0;
  return true;
}

export function streakRoundDone(state: StreakState): boolean {
  return state.index >= state.items.length;
}
