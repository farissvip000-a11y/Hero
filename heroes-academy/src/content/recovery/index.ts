// سجلّ دروس Recovery 0.1 — ملف JSON واحد لكل درس (PRODUCT_SPEC_01 §6).
// إضافة درس: ملف جديد في lessons/ + سطر في lessons/index.json فقط (ARCHITECTURE_01 §4.3) — لا تعديل كود.
// الصوت إعلاني فقط: audioKeys تشير إلى مقاطع في src/audio/clips.ts، ولا يُشغَّل إلا مقطع حالته approved في سجل الصوت.
import lessonIndex from './lessons/index.json';

interface RequireContext {
  keys(): string[];
  (key: string): unknown;
}
declare const require: { context: (dir: string, recursive: boolean, re: RegExp) => RequireContext };

export type RecoverySubject = 'arabic' | 'math' | 'quran' | 'islamic';

// مصدر الصوت — قاعدة فارس المطلقة (20 ديسمبر 2026): صوت القرآن لا يكون اصطناعيًا أبدًا؛ قارئ رسمي فقط.
// 'human' = تسجيل بشري، 'tts' = توليد آلي (مقاطع المكتبة الحالية)، 'quran-reciter' = تلاوة قارئ رسمي مع بيانات المصدر.
// 'none' = درس نصي صريح بلا صوت بعد (مثال: حديث بانتظار تسجيل فارس) — يتطلب audioNoticeAr، ولا يصح لدرس قرآني أبدًا.
export type AudioSource = 'human' | 'tts' | 'quran-reciter' | 'none';

export interface ReciterMeta {
  reciterAr: string;
  sourceUrl: string;
  terms: string;
}

export type RecoveryVisualKind =
  | 'big-letter'
  | 'harakat-cards'
  | 'word-picture'
  | 'word-complete'
  | 'word-letters'
  | 'dot-compare'
  | 'count-objects'
  | 'ten-frame'
  | 'numeral-groups'
  | 'compare-groups'
  | 'sequence'
  // Round 2 (Islamic Unit 1): per-ayah list, verbatim hadith card, word meanings
  | 'quran-ayahs'
  | 'hadith-card'
  | 'word-meanings';

export interface RecoveryVisual {
  kind: RecoveryVisualKind;
  glyph?: string;
  glyphs?: string[];
  dots?: number[];
  counts?: number[];
  letters?: string[];
  target?: string | boolean;
  numeral?: number;
  size?: 'big' | 'small';
  tapToCount?: boolean;
  fillDirection?: string;
  groups?: { objectKey: string; count: number; size?: 'big' | 'small' }[];
  harakat?: string[];
  forms?: string[];
  highlight?: string;
  wordAr?: string;
  imageKey?: string;
  emoji?: string;
  objectKey?: string;
  count?: number;
  value?: number;
  labelAr?: string;
  // عناصر التسلسل أرقام عربية مشرقية كنصوص (كما في math4.pdf)؛ null = الفراغ المطلوب إكماله
  items?: (string | null)[];
  sequenceGlow?: boolean;
  interactive?: string;
  // توزيع الأشياء: row صفّي للتعليم الأول، scattered مبعثر بمواضع صريحة لمهارة العدّ الحقيقية
  layout?: 'row' | 'scattered';
  positions?: [number, number][];
  // إنتاج كمية: الطفل يلمس الأشياء حتى يبلغ targetCount
  targetCount?: number;
  // Round 2: quran-ayahs (آيات حرفية بمفاتيح قارئها)، hadith-card (متن حرفي + تخريج)، word-meanings
  ayahs?: { n: number; text: string; audioKey: string }[];
  text?: string;
  takhrijAr?: string;
  words?: { wordAr: string; meaningAr: string }[];
}

export interface RecoveryFallbackVisual {
  kind: string;
  target?: string;
}

export interface RecoveryTeachStep {
  type: 'teach';
  id: string;
  titleAr: string;
  bodyAr: string;
  visual: RecoveryVisual;
  audioKeys: string[];
  audioSource: AudioSource;
  fallbackVisual: RecoveryFallbackVisual;
  // حقول القرآن: تُستخدم فقط في خطوات القرآن؛ النص حرفي من المصحف (يتحقق منه الدور 8)، والصوت قارئ رسمي حصرًا.
  contentCategory?: 'general' | 'quran';
  quranText?: string;
  quranRef?: string;
  reciter?: ReciterMeta;
  // البسملة عنوان مستقل كما في الكتاب/المصحف — بلا مقطع صوتي حتى قرار فارس (QURAN_AYAH_VERIFICATION §5)
  basmalaAr?: string;
  // خطوة نصية صريحة بلا صوت بعد (حديث): audioStatus='none' + إشعار صادق
  audioStatus?: 'none';
  audioNoticeAr?: string;
}

export interface RecoveryOption {
  id: string;
  glyph?: string;
  labelAr?: string;
  value?: number;
  imageKey?: string;
  emoji?: string;
  visual?: RecoveryVisual;
  // وسم الخطأ الشائع الذي يمثله المشتت (رياضيات) — عليه يُبنى العلاج المركّز
  errorTag?: string;
}

export interface RecoveryPair {
  id: string;
  glyph?: string;
  labelAr?: string;
  value?: number;
  imageKey?: string;
  emoji?: string;
  visual?: RecoveryVisual;
}

export interface RecoveryScaffold {
  hintVisual: string;
  reduceTo: number;
  workedExampleStep: string;
  keepIds?: string[];
}

export type RecoveryActivityKind = 'tap-target' | 'match-pairs' | 'count-select' | 'choose-picture' | 'order-sequence' | 'produce-quantity';

export interface RecoveryPracticeItem {
  id: string;
  kind: RecoveryActivityKind;
  promptAr: string;
  visual?: RecoveryVisual;
  options?: RecoveryOption[];
  correctId?: string;
  pairs?: RecoveryPair[];
  skillTag: string;
  explanationAr?: string;
  audioKey?: string;
  audioSource?: AudioSource;
  contentCategory?: 'general' | 'quran';
  quranText?: string;
  quranRef?: string;
  reciter?: ReciterMeta;
  scaffold: RecoveryScaffold;
}

export interface RecoveryProduceContract {
  lockOnTap: boolean;
  ordinalTags: boolean;
  undoLast: boolean;
  doneDisabledUntilFirstTap: boolean;
  scoring: string;
  errorDerivation: { belowTarget: string; aboveTarget: string };
}

export interface RecoveryBankItem {
  id: string;
  kind: RecoveryActivityKind;
  promptAr: string;
  visual?: RecoveryVisual;
  // بنود الإنتاج بلا خيارات: التسجيل بقاعدة المنتج = الهدف
  options?: RecoveryOption[];
  correctId?: string;
  target?: number;
  trayCount?: number;
  produceContract?: RecoveryProduceContract;
  skillTag: string;
  explanationAr?: string;
  distractorNoteAr?: string;
}

export interface RecoveryAssessment {
  passScore: number;
  total: number;
  // تلميحات أولية فقط: سحب المحرك الواعي بالتعرض هو السلطة (G8) — لا يُعتمد على هذه القوائم كرسم نهائي
  poolHints: { a: string[]; b: string[] };
  coreHints: { a: string[]; b: string[] };
  drawPolicy: 'exposure-aware-engine';
  bankFile: string;
  bank: RecoveryBankItem[];
}

export interface RecoveryFeedback {
  successAr: string[];
  retryAr: string[];
  testNeutralAr: string;
  belowPassAr: string;
}

export interface RecoveryLesson {
  id: string;
  subject: RecoverySubject;
  titleAr: string;
  objectiveAr: string;
  skillId: string;
  sourceAr: string;
  version: number;
  bankVersion: number;
  // المصدر الافتراضي لصوت الدرس؛ خطوة تحمل audioSource خاصًا تتجاوزه. المدقّق يطابق الإعلان مع صوت المقطع الفعلي.
  audioSource: AudioSource;
  // درس نصي (audioSource='none'): إشعار صادق يظهر للطفل وولي الأمر
  audioNoticeAr?: string;
  // وسم تجريبي صريح (مثال: «تحقق آلي — قبول فارس معلّق» لدروس القرآن)
  trialLabelAr?: string;
  // متن حديث حرفي + تخريجه المعروض معه دائمًا (لا يُعرض المتن بلا تخريج)
  hadithText?: string;
  takhrijAr?: string;
  // رياضيات: أعلى عدد في الدرس (هدف بنود الإنتاج ≤ هذه القيمة؛ الافتراضي ١٠)
  numberRangeMax?: number;
  steps: RecoveryTeachStep[];
  practice: RecoveryPracticeItem[];
  assessment: RecoveryAssessment;
  interactionContract?: Record<string, unknown>;
  reward: { stars: number; messageAr: string };
  feedback: RecoveryFeedback;
  parentTipAr: string;
  assets: { images: string[]; audioKeys: string[] };
}

// JSON مستورَد بأنواع مُستنتَجة؛ التحويل هنا نقطة تثبيت الأنواع الوحيدة، والمدقّق هو بوابة الصحة عند البناء.
// البنك في ملف منفصل لكل درس (ميزانية الحجم) ويُدمج هنا ليبقى عقد المحرك واحدًا.
function withBank(lesson: unknown, bankDoc: unknown): RecoveryLesson {
  const l = lesson as RecoveryLesson;
  const bank = (bankDoc as { bank: RecoveryBankItem[] }).bank;
  return { ...l, assessment: { ...l.assessment, bank } };
}

const lessonsCtx = require.context('./lessons', false, /\.json$/);
const lessonDocs = new Map<string, unknown>();
for (const key of lessonsCtx.keys()) {
  const name = key.replace(/^\.\//, '').replace(/\.json$/, '');
  lessonDocs.set(name, lessonsCtx(key));
}

export const RECOVERY_LESSONS: RecoveryLesson[] = (lessonIndex as { lessons: string[] }).lessons
  .map((id) => {
    const doc = lessonDocs.get(id) as RecoveryLesson | undefined;
    if (!doc) return null;
    const bankName = doc.assessment.bankFile.replace(/\.json$/, '');
    const bankDoc = lessonDocs.get(bankName);
    return bankDoc ? withBank(doc, bankDoc) : null;
  })
  .filter((l): l is RecoveryLesson => l !== null);

export const RECOVERY_LESSON_IDS: string[] = (lessonIndex as { lessons: string[] }).lessons;

export function getRecoveryLesson(id: string): RecoveryLesson | undefined {
  return RECOVERY_LESSONS.find((lesson) => lesson.id === id);
}

export function recoveryLessonsBySubject(subject: RecoverySubject): RecoveryLesson[] {
  return RECOVERY_LESSONS.filter((lesson) => lesson.subject === subject);
}
