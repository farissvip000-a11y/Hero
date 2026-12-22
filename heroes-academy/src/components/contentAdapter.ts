// محوّل المحتوى: يقرأ محتوى المحتوى الحقيقي (مهارات، صوتيات، إملاء...)
// ويطبع أشكاله للشاشات، مع ربط مهارات الرياضيات بمولّد التمارين.
import skillsJson from '../content/skills.json';
import arabicLettersJson from '../content/arabic-letters.json';
import englishLettersJson from '../content/english-letters.json';
import harakatJson from '../content/harakat.json';
import similarLettersJson from '../content/similar-letters.json';

// Round 7 bundle split: this module stays light (skills + letter names +
// similar-letter groups only). Heavy content packs live in contentHeavy.ts
// so route chunks carry them, not the entry bundle.
const content = { arabicLetters: arabicLettersJson, englishLetters: englishLettersJson, harakat: harakatJson } as unknown as {
  arabicLetters: { id: string; letter: string; name: string }[];
  englishLetters: { id: string; upper: string }[];
  harakat: { id: string; title: string }[];
};
import { splitSyllables, getMasteryState, emptyEvidence, type SkillEvidence } from './engineAdapter';

type AnyRec = Record<string, unknown>;
const c = { skills: skillsJson, similarLetters: similarLettersJson } as unknown as AnyRec;

export interface Skill { id: string; domain: 'arabic' | 'math' | 'english' | 'science' | 'ict'; titleAr: string; order: number; prerequisites: string[]; route: string; descriptionAr: string; legacyIds?: string[] }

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

export const GAME_SKILL_TITLES: Record<string, string> = {
  'letter-hunter': 'تمييز الحروف العربية وأصواتها',
  'word-builder': 'دمج المقاطع وبناء الكلمات',
  memory: 'مطابقة الحرف بصوته والكلمة بصورتها',
  'number-train': 'ترتيب الأعداد والقيمة المكانية والكسور',
  shop: 'الجمع والنقود وحساب الباقي',
  maze: 'أسئلة من مهاراتك الحالية والمراجعات المستحقة',
  daily: 'مزيج من المراجعات والمهارات التي تحتاج تقوية',
};
