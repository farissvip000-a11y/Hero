// Cycle 3 (native): APK ships content inside the app bundle — require
// the source JSONs directly (no network, fully offline). The web build
// uses loader.web.ts (fetched packs) instead; Metro platform resolution
// keeps these requires out of the web bundle.
import arabicLetters from './arabic-letters.json';
import arabicWords from './arabic-words.json';
import harakat from './harakat.json';
import arabicPhonics from './arabic-phonics.json';
import similarLetters from './similar-letters.json';
import dictation from './dictation.json';
import arabicFluency from './arabic-fluency.json';
import mathExercises from './math-exercises.json';
import wordProblems from './word-problems.json';
import englishLetters from './english-letters.json';
import englishTopics from './english-topics.json';
import englishPhonics from './english-phonics.json';
import englishReading from './english-reading.json';
import englishWriting from './english-writing.json';
import englishDialogues from './english-dialogues.json';
import englishProduction from './english-production.json';
import curriculum from './curriculum.json';
import curriculumArabic from './curriculum-arabic.json';
import curriculumMath from './curriculum-math.json';
import weeklyPlan from './weekly-plan.json';
import stories from './stories.json';
import skills from './skills.json';
import phonicsGames from './phonics-games.json';
import lessonIndex from './recovery/lessons/index.json';

interface RequireContext { keys(): string[]; (key: string): unknown }
declare const require: { context: (dir: string, recursive: boolean, re: RegExp) => RequireContext };

const cache = new Map<string, unknown>(Object.entries({
  arabicLetters, arabicWords, harakat, arabicPhonics, similarLetters, dictation, arabicFluency,
  mathExercises, wordProblems, englishLetters, englishTopics, englishPhonics, englishReading,
  englishWriting, englishDialogues, englishProduction, curriculum, curriculumArabic,
  curriculumMath, weeklyPlan, stories, skills, phonicsGames,
}));

const lessonsCtx = require.context('./recovery/lessons', false, /\.json$/);
const docs: Record<string, unknown> = {};
for (const key of lessonsCtx.keys()) {
  docs[key.replace(/^\.\//, '').replace(/\.json$/, '')] = lessonsCtx(key);
}
const recoveryPack = { index: lessonIndex as { lessons: string[] }, docs };

export function contentLoaded(): boolean { return true; }
export function getContentKey<T = unknown>(key: string): T | undefined {
  return cache.get(key) as T | undefined;
}
export function getRecoveryPack(): { index: { lessons: string[] }; docs: Record<string, unknown> } {
  return recoveryPack;
}
export async function loadContentPacks(): Promise<void> { /* bundled: nothing to fetch */ }
