// Book-order data (meeting 004): subjects.json is generated from
// structures.json by scripts/build-book-index.py — screens render it as-is,
// never re-sort. Imported only by subject/lesson routes (async chunks),
// never by the home entry (home uses subjects-meta.json).
import subjectsDoc from './subjects.json';
import foundationDoc from './foundation.json';

export interface BookChild {
  id: string; titleAr: string; kind: string;
  status: 'built' | 'coming'; route: string | null;
}
export interface BookLesson {
  id: string; unit: number; n: number; bookOrder: number;
  titleAsPrinted: string; page: number | null; kind: string;
  status: 'built' | 'coming'; route: string | null; aliases: string[];
  functionBookmap?: string | null; children?: BookChild[];
}
export interface BookUnit { n: number; titleAsPrinted: string; page: number | null; lessons: BookLesson[] }
export interface BookSubject {
  id: string; titleAr: string; icon: string; color: string;
  lessonCount: number; builtCount: number; units: BookUnit[];
}

export const BOOK_SUBJECTS = (subjectsDoc as { subjects: BookSubject[] }).subjects;
export const FOUNDATION = (foundationDoc as {
  subjects: Record<string, { id: string; titleAr: string; route: string }[]>;
}).subjects;

export function bookSubject(id: string | undefined): BookSubject {
  return BOOK_SUBJECTS.find((s) => s.id === id) ?? BOOK_SUBJECTS[0];
}
export function flatLessons(subject: BookSubject): BookLesson[] {
  return subject.units.flatMap((u) => u.lessons);
}
/** Find a book entry by any of its ids (canonical or legacy alias). */
export function findBookLesson(routeId: string): { subject: BookSubject; lesson: BookLesson } | null {
  for (const subject of BOOK_SUBJECTS) {
    for (const lesson of flatLessons(subject)) {
      if (lesson.id === routeId || lesson.aliases.includes(routeId) ||
          lesson.route === `/curriculum/${routeId}` || lesson.route === `/recovery/lesson/${routeId}`) {
        return { subject, lesson };
      }
    }
  }
  return null;
}
/** Next built lesson after this one in textbook order (same subject). */
export function nextBuiltLesson(subject: BookSubject, lesson: BookLesson): BookLesson | null {
  const flat = flatLessons(subject);
  const i = flat.findIndex((l) => l.id === lesson.id);
  return flat.slice(i + 1).find((l) => l.status === 'built' && l.route) ?? null;
}
