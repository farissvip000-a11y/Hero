// Fixed lesson sequence: concept → worked example → guided practice →
// semi-independent → independent → short test → later review. The child
// advances only by proving the stage, never by tapping "finish".

export const LESSON_STAGES = ['concept', 'example', 'guided', 'semi', 'independent', 'test', 'review'] as const;
export type LessonStage = (typeof LESSON_STAGES)[number];

export interface LessonProgress {
  stageIndex: number;
  stageResults: Record<string, { attempts: number; correct: number }>;
}

export function createLessonProgress(): LessonProgress {
  return { stageIndex: 0, stageResults: {} };
}

export function currentStage(lp: LessonProgress): LessonStage | 'done' {
  return lp.stageIndex >= LESSON_STAGES.length ? 'done' : LESSON_STAGES[lp.stageIndex];
}

/** Pure: records one answer in the current stage. */
export function recordStageResult(lp: LessonProgress, correct: boolean): LessonProgress {
  const stage = currentStage(lp);
  if (stage === 'done') return lp;
  const prev = lp.stageResults[stage] ?? { attempts: 0, correct: 0 };
  return {
    stageIndex: lp.stageIndex,
    stageResults: {
      ...lp.stageResults,
      [stage]: { attempts: prev.attempts + 1, correct: prev.correct + (correct ? 1 : 0) },
    },
  };
}

function stagePassed(lp: LessonProgress, stage: LessonStage): boolean {
  if (stage === 'concept' || stage === 'example' || stage === 'review') return true;
  const r = lp.stageResults[stage] ?? { attempts: 0, correct: 0 };
  if (stage === 'guided' || stage === 'semi') return r.attempts >= 3 && r.correct / r.attempts >= 0.6;
  // independent / test
  return r.attempts >= 4 && r.correct / r.attempts >= 0.8;
}

/** Whether the current stage's gate is satisfied and the child may move on. */
export function canAdvance(lp: LessonProgress): boolean {
  const stage = currentStage(lp);
  if (stage === 'done') return false;
  return stagePassed(lp, stage);
}

/** Pure: advances one stage if the gate is met; otherwise returns progress unchanged. */
export function advanceLesson(lp: LessonProgress): LessonProgress {
  if (!canAdvance(lp)) return { stageIndex: lp.stageIndex, stageResults: { ...lp.stageResults } };
  return { stageIndex: lp.stageIndex + 1, stageResults: { ...lp.stageResults } };
}

/** A lesson is complete only when its short independent test is passed (>=80% of >=4). */
export function lessonComplete(lp: LessonProgress): boolean {
  return stagePassed(lp, 'test');
}
