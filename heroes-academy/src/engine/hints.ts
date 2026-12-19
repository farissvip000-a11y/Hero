// Graduated hint ladder. The child never sees the answer immediately:
// level 1 small hint → level 2 clearer hint → level 3 similar worked
// example → level 4 rephrased question → only after that may the answer
// be revealed (level 5+). Rewards shrink as hints grow.

export const HINT_LEVELS = 4;
export const MAX_HINT_BEFORE_REVEAL = 4;

export interface HintContext {
  skillId: string;
  prompt?: string;
  correctAnswer?: string;
  similarExample?: string;
  rephrased?: string;
  smallHint?: string;
  clearHint?: string;
}

export interface Hint {
  level: number;
  text: string;
  revealAnswer: boolean;
}

const FALLBACKS: Record<number, string> = {
  1: 'خذ وقتك وفكّر بهدوء. انظر إلى السؤال مرة أخرى، ما أول شيء تلاحظه؟',
  2: 'ركّز على الجزء الأهم في السؤال. جرّب أن تحلّه خطوة صغيرة أولًا.',
  3: 'تذكّر مثالًا مشابهًا حللته من قبل، واتبع الطريقة نفسها خطوة بخطوة.',
  4: 'لنقرأ السؤال بطريقة أخرى: ما المطلوب منك بالضبط؟ جرّب أن تقوله بصوتك.',
};

export function getHint(level: number, ctx: HintContext): Hint {
  const lvl = Math.max(1, Math.floor(level) || 1);
  if (lvl > MAX_HINT_BEFORE_REVEAL) {
    return {
      level: lvl,
      text: ctx.correctAnswer
        ? `الإجابة الصحيحة: ${ctx.correctAnswer}. تذكّرها، وستحاول بنفسك في السؤال التالي.`
        : 'ستظهر الإجابة الصحيحة الآن. تذكّرها، وستحاول بنفسك في السؤال التالي.',
      revealAnswer: true,
    };
  }
  const byLevel: Record<number, string | undefined> = {
    1: ctx.smallHint,
    2: ctx.clearHint,
    3: ctx.similarExample,
    4: ctx.rephrased,
  };
  return { level: lvl, text: byLevel[lvl] ?? FALLBACKS[lvl], revealAnswer: false };
}

/**
 * Reward multiplier for an attempt: full reward only for independent work
 * with no hints; decreases with hint level down to 0.3. Guided (non-
 * independent) work without hints earns 0.6.
 */
export function rewardFactorForHints(hintLevel: number, independent: boolean): number {
  const lvl = Math.max(0, Math.floor(hintLevel) || 0);
  if (lvl === 0) return independent ? 1 : 0.6;
  const factors = [0.85, 0.7, 0.5, 0.3];
  return factors[Math.min(lvl, HINT_LEVELS) - 1];
}
