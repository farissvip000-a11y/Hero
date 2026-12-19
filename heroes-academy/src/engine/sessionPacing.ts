// Session pacing: short learning sessions with an optional, adjustable
// break suggestion. The break is always a suggestion, never a lockout —
// the child may keep going, and no reward or progress is ever withheld
// for taking (or skipping) a break. Pure functions; storage persists the
// settings (see getSessionSettings/saveSessionSettings in storage).

export interface SessionSettings {
  /** Minutes of continuous learning before a break is suggested. Clamped to 5–30. */
  breakAfterMinutes: number;
  /** When false, no break is ever suggested. */
  breakEnabled: boolean;
}

export const BREAK_MIN_MINUTES = 5;
export const BREAK_MAX_MINUTES = 30;
export const DEFAULT_SESSION_SETTINGS: SessionSettings = { breakAfterMinutes: 12, breakEnabled: true };

/** Clamps/validates raw (possibly stored or UI-supplied) settings. */
export function normalizeSessionSettings(raw?: Partial<SessionSettings> | null): SessionSettings {
  const minutes = Math.round(Number(raw?.breakAfterMinutes));
  return {
    breakAfterMinutes: Number.isFinite(minutes)
      ? Math.min(BREAK_MAX_MINUTES, Math.max(BREAK_MIN_MINUTES, minutes))
      : DEFAULT_SESSION_SETTINGS.breakAfterMinutes,
    breakEnabled: typeof raw?.breakEnabled === 'boolean' ? raw.breakEnabled : DEFAULT_SESSION_SETTINGS.breakEnabled,
  };
}

const toMs = (t: Date | string | number): number => (t instanceof Date ? t.getTime() : new Date(t).getTime());

/** Whole minutes elapsed since the session started (0 for invalid/future starts). */
export function sessionElapsedMinutes(startedAt: Date | string | number, now: Date | string | number = new Date()): number {
  const diff = toMs(now) - toMs(startedAt);
  return Number.isFinite(diff) && diff > 0 ? Math.floor(diff / 60000) : 0;
}

/** True when the session has run at least breakAfterMinutes and breaks are enabled. */
export function shouldSuggestBreak(
  startedAt: Date | string | number,
  now: Date | string | number = new Date(),
  settings: SessionSettings = DEFAULT_SESSION_SETTINGS,
): boolean {
  const s = normalizeSessionSettings(settings);
  if (!s.breakEnabled) return false;
  return sessionElapsedMinutes(startedAt, now) >= s.breakAfterMinutes;
}

/** Minutes left before the break suggestion (0 when already due or breaks are off). */
export function minutesUntilBreak(
  startedAt: Date | string | number,
  now: Date | string | number = new Date(),
  settings: SessionSettings = DEFAULT_SESSION_SETTINGS,
): number {
  const s = normalizeSessionSettings(settings);
  if (!s.breakEnabled) return 0;
  return Math.max(0, s.breakAfterMinutes - sessionElapsedMinutes(startedAt, now));
}

/** ISO timestamp at which the break becomes due. */
export function breakDueAt(startedAt: Date | string | number, settings: SessionSettings = DEFAULT_SESSION_SETTINGS): string {
  const s = normalizeSessionSettings(settings);
  return new Date(toMs(startedAt) + s.breakAfterMinutes * 60000).toISOString();
}

/** Stable message keys so the UI/audio layers can localize or voice the break prompt. */
export const BREAK_MESSAGE_KEYS = {
  title: 'session.break.title',
  body: 'session.break.body',
  rest: 'session.break.rest',
  continue: 'session.break.continue',
} as const;

export const BREAK_MESSAGES_AR: Record<(typeof BREAK_MESSAGE_KEYS)[keyof typeof BREAK_MESSAGE_KEYS], string> = {
  'session.break.title': 'وقت استراحة قصيرة يا بطل 🌿',
  'session.break.body': 'تعلّمت بتركيز جميل! اشرب ماءً، حرّك جسمك قليلًا، وانظر بعيدًا عن الشاشة دقيقة. تقدمك محفوظ ولن تخسر شيئًا.',
  'session.break.rest': 'سأستريح قليلًا',
  'session.break.continue': 'أكمل التعلم',
};

/** The break prompt (key + Arabic text) for the UI to render. */
export function breakMessageAr(): { key: string; titleAr: string; bodyAr: string; restAr: string; continueAr: string } {
  return {
    key: BREAK_MESSAGE_KEYS.title,
    titleAr: BREAK_MESSAGES_AR[BREAK_MESSAGE_KEYS.title],
    bodyAr: BREAK_MESSAGES_AR[BREAK_MESSAGE_KEYS.body],
    restAr: BREAK_MESSAGES_AR[BREAK_MESSAGE_KEYS.rest],
    continueAr: BREAK_MESSAGES_AR[BREAK_MESSAGE_KEYS.continue],
  };
}

// ---------------------------------------------------------------------------
// Engagement pacing: variety so the child never gets bored
// ---------------------------------------------------------------------------

export type ActivityType = 'lesson' | 'game' | 'story' | 'review' | 'fluency';

export interface ActivityHistoryEntry {
  type: ActivityType;
  atISO: string;
}

export const ALL_ACTIVITY_TYPES: ActivityType[] = ['lesson', 'game', 'story', 'review', 'fluency'];

const ACTIVITY_PRIORITY: ActivityType[] = ['lesson', 'game', 'story', 'fluency', 'review'];

function pickLeastRecent(candidates: ActivityType[], history: ActivityHistoryEntry[]): ActivityType {
  const recent = history.slice(-6);
  const count = (t: ActivityType) => recent.filter((h) => h.type === t).length;
  return [...candidates].sort((a, b) => count(a) - count(b) || ACTIVITY_PRIORITY.indexOf(a) - ACTIVITY_PRIORITY.indexOf(b))[0];
}

/**
 * Recommends the next activity type for variety and momentum:
 * - never repeats the previous type when an alternative is due/available;
 * - after two same-type activities in a row, forces a different type
 *   (interleaving a game/story even if only the same type was due);
 * - due reviews are prioritized, but right after a lesson a game/story
 *   is interleaved first so learning alternates with play.
 * `dueTypes` lists the types currently due or available; when empty,
 * every type counts as available.
 */
export function recommendNextActivityType(history: ActivityHistoryEntry[], dueTypes: ActivityType[] = []): ActivityType {
  const available = [...new Set(dueTypes.filter((t) => ALL_ACTIVITY_TYPES.includes(t)))];
  const pool = available.length > 0 ? available : ALL_ACTIVITY_TYPES;
  const last = history[history.length - 1]?.type;
  const prev = history[history.length - 2]?.type;
  const twoSame = last !== undefined && prev === last;

  const candidates = last ? pool.filter((t) => t !== last) : [...pool];
  if (candidates.length === 0) {
    // Only the previous type is due: one repeat is allowed, but after two
    // in a row a different (playful) type is forced to break monotony.
    if (twoSame) return last === 'game' ? 'story' : 'game';
    return pool[0];
  }
  if (last === 'lesson') {
    const fun = candidates.filter((t) => t === 'game' || t === 'story');
    if (fun.length > 0) return pickLeastRecent(fun, history);
  }
  if (candidates.includes('review')) return 'review';
  return pickLeastRecent(candidates, history);
}

export interface FirstWinProfile {
  /** Scenario profile id (see scenarios.ts), when known. */
  profileId?: string;
  /** The child's starting skill, when placement already ran. */
  startSkillId?: string;
  focusDomain?: 'arabic' | 'math' | 'english';
  knownSkillIds?: string[];
}

export interface FirstWinPlan {
  activityType: 'game';
  gameId: string;
  skillId: string;
  titleAr: string;
  route: string;
  /** Taps from the home screen to the first achievable success (<= 2). */
  tapsFromHome: number;
  /** The first success is designed to land within this many seconds. */
  firstSuccessWithinSeconds: number;
  choicesCount: number;
  audioReplay: boolean;
  hintAfterSeconds: number;
  noTimer: boolean;
  stepsAr: string[];
  successCriteriaAr: string;
}

const FIRST_WIN_BY_PROFILE: Record<string, { gameId: string; skillId: string; titleAr: string; route: string; stepAr: string }> = {
  'no-letters': {
    gameId: 'letter-hunter', skillId: 'ar-letter-names', titleAr: 'اصطد حرفك الأول', route: '/games/letter-hunter',
    stepAr: 'اسمع صوت الحرف ثم اضغط الحرف المطابق من بين ثلاثة حروف كبيرة',
  },
  'some-letters-no-blend': {
    gameId: 'word-builder', skillId: 'ar-blending', titleAr: 'ركّب كلمتك الأولى', route: '/games/word-builder',
    stepAr: 'ركّب كلمة من مقطعين تعرفهما واضغطها لتسمعها كاملة',
  },
  'counts-cant-add': {
    gameId: 'number-train', skillId: 'math-add-concrete', titleAr: 'حرّك قطار الأرقام', route: '/games/number-train',
    stepAr: 'رتّب ثلاث عربات من الأصغر إلى الأكبر ليتحرك القطار',
  },
  'english-letters-cant-read': {
    gameId: 'memory', skillId: 'en-letter-sounds', titleAr: 'طابق أول حرف', route: '/games/memory',
    stepAr: 'طابق حرفًا إنجليزيًا تعرفه مع كلمته المصورة',
  },
};

function firstWinForSkill(skillId: string): { gameId: string; skillId: string; titleAr: string; route: string; stepAr: string } {
  if (skillId.startsWith('math-')) {
    return { gameId: 'number-train', skillId, titleAr: 'حرّك قطار الأرقام', route: '/games/number-train', stepAr: 'رتّب ثلاث عربات من الأصغر إلى الأكبر ليتحرك القطار' };
  }
  if (skillId.startsWith('en-')) {
    return { gameId: 'memory', skillId, titleAr: 'طابق أول حرف', route: '/games/memory', stepAr: 'طابق حرفًا إنجليزيًا تعرفه مع كلمته المصورة' };
  }
  if (skillId.includes('blend') || skillId.includes('syllab') || skillId.includes('words')) {
    return { gameId: 'word-builder', skillId, titleAr: 'ركّب كلمتك الأولى', route: '/games/word-builder', stepAr: 'ركّب كلمة من مقطعين تعرفهما واضغطها لتسمعها كاملة' };
  }
  return { gameId: 'letter-hunter', skillId, titleAr: 'اصطد حرفك الأول', route: '/games/letter-hunter', stepAr: 'اسمع صوت الحرف ثم اضغط الحرف المطابق من بين ثلاثة حروف كبيرة' };
}

/**
 * The fastest first-success activity for a brand-new child: reachable in
 * at most 2 taps from home, designed to produce a genuine win inside the
 * first 60 seconds (few choices, replayable audio, no timer, a hint
 * appears after 10 seconds of hesitation). Accepts a scenario profile id
 * or a plain profile object; defaults to the zero-start Arabic path.
 */
export function firstWinPlan(profile: string | FirstWinProfile = 'no-letters'): FirstWinPlan {
  const p: FirstWinProfile = typeof profile === 'string' ? { profileId: profile } : profile;
  const base =
    (p.profileId ? FIRST_WIN_BY_PROFILE[p.profileId] : undefined) ??
    (p.startSkillId ? firstWinForSkill(p.startSkillId) : undefined) ??
    FIRST_WIN_BY_PROFILE['no-letters'];
  return {
    activityType: 'game',
    gameId: base.gameId,
    skillId: base.skillId,
    titleAr: base.titleAr,
    route: base.route,
    tapsFromHome: 2,
    firstSuccessWithinSeconds: 60,
    choicesCount: 3,
    audioReplay: true,
    hintAfterSeconds: 10,
    noTimer: true,
    stepsAr: ['اضغط زر «ابدأ» الكبير في الشاشة الرئيسية', base.stepAr],
    successCriteriaAr: 'ينجح الطفل في أول محاولة أو بعد تلميح واحد، ويحتفل به التطبيق فورًا قبل أي درس جديد.',
  };
}
