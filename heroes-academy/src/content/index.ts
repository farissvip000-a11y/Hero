// سجل المحتوى المركزي (خفيف فقط — الجولة 7): الحزم الثقيلة تُحمَّل عند
// الطلب عبر src/components/contentHeavy.ts حتى لا تدخل حزمة الدخول.
// إضافة عالم أو لعبة = سطر واحد هنا + شاشة.
import type { World, GameInfo } from './types';
import arabicLetters from './arabic-letters.json';
import englishLetters from './english-letters.json';
import harakat from './harakat.json';
import skills from './skills.json';
import similarLetters from './similar-letters.json';
import curriculum from './curriculum.json';

export const content = { arabicLetters, englishLetters, harakat, skills, similarLetters, curriculum };

export { worlds, games } from './worlds';
