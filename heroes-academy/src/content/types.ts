// أنواع المحتوى — لإضافة محتوى جديد عدّل ملفات JSON فقط، دون لمس الشاشات.
export interface ArabicLetter { id: string; letter: string; name: string; word: string; emoji: string; sound: string; audioKey: string; }
export interface EnglishLetter { id: string; upper: string; lower: string; word: string; emoji: string; sound: string; audioKey: string; }
export interface MathExercise { id: string; skill: string; type: string; prompt: string; visual?: string; answer: number; options: number[]; }
export interface Story { id: string; title: string; emoji: string; sentences: string[]; question: string; options: string[]; answer: string; }
export interface World { id: string; route: string; emoji: string; title: string; desc: string; }
export interface GameInfo { id: string; route: string; emoji: string; title: string; skill: string; }
export interface HarakaLesson { id: string; title: string; symbol: string; explanation: string; examples: string[]; exercises: { type: string; prompt: string; options: string[]; answer: string }[]; }
export interface ArabicWord { id: string; word: string; level: number; emoji: string; letters: string[]; exercises: { type: string; prompt: string; answer: string }[]; }
export interface EnglishTopic { id: string; title: string; items: { word: string; arabic: string; emoji: string; audioKey: string }[]; }
