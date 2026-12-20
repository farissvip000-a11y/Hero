// Parent dashboard audit (round 2, prompt: "parent panel audit").
//
// Principles enforced here:
// - No final-looking percentage on thin data: skillConfidence hides the
//   percent until there are >=5 attempts and >=3 independent attempts,
//   and always reports the sample size next to any number.
// - Every error type the engine can produce has a plain Arabic
//   explanation a non-specialist parent can act on.
// - The weekly plan is plain editable data derived from weak/due
//   skills, with the reason for each entry stated in Arabic.
// - Progress by date comes from the per-skill history buckets and, when
//   available, the attempt log (storage: recordAttemptLog/getAttemptLog).
// - PIN guard logic lives here as pure functions so lockout timing and
//   legacy-hash upgrade are unit-testable without AsyncStorage; storage
//   uses these exact helpers.

import { getMasteryState, independentAccuracy, type SkillEvidence } from './mastery';
import { diagnoseSkill } from './diagnostics';
import { sha256Hex } from './sha256';
import { SKILL_ORDERS, SKILL_PREREQUISITES, nextLearningStep, type ScenarioDomain } from './scenarios';

export type AuditDomain = ScenarioDomain;

export interface AuditSkillInfo {
  id: string;
  domain: AuditDomain;
  titleAr: string;
  order: number;
  prerequisites: string[];
}

const TITLES_AR: Record<string, string> = {
  'ar-letter-names': 'أسماء الحروف', 'ar-letter-sounds': 'أصوات الحروف', 'ar-letter-forms': 'أشكال الحروف',
  'ar-similar-letters': 'الحروف المتشابهة', 'ar-sound-awareness': 'الوعي بالأصوات', 'ar-short-vowels': 'الحركات القصيرة',
  'ar-long-vowels': 'المدود', 'ar-sukoon': 'السكون', 'ar-shadda': 'الشدة', 'ar-tanween': 'التنوين',
  'ar-syllables': 'المقاطع', 'ar-blending': 'دمج المقاطع', 'ar-words-easy': 'كلمات سهلة',
  'ar-words-medium': 'كلمات متوسطة', 'ar-sentences': 'قراءة الجمل', 'ar-stories-l1': 'قصص المستوى الأول',
  'ar-stories-l2': 'قصص المستوى الثاني', 'ar-stories-l3': 'قصص المستوى الثالث', 'ar-dictation': 'الإملاء',
  'ar-writing': 'الكتابة',
  'math-counting': 'العدّ', 'math-quantity-match': 'مطابقة الكمية', 'math-compare-order': 'المقارنة والترتيب',
  'math-before-after': 'قبل وبعد', 'math-place-value': 'القيمة المكانية', 'math-add-concrete': 'الجمع المحسوس',
  'math-add-carry': 'الجمع بالحمل', 'math-sub-borrow': 'الطرح بالاستلاف', 'math-multiplication': 'الضرب',
  'math-division': 'القسمة', 'math-fractions': 'الكسور', 'math-geometry': 'الهندسة', 'math-measurement': 'القياس',
  'math-money': 'النقود', 'math-word-problems': 'المسائل اللفظية',
  'en-letter-names': 'أسماء الحروف الإنجليزية', 'en-letter-sounds': 'أصوات الحروف الإنجليزية',
  'en-short-vowels': 'الحركات القصيرة الإنجليزية', 'en-long-vowels': 'الحركات الطويلة الإنجليزية',
  'en-cvc': 'كلمات CVC', 'en-digraphs': 'الحروف المركبة', 'en-blends': 'دمج الأصوات الإنجليزية',
  'en-sight-words': 'الكلمات البصرية', 'en-vocab': 'المفردات', 'en-listening': 'الاستماع',
  'en-reading-sentences': 'قراءة الجمل الإنجليزية', 'en-reading-stories': 'قراءة القصص الإنجليزية',
  'en-writing': 'الكتابة الإنجليزية',
};

/** Skill catalog mirroring src/content/skills.json (48 skills), for engine-side reporting. */
export const AUDIT_SKILL_CATALOG: AuditSkillInfo[] = (Object.keys(SKILL_ORDERS) as AuditDomain[]).flatMap((domain) =>
  SKILL_ORDERS[domain].map((id, i) => ({
    id,
    domain,
    titleAr: TITLES_AR[id] ?? id,
    order: i + 1,
    prerequisites: [...(SKILL_PREREQUISITES[id] ?? [])],
  })),
);

export function auditSkillTitle(skillId: string): string {
  return TITLES_AR[skillId] ?? skillId;
}

// ---------------------------------------------------------------------------
// Confidence: never a final percent on thin data
// ---------------------------------------------------------------------------

export type ConfidenceLevel = 'insufficient' | 'low' | 'medium' | 'high';

export interface SkillConfidence {
  level: ConfidenceLevel;
  attempts: number;
  independentAttempts: number;
  /** False when attempts < 5 or independent attempts < 3 — show counts, not a percent. */
  showPercent: boolean;
  /** Independent accuracy percent (0–100), only when showPercent is true. */
  percent: number | null;
  /** Arabic sample-size label to display next to any number, e.g. "من 12 محاولة مستقلة". */
  sampleSizeAr: string;
  reasonAr: string;
}

export const CONFIDENCE_MIN_ATTEMPTS = 5;
export const CONFIDENCE_MIN_INDEPENDENT = 3;

export function skillConfidence(ev: SkillEvidence): SkillConfidence {
  const attempts = ev.attempts;
  const independentAttempts = ev.independentAttempts;
  const showPercent = attempts >= CONFIDENCE_MIN_ATTEMPTS && independentAttempts >= CONFIDENCE_MIN_INDEPENDENT;
  let level: ConfidenceLevel;
  let reasonAr: string;
  if (!showPercent) {
    level = 'insufficient';
    reasonAr = 'البيانات قليلة بعد؛ نعرض عدد المحاولات فقط دون نسبة نهائية حتى تتضح الصورة.';
  } else if (attempts < 8 || independentAttempts < 5) {
    level = 'low';
    reasonAr = 'بدأت الصورة تتضح، لكنها تحتاج محاولات مستقلة أكثر قبل الحكم النهائي.';
  } else if (attempts < 15 || independentAttempts < 10 || ev.sessions < 2) {
    level = 'medium';
    reasonAr = 'الأدلة جيدة، وتزداد الثقة مع محاولات في أيام مختلفة.';
  } else {
    level = 'high';
    reasonAr = 'أدلة كافية من محاولات مستقلة متعددة عبر أيام مختلفة.';
  }
  return {
    level,
    attempts,
    independentAttempts,
    showPercent,
    percent: showPercent ? Math.round(independentAccuracy(ev) * 100) : null,
    sampleSizeAr: `من ${independentAttempts} محاولة مستقلة (${attempts} محاولة إجمالًا)`,
    reasonAr,
  };
}

// ---------------------------------------------------------------------------
// Domain summary
// ---------------------------------------------------------------------------

export interface DomainSummary {
  domain: AuditDomain;
  mastered: string[];
  learning: string[];
  needsReview: string[];
  insufficientData: string[];
  notStarted: string[];
  counts: { mastered: number; learning: number; needsReview: number; insufficientData: number; notStarted: number; total: number };
  /** One-line Arabic summary for the parent home screen. */
  summaryAr: string;
}

/**
 * Buckets every catalog skill of each domain into mastered / learning /
 * needs-review / insufficient-data / not-started. Buckets are exclusive:
 * mastered first, then needs-review, then thin-data skills (attempted
 * but below the confidence floor), then learning.
 */
export function domainSummary(
  mastery: Record<string, SkillEvidence>,
  now: Date = new Date(),
  catalog: AuditSkillInfo[] = AUDIT_SKILL_CATALOG,
): Record<AuditDomain, DomainSummary> {
  const out = {} as Record<AuditDomain, DomainSummary>;
  for (const domain of ['arabic', 'math', 'english'] as AuditDomain[]) {
    const mastered: string[] = [];
    const learning: string[] = [];
    const needsReview: string[] = [];
    const insufficientData: string[] = [];
    const notStarted: string[] = [];
    const skills = catalog.filter((s) => s.domain === domain);
    for (const skill of skills) {
      const ev = mastery[skill.id];
      if (!ev || ev.attempts === 0) { notStarted.push(skill.id); continue; }
      const state = getMasteryState(ev, now);
      if (state === 'temp-mastered' || state === 'stable-mastered') mastered.push(skill.id);
      else if (state === 'needs-review') needsReview.push(skill.id);
      else if (!skillConfidence(ev).showPercent) insufficientData.push(skill.id);
      else learning.push(skill.id);
    }
    const counts = {
      mastered: mastered.length, learning: learning.length, needsReview: needsReview.length,
      insufficientData: insufficientData.length, notStarted: notStarted.length, total: skills.length,
    };
    const domainAr = domain === 'arabic' ? 'العربية' : domain === 'math' ? 'الرياضيات' : 'الإنجليزية';
    out[domain] = {
      domain, mastered, learning, needsReview, insufficientData, notStarted, counts,
      summaryAr: `${domainAr}: أتقن ${counts.mastered} من ${counts.total} مهارة، ويتعلم ${counts.learning + counts.insufficientData}، وتحتاج ${counts.needsReview} إلى مراجعة.`,
    };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Plain-language error explanations (every engine error type)
// ---------------------------------------------------------------------------

export const ERROR_EXPLANATIONS_AR: Record<string, string> = {
  // Math (mathGen classifyMathError)
  'number-sense': 'يحتاج تدريبًا على فهم العدد والكمية: أي عدد أكبر، وما معنى العدد نفسه.',
  'place-value': 'يخلط أحيانًا بين رقم الخانة وقيمته، مثل قراءة 42 كأنها 24. التدريب على العشرات والآحاد يساعد.',
  'carry-borrow': 'يفهم العملية، ويحتاج تدريبًا على خطوة الحمل عند الجمع أو الاستلاف عند الطرح بين الخانات.',
  tables: 'يحتاج ربط جدول الضرب بمعناه كمجموعات متساوية، لا حفظ الناتج وحده.',
  'operation-confusion': 'يخلط أحيانًا بين عمليتين، مثل الجمع بدل الطرح. التوقف لاختيار العملية قبل الحساب يفيده.',
  'word-problem': 'الصعوبة غالبًا في فهم المسألة اللفظية: ما المطلوب وما المعلومات المهمة، لا في الحساب نفسه.',
  counting: 'يخطئ أحيانًا بمقدار واحد في العدّ. العدّ البطيء مع لمس كل عنصر أو نقله جانبًا يساعد كثيرًا.',
  unknown: 'خطأ حسابي عام لا يظهر له نمط محدد بعد؛ التدريب القصير المتنوع سيوضح الصورة.',
  // Arabic (arabic.ts + diagnostics)
  sound: 'يتعرف على شكل الحرف، ويحتاج تدريبًا إضافيًا على صوته؛ فالصوت هو مفتاح القراءة.',
  'letter-sound': 'يتعرف على شكل الحرف، ويحتاج تدريبًا إضافيًا على صوته؛ فالصوت هو مفتاح القراءة.',
  blending: 'يعرف الأصوات منفردة، ويحتاج تدريبًا على دمجها لتكوين مقاطع وكلمات.',
  blend: 'يعرف الأصوات منفردة، ويحتاج تدريبًا على دمجها لتكوين مقاطع وكلمات.',
  'similar-shape': 'يخلط بين حروف متشابهة في الشكل، مثل ب وت وث. المقارنة المباشرة بين النقاط والشكل تساعده.',
  'similar-sound': 'يخلط بين حروف متقاربة في الصوت، مثل س وص. الاستماع والمقارنة الصوتية يساعدانه.',
  'similar-letters': 'يخلط أحيانًا بين حروف متشابهة شكلًا أو صوتًا، والتمييز بينها يتحسن بالمقارنة المباشرة.',
  omission: 'ينسى حرفًا عند الكتابة أو القراءة. النطق البطيء صوتًا صوتًا قبل الكتابة يساعده.',
  addition: 'يضيف حرفًا غير موجود في الكلمة. مراجعة الكلمة مقطعًا مقطعًا تساعده.',
  substitution: 'يستبدل حرفًا بآخر قريب منه. المقارنة بين الحرفين في الشكل والصوت تساعده.',
  order: 'يبدّل ترتيب حرفين متجاورين. قراءة الكلمة ببطء وتتبع الحروف بإصبعه يساعدانه.',
  other: 'خطأ قرائي عام لا يظهر له نمط محدد بعد؛ القراءة القصيرة المنتظمة تبني المهارة.',
  // English
  'en-letter-sound': 'يعرف اسم الحرف الإنجليزي، ويحتاج تدريبًا على صوته لقراءة الكلمات.',
  'en-blending': 'يعرف أصوات الحروف الإنجليزية منفردة، ويحتاج تدريبًا على دمجها لقراءة كلمات قصيرة.',
  'en-sight-word': 'يحتاج تدريبًا على التعرف السريع على كلمات بصرية شائعة مثل the وand.',
  'en-vocab': 'يحتاج توسيع مفرداته الإنجليزية مع أمثلة من الحياة اليومية.',
  'en-spelling': 'يحتاج تدريبًا على تهجئة الكلمات الإنجليزية صوتًا صوتًا.',
  'en-listening': 'يحتاج تدريبًا على فهم الكلمات والتعليمات الإنجليزية المسموعة.',
  'en-comprehension': 'يقرأ الكلمات، ويحتاج تدريبًا على فهم معنى الجملة أو النص القصير.',
};

/** Plain Arabic explanation of an error type; unknown types get a gentle generic text. */
export function plainErrorExplanation(errorType: string): string {
  return ERROR_EXPLANATIONS_AR[errorType] ?? 'ظهر خطأ يحتاج تدريبًا قصيرًا منتظمًا، وسنوضح نوعه أكثر مع مزيد من المحاولات.';
}

/** All error types with a plain explanation (for UI coverage checks). */
export function explainedErrorTypes(): string[] {
  return Object.keys(ERROR_EXPLANATIONS_AR);
}

// ---------------------------------------------------------------------------
// Weekly plan (editable plain data)
// ---------------------------------------------------------------------------

export interface WeeklyPlanEntry {
  /** YYYY-MM-DD */
  day: string;
  dayIndex: number;
  skillId: string;
  activityAr: string;
  minutes: number;
  reasonAr: string;
}

const DAY_MS_P = 24 * 60 * 60 * 1000;
const dayStr = (d: Date) => d.toISOString().slice(0, 10);

function planCandidates(mastery: Record<string, SkillEvidence>, now: Date, catalog: AuditSkillInfo[]): { skillId: string; reasonAr: string; minutes: number; activityAr: string }[] {
  const summary = domainSummary(mastery, now, catalog);
  const ranked: { skillId: string; reasonAr: string; minutes: number; activityAr: string; priority: number }[] = [];
  const seen = new Set<string>();
  const push = (skillId: string, priority: number, reasonAr: string) => {
    if (seen.has(skillId)) return;
    seen.add(skillId);
    const ev = mastery[skillId];
    const diag = ev ? diagnoseSkill(skillId, ev)[0] : undefined;
    ranked.push({
      skillId,
      priority,
      reasonAr,
      minutes: diag?.recommendation.durationMin ?? 8,
      activityAr: diag ? `${diag.recommendation.homeActivityAr} ثم درس «${auditSkillTitle(skillId)}» في التطبيق.` : `درس «${auditSkillTitle(skillId)}» في التطبيق مع نشاط قصير من الحياة اليومية.`,
    });
  };
  // Weak skills (low independent accuracy) outrank routine retention
  // reviews: the week's main learning time goes to the real gap, while
  // due reviews are short maintenance.
  const weak = catalog
    .filter((s) => {
      const ev = mastery[s.id];
      return ev !== undefined && ev.independentAttempts >= 3 && independentAccuracy(ev) < 0.7;
    })
    .sort((a, b) => independentAccuracy(mastery[a.id]) - independentAccuracy(mastery[b.id]));
  for (const s of weak) {
    const ev = mastery[s.id];
    const topError = Object.entries(ev.errorCounts).sort((x, y) => y[1] - x[1])[0];
    push(s.id, 0, topError ? `مهارة تحتاج تقوية: ${plainErrorExplanation(topError[0])}` : 'مهارة تحتاج تقوية بمحاولات مستقلة قصيرة.');
  }
  for (const domain of ['arabic', 'math', 'english'] as AuditDomain[]) {
    const due = [...summary[domain].needsReview].sort(
      (a, b) => independentAccuracy(mastery[a]) - independentAccuracy(mastery[b]),
    );
    for (const id of due) push(id, 1, 'حان وقت مراجعتها حتى تبقى ثابتة في الذاكرة.');
  }
  for (const domain of ['arabic', 'math', 'english'] as AuditDomain[]) {
    for (const id of summary[domain].learning) push(id, 2, 'مهارة قيد التعلم؛ التدريب المنتظم القصير يثبّتها.');
    for (const id of summary[domain].insufficientData) push(id, 3, 'بدأت هذه المهارة ونحتاج محاولات أكثر لقياسها بدقة.');
    const next = nextLearningStep(mastery, domain, now);
    if (next) push(next, 4, 'الخطوة التالية في المسار بعد إتقان ما قبلها.');
  }
  // Gentle review rotation so the plan is never empty (all mastered / fresh start).
  for (const domain of ['arabic', 'math', 'english'] as AuditDomain[]) {
    for (const id of summary[domain].mastered) push(id, 5, 'مراجعة خفيفة للحفاظ على الإتقان.');
    const first = catalog.find((s) => s.domain === domain);
    if (first) push(first.id, 6, 'بداية المسار: مهارة تأسيسية مناسبة للانطلاق.');
  }
  return ranked.sort((a, b) => a.priority - b.priority);
}

/**
 * Builds a 7-day plan from due/weak/learning skills. Entries are plain
 * data the parent UI can edit with applyPlanEdit; the plan always has
 * 7 entries (rotating candidates when fewer than 7 skills qualify).
 */
export function weeklyPlan(mastery: Record<string, SkillEvidence>, now: Date = new Date(), catalog: AuditSkillInfo[] = AUDIT_SKILL_CATALOG): WeeklyPlanEntry[] {
  const candidates = planCandidates(mastery, now, catalog);
  const plan: WeeklyPlanEntry[] = [];
  for (let i = 0; i < 7; i++) {
    const c = candidates[i % Math.max(1, candidates.length)];
    plan.push({
      day: dayStr(new Date(now.getTime() + i * DAY_MS_P)),
      dayIndex: i,
      skillId: c.skillId,
      activityAr: c.activityAr,
      minutes: Math.min(20, Math.max(3, c.minutes)),
      reasonAr: c.reasonAr,
    });
  }
  return plan;
}

/** Returns a new plan with one entry edited (minutes clamped to 3–20). The input plan is not mutated. */
export function applyPlanEdit(plan: WeeklyPlanEntry[], index: number, patch: Partial<Omit<WeeklyPlanEntry, 'dayIndex'>>): WeeklyPlanEntry[] {
  return plan.map((entry, i) => {
    if (i !== index) return { ...entry };
    const next = { ...entry, ...patch, dayIndex: entry.dayIndex };
    next.minutes = Math.min(20, Math.max(3, Math.round(next.minutes) || entry.minutes));
    return next;
  });
}

// ---------------------------------------------------------------------------
// Progress by date
// ---------------------------------------------------------------------------

export interface AttemptLogEntry {
  at: string; // ISO timestamp
  skillId: string;
  correct: boolean;
  independent: boolean;
  hintLevel?: number;
  errorType?: string;
}

export interface ProgressDay {
  day: string;
  attempts: number;
  correct: number;
  independentCorrect: number;
  independentAttempts: number;
  accuracy: number | null;
  skillsActive: number;
}

function isAttemptLog(source: Record<string, SkillEvidence> | AttemptLogEntry[]): source is AttemptLogEntry[] {
  return Array.isArray(source);
}

/**
 * Date-bucketed trend for the last `days` days (ascending, zero-filled).
 * Accepts either the attempt log (precise, independent-aware) or the
 * aggregated mastery map (uses each skill's history buckets; independent
 * counts then mirror totals, as history does not split hinted work).
 */
export function progressByDate(
  source: Record<string, SkillEvidence> | AttemptLogEntry[],
  days = 14,
  now: Date = new Date(),
): ProgressDay[] {
  const span = Math.min(90, Math.max(1, Math.floor(days) || 14));
  const buckets = new Map<string, { attempts: number; correct: number; independentCorrect: number; independentAttempts: number; skills: Set<string> }>();
  const bucketFor = (day: string) => {
    const b = buckets.get(day) ?? { attempts: 0, correct: 0, independentCorrect: 0, independentAttempts: 0, skills: new Set<string>() };
    buckets.set(day, b);
    return b;
  };
  if (isAttemptLog(source)) {
    for (const e of source) {
      const day = typeof e.at === 'string' ? e.at.slice(0, 10) : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
      const b = bucketFor(day);
      b.attempts += 1;
      if (e.correct) b.correct += 1;
      if (e.independent) {
        b.independentAttempts += 1;
        if (e.correct) b.independentCorrect += 1;
      }
      b.skills.add(e.skillId);
    }
  } else {
    for (const [skillId, ev] of Object.entries(source)) {
      for (const h of ev.history ?? []) {
        const b = bucketFor(h.day);
        b.attempts += h.attempts;
        b.correct += h.correct;
        b.independentAttempts += h.attempts;
        b.independentCorrect += h.correct;
        if (h.attempts > 0) b.skills.add(skillId);
      }
    }
  }
  const out: ProgressDay[] = [];
  for (let i = span - 1; i >= 0; i--) {
    const day = dayStr(new Date(now.getTime() - i * DAY_MS_P));
    const b = buckets.get(day);
    out.push({
      day,
      attempts: b?.attempts ?? 0,
      correct: b?.correct ?? 0,
      independentCorrect: b?.independentCorrect ?? 0,
      independentAttempts: b?.independentAttempts ?? 0,
      accuracy: b && b.attempts > 0 ? b.correct / b.attempts : null,
      skillsActive: b?.skills.size ?? 0,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// PIN guard (pure; storage persists the state)
// ---------------------------------------------------------------------------

export const PIN_MAX_FAILURES = 5;
// Director decision (SECURITY_PARENT_01 §6.1): 60s lockout after 5 failures.
export const PIN_LOCK_MS = 60 * 1000;

export interface PinGuardState { failures: number; lockedUntil: number }
export interface PinGuardOutcome { state: PinGuardState; ok: boolean; locked: boolean; retryAfterSec: number }

export function legacyHashPin(pin: string): string {
  let h = 0;
  for (let i = 0; i < pin.length; i++) h = (h * 31 + pin.charCodeAt(i)) >>> 0;
  return String(h);
}

export function hashPinV2(pin: string, salt: string): string {
  let h = sha256Hex(`${salt}:${pin}`);
  for (let i = 1; i < 1000; i++) h = sha256Hex(`${h}:${salt}`);
  return h;
}

/** Builds the stored v2 PIN record for a salt (storage supplies randomness). */
export function makePinRecord(pin: string, salt: string): string {
  return `v2:${salt}:${hashPinV2(pin, salt)}`;
}

/**
 * Verifies a PIN against a stored record. Legacy (v1) records verify
 * against the old hash and report needsUpgrade so storage can rewrite
 * them as v2 on success.
 */
export function verifyPinRecord(stored: string | null, pin: string): { ok: boolean; needsUpgrade: boolean } {
  if (!stored) return { ok: false, needsUpgrade: false };
  if (stored.startsWith('v2:')) {
    const [, salt, hash] = stored.split(':');
    return { ok: typeof salt === 'string' && typeof hash === 'string' && hashPinV2(pin, salt) === hash, needsUpgrade: false };
  }
  return { ok: legacyHashPin(pin) === stored, needsUpgrade: true };
}

/**
 * One guarded PIN attempt: while locked, every attempt is refused with
 * the remaining wait; PIN_MAX_FAILURES failures lock for PIN_LOCK_MS;
 * success clears the failure count.
 */
export function nextPinGuardState(state: PinGuardState, pinOk: boolean, nowMs: number): PinGuardOutcome {
  if (state.lockedUntil > nowMs) {
    return { state, ok: false, locked: true, retryAfterSec: Math.ceil((state.lockedUntil - nowMs) / 1000) };
  }
  if (pinOk) {
    return { state: { failures: 0, lockedUntil: 0 }, ok: true, locked: false, retryAfterSec: 0 };
  }
  const failures = state.failures + 1;
  if (failures >= PIN_MAX_FAILURES) {
    return { state: { failures: 0, lockedUntil: nowMs + PIN_LOCK_MS }, ok: false, locked: true, retryAfterSec: PIN_LOCK_MS / 1000 };
  }
  return { state: { failures, lockedUntil: 0 }, ok: false, locked: false, retryAfterSec: 0 };
}
