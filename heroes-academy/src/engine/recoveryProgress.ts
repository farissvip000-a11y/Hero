// Recovery Build 0.1 — canonical progress/mastery engine.
// Implements PRODUCT_SPEC_01 §2.4/§3 and MEASUREMENT_01 §1/§3.4 exactly:
//  - Mastery = Test A ≥9/10 AND Test B ≥9/10 on the NEXT local calendar
//    day (Africa/Khartoum), disjoint itemIds. One pass never masters.
//  - Test B failure discards the pair (back to learning + remediation).
//  - Reviews: 5 questions, pass ≥4/5, intervals 1/3/7/14/30 days.
//    Pre-stability failure → 1d + short practice. Post-stability failure
//    → 7d; second consecutive failure → 1d + quiet parent alert.
//  - fastTap: latency <800ms; ≥3 in a test = unreliable attempt
//    (neither pass nor fail, excluded from consecutive-fail counting).
//  - testRecords are permanent; itemResponses capped at 2000 FIFO with
//    a declared eviction counter. Mastery evidence reads testRecords.
//  - Stars are never deducted; hero pieces unlock only on mastery.
//  - Placement records never seed mastery evidence.
// Pure logic only — storage wiring lives in src/recovery/progress.ts.

export const RECOVERY_PROGRESS_KEY = 'recoveryProgressV1';
export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;
export const FAST_TAP_MS = 800;
export const FAST_TAP_UNRELIABLE_MIN = 3;
export const ITEM_RESPONSES_CAP = 2000;
export const REVIEW_QUESTION_COUNT = 5;
export const REVIEW_PASS_MIN = 4;
export const LOCAL_TIME_ZONE = 'Africa/Khartoum';

export type SkillStatus =
  | 'not-started'
  | 'learning'
  | 'practicing'
  | 'test-a-passed'
  | 'mastered'
  | 'review-due'
  | 'stable';

export interface TestSummary {
  score: number;
  total: number;
  at: string;
  localDate: string;
  itemIds: string[];
}

export interface SkillState {
  status: SkillStatus;
  testA: TestSummary | null;
  testB: TestSummary | null;
  attempts: number;
  practiceCorrect: number;
  practiceTotal: number;
  lastSeenAt: string | null;
  nextReviewAt: string | null; // local date YYYY-MM-DD
  intervalIndex: number; // 0..4 into REVIEW_INTERVALS_DAYS
  remediationCount: number;
  consecutiveFails: number;
  consecutiveReviewFails: number;
  needsShortPractice: boolean;
  masteredAt: string | null;
  stableAt: string | null;
  lastTestItemIds: string[];
}

export type TestKind = 'test-a' | 'test-b' | 'review' | 'placement';

export interface TestRecord {
  id: string;
  skillId: string;
  kind: TestKind;
  score: number;
  total: number;
  itemIds: string[];
  bankVersion: number;
  localDate: string;
  at: string;
  elapsedHoursFromPairA?: number;
  missedTags: string[];
  fastTapCount: number;
  unreliable: boolean;
  audioMode: 'visual-fallback' | 'approved-audio' | 'machine-verified-audio';
  appVersion: string;
}

export interface ItemResponse {
  testRecordId: string;
  itemId: string;
  skillTag: string;
  chosenId: string;
  correct: boolean;
  latencyMs: number;
  hintLevel: number;
}

export interface LessonProgress {
  phase: 'teach' | 'practice' | 'test-a' | 'remediation' | 'done';
  stepIndex: number;
  completedAt: string | null;
  remediationTeachIds: string[];
  remediationPracticeIds: string[];
}

export interface RecoveryStore {
  skillStates: Record<string, SkillState>;
  testRecords: TestRecord[];
  itemResponses: ItemResponse[];
  evictedCount: number;
  lessonProgress: Record<string, LessonProgress>;
  rewards: { stars: number; starsBySkill: Record<string, number> };
  gameLevels: Record<string, number>;
  gameItemDayCounts: Record<string, number>; // `${localDate}:${itemKey}` -> count
  // Placement routing only (MEASUREMENT_01 §2 / G5): never seeds mastery.
  placementRoutes: Record<string, 'full' | 'shortened'>;
}

export function emptyStore(): RecoveryStore {
  return {
    skillStates: {},
    testRecords: [],
    itemResponses: [],
    evictedCount: 0,
    lessonProgress: {},
    rewards: { stars: 0, starsBySkill: {} },
    gameLevels: {},
    gameItemDayCounts: {},
    placementRoutes: {},
  };
}

export function emptySkillState(): SkillState {
  return {
    status: 'not-started',
    testA: null,
    testB: null,
    attempts: 0,
    practiceCorrect: 0,
    practiceTotal: 0,
    lastSeenAt: null,
    nextReviewAt: null,
    intervalIndex: 0,
    remediationCount: 0,
    consecutiveFails: 0,
    consecutiveReviewFails: 0,
    needsShortPractice: false,
    masteredAt: null,
    stableAt: null,
    lastTestItemIds: [],
  };
}

export function getSkillState(store: RecoveryStore, skillId: string): SkillState {
  return store.skillStates[skillId] ?? emptySkillState();
}

// --- Local calendar (Africa/Khartoum) -----------------------------------

export function localDateString(now: Date, timeZone: string = LOCAL_TIME_ZONE): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function addDaysToLocalDate(localDate: string, days: number): string {
  const [y, m, d] = localDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/** Test B unlocks only on a strictly later local calendar day than A. */
export function isTestBUnlocked(state: SkillState, now: Date): boolean {
  if (state.status !== 'test-a-passed' || !state.testA) return false;
  return localDateString(now) > state.testA.localDate;
}

export function isReviewDue(state: SkillState, now: Date): boolean {
  if (!state.nextReviewAt) return false;
  if (state.status !== 'mastered' && state.status !== 'stable' && state.status !== 'review-due') {
    return false;
  }
  return localDateString(now) >= state.nextReviewAt;
}

/** Display status: a mastered skill past its review date reads review-due. */
export function effectiveStatus(state: SkillState, now: Date): SkillStatus {
  if ((state.status === 'mastered' || state.status === 'stable') && isReviewDue(state, now)) {
    return 'review-due';
  }
  return state.status;
}

export function needsParentSupport(state: SkillState): boolean {
  return state.consecutiveFails >= 2 || state.consecutiveReviewFails >= 2;
}

// --- Item selection ------------------------------------------------------

export interface BankItemLike {
  id: string;
  skillTag: string;
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = (seed * 2654435761) >>> 0 || 1;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Pick `count` bank items: excluded ids are never picked (pair
 * disjointness); unseen ids are preferred over seen ones; selection is
 * tag-balanced round-robin so no test passes on a single sub-skill.
 */
export function selectTestItems<T extends BankItemLike>(
  bank: T[],
  count: number,
  opts: { excludeIds?: string[]; seenIds?: string[]; seed?: number } = {},
): T[] {
  const exclude = new Set(opts.excludeIds ?? []);
  const seen = new Set(opts.seenIds ?? []);
  const pool = bank.filter((b) => !exclude.has(b.id));
  const unseen = pool.filter((b) => !seen.has(b.id));
  const ordered = [...unseen, ...pool.filter((b) => seen.has(b.id))];
  const shuffled = seededShuffle(ordered, opts.seed ?? 1);
  // Tag round-robin over the shuffled, unseen-first list.
  const byTag = new Map<string, T[]>();
  for (const item of shuffled) {
    const list = byTag.get(item.skillTag) ?? [];
    list.push(item);
    byTag.set(item.skillTag, list);
  }
  const tags = [...byTag.keys()];
  const picked: T[] = [];
  let round = 0;
  while (picked.length < count) {
    let progressed = false;
    for (const tag of tags) {
      if (picked.length >= count) break;
      const list = byTag.get(tag) ?? [];
      if (round < list.length) {
        picked.push(list[round]);
        progressed = true;
      }
    }
    if (!progressed) break;
    round++;
  }
  return picked;
}

export function seenItemIds(store: RecoveryStore, skillId: string): string[] {
  const ids = new Set<string>();
  for (const r of store.testRecords) {
    if (r.skillId === skillId) r.itemIds.forEach((i) => ids.add(i));
  }
  return [...ids];
}

// --- Recording tests -----------------------------------------------------

export interface AnsweredItem {
  itemId: string;
  skillTag: string;
  chosenId: string;
  correct: boolean;
  latencyMs: number;
}

export interface RecordTestInput {
  skillId: string;
  kind: Exclude<TestKind, 'placement'>;
  answers: AnsweredItem[];
  passScore: number;
  bankVersion: number;
  audioMode: 'visual-fallback' | 'approved-audio' | 'machine-verified-audio';
  appVersion: string;
  now?: Date;
}

export interface RecordTestOutcome {
  record: TestRecord;
  passed: boolean;
  unreliable: boolean;
  masteredNow: boolean;
  stableNow: boolean;
  state: SkillState;
}

let recordSeq = 0;
function nextRecordId(now: Date): string {
  recordSeq += 1;
  return `tr_${now.getTime().toString(36)}_${recordSeq}`;
}

function appendResponses(
  store: RecoveryStore,
  recordId: string,
  answers: AnsweredItem[],
): void {
  for (const a of answers) {
    store.itemResponses.push({
      testRecordId: recordId,
      itemId: a.itemId,
      skillTag: a.skillTag,
      chosenId: a.chosenId,
      correct: a.correct,
      latencyMs: a.latencyMs,
      hintLevel: 0,
    });
  }
  while (store.itemResponses.length > ITEM_RESPONSES_CAP) {
    store.itemResponses.shift();
    store.evictedCount += 1;
  }
}

function awardStars(store: RecoveryStore, skillId: string, amount: number): void {
  if (amount <= 0) return;
  store.rewards.starsBySkill[skillId] = (store.rewards.starsBySkill[skillId] ?? 0) + amount;
  store.rewards.stars += amount;
}

/**
 * Record a Test A / Test B / review attempt and advance the skill state
 * machine. Unreliable attempts (≥3 fast taps) are recorded but change
 * nothing: neither pass nor fail, no consecutive-fail increment.
 */
export function recordTest(
  store: RecoveryStore,
  input: RecordTestInput,
  lessonRewardStars: number,
): RecordTestOutcome {
  const now = input.now ?? new Date();
  const today = localDateString(now);
  const score = input.answers.filter((a) => a.correct).length;
  const total = input.answers.length;
  const fastTapCount = input.answers.filter((a) => a.latencyMs < FAST_TAP_MS).length;
  const unreliable = fastTapCount >= FAST_TAP_UNRELIABLE_MIN;
  const missedTags = [...new Set(input.answers.filter((a) => !a.correct).map((a) => a.skillTag))];
  const itemIds = input.answers.map((a) => a.itemId);

  const state: SkillState = { ...getSkillState(store, input.skillId) };
  const record: TestRecord = {
    id: nextRecordId(now),
    skillId: input.skillId,
    kind: input.kind,
    score,
    total,
    itemIds,
    bankVersion: input.bankVersion,
    localDate: today,
    at: now.toISOString(),
    missedTags,
    fastTapCount,
    unreliable,
    audioMode: input.audioMode,
    appVersion: input.appVersion,
  };
  if (input.kind === 'test-b' && state.testA) {
    record.elapsedHoursFromPairA =
      Math.round(((now.getTime() - new Date(state.testA.at).getTime()) / 3600000) * 10) / 10;
  }
  store.testRecords.push(record);
  appendResponses(store, record.id, input.answers);

  state.lastSeenAt = now.toISOString();
  state.lastTestItemIds = itemIds;

  let passed = false;
  let masteredNow = false;
  let stableNow = false;

  if (!unreliable) {
    if (input.kind === 'test-a') {
      state.attempts += 1;
      passed = score >= input.passScore;
      if (passed) {
        state.testA = { score, total, at: now.toISOString(), localDate: today, itemIds };
        state.testB = null;
        state.status = 'test-a-passed';
        state.consecutiveFails = 0;
        state.needsShortPractice = false;
        awardStars(store, input.skillId, 1);
      } else {
        state.testA = null;
        state.testB = null;
        state.status = 'learning';
        state.consecutiveFails += 1;
        state.remediationCount += 1;
      }
    } else if (input.kind === 'test-b') {
      state.attempts += 1;
      const pairValid =
        state.testA !== null &&
        today > state.testA.localDate &&
        !itemIds.some((id) => state.testA!.itemIds.includes(id));
      passed = pairValid && score >= input.passScore;
      if (passed) {
        state.testB = { score, total, at: now.toISOString(), localDate: today, itemIds };
        state.status = 'mastered';
        state.masteredAt = now.toISOString();
        state.intervalIndex = 0;
        state.nextReviewAt = addDaysToLocalDate(today, REVIEW_INTERVALS_DAYS[0]);
        state.consecutiveFails = 0;
        state.consecutiveReviewFails = 0;
        masteredNow = true;
        awardStars(store, input.skillId, Math.max(1, lessonRewardStars));
      } else {
        // Pair discarded: a fresh A→B cycle is required.
        state.testA = null;
        state.testB = null;
        state.status = 'learning';
        state.consecutiveFails += 1;
        state.remediationCount += 1;
      }
    } else {
      // review
      passed = score >= REVIEW_PASS_MIN;
      const wasStable = state.status === 'stable' || state.stableAt !== null;
      if (passed) {
        state.consecutiveReviewFails = 0;
        state.needsShortPractice = false;
        if (state.intervalIndex >= REVIEW_INTERVALS_DAYS.length - 1) {
          if (state.status !== 'stable') stableNow = true;
          state.status = 'stable';
          state.stableAt = state.stableAt ?? now.toISOString();
          state.nextReviewAt = addDaysToLocalDate(today, 30);
        } else {
          state.intervalIndex += 1;
          state.status = wasStable ? 'stable' : 'mastered';
          state.nextReviewAt = addDaysToLocalDate(today, REVIEW_INTERVALS_DAYS[state.intervalIndex]);
        }
        awardStars(store, input.skillId, 1);
      } else {
        state.consecutiveReviewFails += 1;
        state.needsShortPractice = true;
        if (wasStable && state.consecutiveReviewFails < 2) {
          state.intervalIndex = 2; // drops to 7d
          state.status = 'stable';
          state.nextReviewAt = addDaysToLocalDate(today, REVIEW_INTERVALS_DAYS[2]);
        } else {
          state.intervalIndex = 0; // back to 1d
          state.status = wasStable ? 'stable' : 'mastered';
          state.nextReviewAt = addDaysToLocalDate(today, REVIEW_INTERVALS_DAYS[0]);
        }
      }
    }
  }

  store.skillStates[input.skillId] = state;
  return { record, passed, unreliable, masteredNow, stableNow, state };
}

/** Placement: recorded for routing only — never touches mastery fields. */
export function recordPlacement(
  store: RecoveryStore,
  input: {
    skillId: string;
    answers: AnsweredItem[];
    bankVersion: number;
    audioMode: 'visual-fallback' | 'approved-audio' | 'machine-verified-audio';
    appVersion: string;
    now?: Date;
  },
): TestRecord {
  const now = input.now ?? new Date();
  const record: TestRecord = {
    id: nextRecordId(now),
    skillId: input.skillId,
    kind: 'placement',
    score: input.answers.filter((a) => a.correct).length,
    total: input.answers.length,
    itemIds: input.answers.map((a) => a.itemId),
    bankVersion: input.bankVersion,
    localDate: localDateString(now),
    at: now.toISOString(),
    missedTags: [...new Set(input.answers.filter((a) => !a.correct).map((a) => a.skillTag))],
    fastTapCount: input.answers.filter((a) => a.latencyMs < FAST_TAP_MS).length,
    unreliable: false,
    audioMode: input.audioMode,
    appVersion: input.appVersion,
  };
  store.testRecords.push(record);
  appendResponses(store, record.id, input.answers);
  // G5: routing only — skill states are untouched by placement.
  store.placementRoutes[input.skillId] =
    record.total > 0 && record.score / record.total >= 5 / 6 ? 'shortened' : 'full';
  return record;
}

export function recordPractice(
  store: RecoveryStore,
  skillId: string,
  solved: boolean,
  now: Date = new Date(),
): SkillState {
  const state: SkillState = { ...getSkillState(store, skillId) };
  state.practiceTotal += 1;
  if (solved) state.practiceCorrect += 1;
  state.lastSeenAt = now.toISOString();
  if (state.status === 'not-started') state.status = 'learning';
  if (state.status === 'learning') state.status = 'practicing';
  store.skillStates[skillId] = state;
  return state;
}

// --- Remediation ---------------------------------------------------------

export interface RemediationPlan {
  teachStepIds: string[];
  practiceIds: string[];
}

/**
 * Focused remediation after a failed test: the teach step(s) behind the
 * missed skillTags (via practice scaffold workedExampleStep links) plus
 * 3 practice activities focused on those tags.
 */
export function buildRemediation(
  practice: { id: string; skillTag: string; workedExampleStep: string }[],
  missedTags: string[],
): RemediationPlan {
  const missed = new Set(missedTags);
  const focused = practice.filter((p) => missed.has(p.skillTag));
  const teachStepIds = [...new Set(focused.map((p) => p.workedExampleStep))];
  const practiceIds: string[] = [];
  for (const p of focused) {
    if (practiceIds.length < 3) practiceIds.push(p.id);
  }
  for (const p of practice) {
    if (practiceIds.length >= 3) break;
    if (!practiceIds.includes(p.id)) practiceIds.push(p.id);
  }
  return {
    teachStepIds: teachStepIds.length > 0 ? teachStepIds : practice.slice(0, 1).map((p) => p.workedExampleStep),
    practiceIds,
  };
}

// --- Hero pieces (mastery evidence only) ---------------------------------
// Design v3 board: 12 pieces. Every piece unlocks by mastery evidence
// only and is never lost or deducted. Board order = progression order;
// the first locked piece is the child's visible «next» goal.

export interface HeroPiece {
  id: string;
  titleAr: string;
  icon: string;
  rule:
    | 'first-mastery'
    | 'skill-mastery'
    | 'first-stable'
    | 'two-stable'
    | 'mastery-count'
    | 'stable-count';
  skillId?: string;
  /** Threshold for mastery-count / stable-count rules. */
  count?: number;
}

export const HERO_PIECES: HeroPiece[] = [
  { id: 'cape', titleAr: 'عباءة البطل', icon: '🦸', rule: 'first-mastery' },
  { id: 'letters-shield', titleAr: 'درع الحروف', icon: '🛡️', rule: 'skill-mastery', skillId: 'ar-letter-ba' },
  { id: 'numbers-shield', titleAr: 'درع الأرقام', icon: '🔢', rule: 'skill-mastery', skillId: 'ma-count-1-10' },
  { id: 'star-hat', titleAr: 'قبعة النجوم', icon: '🎩', rule: 'first-stable' },
  { id: 'chest-star', titleAr: 'نجمة الصدر', icon: '⭐', rule: 'mastery-count', count: 2 },
  { id: 'collar', titleAr: 'الياقة', icon: '🧣', rule: 'mastery-count', count: 3 },
  { id: 'gold-badge', titleAr: 'الشارة الذهبية', icon: '🏅', rule: 'two-stable' },
  { id: 'belt', titleAr: 'الحزام', icon: '🪢', rule: 'stable-count', count: 3 },
  { id: 'shoes', titleAr: 'الحذاء', icon: '👟', rule: 'mastery-count', count: 4 },
  { id: 'backpack', titleAr: 'الحقيبة', icon: '🎒', rule: 'mastery-count', count: 5 },
  { id: 'telescope', titleAr: 'المنظار', icon: '🔭', rule: 'stable-count', count: 4 },
  { id: 'crown', titleAr: 'التاج', icon: '👑', rule: 'stable-count', count: 5 },
];

export function isPieceUnlocked(store: RecoveryStore, piece: HeroPiece): boolean {
  const states = Object.values(store.skillStates);
  const masteredCount = states.filter((s) => s.masteredAt !== null).length;
  const stableCount = states.filter((s) => s.stableAt !== null).length;
  switch (piece.rule) {
    case 'first-mastery':
      return masteredCount >= 1;
    case 'skill-mastery':
      return piece.skillId ? getSkillState(store, piece.skillId).masteredAt !== null : false;
    case 'first-stable':
      return stableCount >= 1;
    case 'two-stable':
      return stableCount >= 2;
    case 'mastery-count':
      return masteredCount >= (piece.count ?? 1);
    case 'stable-count':
      return stableCount >= (piece.count ?? 1);
  }
}

/** First locked piece in board order — the glowing «next» goal. */
export function nextPiece(store: RecoveryStore): HeroPiece | null {
  return HERO_PIECES.find((p) => !isPieceUnlocked(store, p)) ?? null;
}

export function unlockedPieceCount(store: RecoveryStore): number {
  return HERO_PIECES.filter((p) => isPieceUnlocked(store, p)).length;
}

// --- World growth (Design v3: 5 stages, growth only, never shrinks) -----

export interface WorldGrowthStage {
  id: string;
  titleAr: string;
  icon: string;
  /** Unlocked-piece count at which this stage is reached. */
  atPieces: number;
}

export const WORLD_GROWTH_STAGES: WorldGrowthStage[] = [
  { id: 'seed', titleAr: 'بذرة', icon: '🌰', atPieces: 0 },
  { id: 'sprout', titleAr: 'برعم', icon: '🌱', atPieces: 1 },
  { id: 'flower', titleAr: 'زهرة', icon: '🌸', atPieces: 3 },
  { id: 'palm', titleAr: 'نخلة', icon: '🌴', atPieces: 6 },
  { id: 'house', titleAr: 'بيت', icon: '🏠', atPieces: 10 },
];

/** Current growth stage index (0–4) from unlocked pieces. Monotonic. */
export function worldGrowthStage(store: RecoveryStore): number {
  const n = unlockedPieceCount(store);
  let stage = 0;
  WORLD_GROWTH_STAGES.forEach((s, i) => {
    if (n >= s.atPieces) stage = i;
  });
  return stage;
}

// --- Audio gate (Quran rule) ----------------------------------------------

export interface QuranGateInput {
  contentCategory?: 'general' | 'quran';
  audioSource?: 'human' | 'tts' | 'quran-reciter';
  hasReciterMeta: boolean;
  clipApproved: boolean;
  /**
   * Official-reciter clip with converged machine verification
   * (ayah-match + hashes + attribution; director decision under
   * Fariss's bypass rule). Plays in trial lessons only, labeled
   * «تحقق آلي — قبول فارس معلّق»; never counts as human-approved.
   */
  clipMachineVerified?: boolean;
}

/**
 * Quran audio (Fariss 19:27): a Quran step may play ONLY a clip sourced
 * from an official reciter with attribution metadata that is either
 * human-approved by Fariss or machine-verified under the bypass rule
 * (trial playback with the pending-acceptance label). Anything else →
 * text-only state; TTS/synthetic Quran audio is banned absolutely.
 * Non-Quran content follows the build-flag gate (input.clipApproved is
 * the gate verdict under the current build mode): trial builds admit
 * machine-verified human recordings labeled «تحقق آلي — اعتماد فارس
 * النهائي عند عودته»; final builds keep approved-only. Machine
 * verification never substitutes for Fariss's ear — it only admits a
 * clip to trial playback pending his listening.
 */
export function recoveryAudioAllowed(input: QuranGateInput): boolean {
  const isQuran = input.contentCategory === 'quran' || input.audioSource === 'quran-reciter';
  if (isQuran) {
    return (
      input.audioSource === 'quran-reciter' &&
      input.hasReciterMeta &&
      (input.clipApproved || input.clipMachineVerified === true)
    );
  }
  return input.clipApproved;
}

export const QURAN_PENDING_NOTICE_AR = 'التلاوة بصوت القارئ قريبًا';
/** Visible trial label on machine-verified reciter playback. */
export const QURAN_MACHINE_VERIFIED_LABEL_AR = 'تحقق آلي — قبول فارس معلّق';
export const AUDIO_PENDING_LESSON_AR = 'الصوت قيد المراجعة — سنتعلم بالصور اليوم';

// --- Offline availability --------------------------------------------------

export type LessonOfflineState = 'bundled' | 'audio-pending';

export interface LessonAvailability {
  content: LessonOfflineState;
  audioApproved: number;
  audioTotal: number;
  audioReady: boolean;
}

/** Recovery 0.1 lessons are bundled (zero download); audio counts approved only. */
export function lessonAvailability(
  audioKeys: string[],
  isAudioApproved: (key: string) => boolean,
): LessonAvailability {
  const audioApproved = audioKeys.filter((k) => isAudioApproved(k)).length;
  const audioReady = audioKeys.length === 0 || audioApproved === audioKeys.length;
  return {
    content: audioReady ? 'bundled' : 'audio-pending',
    audioApproved,
    audioTotal: audioKeys.length,
    audioReady,
  };
}

// --- Eastern Arabic numerals (math4.pdf standard) --------------------------

const EASTERN_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/** Display-layer conversion for math numerals; stored values stay numeric. */
export function toEasternDigits(text: string | number): string {
  return String(text).replace(/[0-9]/g, (d) => EASTERN_DIGITS[Number(d)]);
}
