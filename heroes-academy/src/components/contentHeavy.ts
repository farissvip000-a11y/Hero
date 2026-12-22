// Heavy content packs (Round 7 bundle split): imported only by the route
// screens that need them, so Metro keeps these JSON packs in route chunks
// instead of the entry bundle. Light skill/letter helpers stay in
// contentAdapter.ts.
import arabicPhonicsJson from '../content/arabic-phonics.json';
import dictationJson from '../content/dictation.json';
import wordProblemsJson from '../content/word-problems.json';
import englishPhonicsJson from '../content/english-phonics.json';
import englishReadingJson from '../content/english-reading.json';
import englishWritingJson from '../content/english-writing.json';
import storiesJson from '../content/stories.json';
import arabicWordsJson from '../content/arabic-words.json';
import arabicFluencyJson from '../content/arabic-fluency.json';
import englishDialoguesJson from '../content/english-dialogues.json';
import englishProductionJson from '../content/english-production.json';
import mathExercisesJson from '../content/math-exercises.json';
import englishTopicsJson from '../content/english-topics.json';
import { splitSyllables } from './engineAdapter';

type AnyRec = Record<string, unknown>;
const c = {
  arabicPhonics: arabicPhonicsJson, dictation: dictationJson, wordProblems: wordProblemsJson,
  englishPhonics: englishPhonicsJson, englishReading: englishReadingJson, englishWriting: englishWritingJson,
  arabicFluency: arabicFluencyJson, englishDialogues: englishDialoguesJson, englishProduction: englishProductionJson,
} as unknown as AnyRec;
const content = { stories: storiesJson, arabicWords: arabicWordsJson } as unknown as {
  stories: { id: string; title: string; emoji: string; sentences: string[]; question: string; options: string[]; answer: string }[];
  arabicWords: { id: string; word: string; level: number; emoji: string }[];
};

// ---------- الصوتيات العربية ----------
export interface PhonicsDrill { id: string; type: string; promptAr: string; audioText?: string; options: string[]; answer: string; hintAr?: string }
export interface PhonicsStage { id: string; skillId: string; titleAr: string; descriptionAr: string; drills: PhonicsDrill[]; teachesFeatures?: string[]; exposureKind?: string; exposureLabelAr?: string }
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
export interface ArabicWord { id: string; word: string; level: number; emoji: string; letters: string[] }
export function getArabicWords(): ArabicWord[] {
  return content.arabicWords as unknown as ArabicWord[];
}
export interface MathExercise { id: string; skill: string; prompt: string; visual?: string; options: number[]; answer: number }
export function getMathExercises(): MathExercise[] {
  return mathExercisesJson as unknown as MathExercise[];
}
export interface EnglishTopic { id: string; title: string; emoji: string; items: { word: string; arabic: string; emoji?: string }[] }
export function getEnglishTopics(): EnglishTopic[] {
  return englishTopicsJson as unknown as EnglishTopic[];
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
