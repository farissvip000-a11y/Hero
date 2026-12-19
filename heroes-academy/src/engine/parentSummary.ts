// Parent summary in plain language (Round 4, prompt 9).
//
// Turns raw skill evidence into a short weekly summary a parent without
// a teaching background can understand and act on:
//   * what improved (compared with the child's own earlier attempts),
//   * what still needs work, with ONE concrete screen-free home action
//     per weak skill,
//   * honest uncertainty wording when the data is thin — no mastery
//     claim is ever made without enough independent evidence,
//   * sample sizes are always stated, so a percentage never floats
//     without its denominator.
// Also owns the shared-report privacy rule: a report excludes the
// child's name by default (pseudonym), and the parent must explicitly
// opt in to include it.

export interface SkillSummaryInput {
  skillId: string;
  titleAr: string;
  domain?: 'arabic' | 'math' | 'english' | string;
  attempts: number;
  correct: number;
  independentAttempts: number;
  independentCorrect: number;
  hintsUsed?: number;
  sessions?: number;
  history?: { day: string; attempts: number; correct: number }[];
  /** Mastery state name when known (never trusted alone for a claim). */
  state?: string;
  topErrorAr?: string;
  homeActionAr?: string;
}

export interface WeakSkillAction {
  skillId: string;
  titleAr: string;
  /** One concrete, screen-free thing to do at home this week. */
  actionAr: string;
  /** e.g. «بناءً على 6 محاولات مستقلة من 9 محاولات». */
  sampleAr: string;
}

export interface ParentSummary {
  headlineAr: string;
  improvedAr: string[];
  needsWork: WeakSkillAction[];
  /** Skills with enough independent evidence to honestly call mastered. */
  masteredClaimedAr: string[];
  /** Non-null when data is too thin for firm conclusions. */
  uncertaintyAr: string | null;
  /** Total sample behind the summary. */
  sampleAr: string;
  totalAttempts: number;
  totalIndependentAttempts: number;
  /** Ready-to-render plain-language lines. */
  linesAr: string[];
}

/** Independent attempts needed before any firm statement about a skill. */
export const SUMMARY_MIN_INDEPENDENT = 4;
/** Independent evidence needed before the word «أتقن» may appear. */
export const SUMMARY_MASTERY_MIN_INDEPENDENT = 8;
export const SUMMARY_MASTERY_MIN_ACCURACY = 0.8;
export const SUMMARY_MASTERY_MIN_SESSIONS = 2;
/** Below this many independent attempts overall, the week is "thin data". */
export const SUMMARY_THIN_TOTAL_INDEPENDENT = 10;

/** One concrete home action per skill family (screen-free, ~5 minutes). */
export function homeActionForSkill(skillId: string, titleAr: string): string {
  const id = skillId.toLowerCase();
  if (id.includes('letter') && (id.includes('ar') || id.startsWith('ar-'))) {
    return 'العبا لعبة «أجد الحرف»: قل صوت حرف، وليبحث طفلك عنه في كتاب أو لافتة بالبيت، ثم يقرأ كلمة تبدأ به.';
  }
  if (id.includes('blend') || id.includes('syllab') || id.includes('word')) {
    return 'اقرآ معًا لافتات الشارع وأسماء المنتجات في البيت: فكّك كلمة واحدة بصوت عالٍ ثم دع طفلك يقرأها وحده.';
  }
  if (id.includes('fluency') || id.includes('reading') || id.includes('story') || id.includes('dictation')) {
    return 'اقرأ قصة قصيرة بصوت عالٍ، ثم أعد قراءة سطر واحد ودع طفلك يعيده، واسأله: «ماذا حدث؟» بكلماته هو.';
  }
  if (id.includes('add') || id.includes('sub')) {
    return 'عدّا الملاعق أو حبات الفول على المائدة: ضع مجموعة، أضف أو أنقص، ودع طفلك يعدّ الناتج بصوته قبل كتابته.';
  }
  if (id.includes('multipl') || id.includes('table')) {
    return 'اصنعا مجموعات متساوية من أغطية أو حبات: «ثلاث مجموعات في كل واحدة أربع» ودعه يعدّ الكل ثم يلاحظ النمط.';
  }
  if (id.includes('fraction')) {
    return 'اقطعا رغيفًا أو برتقالة إلى أنصاف وأرباع حقيقية، وسمّيا كل جزء باسمه أثناء الأكل.';
  }
  if (id.includes('money')) {
    return 'العبا «الدكان» بعملات لعب أو أوراق مرسومة: طفلك البائع يحسب الباقي بصوت عالٍ قبل تسليمه.';
  }
  if (id.includes('place') || id.includes('count') || id.includes('compare') || id.includes('order') || id.includes('number')) {
    return 'اكتب ثلاثة أعداد على ورقة ودع طفلك يرتبها من الأصغر إلى الأكبر ويشرح لماذا، ثم بدّل الأعداد.';
  }
  if (id.startsWith('en-') || id.includes('english') || id.includes('phonics')) {
    return 'سمّيا خمسة أشياء في الغرفة بالإنجليزية معًا، ثم أشر إلى واحد ودع طفلك يقول اسمه وحده.';
  }
  return `خصصا خمس دقائق هادئة لمهارة «${titleAr}»: مثال واحد معًا، ثم محاولة واحدة وحده، واحتفلا بالمحاولة نفسها.`;
}

function trendOf(sk: SkillSummaryInput): 'improved' | 'steady' | 'needs-work' | 'unknown' {
  const history = sk.history ?? [];
  const totalAttempts = history.reduce((s, h) => s + h.attempts, 0);
  if (history.length < 2 || totalAttempts < 8) return 'unknown';
  const half = Math.floor(history.length / 2);
  const acc = (arr: typeof history) => {
    const a = arr.reduce((s, h) => s + h.attempts, 0);
    const c = arr.reduce((s, h) => s + h.correct, 0);
    return a ? c / a : 0;
  };
  const diff = acc(history.slice(half)) - acc(history.slice(0, half));
  return diff >= 0.15 ? 'improved' : diff <= -0.15 ? 'needs-work' : 'steady';
}

function sampleAr(sk: SkillSummaryInput): string {
  return `بناءً على ${sk.independentAttempts} محاولة مستقلة من ${sk.attempts} محاولة`;
}

/** True only when independent evidence honestly supports a mastery claim. */
export function hasMasteryEvidence(sk: SkillSummaryInput): boolean {
  if (sk.independentAttempts < SUMMARY_MASTERY_MIN_INDEPENDENT) return false;
  if ((sk.sessions ?? 0) < SUMMARY_MASTERY_MIN_SESSIONS) return false;
  return sk.independentCorrect / sk.independentAttempts >= SUMMARY_MASTERY_MIN_ACCURACY;
}

export function buildParentSummary(skills: SkillSummaryInput[]): ParentSummary {
  const active = skills.filter((s) => s.attempts > 0);
  const totalAttempts = active.reduce((s, x) => s + x.attempts, 0);
  const totalIndependentAttempts = active.reduce((s, x) => s + x.independentAttempts, 0);
  const thin = totalIndependentAttempts < SUMMARY_THIN_TOTAL_INDEPENDENT;

  const improvedAr: string[] = [];
  const needsWork: WeakSkillAction[] = [];
  const masteredClaimedAr: string[] = [];

  for (const sk of active) {
    const trend = trendOf(sk);
    const indAcc = sk.independentAttempts ? sk.independentCorrect / sk.independentAttempts : null;
    if (hasMasteryEvidence(sk)) masteredClaimedAr.push(sk.titleAr);
    if (trend === 'improved' && sk.independentAttempts >= SUMMARY_MIN_INDEPENDENT) {
      improvedAr.push(`تحسّنت مهارة «${sk.titleAr}» مقارنة بمحاولاته الأولى (${sampleAr(sk)}).`);
    }
    const weakByEvidence =
      sk.independentAttempts >= SUMMARY_MIN_INDEPENDENT && indAcc !== null && indAcc < 0.7;
    const weakByTrend = trend === 'needs-work' && sk.independentAttempts >= SUMMARY_MIN_INDEPENDENT;
    if ((weakByEvidence || weakByTrend) && !hasMasteryEvidence(sk)) {
      needsWork.push({
        skillId: sk.skillId,
        titleAr: sk.titleAr,
        actionAr: sk.homeActionAr ?? homeActionForSkill(sk.skillId, sk.titleAr),
        sampleAr: sampleAr(sk),
      });
    }
  }

  const uncertaintyAr = thin
    ? 'البيانات ما زالت قليلة هذا الأسبوع، فهذه الملاحظات أولية وليست حكمًا نهائيًا. جلسات قصيرة منتظمة ستجعل الصورة أوضح.'
    : null;

  const headlineAr =
    active.length === 0
      ? 'لم يبدأ التدريب بعد هذا الأسبوع. أول جلسة قصيرة اليوم بداية جميلة.'
      : improvedAr.length > 0
        ? 'تقدّم حقيقي هذا الأسبوع مقارنة ببدايته هو — هذا ما يهم.'
        : needsWork.length > 0
          ? 'أسبوع تدريب عادي: بعض المهارات تحتاج دفعة صغيرة في البيت.'
          : 'تدريب منتظم هذا الأسبوع، والصورة تتضح أكثر مع كل جلسة.';

  const linesAr: string[] = [headlineAr];
  if (masteredClaimedAr.length) {
    linesAr.push(`أتقن بثقة (بدليل مستقل كافٍ): ${masteredClaimedAr.join('، ')}.`);
  }
  for (const line of improvedAr) linesAr.push(`🌟 ${line}`);
  for (const w of needsWork) {
    linesAr.push(`💪 «${w.titleAr}» تحتاج عملًا (${w.sampleAr}). في البيت: ${w.actionAr}`);
  }
  if (uncertaintyAr) linesAr.push(`ℹ️ ${uncertaintyAr}`);
  const sample = `حجم العينة: ${totalIndependentAttempts} محاولة مستقلة من ${totalAttempts} محاولة في ${active.length} مهارة.`;
  linesAr.push(sample);

  return {
    headlineAr,
    improvedAr,
    needsWork,
    masteredClaimedAr,
    uncertaintyAr,
    sampleAr: sample,
    totalAttempts,
    totalIndependentAttempts,
    linesAr,
  };
}

// ---------------------------------------------------------------------------
// Shared-report privacy: the child's name is excluded by default.
// ---------------------------------------------------------------------------

export const REPORT_PSEUDONYM_AR = 'بطلنا';

/**
 * Builds the shareable plain-language report. By default the child's
 * name is replaced with a pseudonym; pass includeName: true only when
 * the parent explicitly opted in. No device data, PIN, or raw attempt
 * log ever enters this text.
 */
export function buildShareableReport(
  summary: ParentSummary,
  opts: { childName?: string | null; includeName?: boolean } = {},
): string {
  const who = opts.includeName && opts.childName ? opts.childName : REPORT_PSEUDONYM_AR;
  const lines = [`ملخص أسبوع ${who} — أكاديمية الأبطال`, ...summary.linesAr];
  if (!opts.includeName) {
    lines.push('ملحوظة خصوصية: هذا التقرير لا يحتوي على اسم الطفل.');
  }
  return lines.join('\n');
}

/** Strips a child's name from any free text (defense in depth for sharing). */
export function stripChildName(text: string, childName: string | null | undefined): string {
  if (!childName || !childName.trim()) return text;
  return text.split(childName).join(REPORT_PSEUDONYM_AR);
}
