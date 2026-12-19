// Mastery model v2 — evidence-based skill mastery with spaced retention.
//
// A skill is only "mastered" when the child proves it independently
// (no hints), across at least two different days, and then keeps proving
// it in delayed retention checks (+1d, +7d, +30d, +90d). Completing a
// lesson is never enough on its own.
//
// Legacy exports (MasteryState, updateMastery, isMastered, nextReviewDays,
// XP, LEVELS, levelForXp, MASTERY_THRESHOLD) are preserved so existing
// screens and tests keep compiling.

export interface SkillEvidence {
  attempts: number;
  correct: number;
  independentAttempts: number;
  independentCorrect: number;
  hintedCorrect: number;
  hintsUsed: number;
  maxHintLevel: number;
  /** Distinct training days count. */
  sessions: number;
  lastTrainedAt: string | null; // ISO timestamp
  lastDay: string; // YYYY-MM-DD (UTC), '' if never trained
  errorCounts: Record<string, number>;
  lastIndependentTest: { score: number; total: number; at: string } | null;
  retention: { stage: number; nextDueAt: string | null; lastPassedAt: string | null };
  history: { day: string; attempts: number; correct: number }[];
  /** Consecutive correct answers (kept for short-review scheduling). */
  streak: number;
  /** Next short review date YYYY-MM-DD; mirrors retention.nextDueAt once temp-mastered. */
  nextReview: string;
  /** When the skill first reached temp-mastered (drives the stable rule). */
  firstTempMasteredAt: string | null;
}

export type MasteryStateName = 'not-started' | 'learning' | 'needs-review' | 'temp-mastered' | 'stable-mastered';

/** Days until the next retention check, indexed by retention stage. */
export const RETENTION_STAGES_DAYS = [1, 7, 30, 90] as const;

export const TEMP_MIN_INDEPENDENT = 8;
export const TEMP_ACCURACY = 0.8;
export const TEMP_MIN_DAYS = 2;

export function emptyEvidence(): SkillEvidence {
  return {
    attempts: 0,
    correct: 0,
    independentAttempts: 0,
    independentCorrect: 0,
    hintedCorrect: 0,
    hintsUsed: 0,
    maxHintLevel: 0,
    sessions: 0,
    lastTrainedAt: null,
    lastDay: '',
    errorCounts: {},
    lastIndependentTest: null,
    retention: { stage: 0, nextDueAt: null, lastPassedAt: null },
    history: [],
    streak: 0,
    nextReview: '',
    firstTempMasteredAt: null,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const addDaysIso = (from: Date, days: number) => new Date(from.getTime() + days * DAY_MS).toISOString();

export function independentAccuracy(ev: SkillEvidence): number {
  return ev.independentAttempts ? ev.independentCorrect / ev.independentAttempts : 0;
}

export function overallAccuracy(ev: SkillEvidence): number {
  return ev.attempts ? ev.correct / ev.attempts : 0;
}

/** Temp-mastery criteria: >=80% independent accuracy over >=8 independent attempts across >=2 days. */
export function meetsTempMastery(ev: SkillEvidence): boolean {
  return (
    ev.independentAttempts >= TEMP_MIN_INDEPENDENT &&
    independentAccuracy(ev) >= TEMP_ACCURACY &&
    ev.sessions >= TEMP_MIN_DAYS
  );
}

function isRetentionDue(ev: SkillEvidence, now: Date): boolean {
  return ev.retention.nextDueAt !== null && new Date(ev.retention.nextDueAt).getTime() <= now.getTime();
}

/** Accuracy over the most recent (up to) 3 training days in history. */
function recentAccuracy(ev: SkillEvidence): { attempts: number; accuracy: number } {
  const tail = ev.history.slice(-3);
  const attempts = tail.reduce((s, h) => s + h.attempts, 0);
  const correct = tail.reduce((s, h) => s + h.correct, 0);
  if (attempts === 0) return { attempts: ev.attempts, accuracy: overallAccuracy(ev) };
  return { attempts, accuracy: correct / attempts };
}

export function getMasteryState(ev: SkillEvidence, now: Date = new Date()): MasteryStateName {
  if (ev.attempts === 0) return 'not-started';
  // An overdue retention check always asks for review first.
  if (isRetentionDue(ev, now)) return 'needs-review';
  const recent = recentAccuracy(ev);
  if (recent.attempts >= 5 && recent.accuracy < 0.6) return 'needs-review';
  if (meetsTempMastery(ev)) {
    const { stage, lastPassedAt } = ev.retention;
    const delayedEnough =
      lastPassedAt !== null &&
      (ev.firstTempMasteredAt === null ||
        new Date(lastPassedAt).getTime() - new Date(ev.firstTempMasteredAt).getTime() >= 7 * DAY_MS);
    if (stage >= 2 && delayedEnough) return 'stable-mastered';
    return 'temp-mastered';
  }
  return 'learning';
}

export interface AttemptInput {
  correct: boolean;
  /** Defaults to true; any hintLevel > 0 makes the attempt non-independent. */
  independent?: boolean;
  hintLevel?: number;
  errorType?: string;
  now?: Date;
}

function cloneEvidence(ev: SkillEvidence): SkillEvidence {
  return {
    ...ev,
    errorCounts: { ...ev.errorCounts },
    retention: { ...ev.retention },
    history: ev.history.map((h) => ({ ...h })),
    lastIndependentTest: ev.lastIndependentTest ? { ...ev.lastIndependentTest } : null,
  };
}

function touchDay(ev: SkillEvidence, now: Date, attemptsDelta: number, correctDelta: number): void {
  const day = dayOf(now);
  if (ev.lastDay !== day) {
    ev.sessions += 1;
    ev.lastDay = day;
  }
  const entry = ev.history.find((h) => h.day === day);
  if (entry) {
    entry.attempts += attemptsDelta;
    entry.correct += correctDelta;
  } else {
    ev.history.push({ day, attempts: attemptsDelta, correct: correctDelta });
    if (ev.history.length > 90) ev.history = ev.history.slice(-90);
  }
  ev.lastTrainedAt = now.toISOString();
}

/** Short-review spacing for skills that are not temp-mastered yet. */
function shortReviewDays(ev: SkillEvidence, correct: boolean): number {
  if (!correct) return 1;
  if (ev.streak >= 3) return 7;
  if (ev.streak >= 2) return 3;
  return 1;
}

/**
 * Retention bookkeeping after evidence changed.
 * `retentionResult` is 'pass' | 'fail' | null: whether this activity counts
 * as a retention check (an independent attempt / test taken while due).
 */
function updateRetention(ev: SkillEvidence, wasTemp: boolean, retentionResult: 'pass' | 'fail' | null, lastCorrect: boolean, now: Date): void {
  const isTemp = meetsTempMastery(ev);
  if (retentionResult === 'pass' && isTemp) {
    ev.retention.stage = Math.min(ev.retention.stage + 1, RETENTION_STAGES_DAYS.length - 1);
    ev.retention.lastPassedAt = now.toISOString();
    ev.retention.nextDueAt = addDaysIso(now, RETENTION_STAGES_DAYS[ev.retention.stage]);
  } else if (retentionResult === 'fail' || (retentionResult === 'pass' && !isTemp)) {
    // Failed the check (or passed the single attempt but overall evidence
    // fell below temp criteria): restart the ladder at +1d.
    ev.retention.stage = 0;
    ev.retention.nextDueAt = addDaysIso(now, RETENTION_STAGES_DAYS[0]);
    if (!isTemp) ev.firstTempMasteredAt = null;
  } else if (isTemp && !wasTemp) {
    // Just became temp-mastered: first short retention check tomorrow.
    ev.firstTempMasteredAt = now.toISOString();
    ev.retention.stage = 0;
    ev.retention.nextDueAt = addDaysIso(now, RETENTION_STAGES_DAYS[0]);
  } else if (isTemp && ev.retention.nextDueAt === null) {
    // Temp-mastered without a schedule (e.g. migrated record): start one.
    if (!ev.firstTempMasteredAt) ev.firstTempMasteredAt = now.toISOString();
    ev.retention.nextDueAt = addDaysIso(now, RETENTION_STAGES_DAYS[ev.retention.stage]);
  } else if (!isTemp && wasTemp) {
    // Fell below temp criteria outside a retention check: the ladder only
    // exists while temp criteria hold, so clear it and use short reviews.
    ev.firstTempMasteredAt = null;
    ev.retention.stage = 0;
    ev.retention.nextDueAt = null;
  }
  ev.nextReview = ev.retention.nextDueAt
    ? ev.retention.nextDueAt.slice(0, 10)
    : dayOf(new Date(now.getTime() + shortReviewDays(ev, lastCorrect) * DAY_MS));
}

/** Pure: returns a new SkillEvidence with one attempt applied. */
export function applyAttempt(prev: SkillEvidence, input: AttemptInput): SkillEvidence {
  const now = input.now ?? new Date();
  const hintLevel = Math.max(0, Math.floor(input.hintLevel ?? 0));
  const independent = (input.independent ?? true) && hintLevel === 0;
  const wasTemp = meetsTempMastery(prev);
  const dueBefore = isRetentionDue(prev, now) && (wasTemp || prev.retention.stage > 0 || prev.firstTempMasteredAt !== null);

  const ev = cloneEvidence(prev);
  ev.attempts += 1;
  if (input.correct) ev.correct += 1;
  if (independent) {
    ev.independentAttempts += 1;
    if (input.correct) ev.independentCorrect += 1;
  } else if (input.correct) {
    ev.hintedCorrect += 1;
  }
  if (hintLevel > 0) {
    ev.hintsUsed += 1;
    ev.maxHintLevel = Math.max(ev.maxHintLevel, hintLevel);
  }
  if (!input.correct && input.errorType) {
    ev.errorCounts[input.errorType] = (ev.errorCounts[input.errorType] ?? 0) + 1;
  }
  ev.streak = input.correct ? ev.streak + 1 : 0;
  touchDay(ev, now, 1, input.correct ? 1 : 0);

  // Only an independent attempt taken while a retention check is due counts
  // as that check; a hinted attempt leaves the check still due.
  const retentionResult: 'pass' | 'fail' | null = dueBefore && independent ? (input.correct ? 'pass' : 'fail') : null;
  updateRetention(ev, wasTemp, retentionResult, input.correct, now);
  return ev;
}

/** Pure: applies a whole independent test (score out of total) to the evidence. */
export function applyIndependentTest(prev: SkillEvidence, score: number, total: number, now: Date = new Date()): SkillEvidence {
  const safeTotal = Math.max(0, Math.floor(total));
  const safeScore = Math.min(Math.max(0, Math.floor(score)), safeTotal);
  const wasTemp = meetsTempMastery(prev);
  const dueBefore = isRetentionDue(prev, now) && (wasTemp || prev.retention.stage > 0 || prev.firstTempMasteredAt !== null);

  const ev = cloneEvidence(prev);
  ev.attempts += safeTotal;
  ev.correct += safeScore;
  ev.independentAttempts += safeTotal;
  ev.independentCorrect += safeScore;
  ev.streak = safeTotal > 0 && safeScore / safeTotal >= 0.8 ? ev.streak + safeScore : 0;
  ev.lastIndependentTest = { score: safeScore, total: safeTotal, at: now.toISOString() };
  if (safeTotal > 0) touchDay(ev, now, safeTotal, safeScore);

  const passed = safeTotal > 0 && safeScore / safeTotal >= 0.8;
  const retentionResult: 'pass' | 'fail' | null = dueBefore && safeTotal > 0 ? (passed ? 'pass' : 'fail') : null;
  updateRetention(ev, wasTemp, retentionResult, passed, now);
  return ev;
}

/** True when a retention check is due at `now` (used by storage due-review lists). */
export function isDueForRetention(ev: SkillEvidence, now: Date = new Date()): boolean {
  return ev.attempts > 0 && isRetentionDue(ev, now);
}

// ---------------------------------------------------------------------------
// Legacy API (kept for existing screens/tests)
// ---------------------------------------------------------------------------

export interface MasteryState { score: number; streak: number; attempts: number; sessions: number; }
export const MASTERY_THRESHOLD = 0.8;

export function updateMastery(prev: MasteryState, correct: boolean): MasteryState {
  const attempts = prev.attempts + 1;
  const correctCount = prev.score * prev.attempts + (correct ? 1 : 0);
  return { score: attempts ? correctCount / attempts : 0, streak: correct ? prev.streak + 1 : 0, attempts, sessions: prev.sessions };
}

function isEvidence(m: MasteryState | SkillEvidence): m is SkillEvidence {
  return typeof (m as SkillEvidence).independentAttempts === 'number';
}

/** Accepts both the legacy MasteryState and v2 SkillEvidence. */
export function isMastered(m: MasteryState | SkillEvidence): boolean {
  if (isEvidence(m)) {
    const state = getMasteryState(m);
    return state === 'temp-mastered' || state === 'stable-mastered';
  }
  return m.attempts >= 8 && m.sessions >= 2 && m.score >= MASTERY_THRESHOLD;
}

export function nextReviewDays(m: MasteryState | SkillEvidence, correct: boolean): number {
  if (!correct) return 1;
  if (isMastered(m)) return 14;
  if (m.streak >= 3) return 7;
  if (m.streak >= 2) return 3;
  return 1;
}

export const XP = { lesson: 10, quiz: 20, mastery: 30, daily: 15 } as const;
export const LEVELS = ['مبتدئ', 'مستكشف', 'متعلم', 'بطل', 'بطل ذهبي', 'أسطورة الأكاديمية'] as const;
export function levelForXp(xp: number): string {
  const idx = Math.min(LEVELS.length - 1, Math.floor(xp / 200));
  return LEVELS[idx];
}
