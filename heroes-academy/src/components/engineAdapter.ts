// محوّل العقود: يربط الشاشات بوحدات المحرك والتخزين الحقيقية.
// الشاشات تستورد من هنا فقط، فتبقى ثابتة مهما تغيّرت تفاصيل المحرك.
//
// Round 2 (UI workstream): re-exports the learning workstream engines
// (fluency / mathDeep / englishFluency / round2 storage) and provides LOCAL
// wrapper implementations with the exact signatures contracted for the
// parallel audit workstream modules (gameTransfer / parentAudit /
// sessionPacing / placement retry / attempt log / achievements). At merge,
// the coordinator should repoint the marked wrappers to the audit modules;
// screens import only from here, so no screen changes will be needed.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as storage from '../storage/progress';
import * as round2 from '../storage/round2';
import { getMasteryState as realGetMasteryState, emptyEvidence, levelForXp, XP, type SkillEvidence, type MasteryStateName } from '../engine/mastery';
import { getHint as realGetHint, HINT_LEVELS } from '../engine/hints';
import {
  LESSON_STAGES, createLessonProgress, currentStage, recordStageResult, canAdvance, advanceLesson, lessonComplete,
  type LessonProgress, type LessonStage,
} from '../engine/lessonFlow';
import { evaluatePlacement, type PlacementResult } from '../engine/placement';
import { generateMathExercise as realGenerate, classifyMathError as realClassify, type MathGenExercise } from '../engine/mathGen';
import { splitSyllables, checkDictation, type DictationError } from '../engine/arabic';
import { diagnoseSkill as realDiagnose, type Diagnosis } from '../engine/diagnostics';
import { computeReward as realComputeReward, ACHIEVEMENTS_V2, type LearnerStats, type AchievementV2, type RewardInput, type Reward } from '../engine/rewards';
import {
  computeFluency, makeFluencyRecord, summarizeFluency, fluencyMasteryGate, buildUnseenDecodeSet,
  scheduleDelayedReading, isDelayedDue,
  type FluencyObservationInput, type FluencyResult, type FluencyRecord, type FluencyErrors,
  type ReadingLanguage, type ReadingMode, type FluencySummary, type UnseenDecodeItem, type DelayedReadingRecord,
} from '../engine/fluency';
import {
  MATH_COVERAGE, generateDeepMathExercise, verifyDeepMathExercise, classifyDeepMathError, prerequisiteForError, deepMasteryEvidence,
  type DeepMathExercise, type DeepMathErrorKind, type DeepExerciseType, type MathSubskill, type DeepAttemptEvidence, type DeepMasteryResult,
} from '../engine/mathDeep';
import { computeEnglishFluency, checkSentenceBuild, sentenceBuildFeedback, checkIndependentSentence } from '../engine/englishFluency';

// Round-2 audit engine (real implementations; wrappers below delegate here)
import { evaluatePlacementWithRetry as auditEvaluatePlacementWithRetry } from '../engine/placement';
import {
  shouldSuggestBreak as auditShouldSuggestBreak,
  recommendNextActivityType as auditRecommendNextActivityType,
  firstWinPlan as auditFirstWinPlan,
  type FirstWinPlan,
} from '../engine/sessionPacing';
import {
  skillConfidence as auditSkillConfidence,
  domainSummary as auditDomainSummary,
  plainErrorExplanation as auditPlainErrorExplanation,
  weeklyPlan as auditWeeklyPlan,
  applyPlanEdit as auditApplyPlanEdit,
  type WeeklyPlanEntry,
} from '../engine/parentAudit';
import {
  GAME_SKILLS as AUDIT_GAME_SKILLS,
  buildTransferTest as auditBuildTransferTest,
  scoreTransferSet as auditScoreTransferSet,
  distractorBalanceCheck as auditDistractorBalanceCheck,
  antiFarmingCheck as auditAntiFarmingCheck,
  scheduleGameDelayedTest as auditScheduleGameDelayedTest,
  gameContributionLog as auditGameContributionLog,
  type GameId,
  type GameRound,
  type TransferItem as AuditTransferItem,
} from '../engine/gameTransfer';

export { levelForXp, XP, HINT_LEVELS, LESSON_STAGES, createLessonProgress, currentStage, recordStageResult, canAdvance, advanceLesson, lessonComplete, evaluatePlacement, splitSyllables, checkDictation, ACHIEVEMENTS_V2 };
export { computeFluency, makeFluencyRecord, summarizeFluency, fluencyMasteryGate, buildUnseenDecodeSet, scheduleDelayedReading, isDelayedDue };
export { MATH_COVERAGE, generateDeepMathExercise, verifyDeepMathExercise, classifyDeepMathError, prerequisiteForError, deepMasteryEvidence };
export { computeEnglishFluency, checkSentenceBuild, sentenceBuildFeedback, checkIndependentSentence };
export type { SkillEvidence, MasteryStateName, LessonProgress, LessonStage, PlacementResult, DictationError, Diagnosis, LearnerStats, AchievementV2 };
export type { FluencyObservationInput, FluencyResult, FluencyRecord, FluencyErrors, ReadingLanguage, ReadingMode, FluencySummary, UnseenDecodeItem, DelayedReadingRecord };
export type { DeepMathExercise, DeepMathErrorKind, DeepExerciseType, MathSubskill, DeepAttemptEvidence, DeepMasteryResult };
export type MathExerciseGen = MathGenExercise;
export type { Profile, RewardsState } from '../storage/progress';
export type Settings = storage.AppSettings;

// ---------- Round-2 storage (fluency + delayed tests) ----------
export const saveFluencyRecord = round2.saveFluencyRecord;
export const getFluencyRecords = round2.getFluencyRecords;
export const getFluencyHistory = round2.getFluencyHistory;
export const getListeningRecords = round2.getListeningRecords;
export const scheduleDelayedTests = round2.scheduleDelayedTests;
export const getDelayedTests = round2.getDelayedTests;
export const getDueDelayedTests = round2.getDueDelayedTests;
export const completeDelayedTest = round2.completeDelayedTest;

// ---------- Parent preview mode ----------
// When the parent previews the child experience, attempts and rewards must
// not be recorded. The flag lives in AsyncStorage ('parentPreview'); every
// recording entry point below checks it.
const PREVIEW_KEY = 'parentPreview';
let previewCache: boolean | null = null;
export async function isParentPreview(): Promise<boolean> {
  if (previewCache !== null) return previewCache;
  try { previewCache = (await AsyncStorage.getItem(PREVIEW_KEY)) === '1'; } catch { previewCache = false; }
  return previewCache;
}
export async function setParentPreview(on: boolean): Promise<void> {
  previewCache = on;
  await AsyncStorage.setItem(PREVIEW_KEY, on ? '1' : '0');
}

export const getProfile = storage.getProfile;
export const saveProfile = storage.saveProfile;
export const getRewards = storage.getRewards;
export const spendCoins = storage.spendCoins;
export const hasParentPin = storage.hasParentPin;
export const setParentPin = storage.setParentPin;
export const checkParentPinGuarded = storage.checkParentPinGuarded;
export const exportBackup = storage.exportBackup;
export const importBackup = storage.importBackup;
export const migrateStorage = storage.migrateStorage;
export const getTotalMinutes = storage.getTotalMinutes;
export const addSessionSeconds = storage.addSessionSeconds;
export const saveAssessment = storage.saveAssessment;
export const getPlacement = storage.getPlacement;
export const savePlacementResult = storage.savePlacementResult;
export const getPlacementResult = storage.getPlacementResult;
export const resetAllProgress = storage.resetAllProgress;
export const wipeForPinReset = storage.wipeForPinReset;
export const getAllMastery = storage.getAllMastery;
export const getDueReviews = storage.getDueReviews;
export const getWeakSkills = storage.getWeakSkills;
export const getMasteredSkills = storage.getMasteredSkills;
export const getSettings = storage.getSettings;
export const saveSettings = storage.saveSettings;

export async function addXp(amount: number): Promise<storage.RewardsState> {
  if (await isParentPreview()) return storage.getRewards();
  return storage.addXp(amount);
}
export async function recordAttempt(skillId: string, correct: boolean, opts?: storage.RecordAttemptOptions): Promise<SkillEvidence> {
  if (await isParentPreview()) {
    const all = await storage.getAllMastery();
    return all[skillId] ?? emptyEvidence();
  }
  return storage.recordAttempt(skillId, correct, opts);
}
export async function recordIndependentTest(skillId: string, score: number, total: number, now?: Date): Promise<SkillEvidence> {
  if (await isParentPreview()) {
    const all = await storage.getAllMastery();
    return all[skillId] ?? emptyEvidence();
  }
  return storage.recordIndependentTest(skillId, score, total, now);
}

// ---------- Rewards with participation/mastery split ----------
// computeReward keeps its contracted total xp/coins/stars and additionally
// reports how much XP came from participation (showing up and trying) vs
// mastery (independence, retention, improvement). grantReward persists the
// split into a small ledger so the rewards screen can display both parts.
export interface SplitReward extends Reward { participationXp: number; masteryXp: number }
let lastSplit: { participationXp: number; masteryXp: number } | null = null;
export function computeReward(input: RewardInput): SplitReward {
  // Audit rewards engine: participation floor + mastery scaling are computed
  // inside computeReward itself (participationXp/masteryXp on the result).
  const r = realComputeReward(input);
  lastSplit = { participationXp: r.participationXp, masteryXp: r.masteryXp };
  return r;
}
const SPLIT_KEY = 'r2.rewardSplit';
export interface RewardSplitTotals { participationXp: number; masteryXp: number }
export async function getRewardSplitTotals(): Promise<RewardSplitTotals> {
  try {
    const raw = await AsyncStorage.getItem(SPLIT_KEY);
    return raw ? (JSON.parse(raw) as RewardSplitTotals) : { participationXp: 0, masteryXp: 0 };
  } catch { return { participationXp: 0, masteryXp: 0 }; }
}
export async function grantReward(r: { xp: number; coins: number; stars: number }): Promise<void> {
  if (await isParentPreview()) return;
  await storage.applyReward(r);
  const split = lastSplit ?? { participationXp: Math.min(r.xp, Math.max(0, Math.round(r.xp * 0.3))), masteryXp: 0 };
  lastSplit = null;
  const totals = await getRewardSplitTotals();
  totals.participationXp += split.participationXp;
  totals.masteryXp += split.masteryXp > 0 ? split.masteryXp : Math.max(0, r.xp - split.participationXp);
  await AsyncStorage.setItem(SPLIT_KEY, JSON.stringify(totals));
}
export function getMasteryState(ev: SkillEvidence | undefined, nowMs: number = Date.now()): MasteryStateName {
  return realGetMasteryState(ev ?? emptyEvidence(), new Date(nowMs));
}
export { emptyEvidence };

// ---------- التلميحات ----------
export interface HintContext { prompt?: string; answer?: string; skillId?: string; exampleAr?: string }
export function getHint(level: number, ctx: HintContext): { level: number; text: string; revealAnswer: boolean } {
  return realGetHint(level, {
    skillId: ctx.skillId ?? '',
    prompt: ctx.prompt,
    correctAnswer: ctx.answer,
    similarExample: ctx.exampleAr,
  });
}
export function getRevealHint(ctx: HintContext): { level: number; text: string; revealAnswer: boolean } {
  return getHint(HINT_LEVELS + 1, ctx);
}

// ---------- تدفق الدرس ----------
export const STAGE_LABELS_AR: Record<LessonStage, string> = {
  concept: 'الفكرة', example: 'مثال محلول', guided: 'تدريب بمساعدة', semi: 'تدريب شبه مستقل', independent: 'تدريب مستقل', test: 'اختبار قصير', review: 'مراجعة لاحقة',
};
export function testPassed(lp: LessonProgress): boolean {
  const t = lp.stageResults.test ?? { attempts: 0, correct: 0 };
  return t.attempts >= 4 && t.correct / t.attempts >= 0.8;
}
export function resetStage(lp: LessonProgress, stage: LessonStage): LessonProgress {
  const stageResults = { ...lp.stageResults };
  delete stageResults[stage];
  return { ...lp, stageResults };
}

// ---------- تحديد المستوى ----------
export interface PlacementAnswer { skillId: string; correct: boolean }

/**
 * AUDIT WRAPPER (repoint to audit placement.evaluatePlacementWithRetry at
 * merge). A skill whose result sits one correct answer below the pass line,
 * or whose only miss came last after correct answers, is flagged
 * retry-recommended: the child may simply have been distracted, and one
 * miss must never label the child as failing.
 */
export interface PlacementWithRetryResult extends PlacementResult {
  retryRecommended: string[];
  outcome: 'placed' | 'retry-recommended';
}
export function evaluatePlacementWithRetry(
  domain: 'arabic' | 'math' | 'english',
  answers: PlacementAnswer[],
  skillOrder: string[],
): PlacementWithRetryResult {
  // Delegate to the audit placement engine (distraction signals + no
  // single-fail verdicts), then merge the near-pass heuristic so a skill
  // one correct answer below the pass line also offers a retry.
  const audit = auditEvaluatePlacementWithRetry(domain, answers, skillOrder);
  const retry = new Set<string>(audit.retrySkillIds);
  for (const p of audit.perSkill) {
    if (p.passed || p.total < 3) continue;
    if ((p.score + 1) / p.total >= 0.75) retry.add(p.skillId);
  }
  const retryRecommended = [...retry];
  return {
    domain: audit.domain,
    masteredSkillIds: audit.masteredSkillIds,
    startSkillId: audit.startSkillId,
    perSkill: audit.perSkill,
    retryRecommended,
    outcome: retryRecommended.length ? 'retry-recommended' : 'placed',
  };
}

// ---------- الرياضيات ----------
export function generateMathExercise(skill: string, difficulty: number, seed: number): MathGenExercise {
  const d = (Math.max(1, Math.min(3, Math.round(difficulty))) || 1) as 1 | 2 | 3;
  return realGenerate(skill, d, seed);
}
export function classifyMathError(ex: MathGenExercise, chosen: number): string {
  return realClassify(ex, chosen);
}
export const MATH_ERROR_LABELS_AR: Record<string, string> = {
  'number-sense': 'فهم العدد والكمية', counting: 'خطأ في العدّ', 'place-value': 'خطأ في القيمة المكانية',
  'carry-borrow': 'خطأ في الحمل أو الاستلاف', carry: 'خطأ في الحمل', borrow: 'خطأ في الاستلاف',
  tables: 'خطأ في جدول الضرب', 'operation-confusion': 'خلط بين العمليات', 'op-confusion': 'خلط بين العمليات',
  'word-problem': 'فهم المسألة اللفظية', calculation: 'خطأ حسابي', unknown: 'خطأ حسابي',
  arithmetic: 'خطأ حسابي بسيط', comprehension: 'فهم المطلوب من السؤال', 'operation-choice': 'اختيار العملية المناسبة',
  representation: 'قراءة الصورة أو التمثيل',
  'similar-shape': 'خلط بين حروف متشابهة الشكل', 'similar-sound': 'خلط بين حروف متشابهة الصوت',
  'similar-letters': 'خلط بين الحروف المتشابهة', blending: 'دمج الأصوات', blend: 'دمج الأصوات',
  sound: 'تمييز الصوت', 'letter-sound': 'صوت الحرف',
  omission: 'حذف حرف', addition: 'إضافة حرف', substitution: 'استبدال حرف', order: 'ترتيب الحروف',
  'letter-order': 'ترتيب الحروف', 'missing-letter': 'حذف حرف', 'extra-letter': 'إضافة حرف', 'letter-substitution': 'استبدال حرف',
};
export const DEEP_ERROR_LABELS_AR: Record<DeepMathErrorKind, string> = {
  arithmetic: 'خطأ حسابي بسيط', comprehension: 'فهم المطلوب', 'operation-choice': 'اختيار العملية',
  'place-value': 'القيمة المكانية', representation: 'قراءة التمثيل', unknown: 'خطأ حسابي',
};
/** Real skill id that deep-math attempts are recorded against. */
export const DEEP_SUBSKILL_TO_SKILL: Record<string, string> = {
  'numbers-count': 'math-counting', 'numbers-compare': 'math-compare-order',
  'place-value-tens': 'math-place-value', 'place-value-hundreds': 'math-place-value',
  'addition-basic': 'math-add-concrete', 'addition-carry': 'math-add-carry',
  'subtraction-basic': 'math-sub-borrow', 'subtraction-borrow': 'math-sub-borrow',
  'multiplication-meaning': 'math-multiplication', 'multiplication-tables': 'math-multiplication',
  'division-sharing': 'math-division', 'division-remainder': 'math-division',
  'fractions-halves': 'math-fractions', 'fractions-compare': 'math-fractions',
  'measurement-length': 'math-measurement', 'measurement-mass-capacity': 'math-measurement',
  'time-clock': 'math-measurement', 'geometry-shapes': 'math-geometry',
  'money-coins': 'math-money', 'word-problems-deep': 'math-word-problems',
};
export const DEEP_DOMAIN_LABELS_AR: Record<string, string> = {
  numbers: 'الأعداد', 'place-value': 'القيمة المكانية', addition: 'الجمع', subtraction: 'الطرح',
  multiplication: 'الضرب', division: 'القسمة', fractions: 'الكسور', measurement: 'القياس',
  time: 'الوقت', geometry: 'الهندسة', money: 'النقود', 'word-problems': 'مسائل متعددة الخطوات',
};

// ---------- التشخيص ----------
export function diagnoseSkill(skillId: string, ev: SkillEvidence | undefined): Diagnosis[] {
  return realDiagnose(skillId, ev ?? emptyEvidence());
}

// ---------- Activity alternation (anti-boredom) ----------
export type ActivityType = 'lesson' | 'game' | 'story' | 'review' | 'fluency';
const ACTIVITY_KEY = 'r2.activityHistory';
export async function recordActivityType(type: ActivityType): Promise<void> {
  if (await isParentPreview()) return;
  try {
    const raw = await AsyncStorage.getItem(ACTIVITY_KEY);
    const list = raw ? (JSON.parse(raw) as { type: ActivityType; at: string }[]) : [];
    list.push({ type, at: new Date().toISOString() });
    await AsyncStorage.setItem(ACTIVITY_KEY, JSON.stringify(list.slice(-12)));
  } catch { /* activity history is best-effort */ }
}
export async function getActivityHistory(): Promise<ActivityType[]> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVITY_KEY);
    return raw ? (JSON.parse(raw) as { type: ActivityType }[]).map((x) => x.type) : [];
  } catch { return []; }
}
/** Next activity type that differs from the recent ones (never same twice in a row when alternatives exist). */
export function nextActivityType(history: ActivityType[]): ActivityType {
  // Delegate to sessionPacing.recommendNextActivityType (audit ActivityType
  // has no 'fluency'; fluency counts as a story-type reading activity).
  const mapped = history.map((t, i) => ({
    type: (t === 'fluency' ? 'story' : t) as 'lesson' | 'game' | 'story' | 'review',
    atISO: new Date(Date.now() - (history.length - i) * 60000).toISOString(),
  }));
  return auditRecommendNextActivityType(mapped, ['lesson', 'game', 'story', 'review']);
}
/** First-60-seconds plan (sessionPacing.firstWinPlan): <=2 taps to first win. */
export function firstWinPlan(profile: string | { profileId?: string; startSkillId?: string } = 'no-letters'): FirstWinPlan {
  return auditFirstWinPlan(profile);
}
export type { FirstWinPlan };

// ===========================================================================
// AUDIT WRAPPERS — local implementations with contracted signatures.
// Repoint to src/engine/gameTransfer.ts, parentAudit.ts, sessionPacing.ts
// and audit storage additions at merge. Screens must not change.
// ===========================================================================

// ---------- Session pacing (sessionPacing) ----------
export interface SessionSettings {
  /** minutes of continuous learning before a break is suggested; 0 = off */
  breakAfterMinutes: number;
  /** null = automatic (from mastered count / placement), true/false = parent override */
  beginnerMode: boolean | null;
  /** default for the diacritics toggle in fluency reading */
  diacriticsDefault: boolean;
}
export const DEFAULT_SESSION_SETTINGS: SessionSettings = { breakAfterMinutes: 12, beginnerMode: null, diacriticsDefault: true };
const SESSION_SETTINGS_KEY = 'r2.sessionSettings';
export async function getSessionSettings(): Promise<SessionSettings> {
  // Break minutes/enabled live in audit storage; UI-only extras
  // (beginnerMode, diacriticsDefault) live under the r2 key.
  const auditSettings = await storage.getSessionSettings();
  let extras: Partial<SessionSettings> = {};
  try {
    const raw = await AsyncStorage.getItem(SESSION_SETTINGS_KEY);
    if (raw) extras = JSON.parse(raw) as Partial<SessionSettings>;
  } catch { /* extras are optional */ }
  return {
    breakAfterMinutes: auditSettings.breakEnabled ? auditSettings.breakAfterMinutes : 0,
    beginnerMode: extras.beginnerMode ?? null,
    diacriticsDefault: extras.diacriticsDefault ?? true,
  };
}
export async function saveSessionSettings(patch: Partial<SessionSettings>): Promise<SessionSettings> {
  const current = await getSessionSettings();
  const next = { ...current, ...patch };
  await storage.saveSessionSettings({
    breakAfterMinutes: next.breakAfterMinutes > 0 ? next.breakAfterMinutes : current.breakAfterMinutes || 12,
    breakEnabled: next.breakAfterMinutes > 0,
  });
  await AsyncStorage.setItem(SESSION_SETTINGS_KEY, JSON.stringify({ beginnerMode: next.beginnerMode, diacriticsDefault: next.diacriticsDefault }));
  return next;
}
/** Delegates to sessionPacing.shouldSuggestBreak (0 minutes = breaks off). */
export function shouldSuggestBreak(sessionStartMs: number, nowMs: number, settings: SessionSettings, lastBreakMs?: number): boolean {
  const since = Math.max(sessionStartMs, lastBreakMs ?? 0);
  return auditShouldSuggestBreak(since, nowMs, {
    breakAfterMinutes: settings.breakAfterMinutes > 0 ? settings.breakAfterMinutes : 12,
    breakEnabled: settings.breakAfterMinutes > 0,
  });
}

// ---------- Attempt log (audit storage addition) ----------
export interface AttemptLogEntry { day: string; skillId: string; attempts: number; correct: number }
/**
 * AUDIT WRAPPER (storage.getAttemptLog). Derived from per-skill daily
 * history until the audit workstream's raw attempt log lands.
 */
export async function getAttemptLog(): Promise<AttemptLogEntry[]> {
  // Aggregate the audit raw attempt log (storage.getAttemptLog, capped 500)
  // into per-day/per-skill counts for the parent charts.
  const raw = await storage.getAttemptLog();
  const byKey = new Map<string, AttemptLogEntry>();
  for (const e of raw) {
    const day = (e.at ?? '').slice(0, 10);
    if (!day || !e.skillId) continue;
    const key = `${day}|${e.skillId}`;
    const cur = byKey.get(key) ?? { day, skillId: e.skillId, attempts: 0, correct: 0 };
    cur.attempts += 1;
    if (e.correct) cur.correct += 1;
    byKey.set(key, cur);
  }
  if (byKey.size > 0) return [...byKey.values()].sort((a, b) => a.day.localeCompare(b.day));
  // Fallback for pre-round-2 data: derive from per-skill daily history.
  const all = await storage.getAllMastery();
  const out: AttemptLogEntry[] = [];
  for (const [skillId, ev] of Object.entries(all)) {
    for (const h of ev.history) out.push({ day: h.day, skillId, attempts: h.attempts, correct: h.correct });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
export function attemptLogByDay(log: AttemptLogEntry[], days = 14): { day: string; attempts: number; correct: number }[] {
  const byDay = new Map<string, { attempts: number; correct: number }>();
  for (const e of log) {
    const cur = byDay.get(e.day) ?? { attempts: 0, correct: 0 };
    cur.attempts += e.attempts; cur.correct += e.correct;
    byDay.set(e.day, cur);
  }
  const out: { day: string; attempts: number; correct: number }[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000).toISOString().slice(0, 10);
    const v = byDay.get(d) ?? { attempts: 0, correct: 0 };
    out.push({ day: d, attempts: v.attempts, correct: v.correct });
  }
  return out;
}
/** This week vs the child's own last week (never compared to other children). */
export function weeklySelfImprovement(log: AttemptLogEntry[]): { thisWeek: { attempts: number; accuracy: number }; lastWeek: { attempts: number; accuracy: number }; improved: boolean } {
  const now = Date.now();
  const sum = (fromDaysAgo: number, toDaysAgo: number) => {
    let attempts = 0; let correct = 0;
    for (const e of log) {
      const t = new Date(`${e.day}T12:00:00`).getTime();
      const ageDays = (now - t) / 86400000;
      if (ageDays >= toDaysAgo && ageDays < fromDaysAgo) { attempts += e.attempts; correct += e.correct; }
    }
    return { attempts, accuracy: attempts ? correct / attempts : 0 };
  };
  const thisWeek = sum(7, 0);
  const lastWeek = sum(14, 7);
  return { thisWeek, lastWeek, improved: thisWeek.attempts > 0 && (lastWeek.attempts === 0 || thisWeek.accuracy >= lastWeek.accuracy) };
}

// ---------- Achievements (audit storage addition) ----------
export async function getGrantedAchievements(): Promise<string[]> {
  return storage.getGrantedAchievements();
}
/** Delegates to audit storage.grantAchievement (idempotent). True when newly granted. */
export async function grantAchievement(id: string): Promise<boolean> {
  if (await isParentPreview()) return false;
  const res = await storage.grantAchievement(id);
  return res.granted;
}

// ---------- Parent audit (parentAudit) ----------
export interface SkillAuditEntry { skillId: string; domain: 'arabic' | 'math' | 'english' | 'science' | 'ict'; evidence: SkillEvidence }
export interface DomainSummary {
  domain: 'arabic' | 'math' | 'english';
  mastered: number; learning: number; needsReview: number; insufficient: number; total: number;
}
/** AUDIT WRAPPER (parentAudit.domainSummary). */
export function domainSummary(entries: SkillAuditEntry[]): DomainSummary[] {
  // Delegate to parentAudit.domainSummary over the audit skill catalog.
  const mastery: Record<string, SkillEvidence> = {};
  for (const e of entries) mastery[e.skillId] = e.evidence;
  const audit = auditDomainSummary(mastery);
  return (['arabic', 'math', 'english'] as const).map((domain) => {
    const d = audit[domain];
    return {
      domain,
      mastered: d.counts.mastered,
      learning: d.counts.learning,
      needsReview: d.counts.needsReview,
      insufficient: d.counts.insufficientData,
      total: d.counts.total,
    };
  });
}
export interface SkillConfidence { level: 'insufficient' | 'low' | 'medium' | 'high'; showPercent: boolean; labelAr: string; percent?: number | null; sampleSizeAr?: string; reasonAr?: string }
const CONFIDENCE_LABELS_AR: Record<string, string> = { insufficient: 'بيانات قليلة بعد', low: 'ثقة منخفضة', medium: 'ثقة متوسطة', high: 'ثقة عالية' };
/** Delegates to parentAudit.skillConfidence. Percentages hide until evidence is real. */
export function skillConfidence(ev: SkillEvidence | undefined): SkillConfidence {
  const audit = auditSkillConfidence(ev ?? emptyEvidence());
  return {
    level: audit.level,
    showPercent: audit.showPercent,
    labelAr: CONFIDENCE_LABELS_AR[audit.level] ?? audit.level,
    percent: audit.percent,
    sampleSizeAr: audit.sampleSizeAr,
    reasonAr: audit.reasonAr,
  };
}
const PLAIN_ERRORS_AR: Record<string, string> = {
  'place-value': 'يخلط بين قيمة الرقم في الآحاد والعشرات، كأن يقرأ 34 على أنها 43.',
  'carry-borrow': 'ينسى الحمل عند الجمع أو الاستلاف عند الطرح.',
  carry: 'ينسى حمل العشرة الزائدة عند الجمع.',
  borrow: 'ينسى الاستلاف من الخانة الأكبر عند الطرح.',
  tables: 'يحتاج تثبيت جدول الضرب بالمجموعات المتساوية لا بالحفظ وحده.',
  'operation-choice': 'يختار عملية غير مناسبة للموقف، كأن يجمع بدل أن يطرح.',
  'operation-confusion': 'يخلط بين العمليات، كأن يجمع بدل أن يطرح.',
  comprehension: 'يجيب عن جزء من السؤال لا عن المطلوب كله، كأن يعطي ناتج الخطوة الأولى فقط.',
  representation: 'يقرأ الصورة أو الرسم قراءة غير دقيقة، كأن يعدّ الأشياء خطأ أو يخلط عقربي الساعة.',
  arithmetic: 'الفكرة صحيحة لكن الحساب نفسه انزلق قليلًا، كخطأ بعدّ واحد.',
  calculation: 'الفكرة صحيحة لكن الحساب نفسه انزلق قليلًا.',
  counting: 'يخطئ في العدّ، كأن يتجاوز شيئًا أو يعدّه مرتين.',
  'number-sense': 'يحتاج ربط العدد بالكمية الحقيقية بالأشياء المحسوسة.',
  'word-problem': 'يصعب عليه فهم ما تطلبه المسألة اللفظية قبل الحساب.',
  'similar-shape': 'يخلط بين حروف متشابهة الشكل تختلف بالنقاط، مثل ب وت وث.',
  'similar-sound': 'يخلط بين حروف متشابهة الصوت، مثل س وص أو ت وط.',
  blending: 'يعرف الأصوات منفردة لكن دمجها في كلمة ما زال صعبًا.',
  omission: 'يحذف حرفًا من الكلمة عند الكتابة أو القراءة.',
  addition: 'يضيف حرفًا زائدًا إلى الكلمة.',
  substitution: 'يستبدل حرفًا بحرف آخر قريب منه.',
  order: 'يرتّب الحروف أو المقاطع بترتيب غير صحيح.',
  unknown: 'خطأ عام يحتاج ملاحظة أقرب أثناء التدريب.',
};
/** AUDIT WRAPPER (parentAudit.plainErrorExplanation). */
export function plainErrorExplanation(errorType: string): string {
  // Audit catalog first (30 error types), local map as fallback for UI-only keys.
  const auditText = auditPlainErrorExplanation(errorType);
  if (auditText && !auditText.includes('غير مصنف')) return auditText;
  return PLAIN_ERRORS_AR[errorType] ?? auditText ?? 'خطأ متكرر يحتاج ملاحظة أقرب أثناء التدريب.';
}
export interface WeeklyPlanDay { dayAr: string; skillId: string; minutes: number; reasonAr: string }
const PLAN_DAYS_AR = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
/** AUDIT WRAPPER (parentAudit.weeklyPlan). Weak and due skills first, short sessions. */
export function weeklyPlan(weakSkillIds: string[], dueSkillIds: string[], fallbackSkillIds: string[] = []): WeeklyPlanDay[] {
  // Delegate to parentAudit.weeklyPlan by synthesizing evidence that encodes
  // the caller's due/weak/fallback priorities, then map back to UI days.
  const mastery: Record<string, SkillEvidence> = {};
  const today = new Date().toISOString().slice(0, 10);
  const mk = (patch: Partial<SkillEvidence>): SkillEvidence => ({ ...emptyEvidence(), ...patch });
  for (const id of dueSkillIds) {
    mastery[id] = mk({ attempts: 12, correct: 10, independentAttempts: 8, independentCorrect: 7, sessions: 3, history: [{ day: today, attempts: 4, correct: 3 }], retention: { stage: 1, nextDueAt: new Date().toISOString(), lastPassedAt: null } });
  }
  for (const id of weakSkillIds) {
    if (mastery[id]) continue;
    mastery[id] = mk({ attempts: 10, correct: 4, independentAttempts: 6, independentCorrect: 2, sessions: 2, history: [{ day: today, attempts: 5, correct: 2 }] });
  }
  for (const id of fallbackSkillIds) {
    if (mastery[id]) continue;
    mastery[id] = mk({ attempts: 6, correct: 4, independentAttempts: 4, independentCorrect: 3, sessions: 1, history: [{ day: today, attempts: 3, correct: 2 }] });
  }
  if (Object.keys(mastery).length === 0) {
    return PLAN_DAYS_AR.map((dayAr) => ({ dayAr, skillId: '', minutes: 10, reasonAr: 'جلسة قصيرة حرة' }));
  }
  const audit = auditWeeklyPlan(mastery);
  return audit.map((entry, i) => ({
    dayAr: PLAN_DAYS_AR[i % PLAN_DAYS_AR.length],
    skillId: entry.skillId,
    minutes: entry.minutes,
    reasonAr: entry.reasonAr,
  }));
}
/** Delegates to parentAudit.applyPlanEdit (minutes clamped, immutable). */
export function applyPlanEdit(plan: WeeklyPlanDay[], dayIndex: number, skillId: string): WeeklyPlanDay[] {
  const entries: WeeklyPlanEntry[] = plan.map((d, i) => ({
    day: new Date(Date.now() + i * 86400000).toISOString().slice(0, 10),
    dayIndex: i,
    skillId: d.skillId,
    activityAr: '',
    minutes: d.minutes,
    reasonAr: d.reasonAr,
  }));
  const edited = auditApplyPlanEdit(entries, dayIndex, { skillId, reasonAr: 'اختيار ولي الأمر' });
  return edited.map((e, i) => ({ dayAr: plan[i].dayAr, skillId: e.skillId, minutes: e.minutes, reasonAr: e.reasonAr }));
}
const WEEKLY_PLAN_KEY = 'r2.weeklyPlan';
export async function getWeeklyPlan(): Promise<WeeklyPlanDay[] | null> {
  try {
    const raw = await AsyncStorage.getItem(WEEKLY_PLAN_KEY);
    return raw ? (JSON.parse(raw) as WeeklyPlanDay[]) : null;
  } catch { return null; }
}
export async function saveWeeklyPlan(plan: WeeklyPlanDay[]): Promise<void> {
  await AsyncStorage.setItem(WEEKLY_PLAN_KEY, JSON.stringify(plan));
}

// ---------- Game transfer (gameTransfer) ----------
/** AUDIT WRAPPER (gameTransfer.GAME_SKILLS): real skills each game trains. */
export const GAME_SKILLS: Record<string, string[]> = Object.fromEntries(
  Object.values(AUDIT_GAME_SKILLS).map((b) => [b.gameId, b.skillIds]),
);
export interface TransferItem { skillId: string; promptAr: string; options: string[]; answer: string; audioText?: string; audioEnglish?: boolean; visual?: string }
export type TransferSet = 'pre' | 'post' | 'delayed';
/**
 * AUDIT WRAPPER (gameTransfer.buildTransferTest). Three independent items
 * from the game's skills; pre/post/delayed use disjoint seed ranges so the
 * post-test never repeats the pre-test items. The question builder is
 * injected by GameShell (questionBank) to avoid an import cycle; the
 * coordinator's audit version owns item generation.
 */
export function buildTransferTest(
  gameId: string,
  seed: number,
  _buildQuestion: (skillId: string, seed: number, difficulty: number) => TransferItem,
  set: TransferSet = 'pre',
): TransferItem[] {
  // Delegate to gameTransfer.buildTransferTest: self-contained seeded item
  // builders (independent of the game's own bank), disjoint pre/post/delayed
  // itemKeys, balanced answer positions. The injected builder is no longer
  // needed but the signature is kept for GameShell compatibility.
  const gid = (gameId in AUDIT_GAME_SKILLS ? gameId : 'letter-hunter') as GameId;
  const test = auditBuildTransferTest(gid, seed, { count: 4 });
  return test[set].map((it) => ({ skillId: it.skillId, promptAr: it.promptAr, options: it.options, answer: it.answer }));
}
/** AUDIT WRAPPER (gameTransfer.scoreTransfer). */
export function scoreTransfer(items: TransferItem[], answers: (string | null)[]): { correct: number; total: number; independentCorrect: number } {
  // Delegate to gameTransfer.scoreTransferSet (independent-correct metrics).
  const auditItems = items.map((it, i) => ({
    id: `ui-${i}`, gameId: 'letter-hunter' as GameId, skillId: it.skillId, family: 'letter-sound' as const,
    phase: 'pre' as const, promptAr: it.promptAr, options: it.options, answer: it.answer,
    correctIndex: Math.max(0, it.options.indexOf(it.answer)), itemKey: `${it.skillId}|${it.promptAr}`,
  })) satisfies AuditTransferItem[];
  const scored = auditScoreTransferSet(auditItems, answers);
  return { correct: scored.independentCorrect + scored.hintedCorrect, total: scored.total, independentCorrect: scored.independentCorrect };
}
/** AUDIT WRAPPER (gameTransfer.distractorBalanceCheck): no option should be trivially longer/unique. */
export function distractorBalanceCheck(items: TransferItem[]): { ok: boolean; issues: string[] } {
  // Delegate to gameTransfer.distractorBalanceCheck (positions + repeats).
  const auditItems = items.map((it, i) => ({
    id: `ui-${i}`, gameId: 'letter-hunter' as GameId, skillId: it.skillId, family: 'letter-sound' as const,
    phase: 'pre' as const, promptAr: it.promptAr, options: it.options, answer: it.answer,
    correctIndex: Math.max(0, it.options.indexOf(it.answer)), itemKey: `${it.skillId}|${it.promptAr}|${i}`,
  })) satisfies AuditTransferItem[];
  const res = auditDistractorBalanceCheck(auditItems);
  return { ok: res.ok, issues: res.issues };
}
/** AUDIT WRAPPER (gameTransfer.antiFarmingCheck): flags grinding one skill far beyond useful practice. */
export function antiFarmingCheck(recentAttempts: { skillId: string; atMs: number }[], nowMs: number = Date.now()): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  const hourAgo = nowMs - 3600000;
  const bySkill = new Map<string, number>();
  for (const a of recentAttempts) if (a.atMs >= hourAgo) bySkill.set(a.skillId, (bySkill.get(a.skillId) ?? 0) + 1);
  for (const [skillId, n] of bySkill) if (n > 40) issues.push(`excessive repetition on ${skillId} (${n}/hour)`);
  // Audit check: a random clicker must earn no mastery XP on these attempts.
  const rounds: GameRound[] = [...bySkill.entries()].map(([, n]) => ({ gameId: 'daily', independentCorrect: 0, attempts: n }));
  if (rounds.length > 0) {
    const audit = auditAntiFarmingCheck(rounds);
    if (audit.randomClickMasteryXp > 0) issues.push('random-click mastery XP leak');
  }
  return { ok: issues.length === 0, issues };
}
export interface GameDelayedTest { gameId: string; skillId: string; dueAt: string; completedAt?: string; passed?: boolean }
const GAME_DELAYED_KEY = 'r2.gameDelayedTests';
async function readGameDelayed(): Promise<GameDelayedTest[]> {
  try {
    const raw = await AsyncStorage.getItem(GAME_DELAYED_KEY);
    return raw ? (JSON.parse(raw) as GameDelayedTest[]) : [];
  } catch { return []; }
}
/** AUDIT WRAPPER (gameTransfer.scheduleGameDelayedTest): +7d retention check. */
export async function scheduleGameDelayedTest(gameId: string, skillId: string, atISO: string = new Date().toISOString()): Promise<GameDelayedTest> {
  const gid = (gameId in AUDIT_GAME_SKILLS ? gameId : 'letter-hunter') as GameId;
  const scheduled = auditScheduleGameDelayedTest(gid, atISO);
  const rec: GameDelayedTest = { gameId, skillId: skillId || scheduled.skillId, dueAt: scheduled.dueAt };
  const all = (await readGameDelayed()).filter((r) => !(r.gameId === gameId && !r.completedAt));
  await AsyncStorage.setItem(GAME_DELAYED_KEY, JSON.stringify([...all, rec]));
  return rec;
}
export async function getDueGameDelayedTests(gameId?: string): Promise<GameDelayedTest[]> {
  const now = Date.now();
  return (await readGameDelayed()).filter((r) => !r.completedAt && new Date(r.dueAt).getTime() <= now && (!gameId || r.gameId === gameId));
}
export async function completeGameDelayedTest(gameId: string, passed: boolean): Promise<void> {
  const all = await readGameDelayed();
  const idx = all.findIndex((r) => r.gameId === gameId && !r.completedAt);
  if (idx >= 0) {
    all[idx] = { ...all[idx], completedAt: new Date().toISOString(), passed };
    await AsyncStorage.setItem(GAME_DELAYED_KEY, JSON.stringify(all));
  }
}
export interface TransferRecord { gameId: string; skillId: string; preCorrect: number; postCorrect: number; total: number; gain: number; at: string }
const TRANSFER_KEY = 'r2.gameTransferRecords';
export async function getTransferRecords(): Promise<TransferRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(TRANSFER_KEY);
    return raw ? (JSON.parse(raw) as TransferRecord[]) : [];
  } catch { return []; }
}
export async function saveTransferRecord(rec: TransferRecord): Promise<void> {
  if (await isParentPreview()) return;
  const all = await getTransferRecords();
  await AsyncStorage.setItem(TRANSFER_KEY, JSON.stringify([...all, rec].slice(-200)));
}
/** AUDIT WRAPPER (gameTransfer.gameContributionLog): per-game independent gain summary. */
export async function gameContributionLog(): Promise<{ gameId: string; sessions: number; totalGain: number; lastGain: number; lastAt: string }[]> {
  // Delegate aggregation to gameTransfer.gameContributionLog.
  const records = await getTransferRecords();
  const rounds: GameRound[] = records.map((r) => ({
    gameId: (r.gameId in AUDIT_GAME_SKILLS ? r.gameId : 'daily') as GameId,
    independentCorrect: r.postCorrect,
    attempts: r.total,
    preAccuracy: r.total > 0 ? r.preCorrect / r.total : null,
    postAccuracy: r.total > 0 ? r.postCorrect / r.total : null,
    at: r.at,
  }));
  const contributions = auditGameContributionLog(rounds);
  return contributions.map((c) => {
    const list = records.filter((r) => r.gameId === c.gameId);
    return {
      gameId: c.gameId,
      sessions: c.rounds,
      totalGain: list.reduce((sum, r) => sum + r.gain, 0),
      lastGain: list.length ? list[list.length - 1].gain : 0,
      lastAt: list.length ? list[list.length - 1].at : '',
    };
  });
}
