// Deep-understanding math (round 2): coverage matrix of subskills with
// prerequisites, generators for multi-step / representation-conversion /
// choose-reason / transfer / fractions / measurement / time / geometry /
// money exercises, recomputation-based verification, and error
// classification that separates arithmetic slips from comprehension,
// operation-choice, place-value and representation errors.
// Mastery evidence requires varied exercise types + transfer + a delayed
// (7-day) success — never one similar set.

export type DeepExerciseType =
  | 'multi-step'
  | 'representation-conversion'
  | 'choose-reason'
  | 'transfer'
  | 'fractions-progression'
  | 'measurement'
  | 'time'
  | 'geometry'
  | 'money-change'
  | 'direct';

export type DeepMathErrorKind =
  | 'arithmetic'
  | 'comprehension'
  | 'operation-choice'
  | 'place-value'
  | 'representation'
  | 'unknown';

export interface MathSubskill {
  id: string;
  domain: string;
  titleAr: string;
  prerequisites: string[];
  exerciseTypes: DeepExerciseType[];
}

export const MATH_COVERAGE: MathSubskill[] = [
  { id: 'numbers-count', domain: 'numbers', titleAr: 'العدّ والعدد', prerequisites: [], exerciseTypes: ['direct', 'representation-conversion'] },
  { id: 'numbers-compare', domain: 'numbers', titleAr: 'المقارنة والترتيب', prerequisites: ['numbers-count'], exerciseTypes: ['direct', 'transfer'] },
  { id: 'place-value-tens', domain: 'place-value', titleAr: 'الآحاد والعشرات', prerequisites: ['numbers-count'], exerciseTypes: ['direct', 'representation-conversion'] },
  { id: 'place-value-hundreds', domain: 'place-value', titleAr: 'المئات وقيمة الرقم', prerequisites: ['place-value-tens'], exerciseTypes: ['direct', 'representation-conversion', 'transfer'] },
  { id: 'addition-basic', domain: 'addition', titleAr: 'الجمع دون حمل', prerequisites: ['numbers-count'], exerciseTypes: ['direct', 'representation-conversion'] },
  { id: 'addition-carry', domain: 'addition', titleAr: 'الجمع مع الحمل', prerequisites: ['addition-basic', 'place-value-tens'], exerciseTypes: ['direct', 'multi-step', 'choose-reason'] },
  { id: 'subtraction-basic', domain: 'subtraction', titleAr: 'الطرح دون استلاف', prerequisites: ['addition-basic'], exerciseTypes: ['direct', 'representation-conversion'] },
  { id: 'subtraction-borrow', domain: 'subtraction', titleAr: 'الطرح مع الاستلاف', prerequisites: ['subtraction-basic', 'place-value-tens'], exerciseTypes: ['direct', 'multi-step', 'choose-reason'] },
  { id: 'multiplication-meaning', domain: 'multiplication', titleAr: 'معنى الضرب كمجموعات متساوية', prerequisites: ['addition-basic'], exerciseTypes: ['representation-conversion', 'choose-reason'] },
  { id: 'multiplication-tables', domain: 'multiplication', titleAr: 'جداول الضرب', prerequisites: ['multiplication-meaning'], exerciseTypes: ['direct', 'multi-step', 'transfer'] },
  { id: 'division-sharing', domain: 'division', titleAr: 'القسمة كمشاركة عادلة', prerequisites: ['multiplication-meaning'], exerciseTypes: ['representation-conversion', 'choose-reason'] },
  { id: 'division-remainder', domain: 'division', titleAr: 'القسمة مع الباقي', prerequisites: ['division-sharing', 'multiplication-tables'], exerciseTypes: ['direct', 'multi-step', 'transfer'] },
  { id: 'fractions-halves', domain: 'fractions', titleAr: 'النصف والربع', prerequisites: ['division-sharing'], exerciseTypes: ['fractions-progression', 'representation-conversion'] },
  { id: 'fractions-compare', domain: 'fractions', titleAr: 'مقارنة الكسور', prerequisites: ['fractions-halves'], exerciseTypes: ['fractions-progression', 'transfer'] },
  { id: 'measurement-length', domain: 'measurement', titleAr: 'قياس الطول', prerequisites: ['numbers-count'], exerciseTypes: ['measurement', 'transfer'] },
  { id: 'measurement-mass-capacity', domain: 'measurement', titleAr: 'الكتلة والسعة', prerequisites: ['measurement-length'], exerciseTypes: ['measurement', 'choose-reason'] },
  { id: 'time-clock', domain: 'time', titleAr: 'الساعة: ساعات وأنصاف', prerequisites: ['numbers-count'], exerciseTypes: ['time', 'transfer'] },
  { id: 'geometry-shapes', domain: 'geometry', titleAr: 'الأشكال والأضلاع والزوايا', prerequisites: ['numbers-count'], exerciseTypes: ['geometry', 'representation-conversion'] },
  { id: 'money-coins', domain: 'money', titleAr: 'النقود والباقي', prerequisites: ['addition-basic', 'subtraction-basic'], exerciseTypes: ['money-change', 'multi-step', 'transfer'] },
  { id: 'word-problems-deep', domain: 'word-problems', titleAr: 'مسائل لفظية متعددة الخطوات', prerequisites: ['addition-carry', 'subtraction-borrow'], exerciseTypes: ['multi-step', 'choose-reason', 'transfer'] },
];

export interface DeepMathExercise {
  id: string;
  subskillId: string;
  type: DeepExerciseType;
  difficulty: 1 | 2 | 3;
  promptAr: string;
  visual?: string;
  answer: number;
  options: number[];
  reasonOptions?: string[];
  correctReason?: string;
  stepsAr: string[];
  meta: Record<string, number | string>;
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (t >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
const ri = (rng: () => number, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));
const pick = <T,>(rng: () => number, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];

function makeOptions(answer: number, candidates: number[], rng: () => number): number[] {
  const opts = new Set<number>([answer]);
  for (const c of candidates) {
    if (opts.size >= 4) break;
    if (Number.isFinite(c) && c >= 0 && c !== answer) opts.add(c);
  }
  let fill = answer + 2;
  while (opts.size < 4) { if (fill !== answer) opts.add(fill); fill += 1; }
  const arr = [...opts];
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

interface Draft {
  type: DeepExerciseType;
  promptAr: string;
  visual?: string;
  answer: number;
  distractors: number[];
  reasonOptions?: string[];
  correctReason?: string;
  stepsAr: string[];
  meta: Record<string, number | string>;
}

const REASONS = {
  add: 'لأننا نجمع كميتين معًا لنحصل على المجموع',
  sub: 'لأننا نأخذ جزءًا من الكمية فيقلّ الباقي',
  mul: 'لأن عندنا مجموعات متساوية تتكرر',
  div: 'لأننا نقسم الكمية بالتساوي على مجموعات',
};

function genFor(subskillId: string, type: DeepExerciseType, diff: 1 | 2 | 3, rng: () => number): Draft {
  const hi = diff === 1 ? 20 : diff === 2 ? 60 : 120;
  switch (type) {
    case 'multi-step': {
      // Two operations: (a op b) then op c — answer must be recomputed in steps.
      const a = ri(rng, 5, hi); const b = ri(rng, 2, diff === 1 ? 9 : 25);
      const c = ri(rng, 1, Math.min(diff === 1 ? 9 : 20, a + b - 1));
      const firstAdd = rng() < 0.5;
      const ans = a + b - c;
      return {
        type,
        promptAr: firstAdd
          ? `عند سامي ${a} كرة. اشترى ${b} كرات جديدة، ثم أعطى صديقه ${c} كرات. كم كرة بقيت معه؟`
          : `في الصندوق ${a + b} قلمًا. أخذت نورة ${c} أقلام. كم قلمًا بقي في الصندوق؟ (ابدأ بالمجموع الكلي)`,
        answer: ans,
        distractors: [ans + b, Math.abs(ans - c), ans + 1, ans + 10],
        stepsAr: [`الخطوة 1: ${a} + ${b} = ${a + b}`, `الخطوة 2: ${a + b} − ${c} = ${ans}`],
        meta: { kind: 'multi-step', a, b, c, mid: a + b },
      };
    }
    case 'representation-conversion': {
      if (subskillId.startsWith('place-value')) {
        const tens = ri(rng, 1, 9); const ones = ri(rng, 0, 9); const n = tens * 10 + ones;
        return {
          type,
          promptAr: `عندنا ${tens} حزم عشرات و ${ones} آحاد. ما العدد؟`,
          visual: `${'▮'.repeat(tens)} ${'•'.repeat(ones)}`,
          answer: n, distractors: [ones * 10 + tens, tens + ones, n + 10, n - 10],
          stepsAr: [`${tens} عشرات = ${tens * 10}`, `${tens * 10} + ${ones} = ${n}`],
          meta: { kind: 'place-value', tens, ones },
        };
      }
      if (subskillId === 'multiplication-meaning' || subskillId === 'division-sharing') {
        const groups = ri(rng, 2, 6); const each = ri(rng, 2, 6); const total = groups * each;
        return {
          type,
          promptAr: subskillId === 'division-sharing'
            ? `وزّع ${total} تفاحة بالتساوي على ${groups} أطفال. كم تفاحة لكل طفل؟`
            : `عندنا ${groups} مجموعات، في كل مجموعة ${each} نجوم. كم نجمة في الكل؟`,
          visual: Array.from({ length: groups }, () => '⭐'.repeat(each)).join('  '),
          answer: subskillId === 'division-sharing' ? each : total,
          distractors: [groups + each, total + each, each + 1, groups],
          stepsAr: [`${groups} × ${each} = ${total}`],
          meta: { kind: subskillId === 'division-sharing' ? 'div-share' : 'mul-groups', groups, each, total },
        };
      }
      // concrete -> symbolic addition/subtraction
      const a = ri(rng, 2, diff === 1 ? 10 : 30); const b = ri(rng, 1, diff === 1 ? 9 : 20);
      const add = rng() < 0.5;
      const x = add ? a : a + b; const y = b;
      return {
        type,
        promptAr: add ? `انظر إلى الصورة: ${a} تفاحات ثم ${b} تفاحات أخرى. اكتب المجموع.` : `انظر إلى الصورة: ${x} تفاحة، أكلنا ${y}. اكتب الباقي.`,
        visual: add ? `${'🍎'.repeat(Math.min(a, 12))} + ${'🍎'.repeat(Math.min(b, 12))}` : `${'🍎'.repeat(Math.min(x, 15))} − ${y}`,
        answer: add ? a + b : x - y,
        distractors: [add ? Math.abs(a - b) : x + y, (add ? a + b : x - y) + 1, (add ? a + b : x - y) + 10],
        stepsAr: [add ? `${a} + ${b} = ${a + b}` : `${x} − ${y} = ${x - y}`],
        meta: { kind: 'repr-arith', a: x, b: y, op: add ? '+' : '-' },
      };
    }
    case 'choose-reason': {
      const op = pick(rng, ['add', 'sub', 'mul', 'div'] as const);
      const a = op === 'mul' || op === 'div' ? ri(rng, 2, 9) : ri(rng, 5, hi);
      const b = op === 'mul' || op === 'div' ? ri(rng, 2, 9) : ri(rng, 2, 20);
      const story: Record<string, string> = {
        add: `جمعت ليلى ${a} صدفة ثم وجدت ${b} صدفات أخرى. كم صدفة معها؟`,
        sub: `كان مع عمر ${a + b} كرة، أعطى ${b} منها لصديقه. كم بقي معه؟`,
        mul: `في كل صف ${b} طلاب، وعندنا ${a} صفوف. كم طالبًا في الكل؟`,
        div: `نقسم ${a * b} حلوى بالتساوي على ${a} أطفال. كم حلوى لكل طفل؟`,
      };
      const answer = op === 'add' ? a + b : op === 'sub' ? a : op === 'mul' ? a * b : b;
      return {
        type, promptAr: story[op], answer,
        distractors: [a + b, Math.abs(a - b), a * b, answer + 1].filter((v) => v !== answer),
        reasonOptions: [REASONS.add, REASONS.sub, REASONS.mul, REASONS.div],
        correctReason: REASONS[op],
        stepsAr: ['اختر العملية لأن الموقف يصف: ' + REASONS[op]],
        meta: { kind: 'choose-reason', op, a, b },
      };
    }
    case 'transfer': {
      // Same concept, brand-new context (money / measurement / time flavor by subskill).
      const a = ri(rng, 3, hi); const b = ri(rng, 2, 15);
      if (subskillId === 'money-coins') {
        const price = ri(rng, 5, 40); const paid = price + ri(rng, 5, 30);
        return { type, promptAr: `اشتريت دفترًا بـ ${price} جنيهًا ودفعت ${paid} جنيهًا. كم الباقي؟`, answer: paid - price, distractors: [paid + price, price, paid - price + 10], stepsAr: [`${paid} − ${price} = ${paid - price}`], meta: { kind: 'money-change', paid, price } };
      }
      if (subskillId === 'time-clock') {
        const start = ri(rng, 1, 9); const dur = ri(rng, 1, 3);
        return { type, promptAr: `بدأ الدرس الساعة ${start} واستمر ${dur} ساعات. في أي ساعة انتهى؟`, answer: start + dur, distractors: [start - dur, start + dur + 1, dur], stepsAr: [`${start} + ${dur} = ${start + dur}`], meta: { kind: 'time-add', start, dur } };
      }
      return {
        type,
        promptAr: `في الحديقة ${a} شجرة مانجو و ${b} شجرة ليمون. كم شجرة في الحديقة كلها؟`,
        answer: a + b, distractors: [Math.abs(a - b), a + b + 1, a * b],
        stepsAr: [`${a} + ${b} = ${a + b}`], meta: { kind: 'transfer-add', a, b },
      };
    }
    case 'fractions-progression': {
      if (subskillId === 'fractions-compare') {
        // Compare unit fractions by denominator (smaller denominator = bigger piece).
        const d1 = pick(rng, [2, 3, 4]); let d2 = pick(rng, [2, 3, 4, 6, 8]); if (d2 === d1) d2 = d1 === 2 ? 4 : 2;
        const bigger = Math.min(d1, d2);
        return {
          type, promptAr: `أيهما أكبر: 1/${d1} أم 1/${d2}؟ (اكتب المقام الأصغر)`,
          answer: bigger, distractors: [Math.max(d1, d2), d1 + d2, 1],
          stepsAr: ['كلما قلّ عدد الأجزاء كبر الجزء الواحد'],
          meta: { kind: 'frac-compare', d1, d2 },
        };
      }
      const parts = pick(rng, [2, 4]); const total = parts * ri(rng, 2, 6);
      return {
        type, promptAr: `قسمّنا ${total} برتقالة إلى ${parts} أجزاء متساوية. كم برتقالة في الجزء الواحد؟`,
        visual: '🍊'.repeat(Math.min(total, 16)),
        answer: total / parts, distractors: [total - parts, total / parts + 1, parts],
        stepsAr: [`${total} ÷ ${parts} = ${total / parts}`],
        meta: { kind: 'frac-share', total, parts },
      };
    }
    case 'measurement': {
      if (subskillId === 'measurement-mass-capacity') {
        const full = ri(rng, 4, 12); const used = ri(rng, 1, full - 1);
        return { type, promptAr: `في الجردل ${full} لترات ماء. استعملنا ${used} لترات. كم لترًا بقي؟`, answer: full - used, distractors: [full + used, used, full - used + 1], stepsAr: [`${full} − ${used} = ${full - used}`], meta: { kind: 'capacity-sub', full, used } };
      }
      const a = ri(rng, 3, 30); const b = ri(rng, 2, 20);
      return { type, promptAr: `طول الحبل الأول ${a} سم والثاني ${b} سم. كم طولهما معًا؟`, answer: a + b, distractors: [Math.abs(a - b), a + b + 10, a * b], stepsAr: [`${a} + ${b} = ${a + b} سم`], meta: { kind: 'length-add', a, b } };
    }
    case 'time': {
      const hour = ri(rng, 1, 12); const half = rng() < 0.5;
      return {
        type,
        promptAr: half ? `الساعة الآن ${hour} ونصف. ما رقم الساعة؟` : `عقرب الساعات على ${hour} وعقرب الدقائق على 12. ما الساعة؟`,
        visual: half ? `🕐 ${hour}:30` : `🕐 ${hour}:00`,
        answer: hour, distractors: [hour % 12 + 1, hour === 1 ? 12 : hour - 1, half ? 30 : 12],
        stepsAr: [half ? 'عقرب الدقائق على 6 يعني نصف ساعة' : 'عقرب الدقائق على 12 يعني ساعة كاملة'],
        meta: { kind: 'clock-read', hour, half: half ? 1 : 0 },
      };
    }
    case 'geometry': {
      const shapes = [
        { name: 'المثلث', sides: 3 }, { name: 'المربع', sides: 4 }, { name: 'المستطيل', sides: 4 },
        { name: 'المخمس', sides: 5 }, { name: 'المسدس', sides: 6 },
      ];
      const s = pick(rng, shapes);
      const askCorners = rng() < 0.5;
      return {
        type, promptAr: askCorners ? `كم زاوية (ركنًا) في ${s.name}؟` : `كم ضلعًا في ${s.name}؟`,
        answer: s.sides, distractors: [s.sides + 1, s.sides - 1, s.sides + 2],
        stepsAr: [`${s.name} له ${s.sides} أضلاع و ${s.sides} زوايا`],
        meta: { kind: 'geometry-sides', sides: s.sides },
      };
    }
    case 'money-change': {
      const price = ri(rng, 3, diff === 1 ? 20 : 60); const paid = price + pick(rng, [5, 10, 20, 50]);
      return { type, promptAr: `ثمن القلم ${price} جنيهًا. دفعت ${paid} جنيهًا. كم الباقي؟`, answer: paid - price, distractors: [paid + price, price, paid - price + 5], stepsAr: [`${paid} − ${price} = ${paid - price}`], meta: { kind: 'money-change', paid, price } };
    }
    default: {
      // direct computation per subskill family (incl. carry/borrow/remainder boundaries)
      if (subskillId === 'division-remainder') {
        const d = ri(rng, 2, 9); const q = ri(rng, 2, 9); const r = ri(rng, 0, d - 1);
        const n = d * q + r;
        return { type: 'direct', promptAr: `قسّم ${n} على ${d}. كم الباقي؟`, answer: r, distractors: [q, r + 1, d], stepsAr: [`${d} × ${q} = ${d * q}`, `${n} − ${d * q} = ${r}`], meta: { kind: 'div-remainder', n, d, q } };
      }
      if (subskillId === 'subtraction-borrow' || subskillId === 'subtraction-basic') {
        let a = ri(rng, 12, hi); let b = ri(rng, 2, a - 1);
        if (subskillId === 'subtraction-borrow' && a % 10 >= b % 10) { a = Math.min(hi, a + 5); b = (a % 10) + 1 + ri(rng, 0, 3) + 10 * ri(rng, 0, 2); if (b >= a) b = a - 1; }
        return { type: 'direct', promptAr: `${a} − ${b} = ؟`, answer: a - b, distractors: [a - b + 10, Math.abs((a % 10) - (b % 10)) + 10 * Math.abs(Math.floor(a / 10) - Math.floor(b / 10)), a + b], stepsAr: [`${a} − ${b} = ${a - b}`], meta: { kind: 'sub', a, b } };
      }
      if (subskillId === 'multiplication-tables') {
        const a = ri(rng, 2, 9); const b = ri(rng, 2, 9);
        return { type: 'direct', promptAr: `${a} × ${b} = ؟`, answer: a * b, distractors: [a + b, a * b + a, a * (b + 1)], stepsAr: [`${a} × ${b} = ${a * b}`], meta: { kind: 'mul', a, b } };
      }
      if (subskillId.startsWith('place-value')) {
        const n = ri(rng, 12, 999); const place = pick(rng, [1, 10, 100]);
        const digit = Math.floor(n / place) % 10;
        return { type: 'direct', promptAr: `ما قيمة الرقم في خانة ${place === 1 ? 'الآحاد' : place === 10 ? 'العشرات' : 'المئات'} في العدد ${n}؟`, answer: digit * place, distractors: [digit, digit * (place === 1 ? 10 : 1), digit * place + 10], stepsAr: [`الرقم ${digit} قيمته ${digit * place}`], meta: { kind: 'digit-value', n, place } };
      }
      if (subskillId === 'numbers-compare') {
        let a = ri(rng, 0, hi); let b = ri(rng, 0, hi); if (a === b) b += 1;
        return { type: 'direct', promptAr: `أيهما أكبر: ${a} أم ${b}؟`, answer: Math.max(a, b), distractors: [Math.min(a, b), Math.max(a, b) + 1], stepsAr: [`${Math.max(a, b)} أكبر`], meta: { kind: 'compare', a, b } };
      }
      if (subskillId === 'numbers-count') {
        const n = ri(rng, 0, 20);
        return { type: 'direct', promptAr: 'كم عدد النجوم في الصورة؟', visual: '⭐'.repeat(n) || 'لا نجوم', answer: n, distractors: [n + 1, n - 1, n + 2], stepsAr: [`العدد ${n}`], meta: { kind: 'count', n } };
      }
      // addition families (carry boundary included)
      let a = ri(rng, 3, hi); let b = ri(rng, 2, diff === 1 ? 20 : 60);
      if (subskillId === 'addition-carry' && (a % 10) + (b % 10) < 10) b += 10 - ((a % 10) + (b % 10));
      return { type: 'direct', promptAr: `${a} + ${b} = ؟`, answer: a + b, distractors: [a + b - 10, (a % 10 + b % 10) % 10 + 10 * (Math.floor(a / 10) + Math.floor(b / 10)), Math.abs(a - b)], stepsAr: [`${a} + ${b} = ${a + b}`], meta: { kind: 'add', a, b } };
    }
  }
}

export function generateDeepMathExercise(subskillId: string, difficulty: 1 | 2 | 3, seed: number): DeepMathExercise {
  const sub = MATH_COVERAGE.find((s) => s.id === subskillId) ?? MATH_COVERAGE[0];
  const rng = mulberry32(seed * 7919 + sub.id.length * 131 + difficulty * 17);
  const type = pick(rng, sub.exerciseTypes);
  const draft = genFor(sub.id, type, difficulty, rng);
  return {
    id: `deep-${sub.id}-${seed}-${difficulty}`,
    subskillId: sub.id,
    type: draft.type,
    difficulty,
    promptAr: draft.promptAr,
    visual: draft.visual,
    answer: draft.answer,
    options: makeOptions(draft.answer, draft.distractors, rng),
    reasonOptions: draft.reasonOptions,
    correctReason: draft.correctReason,
    stepsAr: draft.stepsAr,
    meta: draft.meta,
  };
}

/** Recompute the answer from meta and check options integrity. */
export function verifyDeepMathExercise(ex: DeepMathExercise): boolean {
  const m = ex.meta;
  const num = (k: string) => Number(m[k]);
  let expected: number | null = null;
  switch (String(m.kind)) {
    case 'multi-step': expected = num('a') + num('b') - num('c'); break;
    case 'place-value': expected = num('tens') * 10 + num('ones'); break;
    case 'mul-groups': expected = num('groups') * num('each'); break;
    case 'div-share': expected = num('each'); break;
    case 'repr-arith': expected = m.op === '+' ? num('a') + num('b') : num('a') - num('b'); break;
    case 'choose-reason': {
      const op = String(m.op); const a = num('a'); const b = num('b');
      expected = op === 'add' ? a + b : op === 'sub' ? a : op === 'mul' ? a * b : b;
      if (ex.correctReason !== REASONS[op as keyof typeof REASONS]) return false;
      break;
    }
    case 'money-change': expected = num('paid') - num('price'); break;
    case 'time-add': expected = num('start') + num('dur'); break;
    case 'transfer-add': expected = num('a') + num('b'); break;
    case 'frac-compare': expected = Math.min(num('d1'), num('d2')); break;
    case 'frac-share': expected = num('total') / num('parts'); break;
    case 'capacity-sub': expected = num('full') - num('used'); break;
    case 'length-add': expected = num('a') + num('b'); break;
    case 'clock-read': expected = num('hour'); break;
    case 'geometry-sides': expected = num('sides'); break;
    case 'div-remainder': expected = num('n') % num('d'); break;
    case 'sub': expected = num('a') - num('b'); break;
    case 'mul': expected = num('a') * num('b'); break;
    case 'digit-value': expected = (Math.floor(num('n') / num('place')) % 10) * num('place'); break;
    case 'compare': expected = Math.max(num('a'), num('b')); break;
    case 'count': expected = num('n'); break;
    case 'add': expected = num('a') + num('b'); break;
    default: return false;
  }
  if (expected === null || expected !== ex.answer) return false;
  if (!ex.options.includes(ex.answer)) return false;
  if (new Set(ex.options).size !== ex.options.length) return false;
  if (ex.answer < 0) return false;
  return true;
}

function digitSwap(n: number): number {
  const s = String(Math.abs(n));
  if (s.length < 2) return n;
  return parseInt(s[s.length - 1] + s.slice(1, -1) + s[0], 10);
}
function noCarryAdd(a: number, b: number): number {
  let r = 0; let place = 1; let x = a; let y = b;
  while (x > 0 || y > 0) { r += ((x % 10) + (y % 10)) % 10 * place; x = Math.floor(x / 10); y = Math.floor(y / 10); place *= 10; }
  return r;
}
function noBorrowSub(a: number, b: number): number {
  let r = 0; let place = 1; let x = a; let y = b;
  while (x > 0 || y > 0) { r += Math.abs((x % 10) - (y % 10)) * place; x = Math.floor(x / 10); y = Math.floor(y / 10); place *= 10; }
  return r;
}

/**
 * Separates error kinds:
 * - operation-choice: wrong operation used (e.g. added instead of subtracted,
 *   or picked the wrong reason in choose-reason).
 * - comprehension: right operation family but answered a different question
 *   (e.g. gave the quotient when asked for the remainder, or stopped after
 *   step 1 of a multi-step problem).
 * - place-value: digit swap / no-carry / no-borrow / tens-ones reversal.
 * - representation: failed converting visual <-> symbolic (counting the
 *   picture wrong, reading the clock hands swapped).
 * - arithmetic: correct setup, plain computation slip (±1/±2/counting).
 */
export function classifyDeepMathError(ex: DeepMathExercise, chosen: number, chosenReason?: string): DeepMathErrorKind {
  if (chosen === ex.answer && (!chosenReason || !ex.correctReason || chosenReason === ex.correctReason)) return 'unknown';
  if (ex.correctReason && chosenReason && chosenReason !== ex.correctReason) return 'operation-choice';
  const m = ex.meta;
  const num = (k: string) => Number(m[k]);
  const kind = String(m.kind);
  // comprehension: answered a different sub-question
  if (kind === 'div-remainder' && chosen === num('q')) return 'comprehension';
  if (kind === 'multi-step' && chosen === num('mid')) return 'comprehension';
  if (kind === 'clock-read' && m.half === 1 && chosen === 30) return 'comprehension';
  // operation-choice: applied the inverse/other operation
  if (kind === 'add' && chosen === Math.abs(num('a') - num('b'))) return 'operation-choice';
  if (kind === 'sub' && chosen === num('a') + num('b')) return 'operation-choice';
  if (kind === 'mul' && chosen === num('a') + num('b')) return 'operation-choice';
  if (kind === 'money-change' && chosen === num('paid') + num('price')) return 'operation-choice';
  if (kind === 'choose-reason' && chosen !== ex.answer) return 'operation-choice';
  // place-value signatures
  if (chosen === digitSwap(ex.answer) && chosen !== ex.answer) return 'place-value';
  if (kind === 'add' && chosen === noCarryAdd(num('a'), num('b'))) return 'place-value';
  if (kind === 'sub' && chosen === noBorrowSub(num('a'), num('b'))) return 'place-value';
  if (kind === 'place-value' && chosen === num('ones') * 10 + num('tens')) return 'place-value';
  if (kind === 'digit-value' && chosen === Math.floor(num('n') / num('place')) % 10) return 'place-value';
  if (Math.abs(chosen - ex.answer) === 10) return 'place-value';
  // representation failures
  if (kind === 'count' || kind === 'clock-read' || kind === 'geometry-sides') return 'representation';
  if (ex.type === 'representation-conversion') return 'representation';
  // plain computation slip
  if (Math.abs(chosen - ex.answer) <= 2) return 'arithmetic';
  return 'unknown';
}

/** The prerequisite subskill to revisit for a given error kind. */
export function prerequisiteForError(subskillId: string, kind: DeepMathErrorKind): string {
  const sub = MATH_COVERAGE.find((s) => s.id === subskillId);
  if (!sub) return 'numbers-count';
  if (kind === 'place-value') return sub.prerequisites.find((p) => p.startsWith('place-value')) ?? 'place-value-tens';
  if (kind === 'operation-choice' || kind === 'comprehension') {
    return sub.prerequisites.find((p) => p.includes('meaning') || p.includes('sharing') || p === 'numbers-compare') ?? sub.prerequisites[0] ?? 'numbers-count';
  }
  if (kind === 'representation') return sub.prerequisites[0] ?? 'numbers-count';
  return sub.prerequisites[0] ?? sub.id;
}

export interface DeepAttemptEvidence {
  subskillId: string;
  type: DeepExerciseType;
  correct: boolean;
  /** days since the subskill was first passed (for the delayed check) */
  daysSinceFirstPass?: number;
  independent?: boolean;
}

export interface DeepMasteryResult {
  mastered: boolean;
  reasons: string[];
  distinctTypes: number;
  hasTransfer: boolean;
  hasDelayed: boolean;
}

/** Mastery needs >=3 distinct exercise types + transfer success + delayed (7d) success. */
export function deepMasteryEvidence(attempts: DeepAttemptEvidence[]): DeepMasteryResult {
  const good = attempts.filter((a) => a.correct && a.independent !== false);
  const types = new Set(good.map((a) => a.type));
  const hasTransfer = good.some((a) => a.type === 'transfer');
  const hasDelayed = good.some((a) => (a.daysSinceFirstPass ?? 0) >= 7);
  const reasons: string[] = [];
  if (types.size < 3) reasons.push(`needs >=3 distinct exercise types (has ${types.size})`);
  if (!hasTransfer) reasons.push('needs a transfer success in a new context');
  if (!hasDelayed) reasons.push('needs a delayed success >=7 days after first pass');
  return { mastered: reasons.length === 0, reasons, distinctTypes: types.size, hasTransfer, hasDelayed };
}
