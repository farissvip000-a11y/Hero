// سجل المحتوى المركزي: الشاشات تقرأ من هنا. إضافة عالم أو لعبة = سطر واحد هنا + شاشة.
import type { World, GameInfo } from './types';
import arabicLetters from './arabic-letters.json';
import englishLetters from './english-letters.json';
import mathExercises from './math-exercises.json';
import stories from './stories.json';
import harakat from './harakat.json';
import arabicWords from './arabic-words.json';
import englishTopics from './english-topics.json';

export const content = { arabicLetters, englishLetters, mathExercises, stories, harakat, arabicWords, englishTopics };

export const worlds: World[] = [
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
];
