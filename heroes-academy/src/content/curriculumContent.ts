// Cycle 3: curriculum book JSONs ship in the fetched "curriculum"
// content pack (public/content/), not in any JS chunk. Getters read the
// loader cache after bootstrap; only curriculum routes import this.
import { getContentKey } from './loader';
import type curriculumArabicJson from './curriculum-arabic.json';
import type curriculumMathJson from './curriculum-math.json';
import type weeklyPlanJson from './weekly-plan.json';

export const curriculumContent = {
  get curriculumArabic() { return getContentKey<typeof curriculumArabicJson>('curriculumArabic'); },
  get curriculumMath() { return getContentKey<typeof curriculumMathJson>('curriculumMath'); },
  get weeklyPlan() { return getContentKey<typeof weeklyPlanJson>('weeklyPlan'); },
};
