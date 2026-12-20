// Cycle 2: curriculum book JSONs live outside the shared content index
// so Metro keeps them in the curriculum route chunks instead of the
// initial bundle (704KB of transformed source). Only curriculum routes
// import this module. Source of truth stays the JSON files themselves.
import curriculumArabic from './curriculum-arabic.json';
import curriculumMath from './curriculum-math.json';
import weeklyPlan from './weekly-plan.json';

export const curriculumContent = { curriculumArabic, curriculumMath, weeklyPlan };
