// Light navigation data (Round 7 bundle split): no content packs here,
// so the home route never pulls lesson JSON into the entry bundle.
import type { World, GameInfo } from './types';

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
];
