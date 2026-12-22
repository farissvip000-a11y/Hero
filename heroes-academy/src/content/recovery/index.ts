// سجلّ دروس Recovery 0.1 — ملف JSON واحد لكل درس (PRODUCT_SPEC_01 §6).
// إضافة درس: ملف جديد في lessons/ + سطر في lessons/index.json فقط (ARCHITECTURE_01 §4.3) — لا تعديل كود.
// الصوت إعلاني فقط: audioKeys تشير إلى مقاطع في src/audio/clips.ts، ولا يُشغَّل إلا مقطع حالته approved في سجل الصوت.
import lessonIndex from './lessons/index.json';

interface RequireContext {
  keys(): string[];
  (key: string): unknown;
}
declare const require: { context: (dir: string, recursive: boolean, re: RegExp) => RequireContext };

export type RecoverySubject = 'arabic' | 'math' | 'quran' | 'islamic' | 'science' | 'english' | 'ict';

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
  // البسملة عنوان مستقل غير مرقّم كما في الكتاب/المصحف (QURAN_AYAH_VERIFICATION §5).
  // بقرار فارس 2026-12-21 «البسملة مقطع مستقل»: لها مقطع مستقل بصوت القارئ نفسه
  // (quran_basmala) يُشغَّل عند بدء الدرس — لا يُلصق ولا يُركَّب ولا TTS أبدًا.
  basmalaAr?: string;
  basmalaAudioKey?: string;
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
  // Round 7: link to the 286-skill curriculum matrix + decodability sequencing declarations
  matrixSkillId?: string;
  teachesLetters?: string[];
  teachesFeatures?: string[];
  assumesFeatures?: string[];
  assumesLettersComplete?: boolean;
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

// Round 7 bundle split: lesson JSONs load on demand (one async chunk
// per lesson+bank) instead of riding in the entry bundle. Regenerate
// this map when lessons are added (scripts/build-recovery-meta.py lists
// the index order).
const LESSON_LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  'ar-f01': () => import('./lessons/ar-f01.json'),
  'ar-f01.bank': () => import('./lessons/ar-f01.bank.json'),
  'ar-f02': () => import('./lessons/ar-f02.json'),
  'ar-f02.bank': () => import('./lessons/ar-f02.bank.json'),
  'ar-hamza-forms': () => import('./lessons/ar-hamza-forms.json'),
  'ar-hamza-forms.bank': () => import('./lessons/ar-hamza-forms.bank.json'),
  'ar-ta-marbuta': () => import('./lessons/ar-ta-marbuta.json'),
  'ar-ta-marbuta.bank': () => import('./lessons/ar-ta-marbuta.bank.json'),
  'ar-f03-blending': () => import('./lessons/ar-f03-blending.json'),
  'ar-f03-blending.bank': () => import('./lessons/ar-f03-blending.bank.json'),
  'ar-f04-words': () => import('./lessons/ar-f04-words.json'),
  'ar-f04-words.bank': () => import('./lessons/ar-f04-words.bank.json'),
  'ar-f05-sentences': () => import('./lessons/ar-f05-sentences.json'),
  'ar-f05-sentences.bank': () => import('./lessons/ar-f05-sentences.bank.json'),
  'ar-f06-dictation': () => import('./lessons/ar-f06-dictation.json'),
  'ar-f06-dictation.bank': () => import('./lessons/ar-f06-dictation.bank.json'),
  'ma-f01': () => import('./lessons/ma-f01.json'),
  'ma-f01.bank': () => import('./lessons/ma-f01.bank.json'),
  'ma-f02': () => import('./lessons/ma-f02.json'),
  'ma-f02.bank': () => import('./lessons/ma-f02.bank.json'),
  'ma-f03': () => import('./lessons/ma-f03.json'),
  'ma-f03.bank': () => import('./lessons/ma-f03.bank.json'),
  'ma-f04-even-odd': () => import('./lessons/ma-f04-even-odd.json'),
  'ma-f04-even-odd.bank': () => import('./lessons/ma-f04-even-odd.bank.json'),
  'ma-f05-compare-100': () => import('./lessons/ma-f05-compare-100.json'),
  'ma-f05-compare-100.bank': () => import('./lessons/ma-f05-compare-100.bank.json'),
  'ma-f06-place-value': () => import('./lessons/ma-f06-place-value.json'),
  'ma-f06-place-value.bank': () => import('./lessons/ma-f06-place-value.bank.json'),
  'ma-f07-shapes': () => import('./lessons/ma-f07-shapes.json'),
  'ma-f07-shapes.bank': () => import('./lessons/ma-f07-shapes.bank.json'),
  'sc-1-1': () => import('./lessons/sc-1-1.json'),
  'sc-1-1.bank': () => import('./lessons/sc-1-1.bank.json'),
  'sc-1-2': () => import('./lessons/sc-1-2.json'),
  'sc-1-2.bank': () => import('./lessons/sc-1-2.bank.json'),
  'sc-1-3': () => import('./lessons/sc-1-3.json'),
  'sc-1-3.bank': () => import('./lessons/sc-1-3.bank.json'),
  'sc-1-4': () => import('./lessons/sc-1-4.json'),
  'sc-1-4.bank': () => import('./lessons/sc-1-4.bank.json'),
  'sc-2-1': () => import('./lessons/sc-2-1.json'),
  'sc-2-1.bank': () => import('./lessons/sc-2-1.bank.json'),
  'sc-2-2': () => import('./lessons/sc-2-2.json'),
  'sc-2-2.bank': () => import('./lessons/sc-2-2.bank.json'),
  'en-f01-letters': () => import('./lessons/en-f01-letters.json'),
  'en-f01-letters.bank': () => import('./lessons/en-f01-letters.bank.json'),
  'en-f02-cvc': () => import('./lessons/en-f02-cvc.json'),
  'en-f02-cvc.bank': () => import('./lessons/en-f02-cvc.bank.json'),
  'ict-1-1': () => import('./lessons/ict-1-1.json'),
  'ict-1-1.bank': () => import('./lessons/ict-1-1.bank.json'),
  'ict-3-2': () => import('./lessons/ict-3-2.json'),
  'ict-3-2.bank': () => import('./lessons/ict-3-2.bank.json'),
  'is-1-h1': () => import('./lessons/is-1-h1.json'),
  'is-1-h1.bank': () => import('./lessons/is-1-h1.bank.json'),
  'is-1-h2': () => import('./lessons/is-1-h2.json'),
  'is-1-h2.bank': () => import('./lessons/is-1-h2.bank.json'),
  'is-1-h3': () => import('./lessons/is-1-h3.json'),
  'is-1-h3.bank': () => import('./lessons/is-1-h3.bank.json'),
  'is-1-h4': () => import('./lessons/is-1-h4.json'),
  'is-1-h4.bank': () => import('./lessons/is-1-h4.bank.json'),
  'is-1-h5': () => import('./lessons/is-1-h5.json'),
  'is-1-h5.bank': () => import('./lessons/is-1-h5.bank.json'),
  'is-1-t1': () => import('./lessons/is-1-t1.json'),
  'is-1-t1.bank': () => import('./lessons/is-1-t1.bank.json'),
  'is-1-t2': () => import('./lessons/is-1-t2.json'),
  'is-1-t2.bank': () => import('./lessons/is-1-t2.bank.json'),
  'is-1-t3': () => import('./lessons/is-1-t3.json'),
  'is-1-t3.bank': () => import('./lessons/is-1-t3.bank.json'),
  'is-2-3': () => import('./lessons/is-2-3.json'),
  'is-2-3.bank': () => import('./lessons/is-2-3.bank.json'),
};

const lessonCache = new Map<string, RecoveryLesson>();

export async function loadRecoveryLesson(id: string): Promise<RecoveryLesson | undefined> {
  const hit = lessonCache.get(id);
  if (hit) return hit;
  const loadDoc = LESSON_LOADERS[id];
  if (!loadDoc) return undefined;
  const doc = (await loadDoc()).default as RecoveryLesson;
  const bankName = doc.assessment.bankFile.replace(/\.json$/, '');
  const loadBank = LESSON_LOADERS[bankName];
  if (!loadBank) return undefined;
  const bankDoc = (await loadBank()).default;
  const merged = withBank(doc, bankDoc);
  lessonCache.set(id, merged);
  return merged;
}

export const RECOVERY_LESSON_IDS: string[] = (lessonIndex as { lessons: string[] }).lessons;

// (Sync accessors removed in Round 7 — use loadRecoveryLesson + the
// light meta index in meta.json for lists.)
