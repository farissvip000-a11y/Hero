// Parent-facing diagnosis: turns raw evidence (error types, hint use,
// independent accuracy, retention state) into a specific, gentle
// explanation plus a concrete next activity. Messages never blame the
// child; they describe what to practice next and why.
//
// lessonRoute prefix rules (skill ids come from the content catalog):
//   ar* / arabic* / letter* / haraka* / reading* / story* / dictat* /
//   writing* / word* (except word-problems)  → '/arabic'
//   math* / number* / addition* / subtraction* / multiplication* /
//   division* / fraction* / place* / money* / word-problem* / count* /
//   compare* / life-math*                     → '/math'
//   en* / english*                             → '/english'
//   *game*                                     → '/games'
//   anything else                              → '/progress'

import { getMasteryState, independentAccuracy, type SkillEvidence } from './mastery';

export interface Diagnosis {
  code: string;
  messageAr: string;
  recommendation: {
    causeAr: string;
    lessonRoute: string;
    durationMin: number;
    prerequisiteSkillId: string | null;
    homeActivityAr: string;
  };
}

export function lessonRouteForSkill(skillId: string): string {
  const id = skillId.toLowerCase();
  if (id.includes('game')) return '/games';
  if (/^(math|number|addition|subtraction|multiplication|division|fraction|place|money|word-problem|count|compare|life-math)/.test(id)) return '/math';
  if (/^(en|english)/.test(id)) return '/english';
  if (/^(ar|arabic|letter|haraka|reading|story|dictat|writing|word)/.test(id)) return '/arabic';
  return '/progress';
}

const err = (ev: SkillEvidence, ...keys: string[]) => keys.reduce((s, k) => s + (ev.errorCounts[k] ?? 0), 0);

/**
 * Returns diagnoses for one skill, most specific first. An empty-evidence
 * skill yields a 'not-started' note; otherwise a generic 'needs-practice'
 * fallback is included when no specific pattern matches.
 */
export function diagnoseSkill(skillId: string, ev: SkillEvidence): Diagnosis[] {
  const route = lessonRouteForSkill(skillId);
  const out: Diagnosis[] = [];
  const add = (code: string, messageAr: string, causeAr: string, durationMin: number, prerequisiteSkillId: string | null, homeActivityAr: string) =>
    out.push({ code, messageAr, recommendation: { causeAr, lessonRoute: route, durationMin, prerequisiteSkillId, homeActivityAr } });

  if (ev.attempts === 0) {
    add(
      'not-started',
      'لم يبدأ التدريب على هذه المهارة بعد، وهذا طبيعي تمامًا في بداية الرحلة.',
      'المهارة جديدة ولم تُقدَّم بعد.',
      5,
      null,
      'تحدثا معًا عن المهارة بمثال من الحياة اليومية قبل فتح الدرس.',
    );
    return out;
  }

  const indAcc = independentAccuracy(ev);
  const hintedAttempts = ev.attempts - ev.independentAttempts;
  const hintedAcc = hintedAttempts > 0 ? ev.hintedCorrect / hintedAttempts : 0;

  if (err(ev, 'sound', 'letter-sound') >= 2) {
    add(
      'letter-not-sound',
      'يتعرّف على شكل الحرف، ويحتاج تدريبًا إضافيًا على صوته.',
      'معرفة اسم الحرف وشكله سبقت معرفة صوته، والصوت هو مفتاح القراءة.',
      8,
      'arabic-letters',
      'لعبة صوتية قصيرة: قل صوت الحرف واطلب منه أن يجد شيئًا في البيت يبدأ بهذا الصوت.',
    );
  }
  if (err(ev, 'blending', 'blend') >= 2) {
    add(
      'cannot-blend',
      'يعرف الأصوات منفردة، ويحتاج تدريبًا على دمجها لتكوين مقاطع وكلمات.',
      'دمج الأصوات مهارة مستقلة تحتاج تدريبًا متدرجًا من مقطعين إلى كلمة كاملة.',
      8,
      'arabic-letters',
      'انطق كلمة قصيرة ببطء صوتًا صوتًا، ودعه يجمع الأصوات ثم يقول الكلمة كاملة.',
    );
  }
  if (err(ev, 'similar-shape', 'similar-sound', 'similar-letters') >= 2) {
    add(
      'similar-letters',
      'يخلط أحيانًا بين حروف متشابهة في الشكل أو الصوت، والتمييز بينها يتحسن بالمقارنة المباشرة.',
      'الحروف المتشابهة تحتاج تدريبًا على الفروق الدقيقة مثل النقاط ومخرج الصوت.',
      8,
      'arabic-letters',
      'قارنا حرفين متشابهين معًا: ما الفرق بينهما في النقاط أو الشكل؟ ثم ابحثا عنهما في كلمات حولكما.',
    );
  }
  if (ev.hintedCorrect >= 3 && ev.independentAttempts >= 4 && indAcc < 0.6 && hintedAcc >= 0.7) {
    add(
      'memorized-only',
      'ينجح بمساعدة التلميحات، ويحتاج فرصًا أكثر للمحاولة المستقلة حتى تثبت المهارة.',
      'الإجابات المدعومة بالتلميح لا تتحول تلقائيًا إلى قدرة مستقلة؛ المحاولة وحده هي التي تبنيها.',
      10,
      null,
      'شجّعه على المحاولة وحده أولًا قبل أي مساعدة، واحتفلا بالمحاولة حتى لو احتاج تلميحًا بعدها.',
    );
  }
  if (err(ev, 'carry-borrow') >= 2) {
    add(
      'borrow-carry',
      'يفهم فكرة العملية، ويحتاج تدريبًا على خطوة الحمل أو الاستلاف بين الخانات.',
      'الحمل والاستلاف يعتمد على فهم أن العشرة الواحدة تساوي عشر وحدات.',
      10,
      'place-value',
      'استخدما قطعًا صغيرة أو أعوادًا: اجمعا عشر وحدات واربطاها كعشرة واحدة، ثم فكّاها عند الحاجة.',
    );
  }
  if (err(ev, 'place-value') >= 2) {
    add(
      'place-value-gap',
      'يحتاج تدريبًا على قيمة كل رقم بحسب خانته في العدد.',
      'الخلط بين رقم الخانة وقيمته يجعل العمليات اللاحقة أصعب.',
      8,
      'numbers-0-20',
      'اكتبا عددًا من رقمين، واسأله: كم عشرة فيه وكم وحدة؟ ثم مثّلاه بأعواد أو نقود لعب.',
    );
  }
  if (err(ev, 'tables') >= 2 && indAcc < 0.7) {
    add(
      'tables-memorized',
      'يحتاج ربط جدول الضرب بمعناه: مجموعات متساوية تتكرر.',
      'حفظ الجدول دون فهم المجموعات يجعل النسيان سريعًا عند أول تغيير في السؤال.',
      10,
      'addition',
      'رتّبا أشياء في صفوف متساوية (مثلًا ٣ صفوف في كل صف ٤)، وعدّاها بالجمع المتكرر ثم بالضرب.',
    );
  }
  if (err(ev, 'operation-confusion') >= 2) {
    add(
      'operation-confusion',
      'يخلط أحيانًا بين عمليتين حسابيتين، ويفيده التوقف لحظة لاختيار العملية قبل الحساب.',
      'اختيار العملية مهارة فهم تسبق مهارة الحساب نفسها.',
      8,
      'numbers-0-20',
      'قبل أي حساب، اسأله: هل نضمّ أشياء معًا أم نأخذ منها؟ ودعه يقرر العملية بصوت عالٍ.',
    );
  }
  if (err(ev, 'word-problem') >= 2) {
    add(
      'word-problem-reading',
      'يحتاج تدريبًا على فهم المسألة الكلامية: ما المطلوب وما المعلومات المهمة.',
      'صعوبة المسائل الكلامية غالبًا في فهم الموقف لا في الحساب.',
      10,
      'reading',
      'اقرآ مسألة قصيرة معًا، واطلب منه أن يعيد حكايتها بكلماته قبل أن يحسب.',
    );
  }
  if (err(ev, 'counting') >= 2) {
    add(
      'counting-slip',
      'يخطئ أحيانًا بمقدار واحد في العدّ، والعدّ البطيء بلمس كل عنصر يساعد كثيرًا.',
      'العدّ السريع دون تتبّع كل عنصر يؤدي إلى تخطي عنصر أو عدّه مرتين.',
      5,
      'numbers-0-20',
      'عدّا أشياء حقيقية في البيت ببطء، مع لمس كل شيء أو نقله جانبًا بعد عدّه.',
    );
  }
  if (getMasteryState(ev) === 'needs-review' && ev.retention.nextDueAt) {
    add(
      'retention-fading',
      'حان وقت مراجعة قصيرة لهذه المهارة حتى تبقى ثابتة في الذاكرة.',
      'المراجعة بعد فترة زمنية هي ما يحوّل التعلم المؤقت إلى إتقان ثابت.',
      5,
      null,
      'مراجعة خفيفة من خمس دقائق اليوم أفضل من جلسة طويلة بعد أسبوع.',
    );
  }
  if (out.length === 0) {
    add(
      'needs-practice',
      'يتقدم بخطوات ثابتة، والتدريب القصير المنتظم سيقوّي هذه المهارة أكثر.',
      'لا يظهر نمط خطأ محدد؛ المهارة في طور البناء وتحتاج تكرارًا متنوعًا.',
      8,
      null,
      'جلسة قصيرة يوميًا بأسئلة جديدة متنوعة تبني المهارة بهدوء.',
    );
  }
  return out;
}
