// بنك أسئلة موحّد: يبني سؤالًا لأي مهارة حقيقية من المحتوى والمولّدات.
import { content } from '../content';
import { generateMathExercise } from './engineAdapter';
import { similarDistractors, genSkillFor, getSkill } from './contentAdapter';
// Round 7: heavy packs load through ONE async boundary (this module's
// init) so Metro keeps them out of the entry segment.
import { loadHeavyContent, type HeavyContent } from './heavyLoader';
let heavy: HeavyContent | null = null;
export async function initQuestionBank(): Promise<void> {
  if (!heavy) heavy = await loadHeavyContent();
}
const getArabicPhonicsStages = () => heavy?.getArabicPhonicsStages() ?? [];
const getEnglishPhonics = () => heavy?.getEnglishPhonics() ?? { stages: [], sightWords: [] };
const getStories = () => heavy?.getStories() ?? [];
const getArabicWords = () => heavy?.getArabicWords() ?? [];
const getEnglishTopics = () => heavy?.getEnglishTopics() ?? [];

export interface BankQuestion { skillId: string; promptAr: string; options: string[]; answer: string; audioText?: string; audioEnglish?: boolean; visual?: string }

function letterQuestion(skillId: string, seed: number): BankQuestion {
  const letter = content.arabicLetters.find((l) => l.id === skillId) ?? content.arabicLetters[seed % content.arabicLetters.length];
  const others = [...similarDistractors(letter.letter), ...content.arabicLetters.filter((l) => l.id !== letter.id).slice(seed % 6, (seed % 6) + 3).map((l) => l.letter)];
  const recId = skillId.startsWith('ar-0') || skillId.startsWith('ar-1') || skillId.startsWith('ar-2') ? 'ar-letter-names' : skillId;
  return { skillId: recId, promptAr: `اختر حرف ${letter.name}`, options: [...new Set([letter.letter, ...others])].slice(0, 4), answer: letter.letter, audioText: letter.name };
}

export function buildQuestionForSkill(skillId: string, seed: number, difficulty = 1): BankQuestion {
  const skill = getSkill(skillId);
  const id = skill?.id ?? skillId;
  if (id.startsWith('ar-letter') || id === 'ar-similar-letters' || id === 'ar-writing' || /^ar-\d+$/.test(skillId)) {
    return letterQuestion(skillId, seed);
  }
  if (['ar-short-vowels', 'ar-long-vowels', 'ar-sukoon', 'ar-shadda', 'ar-tanween'].includes(id)) {
    const h = content.harakat[seed % content.harakat.length];
    const ex = h.exercises[seed % h.exercises.length];
    return { skillId: id, promptAr: ex.prompt, options: ex.options, answer: ex.answer };
  }
  if (['ar-sound-awareness', 'ar-syllables', 'ar-blending'].includes(id)) {
    const drills = getArabicPhonicsStages().filter((st) => st.skillId === id).flatMap((st) => st.drills);
    const pool = drills.length ? drills : getArabicPhonicsStages().flatMap((st) => st.drills);
    const d = pool[seed % pool.length];
    return { skillId: id, promptAr: d.promptAr, options: d.options, answer: d.answer, audioText: d.audioText };
  }
  if (id.startsWith('ar-words')) {
    const level = id === 'ar-words-medium' ? 3 : 1;
    const words = getArabicWords().filter((w) => w.level === level);
    const w = words[seed % Math.max(words.length, 1)] ?? getArabicWords()[0];
    const others = getArabicWords().filter((x) => x.id !== w.id).slice(seed % 5, (seed % 5) + 3).map((x) => x.emoji);
    return { skillId: id, promptAr: `اقرأ الكلمة واختر صورتها: ${w.word}`, options: [w.emoji, ...others], answer: w.emoji };
  }
  if (id === 'ar-dictation') {
    const w = getArabicWords()[seed % getArabicWords().length];
    const others = getArabicWords().filter((x) => x.id !== w.id).slice(seed % 5, (seed % 5) + 3).map((x) => x.word);
    return { skillId: id, promptAr: 'اسمع الكلمة واختر كتابتها الصحيحة', options: [w.word, ...others], answer: w.word, audioText: w.word };
  }
  if (id.startsWith('ar-stories') || id === 'ar-sentences') {
    const level = id === 'ar-stories-l2' ? 2 : id === 'ar-stories-l3' ? 3 : 1;
    const all = getStories();
    const pool = all.filter((st) => st.level === level);
    const st = (pool.length ? pool : all)[seed % (pool.length || all.length)];
    const q = st.questions[0];
    return { skillId: id, promptAr: `${st.sentences.join(' ')} — ${q.promptAr}`, options: q.options, answer: q.answer };
  }
  if (skill?.domain === 'math' || id.startsWith('math-')) {
    const ex = generateMathExercise(genSkillFor(id), difficulty, seed * 7 + 3);
    return { skillId: id, promptAr: ex.prompt, options: ex.options.map(String), answer: String(ex.answer), visual: ex.visual };
  }
  if (id.startsWith('en-letter')) {
    const E = content.englishLetters[seed % content.englishLetters.length];
    const others = content.englishLetters.filter((x) => x.id !== E.id).slice(seed % 6, (seed % 6) + 3).map((x) => x.word);
    return { skillId: id, promptAr: `Which word starts with ${E.upper}?`, options: [E.word, ...others], answer: E.word, audioText: E.word, audioEnglish: true };
  }
  if (['en-short-vowels', 'en-long-vowels', 'en-cvc', 'en-digraphs', 'en-blends', 'en-sight-words'].includes(id)) {
    const drills = getEnglishPhonics().stages.filter((st) => st.skillId === id).flatMap((st) => st.drills);
    const pool = drills.length ? drills : getEnglishPhonics().stages.flatMap((st) => st.drills);
    const d = pool[seed % pool.length];
    return { skillId: id, promptAr: d.promptAr, options: d.options, answer: d.answer, audioText: d.audioText, audioEnglish: true };
  }
  if (id === 'en-vocab' || id === 'en-listening') {
    const t = getEnglishTopics()[seed % getEnglishTopics().length];
    const it = t.items[seed % t.items.length];
    return { skillId: id, promptAr: `What does "${it.word}" mean?`, options: [it.arabic, ...t.items.filter((x) => x.word !== it.word).slice(0, 3).map((x) => x.arabic)], answer: it.arabic, audioText: it.word, audioEnglish: true };
  }
  if (id.startsWith('en-reading')) {
    return { skillId: id, promptAr: 'The cat drinks milk. — ماذا تشرب القطة؟', options: ['milk', 'water', 'tea'], answer: 'milk' };
  }
  if (id === 'en-writing') {
    return { skillId: id, promptAr: 'اختر الحرف الناقص: _at تعني قطة', options: ['C', 'B', 'S', 'D'], answer: 'C' };
  }
  const ex = generateMathExercise('addition', difficulty, seed * 7 + 3);
  return { skillId: 'math-add-concrete', promptAr: ex.prompt, options: ex.options.map(String), answer: String(ex.answer), visual: ex.visual };
}
