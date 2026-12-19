// أنواع المحتوى — لإضافة محتوى جديد عدّل ملفات JSON فقط، دون لمس الشاشات.
export interface ArabicLetter { id: string; letter: string; name: string; word: string; emoji: string; sound: string; audioKey: string; connectsAfter?: boolean; forms?: { isolated: string; initial: string; medial: string; final: string }; harakat?: Record<string, string>; examples?: string[]; exercises?: { type: string; prompt: string; answer: string; audioKey?: string }[]; dots: number; similarShape: string[]; similarSound: string[]; soundExample: string; audioKeySound: string; }
export interface EnglishLetter { id: string; upper: string; lower: string; word: string; emoji: string; sound: string; audioKey: string; }
export interface MathExercise { id: string; skill: string; type: string; prompt: string; visual?: string; answer: number; options: number[]; }
export interface Story { id: string; title: string; emoji: string; sentences: string[]; question: string; options: string[]; answer: string; exercises?: { type: string; prompt: string; answer: string[] }[]; level: 1 | 2 | 3; sentencesDiacritized: string[]; questions: StoryQuestion[]; characters: string[]; place: string; fullyDiacritized?: boolean; }
export interface World { id: string; route: string; emoji: string; title: string; desc: string; }
export interface GameInfo { id: string; route: string; emoji: string; title: string; skill: string; }
export interface HarakaLesson { id: string; title: string; symbol: string; explanation: string; examples: string[]; exercises: { type: string; prompt: string; options: string[]; answer: string }[]; }
export interface ArabicWord { id: string; word: string; level: number; emoji: string; letters: string[]; exercises: { type: string; prompt: string; answer: string }[]; phoneticLevel: 1 | 2 | 3; meaningAr: string; exampleAr: string; sudanese: boolean; syllables: string[]; }
export interface EnglishTopic { id: string; title: string; items: { word: string; arabic: string; emoji: string; audioKey: string; example: string }[]; }

// ---- Round 1 additions ----
export interface Skill { id: string; domain: 'arabic' | 'math' | 'english'; titleAr: string; order: number; prerequisites: string[]; route: string; descriptionAr: string; legacyIds?: string[]; }
export type ArabicPhonicsDrillType = 'sound-awareness' | 'discrimination' | 'analysis' | 'blend' | 'decode';
export interface ArabicPhonicsDrill { id: string; type: ArabicPhonicsDrillType; promptAr: string; audioText?: string; options: string[]; answer: string; hintAr: string; }
export interface ArabicPhonicsStage { id: string; skillId: string; titleAr: string; descriptionAr: string; drills: ArabicPhonicsDrill[]; }
export interface ArabicPhonics { stages: ArabicPhonicsStage[]; }
export interface SimilarLetterDrill { id: string; promptAr: string; options: string[]; answer: string; }
export interface SimilarLetterGroup { id: string; letters: string[]; noteAr: string; drills: SimilarLetterDrill[]; }
export interface SimilarLetters { shapeGroups: SimilarLetterGroup[]; soundGroups: SimilarLetterGroup[]; }
export interface DictationItem { id: string; word: string; audioText: string; hintAr: string; }
export interface Dictation { levels: { level: 1 | 2 | 3; items: DictationItem[] }[]; }
export interface WordProblem { id: string; skillId: 'math-word-problems'; textAr: string; a: number; b: number; op: '+' | '-' | '*' | '/'; answer: number; stepsAr: [string, string, string, string]; distractors: number[]; }
export type EnglishPhonicsDrillType = 'sound' | 'blend' | 'segment' | 'read' | 'listen-choose';
export interface EnglishPhonicsDrill { id: string; type: EnglishPhonicsDrillType; prompt: string; audioText?: string; options: string[]; answer: string; }
export interface EnglishPhonicsStage { id: string; skillId: string; title: string; drills: EnglishPhonicsDrill[]; }
export interface EnglishPhonics { stages: EnglishPhonicsStage[]; sightWords: { word: string; sentence: string }[]; }
export interface EnglishReadingQuestion { id: string; type?: EnglishReadingQuestionType; prompt: string; options: string[]; answer: string; }
export interface EnglishReadingText { id: string; title: string; sentences: string[]; wordCount?: number; targetPhonics?: string; questions: EnglishReadingQuestion[]; }
export interface EnglishReading { levels: { level: 1 | 2 | 3; texts: EnglishReadingText[] }[]; }
export type EnglishWritingType = 'copy-letter' | 'copy-word' | 'build-sentence' | 'pronoun' | 'verb-be' | 'singular-plural' | 'question-word';
export interface EnglishWritingExercise { id: string; type: EnglishWritingType; prompt: string; options?: string[]; answer: string; hint?: string; }
export interface EnglishWriting { exercises: EnglishWritingExercise[]; }
export interface StoryQuestion { id: string; type: 'direct' | 'inference' | 'order' | 'character' | 'place'; promptAr: string; options: string[]; answer: string; }

// ---- Round 2 additions ----
export interface FluencyQuestion { id: string; type: 'direct' | 'inference' | 'vocab' | 'sequence'; promptAr: string; options: string[]; answer: string; }
export interface ArabicFluencyText { id: string; titleAr: string; sentencesDiacritized: string[]; sentencesPlain: string[]; wordCount: number; targetSounds: string[]; newWords: string[]; unseen: boolean; questions: FluencyQuestion[]; }
export interface ArabicFluency { levels: { level: 1 | 2 | 3; texts: ArabicFluencyText[] }[]; }
export type EnglishReadingQuestionType = 'literal' | 'inference' | 'vocab' | 'sequence';
export interface EnglishListeningItem { id: string; kind: 'instruction' | 'sentence'; audioText: string; prompt: string; options: string[]; answer: string; }
export interface EnglishDialogue { id: string; turns: { speaker: string; text: string }[]; prompt: string; options: string[]; answer: string; }
export interface EnglishDialogues { listening: EnglishListeningItem[]; dialogues: EnglishDialogue[]; }
export interface EnglishSentenceBuild { id: string; target: string; scrambled: string[]; words: string[]; }
export interface EnglishWritingPrompt { id: string; promptEn: string; promptAr: string; wordBank: string[]; minWords: number; example: string; }
export interface EnglishDecodingWord { word: string; graphemes: string[]; isSightWord: boolean; }
export interface EnglishDecodingSet { id: string; skillId: string; taughtGraphemes: string[]; words: EnglishDecodingWord[]; }
export interface EnglishReviewSet { id: string; coversStages: string[]; words: string[]; sentences: string[]; }
export interface EnglishProduction { sentenceBuilding: EnglishSentenceBuild[]; writingPrompts: EnglishWritingPrompt[]; decodingSets: EnglishDecodingSet[]; sightWords: { word: string; sentence: string; isSightWord: boolean }[]; reviewSets: EnglishReviewSet[]; }

// ---- Curriculum (Sudanese grade 4) ----
export interface CurriculumVocab { word: string; meaningAr: string; exampleAr: string; }
export interface CurriculumQuestion { id: string; promptAr: string; options: string[]; answer: string; }
export interface PoemVerse { hemistich1: string; hemistich2: string; diacritized: string; plain: string; }
export interface CurriculumArabicLesson {
  id: string; title: string; kind: 'reading' | 'poem';
  poetAr?: string; sourceAr?: string;
  verses?: PoemVerse[];
  sentencesDiacritized: string[]; sentencesPlain: string[]; wordCount: number;
  vocab: CurriculumVocab[]; questions: CurriculumQuestion[];
  dictation: { sentence: string; audioText: string }; expressionAr: string;
}
export interface CurriculumArabicUnit { id: string; title: string; emoji: string; lessons: CurriculumArabicLesson[]; }
export interface GrammarDrill { id: string; promptAr: string; options: string[]; answer: string; }
export interface GrammarTopic { id: string; title: string; explanationAr: string; drills: GrammarDrill[]; }
export interface CurriculumArabic { units: CurriculumArabicUnit[]; grammar: GrammarTopic[]; }
export interface CurriculumMathExercise { id: string; prompt: string; answer: number; options: number[]; skill: string; explanationAr: string; }
export interface CurriculumMathLesson { id: string; title: string; skillId: string; explanationAr: string; exercises: CurriculumMathExercise[]; }
export interface CurriculumMathUnit { id: string; title: string; emoji: string; lessons: CurriculumMathLesson[]; }
export interface CurriculumWordProblem { id: string; unitId: string; textAr: string; answer: number; options: number[]; skillId: string; }
export interface CurriculumMath { units: CurriculumMathUnit[]; wordProblems: CurriculumWordProblem[]; }
export interface CurriculumPathUnit { id: string; title: string; emoji: string; lessonIds: string[]; }
export interface CurriculumPath { id: string; title: string; arabicUnits: CurriculumPathUnit[]; mathUnits: CurriculumPathUnit[]; grammarIds: string[]; }
