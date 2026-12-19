// Rewards tied to real learning: full rewards only for independent work,
// extra reward for delayed retention success and for improving a skill
// that needed review. Nothing here punishes mistakes or removes points.
//
// Round 2 fairness audit: every reward is split into participation XP
// (for a genuine attempt — never taken away by hints, so using help is
// never a psychological punishment) and mastery XP (the part that scales
// with independence and is the only part bonuses attach to; stars remain
// gated on fully independent work). The total XP floor for a genuine
// attempt is PARTICIPATION_FLOOR_FACTOR (0.5) of base instead of the old
// 0.3 hint floor: a child who needed the strongest hint still earned the
// participation half, while mastery XP stays honestly tied to evidence.
// Repeating the same easy item many times in one day diminishes
// participation XP and stops earning mastery XP (mastery needs varied,
// fresh evidence), and absence never decays earned rewards.

import { rewardFactorForHints } from './hints';

export interface Achievement { id: string; title: string; emoji: string; test: (xp: number, mastered: number) => boolean; }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-steps', title: 'أول خطوات', emoji: '👣', test: (xp) => xp >= 10 },
  { id: 'letter-hero', title: 'بطل الحروف', emoji: '🔤', test: (_xp, m) => m >= 5 },
  { id: 'number-star', title: 'نجم الأرقام', emoji: '🔢', test: (xp) => xp >= 100 },
  { id: 'reader', title: 'القارئ الصغير', emoji: '📖', test: (xp) => xp >= 200 },
  { id: 'golden-hero', title: 'البطل الذهبي', emoji: '🏆', test: (xp) => xp >= 400 },
  { id: 'academy-legend', title: 'أسطورة الأكاديمية', emoji: '👑', test: (xp) => xp >= 1000 },
];
export const SHOP_ITEMS = [
  { id: 'hat', title: 'قبعة البطل', emoji: '🎩', price: 5 },
  { id: 'cape', title: 'عباءة حمراء', emoji: '🦸', price: 10 },
  { id: 'glasses', title: 'نظارة النجوم', emoji: '🕶️', price: 8 },
  { id: 'bg-space', title: 'خلفية الفضاء', emoji: '🚀', price: 15 },
  { id: 'bg-sea', title: 'خلفية البحر', emoji: '🌊', price: 15 },
] as const;

export interface RewardInput {
  base: number;
  independent: boolean;
  hintLevel: number;
  retentionPass?: boolean;
  improvedWeak?: boolean;
  /** Child returned to a weak skill after a gap and engaged with it again. */
  weakReturn?: boolean;
  /**
   * How many times this same item/skill was already rewarded today.
   * Drives repeat diminishing: participation XP shrinks and mastery XP
   * stops after REPEAT_MASTERY_LIMIT repeats (varied evidence required).
   */
  sameDayRepeats?: number;
}

export interface Reward {
  xp: number;
  coins: number;
  stars: number;
  /** XP for genuine participation; hints never reduce below this floor. */
  participationXp: number;
  /** XP for demonstrated mastery; scales with independence, carries bonuses. */
  masteryXp: number;
}

/** Participation share of base XP: the floor a genuine attempt always earns. */
export const PARTICIPATION_FLOOR_FACTOR = 0.5;
/** Repeats of the same item per day that still earn full participation XP. */
export const REPEAT_FULL_LIMIT = 3;
/** Repeats after which the same item stops earning mastery XP that day. */
export const REPEAT_MASTERY_LIMIT = 3;
/** Flat mastery-XP bonus for returning to a weak skill (see weakSkillReturnBonus). */
export const WEAK_RETURN_BONUS_XP = 5;

/**
 * Participation multiplier for repeated same-day rewards of the same item:
 * full for the first REPEAT_FULL_LIMIT repeats, then halving steps.
 * Deterministic — recomputing from the same inputs always agrees, so
 * reloading or resetting the UI cannot farm extra XP.
 */
export function repeatDiminishingFactor(sameDayRepeats: number): number {
  const r = Math.max(0, Math.floor(sameDayRepeats) || 0);
  if (r < REPEAT_FULL_LIMIT) return 1;
  if (r < REPEAT_FULL_LIMIT + 3) return 0.5;
  if (r < REPEAT_FULL_LIMIT + 7) return 0.25;
  return 0.1;
}

/**
 * Bonus for coming back to a weak skill after time away. Returning to
 * hard material is exactly the behavior to reward; the bonus grows
 * slightly with the gap (capped) and is larger when the return attempt
 * was independent. Returns 0 when the skill was not weak.
 */
export function weakSkillReturnBonus(input: { wasWeak: boolean; daysAway: number; independentCorrect?: boolean }): number {
  if (!input.wasWeak) return 0;
  const gap = Math.min(14, Math.max(0, Math.floor(input.daysAway) || 0));
  return WEAK_RETURN_BONUS_XP + Math.floor(gap / 7) * 2 + (input.independentCorrect ? 3 : 0);
}

/**
 * XP = participation XP + mastery XP.
 * - participationXp: PARTICIPATION_FLOOR_FACTOR of base, diminished only
 *   by same-day repeats — never by hints.
 * - masteryXp: the remaining share scaled by the hint factor (full only
 *   for independent work), zero once the same item has been repeated
 *   REPEAT_MASTERY_LIMIT times today; +50% for a delayed retention pass,
 *   +25% for improving a weak skill, plus the weak-return bonus.
 * A star is earned only for fully independent work on a substantial task
 * (base >= 20), so mastery honors cannot be farmed with hints.
 */
export function computeReward(input: RewardInput): Reward {
  const base = Math.max(0, Math.round(input.base) || 0);
  const repeats = Math.max(0, Math.floor(input.sameDayRepeats ?? 0) || 0);
  if (base === 0) return { xp: 0, coins: 0, stars: 0, participationXp: 0, masteryXp: 0 };

  const participationBase = Math.round(base * PARTICIPATION_FLOOR_FACTOR);
  const participationXp = Math.max(1, Math.round(participationBase * repeatDiminishingFactor(repeats)));

  const masteryBase = base - participationBase;
  const masteryFactor = repeats >= REPEAT_MASTERY_LIMIT ? 0 : rewardFactorForHints(input.hintLevel, input.independent);
  let masteryXp = Math.round(masteryBase * masteryFactor);
  if (input.retentionPass) masteryXp = Math.round(masteryXp * 1.5);
  if (input.improvedWeak) masteryXp = Math.round(masteryXp * 1.25);
  if (input.weakReturn) masteryXp += weakSkillReturnBonus({ wasWeak: true, daysAway: 7, independentCorrect: input.independent && input.hintLevel === 0 });

  const xp = participationXp + masteryXp;
  return {
    xp,
    coins: Math.floor(xp / 10),
    stars: input.independent && input.hintLevel === 0 && base >= 20 ? 1 : 0,
    participationXp,
    masteryXp,
  };
}

export interface LearnerStats {
  xp: number;
  masteredCount: number;
  stableCount: number;
  lettersMastered: number;
  unseenWordsRead: number;
  storiesUnderstood: number;
  additionMastered: boolean;
  tablesMastered: number;
  reviewsCompleted: number;
  weakImproved: number;
}

export interface AchievementV2 {
  id: string;
  title: string;
  emoji: string;
  test: (s: LearnerStats) => boolean;
}

/** Goal achievements tied to demonstrated learning, not just activity. */
export const ACHIEVEMENTS_V2: AchievementV2[] = [
  { id: 'letters-set', title: 'مجموعة حروف كاملة', emoji: '🔤', test: (s) => s.lettersMastered >= 7 },
  { id: 'all-letters', title: 'كل الحروف صديقي', emoji: '🌟', test: (s) => s.lettersMastered >= 28 },
  { id: 'unseen-words', title: 'أقرأ كلمات جديدة', emoji: '📚', test: (s) => s.unseenWordsRead >= 10 },
  { id: 'story-understood', title: 'فهمت قصة كاملة', emoji: '📖', test: (s) => s.storiesUnderstood >= 1 },
  { id: 'five-stories', title: 'قارئ القصص', emoji: '🦉', test: (s) => s.storiesUnderstood >= 5 },
  { id: 'addition-mastered', title: 'بطل الجمع', emoji: '➕', test: (s) => s.additionMastered },
  { id: 'times-table', title: 'جدول ضرب متقن', emoji: '✖️', test: (s) => s.tablesMastered >= 1 },
  { id: 'three-tables', title: 'ثلاثة جداول ضرب', emoji: '🧮', test: (s) => s.tablesMastered >= 3 },
  { id: 'spaced-reviews', title: 'مراجعات منتظمة', emoji: '🔁', test: (s) => s.reviewsCompleted >= 5 },
  { id: 'weak-improved', title: 'قوّيت مهارة', emoji: '💪', test: (s) => s.weakImproved >= 1 },
  { id: 'stable-mastery', title: 'إتقان ثابت', emoji: '🏅', test: (s) => s.stableCount >= 1 },
  { id: 'stable-five', title: 'خمس مهارات ثابتة', emoji: '👑', test: (s) => s.stableCount >= 5 },
];

// ---------------------------------------------------------------------------
// Round 2: self-improvement, absence safety, achievement anti-farm
// ---------------------------------------------------------------------------

export interface WeeklyRecord {
  /** YYYY-MM-DD */
  day: string;
  independentCorrect: number;
  independentAttempts: number;
  xp?: number;
}

export interface WeeklySelfImprovement {
  thisWeek: { independentCorrect: number; independentAttempts: number; accuracy: number | null; activeDays: number };
  previousWeek: { independentCorrect: number; independentAttempts: number; accuracy: number | null; activeDays: number };
  deltaIndependentCorrect: number;
  deltaAccuracy: number | null;
  improved: boolean;
  /** Arabic, compares the child only with their own past week — never with peers. */
  messageAr: string;
}

const DAY_MS_R = 24 * 60 * 60 * 1000;

/**
 * Compares the child's last 7 days with their own previous 7 days.
 * Progress is measured in independent correct answers (learning), not in
 * raw XP, and the message never mentions other children.
 */
export function weeklySelfImprovement(records: WeeklyRecord[], now: Date = new Date()): WeeklySelfImprovement {
  const bucket = (fromMs: number, toMs: number) => {
    const inRange = records.filter((r) => {
      const t = new Date(`${r.day}T12:00:00.000Z`).getTime();
      return Number.isFinite(t) && t >= fromMs && t < toMs;
    });
    const independentCorrect = inRange.reduce((s, r) => s + Math.max(0, r.independentCorrect || 0), 0);
    const independentAttempts = inRange.reduce((s, r) => s + Math.max(0, r.independentAttempts || 0), 0);
    return {
      independentCorrect,
      independentAttempts,
      accuracy: independentAttempts > 0 ? independentCorrect / independentAttempts : null,
      activeDays: new Set(inRange.filter((r) => r.independentAttempts > 0).map((r) => r.day)).size,
    };
  };
  const end = now.getTime() + DAY_MS_R; // include today
  const thisWeek = bucket(end - 7 * DAY_MS_R, end);
  const previousWeek = bucket(end - 14 * DAY_MS_R, end - 7 * DAY_MS_R);
  const deltaIndependentCorrect = thisWeek.independentCorrect - previousWeek.independentCorrect;
  const deltaAccuracy =
    thisWeek.accuracy !== null && previousWeek.accuracy !== null ? thisWeek.accuracy - previousWeek.accuracy : null;
  const improved = deltaIndependentCorrect > 0 || (deltaAccuracy !== null && deltaAccuracy > 0 && thisWeek.independentAttempts >= 5);
  const messageAr = improved
    ? 'تقدمك هذا الأسبوع أفضل من أسبوعك الماضي — أنت تتفوق على نفسك يا بطل! 🌟'
    : thisWeek.independentAttempts === 0
      ? 'لم نرَ تدريبًا هذا الأسبوع بعد. جلسة قصيرة اليوم بداية جميلة، وتقدمك السابق محفوظ كما هو.'
      : 'واصل بخطوات صغيرة ثابتة؛ كل محاولة مستقلة تبني تقدمك مقارنة بنفسك.';
  return { thisWeek, previousWeek, deltaIndependentCorrect, deltaAccuracy, improved, messageAr };
}

/** Aggregates per-skill evidence history into weekly records for weeklySelfImprovement. */
export function weeklyRecordsFromEvidence(
  mastery: Record<string, { history: { day: string; attempts: number; correct: number }[] }>,
): WeeklyRecord[] {
  const byDay = new Map<string, WeeklyRecord>();
  for (const ev of Object.values(mastery)) {
    for (const h of ev.history ?? []) {
      const rec = byDay.get(h.day) ?? { day: h.day, independentCorrect: 0, independentAttempts: 0 };
      // History aggregates all attempts; treat correct as the learning signal.
      rec.independentAttempts += h.attempts;
      rec.independentCorrect += h.correct;
      byDay.set(h.day, rec);
    }
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export interface RewardsTotals { xp: number; coins: number; stars: number }

/**
 * Absence safety: time away from the app never decays XP, coins, stars,
 * or achievements. Returns the totals unchanged (clamped at zero) for
 * any absence length — returning is always safe.
 */
export function preserveRewardsAfterAbsence(rewards: RewardsTotals, daysAbsent: number): RewardsTotals {
  void daysAbsent;
  return {
    xp: Math.max(0, rewards.xp || 0),
    coins: Math.max(0, rewards.coins || 0),
    stars: Math.max(0, rewards.stars || 0),
  };
}

/**
 * Achievements that are newly earned and not yet granted. Storage's
 * grantAchievement is idempotent, so re-checking, reloading, or
 * recomputing stats can never grant the same achievement twice.
 */
export function newlyEarnedAchievements(stats: LearnerStats, alreadyGranted: readonly string[]): AchievementV2[] {
  const granted = new Set(alreadyGranted);
  return ACHIEVEMENTS_V2.filter((a) => !granted.has(a.id) && a.test(stats));
}
