// Locally generated math exercises with verifiable answers. Every exercise
// carries `meta` operands so verifyMathExercise can recompute the answer
// and classifyMathError can name the likely misconception behind a wrong
// choice. Generation is seeded (mulberry32) so tests and daily challenges
// are reproducible. Concrete → pictorial → abstract staging by difficulty.

export interface MathGenExercise {
  id: string;
  skill: string;
  type: string;
  prompt: string;
  visual?: string;
  answer: number;
  options: number[];
  stage: 'concrete' | 'pictorial' | 'abstract';
  steps?: string[];
  meta?: { a: number; b?: number; op?: string; c?: number; d?: number };
}

export const MATH_SKILLS = [
  'numbers-0-20',
  'place-value',
  'addition',
  'subtraction',
  'multiplication',
  'division',
  'fractions',
  'money',
  'word-problems',
] as const;

export type MathErrorType =
  | 'number-sense'
  | 'place-value'
  | 'carry-borrow'
  | 'tables'
  | 'operation-confusion'
  | 'word-problem'
  | 'counting'
  | 'unknown';

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const ri = (rng: () => number, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));
const pick = <T,>(rng: () => number, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];

function digitSwap(n: number): number {
  const s = String(Math.abs(n));
  if (s.length < 2) return n;
  const swapped = s[s.length - 1] + s.slice(1, -1) + s[0];
  return parseInt(swapped, 10);
}

function noCarryAdd(a: number, b: number): number {
  let result = 0;
  let place = 1;
  let x = a;
  let y = b;
  while (x > 0 || y > 0) {
    result += ((x % 10) + (y % 10)) % 10 * place;
    x = Math.floor(x / 10);
    y = Math.floor(y / 10);
    place *= 10;
  }
  return result;
}

function noBorrowSub(a: number, b: number): number {
  let result = 0;
  let place = 1;
  let x = a;
  let y = b;
  while (x > 0 || y > 0) {
    result += Math.abs((x % 10) - (y % 10)) * place;
    x = Math.floor(x / 10);
    y = Math.floor(y / 10);
    place *= 10;
  }
  return result;
}

function makeOptions(answer: number, candidates: number[], rng: () => number): number[] {
  const opts = new Set<number>([answer]);
  for (const c of candidates) {
    if (opts.size >= 4) break;
    if (Number.isInteger(c) && c >= 0 && c !== answer) opts.add(c);
  }
  let fill = answer + 2;
  while (opts.size < 4) {
    if (fill !== answer) opts.add(fill);
    fill += 1;
  }
  const arr = [...opts];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface Draft {
  type: string;
  prompt: string;
  visual?: string;
  answer: number;
  meta: { a: number; b?: number; op?: string; c?: number; d?: number };
  steps?: string[];
  distractors: number[];
}

const WORD_STEPS = [
  'افهم السؤال: ما المطلوب؟',
  'حدّد المعلومات: ما الأعداد المهمة في المسألة؟',
  'اختر العملية المناسبة للموقف',
  'احسب ثم تحقق: هل الإجابة معقولة؟',
];

function genNumbers(rng: () => number, diff: 1 | 2 | 3): Draft {
  const types = diff === 1 ? ['count', 'after', 'before', 'compare'] : ['count', 'after', 'before', 'compare', 'between'];
  const type = pick(rng, types);
  if (type === 'count') {
    const n = ri(rng, 2, diff === 1 ? 10 : 20);
    const emoji = pick(rng, ['🍎', '⭐', '🐥', '⚽', '🍌']);
    const visual = Array.from({ length: n }, (_, i) => emoji + ((i + 1) % 5 === 0 ? ' ' : '')).join('').trim();
    return {
      type, prompt: 'كم عدد الأشياء في الصورة؟ عدّ ببطء واحدًا واحدًا.', visual, answer: n,
      meta: { a: n, op: 'count' }, distractors: [n + 1, n - 1, n + 2, n - 2],
    };
  }
  if (type === 'compare') {
    let a = ri(rng, 0, 20);
    let b = ri(rng, 0, 20);
    if (diff === 3) { a = ri(rng, 11, 20); b = a + pick(rng, [-2, -1, 1, 2]); b = Math.max(0, Math.min(20, b)); }
    if (a === b) b = b === 20 ? 19 : b + 1;
    const wantMax = rng() < 0.7;
    const answer = wantMax ? Math.max(a, b) : Math.min(a, b);
    return {
      type, prompt: `أيهما ${wantMax ? 'أكبر' : 'أصغر'}: ${a} أم ${b}؟`, answer,
      meta: { a, b, op: wantMax ? 'max' : 'min' },
      distractors: [wantMax ? Math.min(a, b) : Math.max(a, b), answer + 1, answer - 1],
    };
  }
  if (type === 'between') {
    const a = ri(rng, 0, 18);
    return {
      type, prompt: `ما العدد الذي يأتي بين ${a} و ${a + 2}؟`, answer: a + 1,
      meta: { a, b: a + 2, op: 'between' }, distractors: [a, a + 2, a + 3],
    };
  }
  const a = type === 'after' ? ri(rng, 0, 19) : ri(rng, 1, 20);
  const answer = type === 'after' ? a + 1 : a - 1;
  return {
    type,
    prompt: type === 'after' ? `ما العدد الذي يأتي بعد ${a} مباشرة؟` : `ما العدد الذي يأتي قبل ${a} مباشرة؟`,
    answer, meta: { a, op: type }, distractors: [answer + 1, answer - 1, a],
  };
}

function genPlaceValue(rng: () => number, diff: 1 | 2 | 3): Draft {
  const types = diff === 1 ? ['tens-digit', 'ones-digit'] : ['tens-digit', 'ones-digit', 'hundreds-digit', 'digit-value', 'zero-role'];
  const type = pick(rng, types);
  if (type === 'zero-role') {
    const h = ri(rng, 1, 9);
    const o = ri(rng, 1, 9);
    const a = h * 100 + o;
    return {
      type, prompt: `ما رقم العشرات في العدد ${a}؟`, answer: 0,
      meta: { a, op: 'tens-digit' },
      steps: ['الصفر يحفظ مكان العشرات حتى لا يتغير معنى العدد'],
      distractors: [h, o, 10],
    };
  }
  if (type === 'digit-value') {
    const a = diff === 3 ? ri(rng, 112, 989) : ri(rng, 12, 98);
    const places = a >= 100 ? [1, 10, 100] : [1, 10];
    const place = pick(rng, places.filter((p) => Math.floor(a / p) % 10 !== 0));
    const digit = Math.floor(a / place) % 10;
    const placeName = place === 1 ? 'الآحاد' : place === 10 ? 'العشرات' : 'المئات';
    return {
      type, prompt: `ما قيمة الرقم ${digit} في العدد ${a}؟`, answer: digit * place,
      meta: { a, b: place, op: 'digit-value' },
      steps: [`الرقم ${digit} في خانة ${placeName}`],
      distractors: [digit, digit * (place === 1 ? 10 : 1), digit * place + 10],
    };
  }
  const a = type === 'hundreds-digit' ? ri(rng, 100, 999) : ri(rng, 11, diff === 3 ? 999 : 99);
  const digit = type === 'tens-digit' ? Math.floor(a / 10) % 10 : type === 'ones-digit' ? a % 10 : Math.floor(a / 100) % 10;
  const name = type === 'tens-digit' ? 'العشرات' : type === 'ones-digit' ? 'الآحاد' : 'المئات';
  const otherDigits = [a % 10, Math.floor(a / 10) % 10, Math.floor(a / 100) % 10];
  return {
    type, prompt: `ما رقم ${name} في العدد ${a}؟`, answer: digit,
    meta: { a, op: type }, distractors: [...otherDigits, digit + 1, digit * 10],
  };
}

function genAddition(rng: () => number, diff: 1 | 2 | 3): Draft {
  if (diff === 1 && rng() < 0.4) {
    const a = ri(rng, 5, 9);
    return {
      type: 'make-ten', prompt: `كم نحتاج لنكمل العشرة؟ ${a} + ؟ = 10`, answer: 10 - a,
      meta: { a, b: 10, op: 'make-ten' },
      steps: [`فكّر: ${a} قريبة من 10، كم ينقصها؟`],
      distractors: [10 - a + 1, 10 - a - 1, a],
    };
  }
  let a: number;
  let b: number;
  if (diff === 1) {
    a = ri(rng, 3, 9); b = ri(rng, 2, 9);
  } else if (diff === 2) {
    a = ri(rng, 15, 89); b = ri(rng, 6, 49);
    if (rng() < 0.7 && (a % 10) + (b % 10) < 10) b += 10 - ((a % 10) + (b % 10)) + ri(rng, 0, 3); // force a carry
  } else {
    a = ri(rng, 105, 899); b = ri(rng, 26, 499);
  }
  const answer = a + b;
  return {
    type: 'add', prompt: `${a} + ${b} = ؟`, answer,
    meta: { a, b, op: '+' },
    steps: diff === 1 ? ['ابدأ من العدد الأكبر ثم عدّ إلى الأمام'] : ['اجمع الآحاد أولًا', 'إذا زاد ناتج الآحاد عن 9 احمل عشرة إلى العشرات', 'اجمع العشرات ثم تحقق من الناتج'],
    distractors: [answer - 10, noCarryAdd(a, b), answer + 1, answer - 1, Math.abs(a - b), digitSwap(answer)],
  };
}

function genSubtraction(rng: () => number, diff: 1 | 2 | 3): Draft {
  let a: number;
  let b: number;
  if (diff === 1) {
    a = ri(rng, 6, 20); b = ri(rng, 2, a - 1);
  } else if (diff === 2) {
    a = ri(rng, 21, 99);
    b = ri(rng, 6, a - 1);
    if ((a % 10) >= (b % 10)) b += (a % 10) - (b % 10) + 1; // force a borrow
    if (b >= a) b = a - ri(rng, 1, 9);
  } else {
    a = ri(rng, 112, 999); b = ri(rng, 26, a - 1);
    if ((a % 10) >= (b % 10)) b += (a % 10) - (b % 10) + 1;
    if (b >= a) b = a - ri(rng, 1, 19);
  }
  const answer = a - b;
  return {
    type: 'subtract', prompt: `${a} - ${b} = ؟`, answer,
    meta: { a, b, op: '-' },
    steps: ['اطرح الآحاد أولًا', 'إذا كان رقم الآحاد أصغر، استلف عشرة من العشرات', 'تحقق بالجمع: الناتج + العدد المطروح يجب أن يساوي العدد الأول'],
    distractors: [a + b, noBorrowSub(a, b), answer + 10, answer - 10, answer + 1, answer - 1, digitSwap(answer)],
  };
}

function genMultiplication(rng: () => number, diff: 1 | 2 | 3): Draft {
  if (diff === 1 && rng() < 0.5) {
    const a = ri(rng, 2, 5);
    const b = ri(rng, 3, 5);
    const repeated = Array.from({ length: b }, () => a).join(' + ');
    if (rng() < 0.5) {
      return {
        type: 'repeated-addition', prompt: `${repeated} = ؟`, answer: a * b,
        meta: { a, b, op: 'repeated' },
        steps: [`هذا جمع متكرر: ${b} مرات العدد ${a}`, 'الجمع المتكرر هو بداية الضرب'],
        distractors: [a + b, a * (b - 1), a * (b + 1), a * b + 1],
      };
    }
    const visual = Array.from({ length: b }, () => '⭐'.repeat(a)).join('\n');
    return {
      type: 'array', prompt: `كم نجمة في الصورة؟ ${b} صفوف، في كل صف ${a} نجوم.`, visual, answer: a * b,
      meta: { a, b, op: 'array' },
      steps: ['عدّ نجوم صف واحد', 'ثم عدّ عدد الصفوف'],
      distractors: [a + b, a * (b - 1), a * (b + 1), a * b + a],
    };
  }
  let a: number;
  let b: number;
  if (diff === 1) { a = pick(rng, [2, 5, 10]); b = ri(rng, 2, 10); }
  else if (diff === 2) { a = ri(rng, 3, 9); b = ri(rng, 3, 9); }
  else { a = ri(rng, 12, 49); b = ri(rng, 3, 9); }
  const answer = a * b;
  return {
    type: 'multiply', prompt: `${a} × ${b} = ؟`, answer,
    meta: { a, b, op: '*' },
    steps: diff === 3 ? ['اضرب الآحاد أولًا', 'ثم اضرب العشرات واجمع الناتجين'] : [`تذكّر جدول ${a}`],
    distractors: [a + b, a * (b + 1), a * (b - 1), (a + 1) * b, answer + a, answer - a],
  };
}

function genDivision(rng: () => number, diff: 1 | 2 | 3): Draft {
  const b = diff === 1 ? pick(rng, [2, 3, 5]) : ri(rng, 2, 9);
  const q = diff === 3 ? ri(rng, 3, 15) : ri(rng, 2, 9);
  const r = diff === 1 ? 0 : diff === 2 ? (rng() < 0.4 ? ri(rng, 1, b - 1) : 0) : ri(rng, 0, b - 1);
  const a = b * q + r;
  return {
    type: r > 0 ? 'divide-remainder' : 'divide',
    prompt: `قسّم ${a} قطعة حلوى بالتساوي على ${b} أطفال. كم قطعة يأخذ كل طفل؟`,
    answer: q,
    meta: { a, b, op: '/' },
    steps: [
      'وزّع بالتساوي واحدًا واحدًا',
      `فكّر في جدول الضرب: ${b} × ؟ يقترب من ${a}`,
      r > 0 ? `سيتبقى ${r} لا يمكن توزيعه بالتساوي` : `تحقق بالضرب: الناتج × ${b} = ${a}`,
    ],
    distractors: [q + 1, q - 1, a - b, q + 2],
  };
}

function genFractions(rng: () => number, diff: 1 | 2 | 3): Draft {
  const types = diff === 1
    ? ['fraction-numerator', 'fraction-denominator', 'fraction-compare']
    : diff === 2
      ? ['fraction-numerator', 'fraction-denominator', 'fraction-compare', 'fraction-compare-unit']
      : ['fraction-compare', 'fraction-compare-unit', 'fraction-of'];
  const type = pick(rng, types);
  if (type === 'fraction-compare') {
    const d = ri(rng, 3, 9);
    let a = ri(rng, 1, d - 1);
    let c = ri(rng, 1, d - 1);
    if (a === c) c = c === d - 1 ? c - 1 : c + 1;
    const answer = Math.max(a, c);
    return {
      type, prompt: `أيهما أكبر: ${a}/${d} أم ${c}/${d}؟ اختر بسط الكسر الأكبر.`, answer,
      meta: { a, b: d, c, d, op: 'compare-num' },
      steps: ['المقامان متساويان، فالكسر الأكبر هو صاحب البسط الأكبر'],
      distractors: [Math.min(a, c), d, answer + 1],
    };
  }
  if (type === 'fraction-compare-unit') {
    let b = ri(rng, 2, 9);
    let d = ri(rng, 2, 9);
    if (b === d) d = d === 9 ? 8 : d + 1;
    const answer = Math.min(b, d);
    return {
      type, prompt: `أيهما أكبر: 1/${b} أم 1/${d}؟ اختر مقام الكسر الأكبر.`, answer,
      meta: { a: 1, b, c: 1, d, op: 'compare-den' },
      steps: ['عندما نقسم الشيء نفسه على أجزاء أقل، يكون كل جزء أكبر'],
      distractors: [Math.max(b, d), answer + 1, answer - 1],
    };
  }
  if (type === 'fraction-of') {
    const b = pick(rng, [2, 4]);
    const a = b * ri(rng, 3, 12);
    return {
      type, prompt: `ما ${b === 2 ? 'نصف' : 'ربع'} العدد ${a}؟`, answer: a / b,
      meta: { a, b, op: 'of' },
      steps: [`قسّم ${a} إلى ${b} أجزاء متساوية وخذ جزءًا واحدًا`],
      distractors: [a / b + 1, a / b - 1, a - b, a / 2 === a / b ? a / 4 : a / 2],
    };
  }
  const b = ri(rng, 2, 9);
  const a = ri(rng, 1, b - 1);
  const isNum = type === 'fraction-numerator';
  return {
    type, prompt: `في الكسر ${a}/${b}، ما ${isNum ? 'البسط' : 'المقام'}؟`, answer: isNum ? a : b,
    meta: { a, b, op: isNum ? 'numerator' : 'denominator' },
    steps: ['البسط هو الرقم في الأعلى، والمقام هو الرقم في الأسفل'],
    distractors: [isNum ? b : a, (isNum ? a : b) + 1, (isNum ? a : b) - 1],
  };
}

function genMoney(rng: () => number, diff: 1 | 2 | 3): Draft {
  if (rng() < 0.5) {
    const a = diff === 1 ? ri(rng, 2, 20) : diff === 2 ? ri(rng, 15, 90) : ri(rng, 120, 450);
    const b = diff === 1 ? ri(rng, 2, 20) : diff === 2 ? ri(rng, 10, 80) : ri(rng, 60, 300);
    const answer = a + b;
    return {
      type: 'money-total', prompt: `اشتريت قلمًا بـ ${a} جنيه وكراسة بـ ${b} جنيه. كم دفعت؟`, answer,
      meta: { a, b, op: '+' }, steps: WORD_STEPS,
      distractors: [Math.abs(a - b), answer + 1, answer - 10, noCarryAdd(a, b), digitSwap(answer)],
    };
  }
  const pay = diff === 1 ? pick(rng, [20, 50]) : diff === 2 ? pick(rng, [50, 100, 200]) : pick(rng, [200, 500, 1000]);
  const price = ri(rng, 3, pay - 2);
  const answer = pay - price;
  return {
    type: 'money-change', prompt: `معك ${pay} جنيه، اشتريت لعبة بـ ${price} جنيه. كم الباقي؟`, answer,
    meta: { a: pay, b: price, op: '-' }, steps: WORD_STEPS,
    distractors: [pay + price, answer + 1, answer - 1, noBorrowSub(pay, price), digitSwap(answer)],
  };
}

function genWordProblem(rng: () => number, diff: 1 | 2 | 3): Draft {
  const type = pick(rng, ['word-add', 'word-sub', 'word-mul', 'word-div'] as const);
  const scale = diff === 1 ? [3, 15] : diff === 2 ? [12, 80] : [35, 240];
  if (type === 'word-add') {
    const a = ri(rng, scale[0], scale[1]);
    const b = ri(rng, 2, scale[1]);
    const answer = a + b;
    return {
      type, prompt: `عند أحمد ${a} كراسات، اشترى ${b} كراسات أخرى من السوق. كم كراسة أصبحت عنده؟`, answer,
      meta: { a, b, op: '+' }, steps: WORD_STEPS,
      distractors: [Math.abs(a - b), answer + 1, answer - 10, noCarryAdd(a, b)],
    };
  }
  if (type === 'word-sub') {
    const a = ri(rng, scale[0] + 5, scale[1] + 10);
    const b = ri(rng, 2, a - 1);
    const answer = a - b;
    return {
      type, prompt: `كان في السلة ${a} برتقالة، أكل الأطفال ${b} منها. كم برتقالة بقيت؟`, answer,
      meta: { a, b, op: '-' }, steps: WORD_STEPS,
      distractors: [a + b, answer + 1, noBorrowSub(a, b), answer + 10],
    };
  }
  if (type === 'word-mul') {
    const a = diff === 1 ? ri(rng, 2, 5) : ri(rng, 3, 9);
    const b = diff === 1 ? ri(rng, 2, 6) : diff === 2 ? ri(rng, 3, 9) : ri(rng, 6, 15);
    const answer = a * b;
    return {
      type, prompt: `في كل صندوق ${b} أقلام، وعندنا ${a} صناديق. كم قلمًا في الصناديق كلها؟`, answer,
      meta: { a, b, op: '*' }, steps: WORD_STEPS,
      distractors: [a + b, a * (b + 1), a * (b - 1), answer + 1],
    };
  }
  const b = ri(rng, 2, 9);
  const q = diff === 1 ? ri(rng, 2, 6) : ri(rng, 3, 12);
  const a = b * q;
  return {
    type, prompt: `عندنا ${a} قطعة مانجو نريد توزيعها بالتساوي على ${b} أطفال. كم يأخذ كل طفل؟`, answer: q,
    meta: { a, b, op: '/' }, steps: WORD_STEPS,
    distractors: [a - b, q + 1, q - 1, q + 2],
  };
}

const GENERATORS: Record<string, (rng: () => number, diff: 1 | 2 | 3) => Draft> = {
  'numbers-0-20': genNumbers,
  'place-value': genPlaceValue,
  addition: genAddition,
  subtraction: genSubtraction,
  multiplication: genMultiplication,
  division: genDivision,
  fractions: genFractions,
  money: genMoney,
  'word-problems': genWordProblem,
  // Aliases used by the bundled content skill ids.
  compare: genNumbers,
  'life-math': (rng, diff) => (rng() < 0.5 ? genMoney(rng, diff) : genWordProblem(rng, diff)),
};

const CONCRETE_TYPES = new Set(['count', 'array', 'repeated-addition']);

export function generateMathExercise(skill: string, difficulty: 1 | 2 | 3, seed: number): MathGenExercise {
  const rng = mulberry32(seed * 2654435761 + difficulty * 97 + skill.length);
  const gen = GENERATORS[skill] ?? genNumbers;
  const effectiveSkill = GENERATORS[skill] ? skill : 'numbers-0-20';
  const draft = gen(rng, difficulty);
  const stage: MathGenExercise['stage'] = CONCRETE_TYPES.has(draft.type)
    ? difficulty === 3 ? 'pictorial' : 'concrete'
    : difficulty === 3 ? 'abstract' : 'pictorial';
  return {
    id: `${effectiveSkill}-${difficulty}-${seed}`,
    skill: effectiveSkill,
    type: draft.type,
    prompt: draft.prompt,
    visual: draft.visual,
    answer: draft.answer,
    options: makeOptions(draft.answer, draft.distractors, rng),
    stage,
    steps: draft.steps,
    meta: draft.meta,
  };
}

/** Recomputes the answer from meta operands; false when meta is missing or inconsistent. */
export function verifyMathExercise(ex: MathGenExercise): boolean {
  if (!ex.meta || typeof ex.meta.a !== 'number') return false;
  const { a, b, op, c, d } = ex.meta;
  let expected: number | null = null;
  switch (op) {
    case 'count': expected = a; break;
    case 'max': expected = Math.max(a, b ?? a); break;
    case 'min': expected = Math.min(a, b ?? a); break;
    case 'after': expected = a + 1; break;
    case 'before': expected = a - 1; break;
    case 'between': expected = a + 1; break;
    case 'ones-digit': expected = a % 10; break;
    case 'tens-digit': expected = Math.floor(a / 10) % 10; break;
    case 'hundreds-digit': expected = Math.floor(a / 100) % 10; break;
    case 'digit-value': expected = b ? (Math.floor(a / b) % 10) * b : null; break;
    case 'make-ten': expected = (b ?? 10) - a; break;
    case '+': expected = a + (b ?? 0); break;
    case '-': expected = a - (b ?? 0); break;
    case '*':
    case 'repeated':
    case 'array': expected = a * (b ?? 1); break;
    case '/': expected = b ? Math.floor(a / b) : null; break;
    case 'numerator': expected = a; break;
    case 'denominator': expected = b ?? null; break;
    case 'compare-num': expected = b && d && c !== undefined ? (a / b > c / d ? a : c) : null; break;
    case 'compare-den': expected = b && d ? (1 / b > 1 / d ? b : d) : null; break;
    case 'of': expected = b ? a / b : null; break;
    default: expected = null;
  }
  if (expected === null || expected !== ex.answer) return false;
  return ex.options.length === 4 && new Set(ex.options).size === 4 && ex.options.includes(ex.answer);
}

/** Names the likely misconception behind a wrong choice. */
export function classifyMathError(ex: MathGenExercise, chosen: number): MathErrorType {
  if (chosen === ex.answer) return 'unknown';
  const swapped = digitSwap(ex.answer);
  if (swapped !== ex.answer && chosen === swapped) return 'place-value';
  if (!ex.meta) return 'unknown';
  const { a, b = 0, op } = ex.meta;

  if (ex.skill === 'word-problems' || ex.type.startsWith('word-')) {
    if (Math.abs(chosen - ex.answer) === 1) return 'counting';
    return 'word-problem';
  }
  if (ex.skill === 'place-value') return 'place-value';
  if (op === '-') {
    if (chosen === a + b) return 'operation-confusion';
    if (chosen === noBorrowSub(a, b) || Math.abs(chosen - ex.answer) === 10) return 'carry-borrow';
  }
  if (op === '+') {
    if (chosen === Math.abs(a - b)) return 'operation-confusion';
    if (chosen === noCarryAdd(a, b) || Math.abs(chosen - ex.answer) === 10) return 'carry-borrow';
  }
  if (op === '*' || op === 'repeated' || op === 'array') {
    if (chosen === a + b) return 'operation-confusion';
    if (chosen === a * (b + 1) || chosen === a * (b - 1) || chosen === (a + 1) * b || chosen === (a - 1) * b) return 'tables';
  }
  if (op === '/') {
    if (chosen === a - b) return 'operation-confusion';
    if (Math.abs(chosen - ex.answer) === 1) return 'tables';
  }
  if (ex.skill === 'numbers-0-20') {
    return Math.abs(chosen - ex.answer) === 1 ? 'counting' : 'number-sense';
  }
  if (ex.skill === 'fractions') return 'number-sense';
  if (Math.abs(chosen - ex.answer) === 1) return 'counting';
  return 'unknown';
}
