export interface MasteryState { score: number; streak: number; attempts: number; sessions: number; }
export const MASTERY_THRESHOLD = 0.8;
export function updateMastery(prev: MasteryState, correct: boolean): MasteryState {
  const attempts = prev.attempts + 1;
  const correctCount = prev.score * prev.attempts + (correct ? 1 : 0);
  return { score: attempts ? correctCount / attempts : 0, streak: correct ? prev.streak + 1 : 0, attempts, sessions: prev.sessions };
}
export function isMastered(m: MasteryState): boolean {
  return m.attempts >= 8 && m.sessions >= 2 && m.score >= MASTERY_THRESHOLD;
}
export function nextReviewDays(m: MasteryState, correct: boolean): number {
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
