// Placement evaluation: each domain (arabic / math / english) is assessed
// independently so a child strong in one area is never held back by another,
// and a child starting from zero begins at the first foundation skill.
//
// Round 2 audit addition: evaluatePlacementWithRetry adds distraction
// detection. A child who answers correctly, then suddenly answers very
// fast and wrong (or alternates correct/wrong), is more likely distracted
// or misunderstanding the instructions than suddenly ignorant — so the
// outcome is 'retry-recommended', never a hard fail. Unknown is never
// inferred from a single failure: a skill counts as consistently failed
// only after >=2 wrong answers in the same skill band with enough total
// evidence (>= PLACEMENT_MIN_ANSWERS answers).

export interface PlacementResult {
  domain: 'arabic' | 'math' | 'english';
  masteredSkillIds: string[];
  startSkillId: string | null;
  perSkill: { skillId: string; score: number; total: number; passed: boolean }[];
}

export const PLACEMENT_PASS_RATIO = 0.75;
export const PLACEMENT_MIN_ANSWERS = 3;

/**
 * A skill is passed with >=75% over >=3 answers. `startSkillId` is the
 * first skill in `skillOrder` that was not passed (null when all passed).
 */
export function evaluatePlacement(
  domain: 'arabic' | 'math' | 'english',
  answers: { skillId: string; correct: boolean }[],
  skillOrder: string[],
): PlacementResult {
  const tally = new Map<string, { score: number; total: number }>();
  for (const a of answers) {
    const t = tally.get(a.skillId) ?? { score: 0, total: 0 };
    t.total += 1;
    if (a.correct) t.score += 1;
    tally.set(a.skillId, t);
  }
  const orderedIds = [...skillOrder];
  for (const id of tally.keys()) if (!orderedIds.includes(id)) orderedIds.push(id);

  const perSkill = orderedIds.map((skillId) => {
    const t = tally.get(skillId) ?? { score: 0, total: 0 };
    const passed = t.total >= PLACEMENT_MIN_ANSWERS && t.score / t.total >= PLACEMENT_PASS_RATIO;
    return { skillId, score: t.score, total: t.total, passed };
  });
  const masteredSkillIds = perSkill.filter((p) => p.passed).map((p) => p.skillId);
  const firstUnpassed = skillOrder.find((id) => !perSkill.find((p) => p.skillId === id)?.passed);
  return { domain, masteredSkillIds, startSkillId: firstUnpassed ?? null, perSkill };
}

// ---------------------------------------------------------------------------
// Round 2: retry-aware placement (distraction signals, no single-fail verdict)
// ---------------------------------------------------------------------------

/** A timed placement answer. `responseMs` is optional; without timing only pattern signals apply. */
export interface TimedPlacementAnswer {
  skillId: string;
  correct: boolean;
  /** Milliseconds the child took to answer, when the UI measured it. */
  responseMs?: number;
}

export type PlacementEvidenceState = 'passed' | 'failed' | 'insufficient' | 'distracted';
export type PlacementOutcome = 'placed' | 'retry-recommended' | 'insufficient-evidence';

export interface PlacementWithRetryResult extends PlacementResult {
  outcome: PlacementOutcome;
  /** Machine-readable distraction signals that fired (see detectDistractionSignals). */
  distractionSignals: string[];
  /** Skills that should be re-asked after a short break / instruction re-read. */
  retrySkillIds: string[];
  perSkill: { skillId: string; score: number; total: number; passed: boolean; evidence: PlacementEvidenceState }[];
  /** Gentle Arabic explanation for the parent/child screen. */
  messageAr: string;
}

/** Answers faster than this are treated as "too fast to have read the question". */
export const PLACEMENT_FAST_RESPONSE_MS = 800;
/** Wrong answers needed in one skill band before "does not know yet" may be inferred. */
export const PLACEMENT_MIN_CONSISTENT_FAILS = 2;

const isFastWrong = (a: TimedPlacementAnswer) =>
  !a.correct && typeof a.responseMs === 'number' && a.responseMs >= 0 && a.responseMs < PLACEMENT_FAST_RESPONSE_MS;

/**
 * Detects distraction / instruction-misunderstanding patterns in the answer
 * sequence (order matters, so pass answers in the order they were given):
 * - 'fast-wrong-after-correct': >=2 very fast wrong answers that each
 *   follow a correct answer (the child could do it, then stopped reading).
 * - 'alternating-pattern': >=3 correct/wrong alternations within one skill
 *   (guessing rhythm rather than stable knowledge or stable ignorance).
 * - 'inconsistent-skill': a skill answered at pass level early, then failed
 *   with >=2 fast wrong answers later in the same skill.
 * Returns the signal codes plus the skills they implicate.
 */
export function detectDistractionSignals(answers: TimedPlacementAnswer[]): { signals: string[]; skillIds: string[] } {
  const signals = new Set<string>();
  const skills = new Set<string>();

  let fastWrongAfterCorrect = 0;
  for (let i = 1; i < answers.length; i++) {
    if (answers[i - 1].correct && isFastWrong(answers[i])) {
      fastWrongAfterCorrect += 1;
      skills.add(answers[i].skillId);
    }
  }
  if (fastWrongAfterCorrect >= 2) signals.add('fast-wrong-after-correct');

  const bySkill = new Map<string, TimedPlacementAnswer[]>();
  for (const a of answers) {
    const list = bySkill.get(a.skillId) ?? [];
    list.push(a);
    bySkill.set(a.skillId, list);
  }
  for (const [skillId, list] of bySkill) {
    let alternations = 0;
    for (let i = 1; i < list.length; i++) if (list[i].correct !== list[i - 1].correct) alternations += 1;
    if (list.length >= 4 && alternations >= 3) {
      signals.add('alternating-pattern');
      skills.add(skillId);
    }
    // Early success at pass level, then fast failures in the same skill.
    const half = Math.max(2, Math.floor(list.length / 2));
    const early = list.slice(0, half);
    const lateFastWrongs = list.slice(half).filter(isFastWrong).length;
    const earlyAccuracy = early.length ? early.filter((a) => a.correct).length / early.length : 0;
    if (earlyAccuracy >= PLACEMENT_PASS_RATIO && lateFastWrongs >= 2) {
      signals.add('inconsistent-skill');
      skills.add(skillId);
    }
  }
  return { signals: [...signals], skillIds: [...skills] };
}

/**
 * Retry-aware placement. Same pass rule as evaluatePlacement (>=75% over
 * >=3 answers), plus:
 * - a skill is 'failed' only with >=2 consistent wrong answers and >=3
 *   total answers; anything thinner is 'insufficient', never a verdict;
 * - skills implicated by distraction signals are 'distracted' and the
 *   overall outcome becomes 'retry-recommended' with startSkillId set to
 *   the earliest skill needing a retry (the child re-tries after a break
 *   instead of being placed down on noisy evidence);
 * - with no distraction but thin evidence the outcome is
 *   'insufficient-evidence' and startSkillId is the first undecided skill.
 */
export function evaluatePlacementWithRetry(
  domain: 'arabic' | 'math' | 'english',
  answers: TimedPlacementAnswer[],
  skillOrder: string[],
): PlacementWithRetryResult {
  const base = evaluatePlacement(domain, answers, skillOrder);
  const { signals, skillIds: distractedSkills } = detectDistractionSignals(answers);
  const distracted = new Set(distractedSkills);

  const perSkill = base.perSkill.map((p) => {
    const wrongs = p.total - p.score;
    let evidence: PlacementEvidenceState;
    if (distracted.has(p.skillId) && !p.passed) evidence = 'distracted';
    else if (p.passed) evidence = 'passed';
    else if (p.total >= PLACEMENT_MIN_ANSWERS && wrongs >= PLACEMENT_MIN_CONSISTENT_FAILS) evidence = 'failed';
    else evidence = 'insufficient';
    return { ...p, evidence };
  });

  const retrySkillIds = perSkill.filter((p) => p.evidence === 'distracted').map((p) => p.skillId);
  const firstUndecided = skillOrder.find((id) => {
    const p = perSkill.find((x) => x.skillId === id);
    return p !== undefined && p.evidence !== 'passed';
  });

  let outcome: PlacementOutcome;
  let startSkillId: string | null;
  let messageAr: string;
  if (signals.length > 0 && retrySkillIds.length > 0) {
    outcome = 'retry-recommended';
    startSkillId = skillOrder.find((id) => retrySkillIds.includes(id)) ?? retrySkillIds[0];
    messageAr = 'لاحظنا أن بعض الإجابات جاءت بسرعة كبيرة بعد إجابات صحيحة، وهذا يحدث غالبًا مع التشتت أو سوء فهم التعليمات. خذ استراحة قصيرة ثم أعد المحاولة بهدوء — لن نحكم على مستواك من هذه المحاولة.';
  } else if (perSkill.some((p) => p.evidence === 'insufficient')) {
    outcome = 'insufficient-evidence';
    startSkillId = firstUndecided ?? base.startSkillId;
    messageAr = 'لم نجمع بعد إجابات كافية للحكم على كل المهارات. سنبدأ من أول مهارة لم تتضح بعد، ولن نعتبر إجابة واحدة خاطئة دليلًا على عدم المعرفة.';
  } else {
    outcome = 'placed';
    startSkillId = base.startSkillId;
    messageAr = 'اكتمل تحديد المستوى. سنبدأ من أول مهارة تحتاج إلى تعلّم، ونتجاوز ما أتقنته بالفعل.';
  }

  return {
    domain,
    masteredSkillIds: perSkill.filter((p) => p.evidence === 'passed').map((p) => p.skillId),
    startSkillId,
    perSkill,
    outcome,
    distractionSignals: signals,
    retrySkillIds,
    messageAr,
  };
}
