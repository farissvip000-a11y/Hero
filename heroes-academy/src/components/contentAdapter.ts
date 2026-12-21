// محوّل المحتوى: يقرأ محتوى المحتوى الحقيقي (مهارات، صوتيات، إملاء...)
// ويطبع أشكاله للشاشات، مع ربط مهارات الرياضيات بمولّد التمارين.
import { content } from '../content';
import { splitSyllables, getMasteryState, emptyEvidence, type SkillEvidence } from './engineAdapter';

type AnyRec = Record<string, unknown>;
const c = content as unknown as AnyRec;

export interface Skill { id: string; domain: 'arabic' | 'math' | 'english'; titleAr: string; order: number; prerequisites: string[]; route: string; descriptionAr: string; legacyIds?: string[] }

const FALLBACK_SKILLS: Skill[] = [
  { id: 'ar-letter-names', domain: 'arabic', titleAr: 'أسماء الحروف', order: 1, prerequisites: [], route: '/arabic', descriptionAr: 'يعرف اسم كل حرف وشكله' },
  { id: 'ar-dictation', domain: 'arabic', titleAr: 'الإملاء', order: 19, prerequisites: ['ar-letter-names'], route: '/arabic/dictation', descriptionAr: 'سماع الكلمة وكتابتها' },
  { id: 'math-counting', domain: 'math', titleAr: 'العدّ', order: 1, prerequisites: [], route: '/math', descriptionAr: 'العدّ والمطابقة', legacyIds: ['numbers-0-20'] },
  { id: 'en-letter-names', domain: 'english', titleAr: 'الحروف الإنجليزية', order: 1, prerequisites: [], route: '/english', descriptionAr: 'أسماء الحروف' },
];

export function getSkills(): Skill[] {
  const fromContent = c.skills as Skill[] | undefined;
  if (Array.isArray(fromContent) && fromContent.length) {
    return fromContent.map((s) => ({ ...s, legacyIds: s.legacyIds ?? [] }));
  }
  return FALLBACK_SKILLS;
}
export function skillsForDomain(domain: Skill['domain']): Skill[] {
  return getSkills().filter((s) => s.domain === domain).sort((a, b) => a.order - b.order);
}
export function getSkill(id: string): Skill | undefined {
  return getSkills().find((s) => s.id === id || (s.legacyIds ?? []).includes(id));
}
export function skillTitle(id: string): string {
  const sk = getSkill(id);
  if (sk) return sk.titleAr;
  const letter = content.arabicLetters.find((l) => l.id === id);
  if (letter) return `حرف ${letter.name}`;
  const en = content.englishLetters.find((l) => l.id === id);
  if (en) return `Letter ${en.upper}`;
  const haraka = content.harakat.find((h) => h.id === id);
  if (haraka) return haraka.title;
  return id;
}
export function skillRoute(id: string): string {
  const sk = getSkill(id);
  if (sk) return sk.domain === 'math' ? `/math?skill=${sk.id}` : sk.route;
  const letter = content.arabicLetters.find((l) => l.id === id);
  if (letter) return `/arabic/${letter.id}`;
  return '/home';
}
export function prerequisiteFor(id: string): string {
  return getSkill(id)?.prerequisites[0] ?? '';
}
export function lockedBy(skill: Skill, masteredIds: Set<string>): Skill | null {
  for (const pre of skill.prerequisites) {
    const preSkill = getSkill(pre);
    if (preSkill && !masteredIds.has(pre)) return preSkill;
  }
  return null;
}
/** دمج أدلة المهارة مع معرّفاتها القديمة لعرض حالة موحدة. */
export function mergedEvidence(all: Record<string, SkillEvidence>, skill: Skill): SkillEvidence {
  const parts = [all[skill.id], ...(skill.legacyIds ?? []).map((id) => all[id])].filter(Boolean) as SkillEvidence[];
  if (!parts.length) return emptyEvidence();
  if (parts.length === 1) return parts[0];
  const base = { ...parts[0] };
  for (const p of parts.slice(1)) {
    base.attempts += p.attempts; base.correct += p.correct;
    base.independentAttempts += p.independentAttempts; base.independentCorrect += p.independentCorrect;
    base.hintedCorrect += p.hintedCorrect; base.hintsUsed += p.hintsUsed;
    base.maxHintLevel = Math.max(base.maxHintLevel, p.maxHintLevel);
    base.sessions = Math.max(base.sessions, p.sessions);
    if (p.lastTrainedAt && (!base.lastTrainedAt || p.lastTrainedAt > base.lastTrainedAt)) base.lastTrainedAt = p.lastTrainedAt;
    Object.entries(p.errorCounts).forEach(([k, v]) => { base.errorCounts[k] = (base.errorCounts[k] ?? 0) + v; });
    if (p.lastIndependentTest && (!base.lastIndependentTest || p.lastIndependentTest.at > base.lastIndependentTest.at)) base.lastIndependentTest = p.lastIndependentTest;
    if (p.retention.stage > base.retention.stage) base.retention = p.retention;
    base.history = [...base.history, ...p.history].sort((a, b) => a.day.localeCompare(b.day)).slice(-30);
  }
  return base;
}
export function isSkillMastered(all: Record<string, SkillEvidence>, skill: Skill): boolean {
  const state = getMasteryState(mergedEvidence(all, skill));
  return state === 'temp-mastered' || state === 'stable-mastered';
}
export function masteredSkillIds(all: Record<string, SkillEvidence>): Set<string> {
  return new Set(getSkills().filter((sk) => isSkillMastered(all, sk)).map((sk) => sk.id));
}

// ---------- ربط مهارات الرياضيات بمولّد التمارين ----------
export const GEN_SKILL_FOR_REAL: Record<string, string> = {
  'math-counting': 'numbers-0-20', 'math-quantity-match': 'numbers-0-20', 'math-compare-order': 'numbers-0-20',
  'math-before-after': 'numbers-0-20', 'math-place-value': 'place-value', 'math-add-concrete': 'addition',
  'math-add-carry': 'addition', 'math-sub-borrow': 'subtraction', 'math-multiplication': 'multiplication',
  'math-division': 'division', 'math-fractions': 'fractions', 'math-geometry': 'numbers-0-20',
  'math-measurement': 'numbers-0-20', 'math-money': 'money', 'math-word-problems': 'word-problems',
};
export const REAL_SKILL_FOR_GEN: Record<string, string> = {
  'numbers-0-20': 'math-counting', 'place-value': 'math-place-value', addition: 'math-add-concrete',
  subtraction: 'math-sub-borrow', multiplication: 'math-multiplication', division: 'math-division',
  fractions: 'math-fractions', money: 'math-money', 'word-problems': 'math-word-problems', 'life-math': 'math-word-problems',
};
export function genSkillFor(realSkillId: string): string {
  return GEN_SKILL_FOR_REAL[realSkillId] ?? realSkillId;
}
export function realSkillForGen(genSkillId: string): string {
  return REAL_SKILL_FOR_GEN[genSkillId] ?? genSkillId;
}
/** نطاقات اختبار المستوى: مهارات ممثلة لكل مجال. */
export const ASSESSMENT_BANDS: Record<'arabic' | 'math' | 'english', string[]> = {
  arabic: ['ar-letter-names', 'ar-short-vowels', 'ar-blending', 'ar-words-easy', 'ar-stories-l1', 'ar-dictation'],
  math: ['math-counting', 'math-place-value', 'math-add-concrete', 'math-sub-borrow', 'math-multiplication', 'math-division', 'math-fractions', 'math-word-problems'],
  english: ['en-letter-names', 'en-cvc', 'en-vocab', 'en-reading-sentences', 'en-writing'],
};

// ---------- الحروف المتشابهة ----------
export interface SimilarGroup { id: string; letters: string[]; noteAr: string }
const FALLBACK_SHAPE: SimilarGroup[] = [
  { id: 'shape-ba', letters: ['ب', 'ت', 'ث', 'ن', 'ي'], noteAr: 'نفس الشكل تقريبًا، تختلف النقاط' },
  { id: 'shape-jeem', letters: ['ج', 'ح', 'خ'], noteAr: 'نفس الشكل، تختلف النقاط' },
  { id: 'shape-dal', letters: ['د', 'ذ'], noteAr: 'ذ عليها نقطة' },
  { id: 'shape-ra', letters: ['ر', 'ز'], noteAr: 'ز عليها نقطة' },
  { id: 'shape-seen', letters: ['س', 'ش'], noteAr: 'ش عليها ثلاث نقاط' },
  { id: 'shape-sad', letters: ['ص', 'ض'], noteAr: 'ض عليها نقطة' },
  { id: 'shape-ta', letters: ['ط', 'ظ'], noteAr: 'ظ عليها نقطة' },
  { id: 'shape-ain', letters: ['ع', 'غ'], noteAr: 'غ عليها نقطة' },
  { id: 'shape-fa', letters: ['ف', 'ق'], noteAr: 'ف نقطة واحدة، ق نقطتان' },
];
const FALLBACK_SOUND: SimilarGroup[] = [
  { id: 'sound-seen-sad', letters: ['س', 'ص'], noteAr: 'ص أثقل من س' },
  { id: 'sound-thal-zay', letters: ['ذ', 'ز'], noteAr: 'انتبه لطرف اللسان في ذ' },
  { id: 'sound-ta', letters: ['ت', 'ط'], noteAr: 'ط أثقل من ت' },
  { id: 'sound-dal-dad', letters: ['د', 'ض'], noteAr: 'ض أثقل من د' },
  { id: 'sound-ha', letters: ['ح', 'ه'], noteAr: 'ح من وسط الحلق' },
  { id: 'sound-qaf-kaf', letters: ['ق', 'ك'], noteAr: 'ق من أقصى اللسان' },
];
export function getSimilarLetters(): { shapeGroups: SimilarGroup[]; soundGroups: SimilarGroup[] } {
  const from = c.similarLetters as { shapeGroups?: SimilarGroup[]; soundGroups?: SimilarGroup[] } | undefined;
  if (from?.shapeGroups?.length) return { shapeGroups: from.shapeGroups, soundGroups: from.soundGroups ?? FALLBACK_SOUND };
  return { shapeGroups: FALLBACK_SHAPE, soundGroups: FALLBACK_SOUND };
}
export function similarDistractors(letter: string, kind: 'shape' | 'sound' = 'shape'): string[] {
  const rec = content.arabicLetters.find((l) => l.letter === letter) as unknown as AnyRec | undefined;
  const fromLetter = (kind === 'shape' ? rec?.similarShape : rec?.similarSound) as string[] | undefined;
  if (fromLetter?.length) return fromLetter;
  const groups = kind === 'shape' ? getSimilarLetters().shapeGroups : getSimilarLetters().soundGroups;
  const g = groups.find((x) => x.letters.includes(letter));
  return g ? g.letters.filter((l) => l !== letter) : [];
}
export function classifyArabicError(targetLetter: string, chosenLetter: string): string {
  if (similarDistractors(targetLetter, 'shape').includes(chosenLetter)) return 'similar-shape';
  if (similarDistractors(targetLetter, 'sound').includes(chosenLetter)) return 'similar-sound';
  return 'substitution';
}
const DOTS_POS: Record<string, string> = { ب: 'تحت الحرف', ت: 'فوق الحرف', ث: 'فوق الحرف', ن: 'فوق الحرف', ي: 'تحت الحرف', ج: 'داخل الحرف', خ: 'فوق الحرف', ذ: 'فوق الحرف', ز: 'فوق الحرف', ش: 'فوق الحرف', ض: 'فوق الحرف', ظ: 'فوق الحرف', غ: 'فوق الحرف', ف: 'فوق الحرف', ق: 'فوق الحرف' };
export function letterDots(letter: string, dotsCount?: number): string {
  const rec = content.arabicLetters.find((l) => l.letter === letter) as unknown as AnyRec | undefined;
  const n = dotsCount ?? (rec?.dots as number | undefined);
  if (n === undefined) return DOTS_POS[letter] ? `نقاط ${DOTS_POS[letter]}` : 'بدون نقاط';
  if (n === 0) return 'بدون نقاط';
  const countAr = n === 1 ? 'نقطة واحدة' : n === 2 ? 'نقطتان' : `${n} نقاط`;
  return DOTS_POS[letter] ? `${countAr} ${DOTS_POS[letter]}` : countAr;
}
export function harakatSkillFor(lesson: { id: string; title: string }): string {
  const t = lesson.title;
  if (t.includes('المد')) return 'ar-long-vowels';
  if (t.includes('السكون')) return 'ar-sukoon';
  if (t.includes('الشدة')) return 'ar-shadda';
  if (t.includes('التنوين')) return 'ar-tanween';
  return 'ar-short-vowels';
}

// ---------- الصوتيات العربية ----------
export interface PhonicsDrill { id: string; type: string; promptAr: string; audioText?: string; options: string[]; answer: string; hintAr?: string }
export interface PhonicsStage { id: string; skillId: string; titleAr: string; descriptionAr: string; drills: PhonicsDrill[] }
export function getArabicPhonicsStages(): PhonicsStage[] {
  const from = c.arabicPhonics as { stages?: PhonicsStage[] } | undefined;
  if (from?.stages?.length) return from.stages;
  return [];
}

// ---------- الإملاء ----------
export interface DictationItem { id: string; word: string; audioText: string; hintAr: string }
export function getDictationLevels(): { level: number; items: DictationItem[] }[] {
  const from = c.dictation as { levels?: { level: number; items: DictationItem[] }[] } | undefined;
  if (from?.levels?.length) return from.levels;
  return [1, 2, 3, 4].map((level) => ({
    level,
    items: content.arabicWords.filter((w) => w.level === level).slice(0, 12).map((w) => ({
      id: w.id, word: w.word, audioText: w.word, hintAr: `المقاطع: ${splitSyllables(w.word).join(' - ')} ${w.emoji}`,
    })),
  })).filter((l) => l.items.length);
}

// ---------- المسائل اللفظية ----------
export interface WordProblem { id: string; skillId: string; textAr: string; a: number; b: number; op: string; answer: number; stepsAr: string[]; distractors: number[] }
export function getWordProblems(): WordProblem[] {
  const from = c.wordProblems as WordProblem[] | undefined;
  if (Array.isArray(from) && from.length) return from;
  return [];
}

// ---------- الإنجليزية ----------
export interface EnPhonicsStage { id: string; skillId: string; titleAr: string; descriptionAr: string; drills: PhonicsDrill[] }
export function getEnglishPhonics(): { stages: EnPhonicsStage[]; sightWords: { word: string; sentence: string }[] } {
  const from = c.englishPhonics as { stages?: AnyRec[]; sightWords?: { word: string; sentence: string }[] } | undefined;
  if (from?.stages?.length) {
    const stages: EnPhonicsStage[] = from.stages.map((st) => ({
      id: st.id as string,
      skillId: st.skillId as string,
      titleAr: (st.titleAr as string) ?? (st.title as string) ?? '',
      descriptionAr: (st.descriptionAr as string) ?? (st.description as string) ?? '',
      drills: ((st.drills as AnyRec[]) ?? []).map((d) => ({
        id: d.id as string, type: d.type as string,
        promptAr: (d.promptAr as string) ?? (d.prompt as string) ?? '',
        audioText: d.audioText as string | undefined,
        options: (d.options as string[]) ?? [], answer: d.answer as string,
        hintAr: (d.hintAr as string) ?? (d.hint as string) ?? undefined,
      })),
    }));
    return { stages, sightWords: from.sightWords ?? [] };
  }
  return { stages: [], sightWords: [] };
}
export interface EnReadingText { id: string; title: string; sentences: string[]; questions: { id: string; promptAr: string; options: string[]; answer: string }[] }
export function getEnglishReading(): { level: number; texts: EnReadingText[] }[] {
  const from = c.englishReading as { levels?: { level: number; texts: AnyRec[] }[] } | undefined;
  if (from?.levels?.length) {
    return from.levels.map((l) => ({
      level: l.level,
      texts: l.texts.map((t) => ({
        id: t.id as string, title: t.title as string, sentences: (t.sentences as string[]) ?? [],
        questions: ((t.questions as AnyRec[]) ?? []).map((q) => ({
          id: q.id as string, promptAr: (q.promptAr as string) ?? (q.prompt as string) ?? '',
          options: (q.options as string[]) ?? [], answer: q.answer as string,
        })),
      })),
    }));
  }
  return [];
}
export interface EnWritingExercise { id: string; type: string; prompt: string; options?: string[]; answer: string; hint?: string }
export function getEnglishWriting(): EnWritingExercise[] {
  const from = c.englishWriting as { exercises?: EnWritingExercise[] } | undefined;
  if (from?.exercises?.length) return from.exercises;
  return [];
}

// ---------- القصص والكلمات ----------
export interface StoryQuestion { id: string; type: string; promptAr: string; options: string[]; answer: string; orderAnswer?: string[] }
export interface NormalizedStory { id: string; title: string; emoji: string; level: number; sentences: string[]; sentencesDiacritized: string[]; questions: StoryQuestion[]; characters?: string[]; place?: string }
export function getStories(): NormalizedStory[] {
  return content.stories.map((st, idx) => {
    const raw = st as unknown as AnyRec;
    const questions: StoryQuestion[] = [];
    const qs = raw.questions as StoryQuestion[] | undefined;
    if (Array.isArray(qs) && qs.length) questions.push(...qs);
    else questions.push({ id: `${st.id}-q1`, type: 'direct', promptAr: st.question, options: st.options, answer: st.answer });
    // سؤال ترتيب أحداث تفاعلي من جمل القصة
    questions.push({ id: `${st.id}-order-events`, type: 'order-events', promptAr: 'رتّب أحداث القصة بالترتيب الصحيح', options: [], answer: '', orderAnswer: st.sentences });
    return {
      id: st.id, title: st.title, emoji: st.emoji,
      level: (raw.level as number) ?? (idx < 10 ? 1 : idx < 20 ? 2 : 3),
      sentences: st.sentences,
      sentencesDiacritized: (raw.sentencesDiacritized as string[]) ?? st.sentences,
      questions,
      characters: raw.characters as string[] | undefined,
      place: raw.place as string | undefined,
    };
  });
}
export function wordExtras(w: { word: string; level: number }): { meaningAr: string; exampleAr: string; syllables: string[]; phoneticLevel: number } {
  const raw = w as unknown as AnyRec;
  return {
    meaningAr: (raw.meaningAr as string) ?? '',
    exampleAr: (raw.exampleAr as string) ?? '',
    syllables: (raw.syllables as string[]) ?? splitSyllables(w.word),
    phoneticLevel: (raw.phoneticLevel as number) ?? w.level,
  };
}
// ---------- Round 2: fluency / dialogues / production ----------
export interface FluencyQuestion { id: string; type: string; promptAr: string; options: string[]; answer: string }
export interface ArabicFluencyText { id: string; titleAr: string; sentencesDiacritized: string[]; sentencesPlain: string[]; wordCount: number; targetSounds: string[]; newWords: string[]; unseen: boolean; questions: FluencyQuestion[] }
export function getArabicFluencyLevels(): { level: 1 | 2 | 3; texts: ArabicFluencyText[] }[] {
  const from = c.arabicFluency as { levels?: { level: number; texts: ArabicFluencyText[] }[] } | undefined;
  if (from?.levels?.length) return from.levels.map((l) => ({ level: l.level as 1 | 2 | 3, texts: l.texts }));
  return [];
}
/** Syllables already taught up to a fluency level (for unseen decoding sets). */
export function taughtSyllablesForLevel(level: number): string[] {
  const pool = new Set<string>();
  content.arabicWords.filter((w) => w.level <= level).forEach((w) => {
    const syl = (w as unknown as AnyRec).syllables as string[] | undefined;
    (syl ?? splitSyllables(w.word)).forEach((s) => { if (s.trim()) pool.add(s.trim()); });
  });
  return [...pool];
}
export interface EnListeningItem { id: string; kind: string; audioText: string; prompt: string; options: string[]; answer: string }
export interface EnDialogue { id: string; turns: { speaker: string; text: string }[]; prompt: string; options: string[]; answer: string }
export function getEnglishDialogues(): { listening: EnListeningItem[]; dialogues: EnDialogue[] } {
  const from = c.englishDialogues as { listening?: EnListeningItem[]; dialogues?: EnDialogue[] } | undefined;
  return { listening: from?.listening ?? [], dialogues: from?.dialogues ?? [] };
}
export interface EnSentenceBuild { id: string; target: string; scrambled: string[]; words: string[] }
export interface EnWritingPrompt { id: string; promptEn: string; promptAr: string; wordBank: string[]; minWords: number; example: string }
export interface EnDecodingSet { id: string; skillId: string; taughtGraphemes: string[]; words: { word: string; graphemes: string[]; isSightWord: boolean }[] }
export interface EnReviewSet { id: string; coversStages: string[]; words: string[]; sentences: string[] }
export function getEnglishProduction(): { sentenceBuilding: EnSentenceBuild[]; writingPrompts: EnWritingPrompt[]; decodingSets: EnDecodingSet[]; sightWords: { word: string; sentence: string; isSightWord?: boolean }[]; reviewSets: EnReviewSet[] } {
  const from = c.englishProduction as { sentenceBuilding?: EnSentenceBuild[]; writingPrompts?: EnWritingPrompt[]; decodingSets?: EnDecodingSet[]; sightWords?: { word: string; sentence: string; isSightWord?: boolean }[]; reviewSets?: EnReviewSet[] } | undefined;
  return {
    sentenceBuilding: from?.sentenceBuilding ?? [],
    writingPrompts: from?.writingPrompts ?? [],
    decodingSets: from?.decodingSets ?? [],
    sightWords: from?.sightWords ?? [],
    reviewSets: from?.reviewSets ?? [],
  };
}

export const GAME_SKILL_TITLES: Record<string, string> = {
  'letter-hunter': 'تمييز الحروف العربية وأصواتها',
  'word-builder': 'دمج المقاطع وبناء الكلمات',
  memory: 'مطابقة الحرف بصوته والكلمة بصورتها',
  'number-train': 'ترتيب الأعداد والقيمة المكانية والكسور',
  shop: 'الجمع والنقود وحساب الباقي',
  maze: 'أسئلة من مهاراتك الحالية والمراجعات المستحقة',
  daily: 'مزيج من المراجعات والمهارات التي تحتاج تقوية',
  'phonics-feed': 'دمج المقاطع وقراءة كلمات قابلة للفكّ',
};
