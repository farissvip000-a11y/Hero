// Field-test mode — pure logic (round 4, prompt 2).
//
// A parent runs a short, guided observation session with a real child and
// logs what actually happens: did the child understand the instructions, how
// long until the first success, how much help was needed, where they got
// stuck. This is evidence about the APP, never a test of the child, and the
// child may stop at any moment. Guided task lists mirror the four scenarios
// in FIELD-TEST.md (brother-game/FIELD-TEST.md).
//
// Pure module (no React Native imports); persistence lives in
// src/storage/fieldTestStore.ts, UI in app/parent-field-test.tsx.

export type TaskOutcome = 'independent' | 'hinted' | 'failed';

export const OUTCOME_LABELS_AR: Record<TaskOutcome, string> = {
  independent: 'نجح وحده',
  hinted: 'نجح بمساعدة',
  failed: 'لم يستطع بعد',
};

export interface FieldTask {
  id: string;
  /** App skill id when the task maps to one; '' for free observation tasks. */
  skillId: string;
  activityAr: string;
  outcome: TaskOutcome | null;
  /** Highest hint level used: 0 = none … 3 = answer nearly given. */
  hintLevel: 0 | 1 | 2 | 3;
  errors: number;
  durationSec: number;
  /** Seconds from session start when the outcome was logged; null until logged. */
  completedAtOffsetSec: number | null;
  notes: string;
}

export interface SessionObservations {
  understoodInstructions: boolean | null;
  /** How the child understood: 'audio' | 'image' | 'text' | 'parent' | ''. */
  understoodVia: string;
  helpRequests: number;
  fatigueSigns: boolean;
  boredomSigns: boolean;
  /** Minute at which fatigue/boredom first appeared; null if never. */
  fatigueAtMinute: number | null;
  notes: string;
}

export interface FieldSession {
  id: string;
  /** Pseudonym only — never the child's full name. */
  childId: string;
  scenarioId: string;
  dateISO: string;
  startedAt: string;
  endedAt: string | null;
  tasks: FieldTask[];
  observations: SessionObservations;
  parentNotes: string;
}

export interface GuidedScenario {
  id: string;
  titleAr: string;
  tasks: { skillId: string; activityAr: string }[];
}

/** Guided checklists from FIELD-TEST.md §٤ (scenarios أ–د) plus a free one. */
export const GUIDED_SCENARIOS: GuidedScenario[] = [
  {
    id: 'scenario-a',
    titleAr: 'أ — طفل لا يعرف الحروف',
    tasks: [
      { skillId: '', activityAr: 'افتح التطبيق واترك الطفل يجد زر البدء بنفسه — هل عرف أين يضغط؟' },
      { skillId: 'placement-arabic', activityAr: 'اختبار تحديد المستوى في العربية — هل فهم المطلوب دون شرح؟' },
      { skillId: 'arabic-letters', activityAr: 'أول درس حرف — هل فهم التعليمات الصوتية وميّز صوت الحرف؟' },
      { skillId: '', activityAr: 'ملاحظة التوقف: هل توقف عند أي شاشة أو طلب مساعدة؟ متى؟' },
      { skillId: '', activityAr: 'اسأله بعد الدرس: «ما الحرف الذي تعلمته؟» وسجّل إجابته كما هي' },
    ],
  },
  {
    id: 'scenario-b',
    titleAr: 'ب — يعرف بعض الحروف ولا يدمج الأصوات',
    tasks: [
      { skillId: 'placement-arabic', activityAr: 'تحديد المستوى — هل تجاوز التطبيق الحروف التي يعرفها؟' },
      { skillId: 'arabic-blending', activityAr: 'درس المقاطع ثم الدمج — أين تعثر: السماع؟ الترتيب؟ النطق؟' },
      { skillId: 'game-word-builder', activityAr: 'لعبة «تركيب الكلمات» — هل فهم قواعدها دون شرح؟' },
      { skillId: '', activityAr: 'كلمة جديدة من خارج التطبيق (كتاب/لافتة) — اطلب قراءتها' },
      { skillId: '', activityAr: 'سجّل الطريقة: دمج صوتًا صوتًا أم تخمين من الصورة؟' },
    ],
  },
  {
    id: 'scenario-c',
    titleAr: 'ج — يعرف العدّ ولا يستطيع الجمع',
    tasks: [
      { skillId: 'placement-math', activityAr: 'تحديد مستوى الرياضيات — هل تجاوز العدّ الذي يتقنه؟' },
      { skillId: 'math-addition', activityAr: 'درس الجمع المحسوس — هل فهم فكرة «نضمّ مجموعتين»؟' },
      { skillId: 'game-shop', activityAr: 'لعبة «متجر الأرقام» — هل حسب المجموع والباقي بنفسه؟' },
      { skillId: '', activityAr: 'حياة يومية: قطع صغيرة «معك ٤ وأعطيتك ٣، كم صار معك؟»' },
      { skillId: '', activityAr: 'سجّل الطريقة: عدّ الكل؟ أكمل العدّ من ٤؟ استخدم أصابعه؟' },
    ],
  },
  {
    id: 'scenario-d',
    titleAr: 'د — يعرف الحروف الإنجليزية ولا يقرأ كلمات',
    tasks: [
      { skillId: 'placement-english', activityAr: 'تحديد مستوى الإنجليزية — هل تجاوز الحروف التي يعرفها؟' },
      { skillId: 'english-phonics', activityAr: 'دروس الأصوات القصيرة ثم كلمات CVC (مثل cat) — أين تعثر؟' },
      { skillId: '', activityAr: 'كلمة إنجليزية جديدة من علبة أو كتاب لم يتدرب عليها' },
      { skillId: '', activityAr: 'سجّل: هل نطق كل صوت ثم دمجه؟ هل عرف المعنى بعد القراءة؟' },
    ],
  },
  {
    id: 'free',
    titleAr: 'جلسة حرة — مهام من اختياري',
    tasks: [
      { skillId: '', activityAr: 'أول دقيقة: راقب دون تدخل — هل فهم ما المطلوب؟' },
      { skillId: '', activityAr: 'درس واحد يختاره الطفل' },
      { skillId: '', activityAr: 'لعبة واحدة يختارها الطفل' },
      { skillId: '', activityAr: 'قصة أو مراجعة' },
      { skillId: '', activityAr: 'مثال من الحياة اليومية (قراءة/حساب/إنجليزية)' },
    ],
  },
];

let taskSeq = 0;
function nextTaskId(): string {
  taskSeq += 1;
  return `task-${Date.now().toString(36)}-${taskSeq}`;
}

export function emptyObservations(): SessionObservations {
  return {
    understoodInstructions: null,
    understoodVia: '',
    helpRequests: 0,
    fatigueSigns: false,
    boredomSigns: false,
    fatigueAtMinute: null,
    notes: '',
  };
}

export function createSession(
  childId: string,
  scenarioId: string,
  nowIso: string = new Date().toISOString(),
): FieldSession {
  const scenario = GUIDED_SCENARIOS.find((s) => s.id === scenarioId) ?? GUIDED_SCENARIOS[4];
  return {
    id: `session-${nowIso}-${childId}`,
    childId,
    scenarioId: scenario.id,
    dateISO: nowIso.slice(0, 10),
    startedAt: nowIso,
    endedAt: null,
    tasks: scenario.tasks.map((t) => ({
      id: nextTaskId(),
      skillId: t.skillId,
      activityAr: t.activityAr,
      outcome: null,
      hintLevel: 0,
      errors: 0,
      durationSec: 0,
      completedAtOffsetSec: null,
      notes: '',
    })),
    observations: emptyObservations(),
    parentNotes: '',
  };
}

export function addTask(session: FieldSession, activityAr: string, skillId = ''): FieldSession {
  return {
    ...session,
    tasks: [
      ...session.tasks,
      {
        id: nextTaskId(),
        skillId,
        activityAr,
        outcome: null,
        hintLevel: 0,
        errors: 0,
        durationSec: 0,
        completedAtOffsetSec: null,
        notes: '',
      },
    ],
  };
}

/** Log (or update) one task's outcome. Returns a new session. */
export function logTask(
  session: FieldSession,
  taskId: string,
  patch: Partial<Pick<FieldTask, 'outcome' | 'hintLevel' | 'errors' | 'durationSec' | 'notes'>>,
  offsetSec: number,
): FieldSession {
  return {
    ...session,
    tasks: session.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            ...patch,
            completedAtOffsetSec:
              patch.outcome !== undefined && patch.outcome !== null
                ? t.completedAtOffsetSec ?? offsetSec
                : t.completedAtOffsetSec,
          }
        : t,
    ),
  };
}

export function finishSession(session: FieldSession, nowIso: string = new Date().toISOString()): FieldSession {
  return { ...session, endedAt: nowIso };
}

export interface SessionSummary {
  totalTasks: number;
  loggedTasks: number;
  independentCount: number;
  hintedCount: number;
  failedCount: number;
  /** independent / logged as 0–100, one decimal (0 when nothing logged). */
  independentPercent: number;
  /** Sum of hint levels across logged tasks. */
  totalHints: number;
  totalErrors: number;
  totalDurationSec: number;
  /** Seconds from session start to the first independent/hinted success. */
  timeToFirstSuccessSec: number | null;
  helpRequests: number;
}

export function summarizeSession(session: FieldSession): SessionSummary {
  const logged = session.tasks.filter((t) => t.outcome !== null);
  const independent = logged.filter((t) => t.outcome === 'independent');
  const hinted = logged.filter((t) => t.outcome === 'hinted');
  const failed = logged.filter((t) => t.outcome === 'failed');
  const successes = logged
    .filter((t) => t.outcome === 'independent' || t.outcome === 'hinted')
    .map((t) => t.completedAtOffsetSec)
    .filter((n): n is number => n !== null);
  return {
    totalTasks: session.tasks.length,
    loggedTasks: logged.length,
    independentCount: independent.length,
    hintedCount: hinted.length,
    failedCount: failed.length,
    independentPercent:
      logged.length === 0 ? 0 : Math.round((independent.length / logged.length) * 1000) / 10,
    totalHints: logged.reduce((s, t) => s + t.hintLevel, 0),
    totalErrors: logged.reduce((s, t) => s + t.errors, 0),
    totalDurationSec: logged.reduce((s, t) => s + t.durationSec, 0),
    timeToFirstSuccessSec: successes.length ? Math.min(...successes) : null,
    helpRequests: session.observations.helpRequests,
  };
}

function fmtDuration(sec: number): string {
  if (sec < 60) return `${Math.round(sec)} ثانية`;
  return `${Math.floor(sec / 60)} دقيقة و${Math.round(sec % 60)} ثانية`;
}

const UNDERSTOOD_VIA_AR: Record<string, string> = {
  audio: 'الصوت',
  image: 'الصورة',
  text: 'قراءة النص',
  parent: 'شرح ولي الأمر',
};

/** Anonymous Arabic session report (pseudonym only, no personal data). */
export function exportSessionArabic(session: FieldSession): string {
  const s = summarizeSession(session);
  const scenario = GUIDED_SCENARIOS.find((x) => x.id === session.scenarioId);
  const o = session.observations;
  const lines: string[] = [
    'تقرير تجربة ميدانية — أكاديمية الأبطال',
    `الطفل (اسم مستعار): ${session.childId} — التاريخ: ${session.dateISO}`,
    `السيناريو: ${scenario?.titleAr ?? session.scenarioId}`,
    '',
    `المهام المسجلة: ${s.loggedTasks}/${s.totalTasks}`,
    `نجح وحده: ${s.independentCount} (${s.independentPercent}%) — بمساعدة: ${s.hintedCount} — لم يستطع بعد: ${s.failedCount}`,
    `مجموع التلميحات: ${s.totalHints} — مجموع الأخطاء: ${s.totalErrors} — طلبات المساعدة: ${s.helpRequests}`,
    `زمن أول نجاح: ${s.timeToFirstSuccessSec === null ? 'لم يتحقق بعد' : fmtDuration(s.timeToFirstSuccessSec)}`,
    `مدة المهام المسجلة: ${fmtDuration(s.totalDurationSec)}`,
    '',
    'المهام:',
  ];
  for (const t of session.tasks) {
    if (t.outcome === null) {
      lines.push(`- ${t.activityAr} — لم تُسجَّل`);
      continue;
    }
    const hint = t.hintLevel > 0 ? ` — مستوى التلميح: ${t.hintLevel}` : '';
    const err = t.errors > 0 ? ` — أخطاء: ${t.errors}` : '';
    const note = t.notes ? ` — ملاحظة: ${t.notes}` : '';
    lines.push(
      `- ${t.activityAr} — ${OUTCOME_LABELS_AR[t.outcome]} (${fmtDuration(t.durationSec)})${hint}${err}${note}`,
    );
  }
  lines.push('', 'ملاحظات الجلسة:');
  lines.push(
    `- فهم التعليمات: ${
      o.understoodInstructions === null
        ? 'غير مسجل'
        : o.understoodInstructions
          ? `نعم (من ${UNDERSTOOD_VIA_AR[o.understoodVia] ?? '—'})`
          : 'لا'
    }`,
  );
  lines.push(
    `- علامات التعب: ${o.fatigueSigns ? `ظهرت${o.fatigueAtMinute !== null ? ` عند الدقيقة ${o.fatigueAtMinute}` : ''}` : 'لا'} — علامات الملل: ${o.boredomSigns ? 'ظهرت' : 'لا'}`,
  );
  if (o.notes) lines.push(`- ملاحظات: ${o.notes}`);
  if (session.parentNotes) lines.push(`- ملاحظات ولي الأمر: ${session.parentNotes}`);
  lines.push(
    '',
    'تنبيه: تجربة طفل واحد لا تثبت الفاعلية العامة؛ هذه ملاحظات موثقة لاتخاذ قرارات تحسين.',
  );
  return lines.join('\n');
}

export function exportSessionJson(session: FieldSession): string {
  return JSON.stringify(
    {
      kind: 'heroes-academy-field-test-session',
      version: 1,
      exportedAt: new Date().toISOString(),
      summary: summarizeSession(session),
      session,
    },
    null,
    2,
  );
}

// ---------------------------------------------------------------------------
// Serialization (versioned; tolerant of old/partial payloads)
// ---------------------------------------------------------------------------

export interface SerializedFieldTests {
  version: 1;
  sessions: FieldSession[];
}

export function serializeFieldTests(sessions: FieldSession[]): string {
  const payload: SerializedFieldTests = { version: 1, sessions };
  return JSON.stringify(payload);
}

const OUTCOMES: TaskOutcome[] = ['independent', 'hinted', 'failed'];

function sanitizeTask(raw: unknown): FieldTask | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Partial<FieldTask>;
  if (typeof t.id !== 'string' || typeof t.activityAr !== 'string') return null;
  const hint = [0, 1, 2, 3].includes(t.hintLevel as number) ? (t.hintLevel as 0 | 1 | 2 | 3) : 0;
  return {
    id: t.id,
    skillId: typeof t.skillId === 'string' ? t.skillId : '',
    activityAr: t.activityAr,
    outcome: t.outcome && OUTCOMES.includes(t.outcome) ? t.outcome : null,
    hintLevel: hint,
    errors: typeof t.errors === 'number' && t.errors >= 0 ? Math.floor(t.errors) : 0,
    durationSec: typeof t.durationSec === 'number' && t.durationSec >= 0 ? t.durationSec : 0,
    completedAtOffsetSec:
      typeof t.completedAtOffsetSec === 'number' ? t.completedAtOffsetSec : null,
    notes: typeof t.notes === 'string' ? t.notes : '',
  };
}

function sanitizeSession(raw: unknown): FieldSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<FieldSession>;
  if (typeof s.id !== 'string' || typeof s.childId !== 'string') return null;
  const o = (s.observations ?? {}) as Partial<SessionObservations>;
  return {
    id: s.id,
    childId: s.childId,
    scenarioId: typeof s.scenarioId === 'string' ? s.scenarioId : 'free',
    dateISO: typeof s.dateISO === 'string' ? s.dateISO : '',
    startedAt: typeof s.startedAt === 'string' ? s.startedAt : '',
    endedAt: typeof s.endedAt === 'string' ? s.endedAt : null,
    tasks: Array.isArray(s.tasks)
      ? s.tasks.map(sanitizeTask).filter((t): t is FieldTask => t !== null)
      : [],
    observations: {
      understoodInstructions:
        typeof o.understoodInstructions === 'boolean' ? o.understoodInstructions : null,
      understoodVia: typeof o.understoodVia === 'string' ? o.understoodVia : '',
      helpRequests:
        typeof o.helpRequests === 'number' && o.helpRequests >= 0 ? Math.floor(o.helpRequests) : 0,
      fatigueSigns: o.fatigueSigns === true,
      boredomSigns: o.boredomSigns === true,
      fatigueAtMinute: typeof o.fatigueAtMinute === 'number' ? o.fatigueAtMinute : null,
      notes: typeof o.notes === 'string' ? o.notes : '',
    },
    parentNotes: typeof s.parentNotes === 'string' ? s.parentNotes : '',
  };
}

export function deserializeFieldTests(raw: string | null): SerializedFieldTests {
  const empty: SerializedFieldTests = { version: 1, sessions: [] };
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<SerializedFieldTests>;
    if (!parsed || !Array.isArray(parsed.sessions)) return empty;
    return {
      version: 1,
      sessions: parsed.sessions
        .map(sanitizeSession)
        .filter((s): s is FieldSession => s !== null),
    };
  } catch {
    return empty;
  }
}
