// Recovery lesson source: Role 5 canonical JSON (src/content/recovery).
// Canonical fields only (ARCHITECTURE_01 §4.2): id / skillTag / bankVersion;
// draw preference via poolHints + coreHints (§5.3 — engine draw is authority).
import {
  loadRecoveryLesson as loadRawLesson,
  type RecoveryLesson as RawLesson,
  type RecoveryVisual,
} from '../../content/recovery';
import recoveryMeta from '../../content/recovery/meta.json';
import type { BankItemLike } from '../../engine/recoveryProgress';
import { hasValidPairs, isPlayableItem } from '../../engine/recoveryGuards';

export type { RecoveryVisual };

export interface LessonOption {
  id: string;
  label: string; // glyph / word / numeral — always renderable
  emoji?: string;
  value?: number;
  visual?: RecoveryVisual;
}

export interface LessonPracticeItem {
  id: string;
  kind: string;
  promptAr: string;
  visual?: RecoveryVisual;
  options: LessonOption[];
  correctId?: string;
  pairs?: { id: string; leftLabel: string; leftEmoji?: string; rightLabel: string; rightEmoji?: string; rightVisual?: RecoveryVisual }[];
  skillTag: string;
  audioKey?: string;
  audioSource?: string;
  contentCategory?: 'general' | 'quran';
  quranText?: string;
  reciter?: { reciterAr: string; sourceUrl: string; terms: string };
  scaffold: { hintVisual: string; reduceTo: number; workedExampleStep: string };
}

export interface LessonBankItem extends BankItemLike {
  kind: string;
  promptAr: string;
  visual?: RecoveryVisual;
  options: LessonOption[];
  correctId: string;
  target?: number;
  trayCount?: number;
}

export interface LessonTeachStep {
  id: string;
  titleAr: string;
  bodyAr: string;
  visual: RecoveryVisual;
  audioKeys: string[];
  audioSource?: string;
  contentCategory?: 'general' | 'quran';
  quranText?: string;
  quranRef?: string;
  reciter?: { reciterAr: string; sourceUrl: string; terms: string };
  basmalaAr?: string;
  basmalaAudioKey?: string;
  audioStatus?: 'none';
  audioNoticeAr?: string;
}

export interface RecoveryLessonUI {
  id: string;
  subject: 'arabic' | 'math' | 'quran' | 'islamic' | 'science' | 'english' | 'ict';
  audioNoticeAr?: string;
  trialLabelAr?: string;
  titleAr: string;
  objectiveAr: string;
  skillId: string;
  sourceAr: string;
  version: number;
  audioSource?: string;
  steps: LessonTeachStep[];
  practice: LessonPracticeItem[];
  assessment: { passScore: number; total: number; bank: LessonBankItem[]; bankVersion: number; poolHints: { a: string[]; b: string[] }; coreHints: { a: string[]; b: string[] } };
  reward: { stars: number; messageAr: string };
  audioKeys: string[];
}

type Loose = Record<string, unknown>;

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

function normalizeOption(raw: Loose): LessonOption {
  const label =
    str(raw.glyph) ?? str(raw.labelAr) ?? (typeof raw.value === 'number' ? String(raw.value) : '؟');
  return {
    id: str(raw.id) ?? 'o?',
    label,
    emoji: str(raw.emoji),
    value: typeof raw.value === 'number' ? raw.value : undefined,
    visual: raw.visual as RecoveryVisual | undefined,
  };
}

function normalizeLesson(raw: RawLesson): RecoveryLessonUI {
  const steps = (raw.steps ?? []).map((s) => {
    const ls = s as unknown as Loose;
    return {
      id: s.id,
      titleAr: s.titleAr,
      bodyAr: s.bodyAr,
      visual: s.visual,
      audioKeys: s.audioKeys ?? [],
      audioSource: s.audioSource,
      contentCategory: s.contentCategory,
      quranText: s.quranText,
      quranRef: s.quranRef,
      reciter: s.reciter,
      basmalaAr: s.basmalaAr,
      basmalaAudioKey: s.basmalaAudioKey,
      audioStatus: s.audioStatus,
      audioNoticeAr: s.audioNoticeAr,
    } satisfies LessonTeachStep;
    void ls;
  });
  // QA-012: never normalise absent pairs to [] (an empty array is truthy
  // and rendered a 0-cell matching board that trapped the child). Pairs
  // exist only when ≥2 renderable pairs are authored; a match-pairs item
  // without them falls back to its authored options. Items with no
  // completable interaction at all are dropped — skipped, never shown.
  const practice: LessonPracticeItem[] = (raw.practice ?? [])
    .filter((p) => isPlayableItem(p as unknown as Loose))
    .map((p) => {
    const lp = p as unknown as Loose;
    return {
      id: p.id,
      kind: p.kind,
      promptAr: p.promptAr,
      visual: p.visual,
      options: (p.options ?? []).map((o) => normalizeOption(o as unknown as Loose)),
      correctId: p.correctId,
      pairs: hasValidPairs(p.pairs)
        ? (p.pairs ?? []).map((pr) => {
            const lpr = pr as unknown as Loose;
            return {
              id: pr.id,
              leftLabel: str(lpr.glyph) ?? (typeof lpr.value === 'number' ? String(lpr.value) : str(lpr.labelAr) ?? '?'),
              rightLabel: str(lpr.labelAr) ?? '',
              rightEmoji: str(lpr.emoji),
              rightVisual: lpr.visual as RecoveryVisual | undefined,
            };
          })
        : undefined,
      skillTag: p.skillTag,
      audioKey: p.audioKey,
      audioSource: p.audioSource,
      contentCategory: p.contentCategory,
      quranText: p.quranText,
      reciter: p.reciter,
      scaffold: p.scaffold ?? { hintVisual: '', reduceTo: 2, workedExampleStep: steps[0]?.id ?? '' },
    };
  });
  // Same never-trap rule for the test bank: unplayable items never enter a draw.
  const bank: LessonBankItem[] = (raw.assessment?.bank ?? [])
    .filter((q) => isPlayableItem(q as unknown as Loose))
    .map((q) => {
    const lq = q as unknown as Loose;
    return {
      id: q.id,
      kind: q.kind,
      promptAr: q.promptAr,
      visual: q.visual,
      options: (q.options ?? []).map((o) => normalizeOption(o as unknown as Loose)),
      correctId: q.correctId ?? '',
      target: q.target,
      trayCount: q.trayCount,
      skillTag: q.skillTag,
    };
  });
  return {
    id: raw.id,
    subject: raw.subject,
    audioNoticeAr: raw.audioNoticeAr,
    trialLabelAr: raw.trialLabelAr,
    titleAr: raw.titleAr,
    objectiveAr: raw.objectiveAr,
    skillId: raw.skillId,
    sourceAr: raw.sourceAr,
    version: raw.version,
    audioSource: raw.audioSource,
    steps,
    practice,
    assessment: {
      passScore: raw.assessment?.passScore ?? 9,
      total: raw.assessment?.total ?? 10,
      bank,
      bankVersion: raw.bankVersion,
      poolHints: raw.assessment.poolHints,
      coreHints: raw.assessment.coreHints,
    },
    reward: raw.reward ?? { stars: 3, messageAr: 'أحسنت يا بطل!' },
    audioKeys: raw.assets?.audioKeys ?? [],
  };
}

// Round 7 bundle split: lists read the light meta index; full lessons
// load on demand (one async chunk per lesson) and normalize on arrival.
export interface RecoveryLessonMeta {
  id: string;
  titleAr: string;
  subject: 'arabic' | 'math' | 'quran' | 'islamic' | 'science' | 'english' | 'ict';
  skillId: string;
  objectiveAr: string;
  audioKeys: string[];
}

const METAS = (recoveryMeta as { lessons: RecoveryLessonMeta[] }).lessons;

export function getRecoveryLessonMetas(): RecoveryLessonMeta[] {
  return METAS;
}

export function lessonMetasBySubject(subject: RecoveryLessonMeta['subject']): RecoveryLessonMeta[] {
  return METAS.filter((l) => l.subject === subject);
}

const uiCache = new Map<string, RecoveryLessonUI>();

export async function loadRecoveryLesson(id: string): Promise<RecoveryLessonUI | undefined> {
  const hit = uiCache.get(id);
  if (hit) return hit;
  const raw = await loadRawLesson(id);
  if (!raw) return undefined;
  const ui = normalizeLesson(raw);
  uiCache.set(id, ui);
  return ui;
}

export const SUBJECT_META: Record<'arabic' | 'math' | 'quran' | 'islamic' | 'science' | 'english' | 'ict', { titleAr: string; icon: string }> = {
  arabic: { titleAr: 'العربية', icon: '🔤' },
  math: { titleAr: 'الرياضيات', icon: '🔢' },
  quran: { titleAr: 'القرآن الكريم', icon: '📖' },
  islamic: { titleAr: 'التربية الإسلامية', icon: '🌙' },
  science: { titleAr: 'العلوم', icon: '🔬' },
  english: { titleAr: 'الإنجليزية', icon: '🌍' },
  ict: { titleAr: 'الحاسوب', icon: '💻' },
};

export const SKILL_STATUS_AR: Record<string, { labelAr: string; icon: string }> = {
  'not-started': { labelAr: 'جديد', icon: '🌱' },
  learning: { labelAr: 'يتعلم الآن', icon: '📖' },
  practicing: { labelAr: 'يتدرب', icon: '✏️' },
  'test-a-passed': { labelAr: 'اجتاز الاختبار الأول — اختبار الغد قادم', icon: '⭐' },
  mastered: { labelAr: 'أُتقن ✓', icon: '🏆' },
  'review-due': { labelAr: 'مراجعة مستحقة اليوم', icon: '🔁' },
  stable: { labelAr: 'إتقان ثابت', icon: '💎' },
};


/**
 * Exposure-aware draw preference (ARCHITECTURE_01 §5.3): hints order the
 * draw (core → pool → rest) by folding non-hinted ids into the "seen" set;
 * selectTestItems keeps tag balance + exclusions. Engine draw is authority.
 */
export function hintSeenIds(lesson: RecoveryLessonUI, side: 'a' | 'b', seen: string[]): string[] {
  const preferred = new Set<string>([...lesson.assessment.coreHints[side], ...lesson.assessment.poolHints[side]]);
  const folded = lesson.assessment.bank.map((b) => b.id).filter((id) => !preferred.has(id));
  return [...seen, ...folded];
}
