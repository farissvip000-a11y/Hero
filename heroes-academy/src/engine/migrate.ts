// Pure v1 → v2 mastery migration. Kept in the engine (not storage) so it
// can be unit-tested without AsyncStorage.

import { emptyEvidence, meetsTempMastery, type SkillEvidence } from './mastery';

export interface LegacySkillProgress {
  attempts: number;
  correct: number;
  streak: number;
  lastDay: string;
  sessions: number;
  nextReview: string;
}

export function isLegacyRecord(x: unknown): x is LegacySkillProgress {
  if (!x || typeof x !== 'object') return false;
  const r = x as Record<string, unknown>;
  return typeof r.attempts === 'number' && typeof r.correct === 'number' && typeof r.independentAttempts !== 'number';
}

/**
 * Upgrades one v1 SkillProgress record to SkillEvidence without losing
 * data: attempts/correct/streak/sessions/lastDay/nextReview all carry
 * over. V1 attempts were unaided answers, so they seed the independent
 * counters; a v1-mastered skill becomes temp-mastered with its retention
 * check scheduled at the old nextReview date.
 */
export function migrateMasteryV1toV2(rec: LegacySkillProgress): SkillEvidence {
  const ev = emptyEvidence();
  ev.attempts = rec.attempts ?? 0;
  ev.correct = rec.correct ?? 0;
  ev.independentAttempts = ev.attempts;
  ev.independentCorrect = ev.correct;
  ev.streak = rec.streak ?? 0;
  ev.sessions = rec.sessions ?? 0;
  ev.lastDay = rec.lastDay ?? '';
  ev.nextReview = rec.nextReview ?? '';
  ev.lastTrainedAt = ev.lastDay ? `${ev.lastDay}T12:00:00.000Z` : null;
  ev.history = ev.lastDay && ev.attempts > 0 ? [{ day: ev.lastDay, attempts: ev.attempts, correct: ev.correct }] : [];
  if (meetsTempMastery(ev)) {
    ev.firstTempMasteredAt = ev.lastTrainedAt;
    ev.retention = {
      stage: 0,
      nextDueAt: ev.nextReview ? `${ev.nextReview}T00:00:00.000Z` : ev.lastTrainedAt,
      lastPassedAt: null,
    };
  }
  return ev;
}

/** Normalizes any stored record (v2, v1, or partial) into full SkillEvidence. */
export function migrateMasteryRecord(x: unknown): SkillEvidence {
  if (isLegacyRecord(x)) return migrateMasteryV1toV2(x);
  if (!x || typeof x !== 'object') return emptyEvidence();
  const base = emptyEvidence();
  const r = x as Partial<SkillEvidence>;
  return {
    ...base,
    ...r,
    errorCounts: { ...(r.errorCounts ?? {}) },
    retention: { ...base.retention, ...(r.retention ?? {}) },
    history: Array.isArray(r.history) ? r.history.map((h) => ({ ...h })) : [],
    lastIndependentTest: r.lastIndependentTest ? { ...r.lastIndependentTest } : null,
  };
}
