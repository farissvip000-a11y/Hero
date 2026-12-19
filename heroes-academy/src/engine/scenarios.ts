// Zero-start scenario audit (round 2, prompt: "child who starts from zero").
//
// Four seeded child profiles simulate realistic starting points. Each
// profile produces (a) a SkillEvidence map and (b) placement answer
// patterns, then runScenario pushes the simulated child through placement
// (evaluatePlacementWithRetry) and a first lesson (lessonFlow gates +
// applyAttempt) and checks the acceptance criteria:
//   - correct starting skill, with no learning jumps (every prerequisite
//     of the start skill is already mastered);
//   - no dead end (a next learning step always exists);
//   - a retry is offered when the answer pattern looks like distraction
//     rather than ignorance;
//   - the first lesson is completable through its normal gates.
// These are simulations, not a substitute for the real-child field test
// (see FIELD-TEST.md at the repo root); they prove the path logic, not
// that a real child understands every instruction.
//
// SKILL_ORDERS / PREREQUISITES mirror src/content/skills.json (56 skills)
// and PLACEMENT_BANDS mirrors the assessment bands used by the UI layer,
// duplicated here so the engine stays content-independent and testable.

import {
  applyAttempt,
  emptyEvidence,
  getMasteryState,
  meetsTempMastery,
  type SkillEvidence,
} from './mastery';
import {
  evaluatePlacement,
  evaluatePlacementWithRetry,
  type PlacementWithRetryResult,
  type TimedPlacementAnswer,
} from './placement';
import {
  advanceLesson,
  canAdvance,
  createLessonProgress,
  currentStage,
  lessonComplete,
  recordStageResult,
  type LessonProgress,
} from './lessonFlow';

export type ScenarioDomain = 'arabic' | 'math' | 'english';
export type ScenarioProfileId = 'no-letters' | 'some-letters-no-blend' | 'counts-cant-add' | 'english-letters-cant-read';

export const SKILL_ORDERS: Record<ScenarioDomain, string[]> = {
  arabic: [
    'ar-letter-names', 'ar-letter-sounds', 'ar-letter-forms', 'ar-similar-letters', 'ar-sound-awareness',
    'ar-short-vowels', 'ar-long-vowels', 'ar-sukoon', 'ar-shadda', 'ar-tanween', 'ar-syllables',
    'ar-blending', 'ar-words-easy', 'ar-words-medium', 'ar-sentences', 'ar-stories-l1', 'ar-stories-l2',
    'ar-stories-l3', 'ar-dictation', 'ar-writing', 'ar-curriculum-reading', 'ar-grammar',
  ],
  math: [
    'math-counting', 'math-quantity-match', 'math-compare-order', 'math-before-after', 'math-place-value',
    'math-add-concrete', 'math-add-carry', 'math-sub-borrow', 'math-multiplication', 'math-division',
    'math-fractions', 'math-geometry', 'math-measurement', 'math-money', 'math-word-problems',
    'math-large-numbers', 'math-divisibility', 'math-factors', 'math-capacity', 'math-ratio', 'math-angles',
  ],
  english: [
    'en-letter-names', 'en-letter-sounds', 'en-short-vowels', 'en-long-vowels', 'en-cvc', 'en-digraphs',
    'en-blends', 'en-sight-words', 'en-vocab', 'en-listening', 'en-reading-sentences', 'en-reading-stories',
    'en-writing',
  ],
};

export const SKILL_PREREQUISITES: Record<string, string[]> = {
  'ar-letter-names': [], 'ar-letter-sounds': ['ar-letter-names'], 'ar-letter-forms': ['ar-letter-names'],
  'ar-similar-letters': ['ar-letter-forms', 'ar-letter-sounds'], 'ar-sound-awareness': ['ar-letter-sounds'],
  'ar-short-vowels': ['ar-letter-sounds'], 'ar-long-vowels': ['ar-short-vowels'], 'ar-sukoon': ['ar-short-vowels'],
  'ar-shadda': ['ar-sukoon'], 'ar-tanween': ['ar-short-vowels'], 'ar-syllables': ['ar-short-vowels', 'ar-sukoon'],
  'ar-blending': ['ar-syllables', 'ar-short-vowels'], 'ar-words-easy': ['ar-blending'],
  'ar-words-medium': ['ar-words-easy', 'ar-long-vowels', 'ar-shadda'], 'ar-sentences': ['ar-words-medium'],
  'ar-stories-l1': ['ar-sentences'], 'ar-stories-l2': ['ar-stories-l1'], 'ar-stories-l3': ['ar-stories-l2'],
  'ar-dictation': ['ar-words-medium'], 'ar-writing': ['ar-letter-forms', 'ar-dictation'],
  'ar-curriculum-reading': ['ar-stories-l2'], 'ar-grammar': ['ar-sentences'],
  'math-counting': [], 'math-quantity-match': ['math-counting'], 'math-compare-order': ['math-counting'],
  'math-before-after': ['math-counting'], 'math-place-value': ['math-compare-order'],
  'math-add-concrete': ['math-quantity-match'], 'math-add-carry': ['math-add-concrete', 'math-place-value'],
  'math-sub-borrow': ['math-add-concrete', 'math-place-value'], 'math-multiplication': ['math-add-carry'],
  'math-division': ['math-multiplication'], 'math-fractions': ['math-division'], 'math-geometry': ['math-counting'],
  'math-measurement': ['math-counting'], 'math-money': ['math-add-carry', 'math-sub-borrow'],
  'math-word-problems': ['math-money', 'math-multiplication'],
  'math-large-numbers': ['math-place-value'], 'math-divisibility': ['math-division'],
  'math-factors': ['math-divisibility'], 'math-capacity': ['math-measurement'],
  'math-ratio': ['math-fractions'], 'math-angles': ['math-geometry'],
  'en-letter-names': [], 'en-letter-sounds': ['en-letter-names'], 'en-short-vowels': ['en-letter-sounds'],
  'en-long-vowels': ['en-short-vowels'], 'en-cvc': ['en-short-vowels'], 'en-digraphs': ['en-cvc'],
  'en-blends': ['en-cvc'], 'en-sight-words': ['en-letter-sounds'], 'en-vocab': ['en-letter-sounds'],
  'en-listening': ['en-letter-sounds'], 'en-reading-sentences': ['en-cvc', 'en-sight-words'],
  'en-reading-stories': ['en-reading-sentences', 'en-digraphs'], 'en-writing': ['en-reading-sentences'],
};

/** Representative placement bands per domain (same bands the assessment UI asks about). */
export const PLACEMENT_BANDS: Record<ScenarioDomain, string[]> = {
  arabic: ['ar-letter-names', 'ar-short-vowels', 'ar-blending', 'ar-words-easy', 'ar-stories-l1', 'ar-dictation'],
  math: ['math-counting', 'math-place-value', 'math-add-concrete', 'math-sub-borrow', 'math-multiplication', 'math-division', 'math-fractions', 'math-word-problems'],
  english: ['en-letter-names', 'en-cvc', 'en-vocab', 'en-reading-sentences', 'en-writing'],
};

export interface ScenarioProfile {
  id: ScenarioProfileId;
  titleAr: string;
  descriptionAr: string;
  focusDomain: ScenarioDomain;
  /** Skills the simulated child has already mastered (temp-mastery evidence). */
  knownSkillIds: string[];
  /** Skills with partial, still-learning evidence, with their dominant error type. */
  partialSkills: { skillId: string; errorType: string }[];
  /** Expected first lesson skill in the focus domain (prerequisites all mastered). */
  expectedStartSkillId: string;
  /** Expected placement band start in the focus domain. */
  expectedPlacementStartSkillId: string;
}

export const SCENARIO_PROFILES: ScenarioProfile[] = [
  {
    id: 'no-letters',
    titleAr: 'طفل لا يعرف الحروف',
    descriptionAr: 'يبدأ من الصفر تمامًا في العربية: لا يعرف أسماء الحروف ولا أصواتها.',
    focusDomain: 'arabic',
    knownSkillIds: [],
    partialSkills: [],
    expectedStartSkillId: 'ar-letter-names',
    expectedPlacementStartSkillId: 'ar-letter-names',
  },
  {
    id: 'some-letters-no-blend',
    titleAr: 'طفل يعرف بعض الحروف ولا يستطيع الدمج',
    descriptionAr: 'يعرف الحروف وأصواتها والحركات والمقاطع، لكنه لا يستطيع دمج المقاطع لقراءة كلمة.',
    focusDomain: 'arabic',
    knownSkillIds: [
      'ar-letter-names', 'ar-letter-sounds', 'ar-letter-forms', 'ar-similar-letters', 'ar-sound-awareness',
      'ar-short-vowels', 'ar-long-vowels', 'ar-sukoon', 'ar-shadda', 'ar-tanween', 'ar-syllables',
    ],
    partialSkills: [{ skillId: 'ar-blending', errorType: 'blending' }],
    expectedStartSkillId: 'ar-blending',
    expectedPlacementStartSkillId: 'ar-blending',
  },
  {
    id: 'counts-cant-add',
    titleAr: 'طفل يعرف العدّ ولا يستطيع الجمع',
    descriptionAr: 'يعدّ ويقارن الأعداد ويفهم العشرات والآحاد، لكنه لا يستطيع الجمع بعد.',
    focusDomain: 'math',
    knownSkillIds: ['math-counting', 'math-quantity-match', 'math-compare-order', 'math-before-after', 'math-place-value'],
    partialSkills: [{ skillId: 'math-add-concrete', errorType: 'counting' }],
    expectedStartSkillId: 'math-add-concrete',
    expectedPlacementStartSkillId: 'math-add-concrete',
  },
  {
    id: 'english-letters-cant-read',
    titleAr: 'طفل يعرف الحروف الإنجليزية ولا يستطيع قراءة كلمات',
    descriptionAr: 'يعرف أسماء الحروف الإنجليزية وأصواتها، لكنه لا يستطيع قراءة كلمات قصيرة.',
    focusDomain: 'english',
    knownSkillIds: ['en-letter-names', 'en-letter-sounds'],
    partialSkills: [{ skillId: 'en-short-vowels', errorType: 'en-letter-sound' }],
    expectedStartSkillId: 'en-short-vowels',
    expectedPlacementStartSkillId: 'en-cvc',
  },
];

export function listScenarioProfiles(): ScenarioProfile[] {
  return SCENARIO_PROFILES.map((p) => ({ ...p, knownSkillIds: [...p.knownSkillIds], partialSkills: p.partialSkills.map((s) => ({ ...s })) }));
}

export function scenarioProfile(id: ScenarioProfileId): ScenarioProfile {
  const p = SCENARIO_PROFILES.find((x) => x.id === id);
  if (!p) throw new Error(`unknown scenario profile: ${id}`);
  return { ...p, knownSkillIds: [...p.knownSkillIds], partialSkills: p.partialSkills.map((s) => ({ ...s })) };
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const SCENARIO_DEFAULT_NOW = new Date('2026-01-10T10:00:00.000Z');

/** Evidence for a mastered skill: 8 independent correct answers across two days. */
function masteredEvidence(now: Date): SkillEvidence {
  let ev = emptyEvidence();
  for (let i = 0; i < 4; i++) ev = applyAttempt(ev, { correct: true, now: new Date(now.getTime() - 2 * DAY_MS) });
  for (let i = 0; i < 4; i++) ev = applyAttempt(ev, { correct: true, now: new Date(now.getTime() - DAY_MS) });
  return ev;
}

/** Evidence for a still-learning skill: mixed results with a dominant error type. */
function partialEvidence(errorType: string, now: Date): SkillEvidence {
  let ev = emptyEvidence();
  const pattern = [true, false, false, true, false, false];
  pattern.forEach((correct, i) => {
    ev = applyAttempt(ev, { correct, errorType: correct ? undefined : errorType, now: new Date(now.getTime() - DAY_MS + i * 60000) });
  });
  return ev;
}

/** Builds the SkillEvidence map for a profile (known + partial skills; everything else untouched). */
export function buildScenarioEvidence(profileId: ScenarioProfileId, now: Date = SCENARIO_DEFAULT_NOW): Record<string, SkillEvidence> {
  const profile = scenarioProfile(profileId);
  const out: Record<string, SkillEvidence> = {};
  for (const id of profile.knownSkillIds) out[id] = masteredEvidence(now);
  for (const p of profile.partialSkills) out[p.skillId] = partialEvidence(p.errorType, now);
  return out;
}

const CALM_MS = 3200; // a child who reads the question before answering
const answersFor = (skillId: string, pattern: boolean[], responseMs: number): TimedPlacementAnswer[] =>
  pattern.map((correct) => ({ skillId, correct, responseMs }));

/**
 * Placement answer pattern for a profile in one domain: mastered band
 * skills pass (4/4), the frontier skill fails consistently (3 calm wrong
 * answers), later skills fail too. With `distracted: true` the frontier
 * skill instead shows a distraction pattern (correct, then very fast
 * wrong answers alternating) that must trigger a retry offer.
 */
export function placementAnswersFor(
  profileId: ScenarioProfileId,
  domain: ScenarioDomain,
  opts: { distracted?: boolean } = {},
): TimedPlacementAnswer[] {
  const profile = scenarioProfile(profileId);
  const known = new Set(profile.knownSkillIds);
  const partial = new Set(profile.partialSkills.map((p) => p.skillId));
  const out: TimedPlacementAnswer[] = [];
  let frontierSeen = false;
  for (const skillId of PLACEMENT_BANDS[domain]) {
    if (known.has(skillId)) {
      out.push(...answersFor(skillId, [true, true, true, true], CALM_MS));
    } else if (!frontierSeen) {
      frontierSeen = true;
      if (opts.distracted) {
        out.push(
          { skillId, correct: true, responseMs: CALM_MS },
          { skillId, correct: false, responseMs: 240 },
          { skillId, correct: true, responseMs: 2100 },
          { skillId, correct: false, responseMs: 180 },
          { skillId, correct: true, responseMs: 1900 },
          { skillId, correct: false, responseMs: 260 },
        );
      } else if (partial.has(skillId)) {
        out.push(...answersFor(skillId, [true, false, false, false], CALM_MS));
      } else {
        out.push(...answersFor(skillId, [false, false, false], CALM_MS));
      }
    } else {
      out.push(...answersFor(skillId, [false, false, false], CALM_MS));
    }
  }
  return out;
}

/**
 * The next learning step in a domain: the first skill (in catalog order)
 * that is not temp/stable-mastered and whose prerequisites are all
 * mastered. The first skill of every domain has no prerequisites, so a
 * next step exists unless the whole domain is mastered (returns null
 * only then — a completed domain, not a dead end).
 */
export function nextLearningStep(
  evidence: Record<string, SkillEvidence>,
  domain: ScenarioDomain,
  now: Date = SCENARIO_DEFAULT_NOW,
): string | null {
  const mastered = (id: string) => {
    const ev = evidence[id];
    return ev !== undefined && meetsTempMastery(ev);
  };
  for (const skillId of SKILL_ORDERS[domain]) {
    if (mastered(skillId)) continue;
    if ((SKILL_PREREQUISITES[skillId] ?? []).every(mastered)) return skillId;
  }
  return null;
}

/** True when every prerequisite of `skillId` is mastered in `evidence` (no learning jump). */
export function prerequisitesMastered(evidence: Record<string, SkillEvidence>, skillId: string): boolean {
  return (SKILL_PREREQUISITES[skillId] ?? []).every((id) => {
    const ev = evidence[id];
    return ev !== undefined && meetsTempMastery(ev);
  });
}

/**
 * Simulates one supported first lesson on `skillId`: concept/example,
 * guided 2/3 (hinted), semi 3/3, independent 4/5, test 4/4 — driven
 * through the real lessonFlow gates, with attempts recorded via
 * applyAttempt (guided work hinted, later work independent).
 */
export function simulateFirstLesson(
  evidence: Record<string, SkillEvidence>,
  skillId: string,
  now: Date = SCENARIO_DEFAULT_NOW,
): { evidence: Record<string, SkillEvidence>; lesson: LessonProgress; completed: boolean; stagesVisited: string[] } {
  const next: Record<string, SkillEvidence> = { ...evidence };
  let ev = next[skillId] ?? emptyEvidence();
  let lp = createLessonProgress();
  const stagesVisited: string[] = [];
  const record = (correct: boolean, hintLevel: number, dayOffset: number) => {
    lp = recordStageResult(lp, correct);
    ev = applyAttempt(ev, { correct, hintLevel, independent: hintLevel === 0, now: new Date(now.getTime() + dayOffset * DAY_MS) });
  };
  const step = () => {
    stagesVisited.push(currentStage(lp));
    if (canAdvance(lp)) lp = advanceLesson(lp);
  };
  step(); // concept
  step(); // example
  record(true, 1, 0); record(true, 1, 0); record(false, 1, 0); step(); // guided 2/3
  record(true, 1, 0); record(true, 0, 0); record(true, 0, 0); step(); // semi 3/3
  record(true, 0, 1); record(true, 0, 1); record(true, 0, 1); record(false, 0, 1); record(true, 0, 1); step(); // independent 4/5
  record(true, 0, 1); record(true, 0, 1); record(true, 0, 1); record(true, 0, 1); step(); // test 4/4
  next[skillId] = ev;
  return { evidence: next, lesson: lp, completed: lessonComplete(lp), stagesVisited };
}

export interface ScenarioDomainResult {
  domain: ScenarioDomain;
  placement: PlacementWithRetryResult;
  placementStartSkillId: string | null;
  startSkillId: string | null;
  nextAfterLessonSkillId: string | null;
  lessonCompleted: boolean;
  checks: {
    correctStart: boolean;
    noJumps: boolean;
    noDeadEnd: boolean;
    lessonCompletable: boolean;
  };
}

export interface ScenarioResult {
  profileId: ScenarioProfileId;
  focusDomain: ScenarioDomain;
  domains: Record<ScenarioDomain, ScenarioDomainResult>;
  /** Placement outcome for the focus domain under the distraction pattern. */
  distractedPlacement: PlacementWithRetryResult;
  evidenceAfter: Record<string, SkillEvidence>;
  checks: {
    correctStart: boolean;
    noJumps: boolean;
    noDeadEnd: boolean;
    retryOffered: boolean;
    lessonCompletable: boolean;
  };
  passed: boolean;
}

/**
 * Runs one zero-start scenario end to end: placement in every domain,
 * first-lesson simulation on each domain's start skill, and a distracted
 * placement probe on the focus domain. `passed` requires every check.
 */
export function runScenario(profileId: ScenarioProfileId, opts: { now?: Date } = {}): ScenarioResult {
  const now = opts.now ?? SCENARIO_DEFAULT_NOW;
  const profile = scenarioProfile(profileId);
  const evidence = buildScenarioEvidence(profileId, now);
  const domains = {} as Record<ScenarioDomain, ScenarioDomainResult>;
  let evidenceAfter: Record<string, SkillEvidence> = { ...evidence };

  for (const domain of ['arabic', 'math', 'english'] as ScenarioDomain[]) {
    const placement = evaluatePlacementWithRetry(domain, placementAnswersFor(profileId, domain), PLACEMENT_BANDS[domain]);
    const startSkillId = nextLearningStep(evidence, domain, now);
    const noJumps = startSkillId !== null && prerequisitesMastered(evidence, startSkillId);
    let lessonCompleted = false;
    let nextAfterLessonSkillId: string | null = startSkillId;
    if (startSkillId !== null) {
      const sim = simulateFirstLesson(evidence, startSkillId, now);
      lessonCompleted = sim.completed;
      nextAfterLessonSkillId = nextLearningStep(sim.evidence, domain, now);
      if (domain === profile.focusDomain) evidenceAfter = sim.evidence;
    }
    const domainMastered = SKILL_ORDERS[domain].every((id) => {
      const ev = evidence[id];
      return ev !== undefined && meetsTempMastery(ev);
    });
    domains[domain] = {
      domain,
      placement,
      placementStartSkillId: placement.startSkillId,
      startSkillId,
      nextAfterLessonSkillId,
      lessonCompleted,
      checks: {
        correctStart:
          domain === profile.focusDomain
            ? startSkillId === profile.expectedStartSkillId && placement.startSkillId === profile.expectedPlacementStartSkillId
            : startSkillId !== null || domainMastered,
        noJumps: startSkillId === null ? domainMastered : noJumps,
        noDeadEnd: (startSkillId !== null || domainMastered) && (nextAfterLessonSkillId !== null || domainMastered),
        lessonCompletable: startSkillId === null ? domainMastered : lessonCompleted,
      },
    };
  }

  const distractedPlacement = evaluatePlacementWithRetry(
    profile.focusDomain,
    placementAnswersFor(profileId, profile.focusDomain, { distracted: true }),
    PLACEMENT_BANDS[profile.focusDomain],
  );
  // Cross-check: plain placement on calm answers agrees with the retry-aware start.
  const calmPlain = evaluatePlacement(profile.focusDomain, placementAnswersFor(profileId, profile.focusDomain), PLACEMENT_BANDS[profile.focusDomain]);
  const focus = domains[profile.focusDomain];

  const checks = {
    correctStart:
      Object.values(domains).every((d) => d.checks.correctStart) &&
      calmPlain.startSkillId === profile.expectedPlacementStartSkillId &&
      focus.startSkillId === profile.expectedStartSkillId,
    noJumps: Object.values(domains).every((d) => d.checks.noJumps),
    noDeadEnd: Object.values(domains).every((d) => d.checks.noDeadEnd),
    retryOffered: distractedPlacement.outcome === 'retry-recommended' && distractedPlacement.retrySkillIds.length > 0,
    lessonCompletable: Object.values(domains).every((d) => d.checks.lessonCompletable),
  };
  return {
    profileId,
    focusDomain: profile.focusDomain,
    domains,
    distractedPlacement,
    evidenceAfter,
    checks,
    passed: Object.values(checks).every(Boolean),
  };
}

/** Runs all four zero-start scenarios. */
export function runAllScenarios(opts: { now?: Date } = {}): ScenarioResult[] {
  return SCENARIO_PROFILES.map((p) => runScenario(p.id, opts));
}

/** Mastery state helper re-exported for scenario consumers. */
export { getMasteryState };
