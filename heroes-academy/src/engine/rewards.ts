export interface Achievement { id: string; title: string; emoji: string; test: (xp: number, mastered: number) => boolean; }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-steps', title: 'أول خطوات', emoji: '👣', test: (xp) => xp >= 10 },
  { id: 'letter-hero', title: 'بطل الحروف', emoji: '🔤', test: (_xp, m) => m >= 5 },
  { id: 'number-star', title: 'نجم الأرقام', emoji: '🔢', test: (xp) => xp >= 100 },
  { id: 'reader', title: 'القارئ الصغير', emoji: '📖', test: (xp) => xp >= 200 },
  { id: 'golden-hero', title: 'البطل الذهبي', emoji: '🏆', test: (xp) => xp >= 400 },
  { id: 'academy-legend', title: 'أسطورة الأكاديمية', emoji: '👑', test: (xp) => xp >= 1000 },
];
export const SHOP_ITEMS = [
  { id: 'hat', title: 'قبعة البطل', emoji: '🎩', price: 5 },
  { id: 'cape', title: 'عباءة حمراء', emoji: '🦸', price: 10 },
  { id: 'glasses', title: 'نظارة النجوم', emoji: '🕶️', price: 8 },
  { id: 'bg-space', title: 'خلفية الفضاء', emoji: '🚀', price: 15 },
  { id: 'bg-sea', title: 'خلفية البحر', emoji: '🌊', price: 15 },
] as const;
