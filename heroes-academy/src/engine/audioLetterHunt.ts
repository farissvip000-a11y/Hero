// Game 1 — صيد الحرف بالسمع (audio-only letter hunt).
// Pattern: hear a letter sound, tap the matching letter (Feed The Monster
// "audio-only" levels). Honest-audio rule: a letter plays only when its
// clip is human-approved; until Fariss approves the recordings the item
// runs in visual-match mode (see the letter, tap the same letter) and the
// sound button shows «قيد التسجيل» — never a silent or fake sound.
import {
  GameOption, GamesConfig, ItemEvidence, LetterEntry,
  balancedOptions, mulberry32, shuffleWith, soundPlayable, ITEMS_PER_ROUND,
} from './phonicsGamesShared';

export interface HuntItem {
  itemKey: string;
  targetLetter: string;
  mode: 'audio' | 'visual';
  /** Present in audio mode; the UI plays it only when soundPlayable(). */
  sound?: LetterEntry['sound'];
  /** Visual prompt glyph (visual mode; also the no-audio completion path). */
  visualPrompt: string;
  options: GameOption[];
  correctId: string;
}

export function buildHuntRound(
  cfg: GamesConfig,
  seed: number,
  letterIds?: string[],
  optionsPerItem = 4,
): HuntItem[] {
  const rand = mulberry32(seed);
  const pool = letterIds
    ? cfg.letters.filter((l) => letterIds.includes(l.id))
    : cfg.letters;
  const targets = shuffleWith(pool, rand).slice(0, ITEMS_PER_ROUND);
  const slotCounts: number[] = [];
  return targets.map((t) => {
    const distractors = shuffleWith(t.distractors, rand)
      .slice(0, optionsPerItem - 1)
      .map((g, i) => ({ id: `d${i}`, label: g, tapTargetDp: cfg.minTapTargetDp }));
    const correct: GameOption = { id: 'c', label: t.letter, tapTargetDp: cfg.minTapTargetDp };
    const { options } = balancedOptions(correct, distractors, rand, slotCounts);
    const audio = soundPlayable(t.sound);
    return {
      itemKey: `hunt:${t.id}`,
      targetLetter: t.letter,
      mode: audio ? 'audio' : 'visual',
      sound: t.sound,
      visualPrompt: t.letter,
      options,
      correctId: 'c',
    };
  });
}

export interface HuntState {
  item: HuntItem;
  attempts: number;
  hintTier: number;
  done: boolean;
}

export function newHuntState(item: HuntItem): HuntState {
  return { item, attempts: 0, hintTier: 0, done: false };
}

/** Returns evidence when the item completes, else null. Wrong taps retry. */
export function tapHunt(state: HuntState, optionId: string): ItemEvidence | null {
  if (state.done) return null;
  state.attempts += 1;
  if (optionId !== state.item.correctId) {
    if (state.attempts >= 2 && state.hintTier < 1) state.hintTier = 1;
    return null;
  }
  state.done = true;
  return {
    itemKey: state.item.itemKey,
    firstTapCorrect: state.attempts === 1,
    retries: state.attempts - 1,
    hintTier: state.hintTier,
    latencyBucket: 'normal',
  };
}
