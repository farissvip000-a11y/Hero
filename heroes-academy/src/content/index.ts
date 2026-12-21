// سجل المحتوى المركزي: الشاشات تقرأ من هنا. إضافة عالم أو لعبة = سطر واحد هنا + شاشة.
// Cycle 3: بيانات المحتوى تُجلب كحزم JSON منفصلة لكل مادة (loader.web.ts)
// وتُقرأ هنا عبر getters بعد إقلاع التطبيق (bootstrap في _layout) —
// الواجهة المتزامنة للشاشات لم تتغير، لكن JSON خرج من حزمة JS.
import type { World, GameInfo } from './types';
import { getContentKey } from './loader';
// Type-only JSON imports: preserve the exact inferred shapes screens
// relied on, without bundling the data (type imports are erased).
import type arabicLettersJson from './arabic-letters.json';
import type englishLettersJson from './english-letters.json';
import type mathExercisesJson from './math-exercises.json';
import type storiesJson from './stories.json';
import type harakatJson from './harakat.json';
import type arabicWordsJson from './arabic-words.json';
import type englishTopicsJson from './english-topics.json';
import type skillsJson from './skills.json';
import type arabicPhonicsJson from './arabic-phonics.json';
import type similarLettersJson from './similar-letters.json';
import type dictationJson from './dictation.json';
import type wordProblemsJson from './word-problems.json';
import type englishPhonicsJson from './english-phonics.json';
import type englishReadingJson from './english-reading.json';
import type englishWritingJson from './english-writing.json';
import type arabicFluencyJson from './arabic-fluency.json';
import type englishDialoguesJson from './english-dialogues.json';
import type englishProductionJson from './english-production.json';
import type curriculumJson from './curriculum.json';
import type phonicsGamesJson from './phonics-games.json';

function key<T>(name: string): T {
  return getContentKey<T>(name) as T;
}

export const content = {
  get arabicLetters() { return key<typeof arabicLettersJson>('arabicLetters'); },
  get englishLetters() { return key<typeof englishLettersJson>('englishLetters'); },
  get mathExercises() { return key<typeof mathExercisesJson>('mathExercises'); },
  get stories() { return key<typeof storiesJson>('stories'); },
  get harakat() { return key<typeof harakatJson>('harakat'); },
  get arabicWords() { return key<typeof arabicWordsJson>('arabicWords'); },
  get englishTopics() { return key<typeof englishTopicsJson>('englishTopics'); },
  get skills() { return key<typeof skillsJson>('skills'); },
  get arabicPhonics() { return key<typeof arabicPhonicsJson>('arabicPhonics'); },
  get similarLetters() { return key<typeof similarLettersJson>('similarLetters'); },
  get dictation() { return key<typeof dictationJson>('dictation'); },
  get wordProblems() { return key<typeof wordProblemsJson>('wordProblems'); },
  get englishPhonics() { return key<typeof englishPhonicsJson>('englishPhonics'); },
  get englishReading() { return key<typeof englishReadingJson>('englishReading'); },
  get englishWriting() { return key<typeof englishWritingJson>('englishWriting'); },
  get arabicFluency() { return key<typeof arabicFluencyJson>('arabicFluency'); },
  get englishDialogues() { return key<typeof englishDialoguesJson>('englishDialogues'); },
  get englishProduction() { return key<typeof englishProductionJson>('englishProduction'); },
  get curriculum() { return key<typeof curriculumJson>('curriculum'); },
  get phonicsGames() { return key<typeof phonicsGamesJson>('phonicsGames'); },
};

export const worlds: World[] = [
  { id: 'curriculum', route: '/curriculum', emoji: '📚', title: 'منهج الصف الرابع', desc: 'وحدات الكتاب: عربي ورياضيات' },
  { id: 'arabic', route: '/arabic', emoji: '🔤', title: 'عالم العربية', desc: 'حروف وكلمات وقصص' },
  { id: 'math', route: '/math', emoji: '🔢', title: 'مدينة الأرقام', desc: 'عدّ وجمع وطرح' },
  { id: 'english', route: '/english', emoji: '🌍', title: 'English Adventure', desc: 'Letters and words' },
  { id: 'games', route: '/games', emoji: '🎮', title: 'مركز الألعاب', desc: 'العب وتعلّم' },
];

export const games: GameInfo[] = [
  { id: 'letter-hunter', route: '/games/letter-hunter', emoji: '🎯', title: 'صائد الحروف', skill: 'arabic-letters' },
  { id: 'word-builder', route: '/games/word-builder', emoji: '🧩', title: 'تركيب الكلمات', skill: 'arabic-words' },
  { id: 'memory', route: '/games/memory', emoji: '🃏', title: 'لعبة الذاكرة', skill: 'arabic-letters' },
  { id: 'number-train', route: '/games/number-train', emoji: '🚆', title: 'قطار الأرقام', skill: 'numbers-0-20' },
  { id: 'shop', route: '/games/shop', emoji: '🏪', title: 'متجر الأرقام', skill: 'addition' },
  { id: 'maze', route: '/games/maze', emoji: '🌀', title: 'متاهة الأبطال', skill: 'mixed' },
  { id: 'daily', route: '/games/daily', emoji: '📅', title: 'التحدي اليومي', skill: 'mixed' },
  { id: 'phonics-feed', route: '/games/phonics-feed', emoji: '🦸', title: 'أطعم البطل بالمقاطع', skill: 'ar-blending' },
];
