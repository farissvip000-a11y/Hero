// Math foundation ladder (Fariss rule: logical progression from 1+1 upward,
// textbook method per topic; deputy pedagogy: concrete -> visual -> symbolic).
// The grade-4 curriculum path presents book units in order, but a lesson is
// gated until every prerequisite rung is proven (temp/stable mastered).
// Placement-proven rungs are skipped automatically via mastery states.

import type { MasteryStateName } from './mastery';

export interface LadderRung {
  id: string;
  titleAr: string;
  skillIds: string[];
  prereqRungs: string[];
  curriculumLessonIds: string[];
  /** Where the child practices this rung when it is missing. */
  practiceRoute: string;
  exampleAr: string;
}

export const MATH_LADDER: LadderRung[] = [
  { id: 'count-20', titleAr: 'العدّ حتى ٢٠ وربط العدد بالكمية', skillIds: ['math-counting'], prereqRungs: [], curriculumLessonIds: [], practiceRoute: '/math', exampleAr: 'نعدّ حبات التمر واحدة واحدة' },
  { id: 'bonds', titleAr: 'تركيب الأعداد وتفكيكها', skillIds: ['math-quantity-match'], prereqRungs: ['count-20'], curriculumLessonIds: [], practiceRoute: '/math', exampleAr: '٨ = ٥ + ٣' },
  { id: 'add-10', titleAr: 'الجمع حتى ١٠ (من ١+١)', skillIds: ['math-add-concrete'], prereqRungs: ['bonds'], curriculumLessonIds: [], practiceRoute: '/math', exampleAr: '١ + ١ = ٢ ثم ٤ + ٣ = ٧' },
  { id: 'add-20', titleAr: 'الجمع حتى ٢٠', skillIds: ['math-add-concrete'], prereqRungs: ['add-10'], curriculumLessonIds: [], practiceRoute: '/math', exampleAr: '٩ + ٦ = ١٥' },
  { id: 'add-2digit', titleAr: 'جمع عددين من منزلتين', skillIds: ['math-add-concrete'], prereqRungs: ['add-20'], curriculumLessonIds: [], practiceRoute: '/math', exampleAr: '٣٤ + ٢٥' },
  { id: 'add-carry', titleAr: 'الجمع مع الحمل (إعادة التجميع)', skillIds: ['math-add-carry'], prereqRungs: ['add-2digit'], curriculumLessonIds: [], practiceRoute: '/math', exampleAr: '٤٧ + ٣٨ بالمكعبات ثم جدول المنازل' },
  { id: 'sub-20', titleAr: 'الطرح حتى ٢٠', skillIds: ['math-add-concrete'], prereqRungs: ['add-20'], curriculumLessonIds: [], practiceRoute: '/math', exampleAr: '١٥ − ٧ = ٨' },
  { id: 'sub-borrow', titleAr: 'الطرح مع الاستلاف', skillIds: ['math-sub-borrow'], prereqRungs: ['sub-20', 'add-carry'], curriculumLessonIds: [], practiceRoute: '/math', exampleAr: '٥٢ − ٢٧ بتفكيك العشرات' },
  { id: 'place-value', titleAr: 'الآحاد والعشرات والمئات (القيمة المنزلية)', skillIds: ['math-place-value'], prereqRungs: ['add-2digit'], curriculumLessonIds: [], practiceRoute: '/math', exampleAr: '٣٤ = ٣ عشرات و٤ آحاد' },
  { id: 'large-numbers', titleAr: 'الأعداد الكبيرة: عشرات الألوف والملايين', skillIds: ['math-large-numbers'], prereqRungs: ['place-value', 'add-carry', 'sub-borrow'], curriculumLessonIds: ['m1-1', 'm1-2', 'm1-3'], practiceRoute: '/curriculum/m1-1', exampleAr: 'جدول المنازل والعدّاد كما في الكتاب' },
  { id: 'compare', titleAr: 'مقارنة الأعداد وترتيبها', skillIds: ['math-large-numbers'], prereqRungs: ['large-numbers'], curriculumLessonIds: ['m1-4'], practiceRoute: '/curriculum/m1-4', exampleAr: 'نعدّ المنازل ثم نقارن من اليسار' },
  { id: 'prime-evenodd', titleAr: 'الأعداد الأولية والزوجية والفردية', skillIds: ['math-large-numbers'], prereqRungs: ['compare'], curriculumLessonIds: ['m1-5', 'm1-6'], practiceRoute: '/curriculum/m1-5', exampleAr: 'نلوّن مضاعفات الأعداد في الجدول' },
  { id: 'tables', titleAr: 'جداول الضرب (مجموعات متساوية)', skillIds: ['math-multiplication'], prereqRungs: ['add-20'], curriculumLessonIds: [], practiceRoute: '/math', exampleAr: '٣ مجموعات في كل منها ٤' },
  { id: 'mul-multi', titleAr: 'ضرب الأعداد الكبيرة', skillIds: ['math-multiplication'], prereqRungs: ['tables', 'large-numbers'], curriculumLessonIds: ['m2-1'], practiceRoute: '/curriculum/m2-1', exampleAr: 'مصفوفات ثم ضرب مطوّل' },
  { id: 'division', titleAr: 'القسمة بالتوزيع ثم القسمة المطوّلة', skillIds: ['math-division'], prereqRungs: ['tables', 'sub-borrow'], curriculumLessonIds: ['m2-10', 'm2-11'], practiceRoute: '/curriculum/m2-10', exampleAr: 'نوزع البرتقال بالتساوي ثم نقسم مطوّلًا' },
  { id: 'divisibility', titleAr: 'قابلية القسمة على ٢ و٣ و٥ و١٠', skillIds: ['math-divisibility'], prereqRungs: ['division'], curriculumLessonIds: ['m2-2', 'm2-3', 'm2-4', 'm2-5', 'm2-6'], practiceRoute: '/curriculum/m2-2', exampleAr: 'نلاحظ النمط في جداول الضرب' },
  { id: 'factors', titleAr: 'التحليل إلى عوامل أولية وق.م.أ وم.م.أ', skillIds: ['math-factors'], prereqRungs: ['divisibility'], curriculumLessonIds: ['m2-7', 'm2-8', 'm2-9'], practiceRoute: '/curriculum/m2-7', exampleAr: 'شجرة العوامل' },
  { id: 'fractions', titleAr: 'الكسور العادية: المفهوم والجمع والطرح', skillIds: ['math-fractions'], prereqRungs: ['division', 'compare'], curriculumLessonIds: ['m4-1', 'm4-2', 'm4-3', 'm4-4'], practiceRoute: '/curriculum/m4-1', exampleAr: 'أجزاء متساوية من رغيف ثم خط الأعداد' },
  { id: 'capacity', titleAr: 'قياس السعة والمكاييل السودانية', skillIds: ['math-capacity', 'math-measurement'], prereqRungs: ['mul-multi', 'division'], curriculumLessonIds: ['m3-1', 'm3-2'], practiceRoute: '/curriculum/m3-1', exampleAr: 'أوعية مدرّجة ومكاييل السوق' },
  { id: 'ratio', titleAr: 'النسبة: مقارنة مجموعتين', skillIds: ['math-ratio'], prereqRungs: ['fractions', 'factors'], curriculumLessonIds: ['m5-1', 'm5-2', 'm5-3', 'm5-4'], practiceRoute: '/curriculum/m5-1', exampleAr: 'مقارنة عدد الأولاد والبنات' },
  { id: 'geometry', titleAr: 'الهندسة: الزوايا والأشكال والدائرة', skillIds: ['math-geometry', 'math-angles'], prereqRungs: ['place-value'], curriculumLessonIds: ['m6-1', 'm6-2', 'm6-3', 'm6-4', 'm6-5', 'm6-6', 'm6-7', 'm6-8', 'm6-9', 'm6-10', 'm6-11', 'm6-12', 'm6-13'], practiceRoute: '/curriculum/m6-1', exampleAr: 'مسطرة ومنقلة وفرجار كما في الكتاب' },
];

const BY_ID = new Map(MATH_LADDER.map((r) => [r.id, r]));
const LESSON_RUNG = new Map<string, string>();
for (const r of MATH_LADDER) for (const l of r.curriculumLessonIds) LESSON_RUNG.set(l, r.id);

export function isProven(state: MasteryStateName | undefined): boolean {
  return state === 'temp-mastered' || state === 'stable-mastered';
}

/** A rung is proven when all its skills are proven (placement can prove them). */
export function rungProven(rung: LadderRung, states: Record<string, MasteryStateName>): boolean {
  return rung.skillIds.every((s) => isProven(states[s]));
}

export function rungAvailable(rung: LadderRung, states: Record<string, MasteryStateName>): boolean {
  return rung.prereqRungs.every((p) => {
    const pr = BY_ID.get(p);
    return pr ? rungProven(pr, states) : false;
  });
}

/** First rung the child should work on now (not proven, prerequisites proven). */
export function nextRung(states: Record<string, MasteryStateName>): LadderRung | null {
  for (const r of MATH_LADDER) {
    if (!rungProven(r, states) && rungAvailable(r, states)) return r;
  }
  return null;
}

export interface LessonGate {
  allowed: boolean;
  rung: LadderRung | null;
  missingRungs: LadderRung[];
}

/** Curriculum math lesson gate: allowed only when every prerequisite rung is proven. */
export function lessonGate(lessonId: string, states: Record<string, MasteryStateName>): LessonGate {
  const rungId = LESSON_RUNG.get(lessonId);
  if (!rungId) return { allowed: true, rung: null, missingRungs: [] };
  const rung = BY_ID.get(rungId)!;
  const missing: LadderRung[] = [];
  const visit = (r: LadderRung) => {
    for (const p of r.prereqRungs) {
      const pr = BY_ID.get(p);
      if (!pr) continue;
      if (!rungProven(pr, states)) {
        visit(pr);
        if (!missing.some((m) => m.id === pr.id)) missing.push(pr);
      }
    }
  };
  visit(rung);
  return { allowed: missing.length === 0, rung, missingRungs: missing };
}
