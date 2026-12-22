// CHILD_DATA_KEYS registry (Role 3 architecture, Role 14 audit M3/M4 fix).
//
// Single source of truth for every AsyncStorage key this app writes.
// Wipe, export and import MUST go through this registry — never through
// hand-maintained key lists (the M3 defect: resetAllProgress missed
// expression-* writings, fluency records, deferred tests, audio
// verdicts, field sessions and every Recovery key).
//
// Rules enforced here:
//  - Every key in the app is registered with an explicit disposition
//    for progress-reset, full wipe and backup export. A source-scan
//    test (tests/run-tests.cjs) fails if a new AsyncStorage key is
//    added without registering it here.
//  - Security keys (parentPin, pinGuard) are NEVER exported.
//  - Import sanitizers (M4) are pure and identity-preserving on
//    well-formed data: they clamp/filter only malformed values, so a
//    clean backup round-trips byte-identical.

export type ChildDataCategory =
  | 'progress' // child learning progress / evidence
  | 'identity' // child profile
  | 'settings' // parent-controlled settings
  | 'security' // PIN + lockout guard
  | 'parent-audit' // parent QA evidence (audio verdicts, field tests)
  | 'diagnostic' // local diagnostic logs
  | 'cache' // re-derivable cache marks
  | 'system'; // storage bookkeeping

export interface ChildDataKeySpec {
  /** Exact key, or prefix when `prefix` is true (dynamic keys). */
  key: string;
  prefix?: boolean;
  category: ChildDataCategory;
  /** Removed by the parent "reset progress" action. */
  wipeOnProgressReset: boolean;
  /** Removed by the full wipe (forgot-PIN erase / erase everything). */
  wipeOnFullWipe: boolean;
  /** Included in the parent backup export file. */
  exportInBackup: boolean;
  /** Human note: what this key holds and who owns it. */
  noteAr: string;
}

export const CHILD_DATA_KEYS: ChildDataKeySpec[] = [
  // --- system / security (never exported) ---
  { key: 'storageVersion', category: 'system', wipeOnProgressReset: false, wipeOnFullWipe: false, exportInBackup: false, noteAr: 'رقم إصدار التخزين — يبقى دائمًا حتى لا تُعاد الترحيلات' },
  { key: 'parentPin', category: 'security', wipeOnProgressReset: false, wipeOnFullWipe: true, exportInBackup: false, noteAr: 'سجل رمز ولي الأمر المجزّأ — لا يُصدَّر أبدًا' },
  { key: 'pinGuard', category: 'security', wipeOnProgressReset: false, wipeOnFullWipe: true, exportInBackup: false, noteAr: 'عدّاد محاولات PIN والقفل المؤقت — يبقى عند إعادة التقدم، يُمحى في المسح الكامل فقط' },

  // --- identity & settings ---
  { key: 'profile', category: 'identity', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'ملف الطفل (الاسم/العمر/البطل) — يُمحى افتراضيًا؛ خيار keepProfile في resetAllProgress يستثنيه صراحة' },
  { key: 'settings', category: 'settings', wipeOnProgressReset: false, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'إعدادات الوصول (حجم النص/الحركة/الصوت)' },
  { key: 'sessionSettings', category: 'settings', wipeOnProgressReset: false, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'إعدادات الجلسة (progress.ts) — يوجد مفتاح موازٍ r2.sessionSettings، انظر الملاحظة المعمارية' },
  { key: 'r2.sessionSettings', category: 'settings', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'إعدادات الجلسة (engineAdapter) — ازدواج معروف مع sessionSettings يجب توحيده في دورة لاحقة' },
  { key: 'parentPreview', category: 'settings', wipeOnProgressReset: false, wipeOnFullWipe: true, exportInBackup: false, noteAr: 'علم معاينة ولي الأمر — لا قيمة له في نسخة منقولة' },

  // --- child progress (core) ---
  { key: 'mastery', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'أدلة إتقان المهارات (المحرك القديم)' },
  { key: 'rewards', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'نقاط XP والعملات والنجوم' },
  { key: 'attemptLog', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'سجل محاولات ولي الأمر' },
  { key: 'grantedAchievements', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'الإنجازات الممنوحة' },
  { key: 'totalSeconds', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'زمن التعلم الكلي بالثواني' },
  { key: 'owned', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'مشتريات متجر المكافآت' },
  { key: 'curriculumDoneLessons', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'دروس المنهج المنجزة' },
  { key: 'placement:', prefix: true, category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'مهارة البداية من التحديد لكل مجال (placement:<domain>)' },
  { key: 'placementResult:', prefix: true, category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'نتيجة التحديد الكاملة لكل مجال' },
  { key: 'expression-', prefix: true, category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'كتابات التعبير الحرة للطفل (expression-<lessonId>) — كانت تنجو من الحذف (M3)' },

  // --- child progress (round-2 / engineAdapter) ---
  { key: 'round2.fluencyRecords', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'سجلات الطلاقة — كانت تنجو من الحذف (M3)' },
  { key: 'round2.delayedReading', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'اختبارات القراءة المؤجلة — كانت تنجو من الحذف (M3)' },
  { key: 'r2.rewardSplit', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'تقسيم المكافآت' },
  { key: 'r2.activityHistory', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'سجل النشاط الأخير' },
  { key: 'r2.weeklyPlan', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'الخطة الأسبوعية' },
  { key: 'r2.gameDelayedTests', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'اختبارات الألعاب المؤجلة — كانت تنجو من الحذف (M3)' },
  { key: 'r2.gameTransferRecords', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'سجلات انتقال الألعاب' },

  // --- child progress (Recovery 0.1) ---
  { key: 'recoveryProgressV1', category: 'progress', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'مخزن Recovery: حالات المهارات + testRecords الدائمة + itemResponses' },
  { key: 'recoveryCacheV1', category: 'cache', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: false, noteAr: 'علامات «الدرس مهيأ دون إنترنت» — قابلة لإعادة الاشتقاق، لا تُصدَّر' },

  // --- parent audit evidence (kept on progress reset, erased on full wipe) ---
  { key: 'ha.audioReview.v1', category: 'parent-audit', wipeOnProgressReset: false, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'أحكام مراجعة الصوت البشرية — دليل QA لا يُمحى بإعادة تقدم الطفل (M3)' },
  { key: 'ha.fieldTest.v1', category: 'parent-audit', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'جلسات الاختبار الميداني — تُمحى مع إعادة التقدم (M3؛ صدّر النسخة الاحتياطية قبل المسح لحفظها)' },
  { key: 'ha.audioStudio.v1', category: 'parent-audit', wipeOnProgressReset: false, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'فهرس استوديو الصوت (حالات ولقطات مختارة وطوابع) — ملفات التسجيل نفسها في documentDirectory/audio-studio ولا تدخل النسخة الاحتياطية؛ تُصدَّر من الاستوديو' },
  { key: 'ha.farissRecordings.v1', category: 'parent-audit', wipeOnProgressReset: false, wipeOnFullWipe: true, exportInBackup: false, noteAr: 'فهرس تسجيلات فارس لأي درس (بصوت فارس) — الصوتيات في IndexedDB/ملفات الجهاز وتُصدَّر نسخةً واحدة من الاستوديو، لا تدخل نسخة تقدم الطفل' },
  { key: 'ha.timingsOverride.v1', category: 'parent-audit', wipeOnProgressReset: false, wipeOnFullWipe: true, exportInBackup: true, noteAr: 'تجاوزات توقيت الكلمات المعدّلة يدويًا في الاستوديو — دليل مراجعة ولي الأمر، تُدمج في timings.json بسكربت الاستقبال' },

  // --- diagnostics ---
  { key: 'audioFallbackLog', category: 'diagnostic', wipeOnProgressReset: true, wipeOnFullWipe: true, exportInBackup: false, noteAr: 'سجل احتياطيات الصوت التشخيصي — لا يُصدَّر' },
];

/** Finds the registry spec governing a concrete storage key, if any. */
export function specForKey(key: string): ChildDataKeySpec | undefined {
  let prefixMatch: ChildDataKeySpec | undefined;
  for (const spec of CHILD_DATA_KEYS) {
    if (spec.prefix) {
      if (key.startsWith(spec.key) && (!prefixMatch || spec.key.length > prefixMatch.key.length)) {
        prefixMatch = spec;
      }
    } else if (spec.key === key) {
      return spec;
    }
  }
  return prefixMatch;
}

export type WipeMode = 'progress' | 'all';

/**
 * Pure wipe planning: given every key currently in storage, return the
 * keys a wipe mode must remove. Unregistered keys are NEVER removed by
 * 'progress'; a full wipe also leaves them (they may belong to a newer
 * app version) — the source-scan test exists to keep that set empty.
 */
export function selectWipeKeys(allKeys: string[], mode: WipeMode): string[] {
  return allKeys.filter((key) => {
    const spec = specForKey(key);
    if (!spec) return false;
    return mode === 'all' ? spec.wipeOnFullWipe : spec.wipeOnProgressReset;
  });
}

/** Keys present in storage that the registry does not know about. */
export function unregisteredKeys(allKeys: string[]): string[] {
  return allKeys.filter((key) => !specForKey(key));
}

/** Exact (non-prefix) keys a backup export must include when present. */
export function exportableExactKeys(): string[] {
  return CHILD_DATA_KEYS.filter((s) => !s.prefix && s.exportInBackup).map((s) => s.key);
}

/** Prefixes whose concrete keys a backup export must include. */
export function exportablePrefixes(): string[] {
  return CHILD_DATA_KEYS.filter((s) => s.prefix && s.exportInBackup).map((s) => s.key);
}

/** Core backup fields: always (re)written or removed by the import core writer. */
export const BACKUP_CORE_KEYS = [
  'profile', 'rewards', 'mastery', 'settings', 'attemptLog',
  'grantedAchievements', 'sessionSettings',
] as const;

/**
 * Every storage key a restored backup accounts for: the core fields,
 * each non-null placement domain, and every sanitized registry extra.
 */
export function backupPresentKeys(
  extraKeys: Iterable<string>,
  placements: Record<string, string | null>,
): Set<string> {
  const present = new Set<string>(BACKUP_CORE_KEYS);
  for (const [domain, placed] of Object.entries(placements ?? {})) {
    if (placed) present.add(`placement:${domain}`);
  }
  for (const key of extraKeys) present.add(key);
  return present;
}

/**
 * True-replace import planning (re-audit M-B): registry keys that are
 * backup-exportable, currently on the device, and ABSENT from the
 * backup being imported must be cleared — otherwise stale data (old
 * `expression-*` writings, a `recoveryProgressV1` when importing a v2
 * file, `placementResult:*`) survives an import the UI calls a full
 * replacement. Security/system keys and unregistered keys are never
 * cleared by import.
 */
export function selectImportClearKeys(allKeys: string[], presentInBackup: Iterable<string>): string[] {
  const present = new Set(presentInBackup);
  return allKeys.filter((key) => {
    if (present.has(key)) return false;
    const spec = specForKey(key);
    return !!spec && spec.exportInBackup;
  });
}

// ---------------------------------------------------------------------------
// M4 import sanitization (pure). Identity on well-formed data.
// ---------------------------------------------------------------------------

/** Hard cap on backup file size (chars ≈ bytes for JSON text). */
export const MAX_BACKUP_CHARS = 2_000_000;
/** Per-key cap for registry "extra" values inside a backup. */
export const MAX_EXTRA_VALUE_CHARS = 262_144;
export const MAX_STRING_CHARS = 10_000;
export const MAX_EXPRESSION_CHARS = 5_000;

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function clampInt(v: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.min(max, Math.max(min, n));
}

function safeString(v: unknown, max = MAX_STRING_CHARS): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

/** Deep structural guard: depth, dangerous keys, string/array sizes. */
export function deepSanitize(value: unknown, depth = 0): unknown {
  if (depth > 12) return null;
  if (typeof value === 'string') return value.slice(0, MAX_STRING_CHARS);
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'boolean' || value === null) return value;
  if (Array.isArray(value)) return value.slice(0, 5000).map((v) => deepSanitize(v, depth + 1));
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(k) || k.length > 200) continue;
      out[k] = deepSanitize(v, depth + 1);
    }
    return out;
  }
  return null;
}

export interface Sanitized<T> {
  value: T;
  /** How many entries were dropped/clamped as malformed. */
  dropped: number;
}

export function sanitizeRewards(v: unknown): Sanitized<{ xp: number; coins: number; stars: number }> {
  const o = isPlainObject(v) ? v : {};
  let dropped = 0;
  const field = (x: unknown) => {
    const c = clampInt(x, 0, 10_000_000);
    if (c !== x) dropped++;
    return c;
  };
  return { value: { xp: field(o.xp), coins: field(o.coins), stars: field(o.stars) }, dropped };
}

export function sanitizeProfile(v: unknown): Sanitized<Record<string, string> | null> {
  if (v === null || v === undefined) return { value: null, dropped: 0 };
  if (!isPlainObject(v)) return { value: null, dropped: 1 };
  const out: Record<string, string> = {};
  let dropped = 0;
  for (const k of ['name', 'age', 'grade', 'avatar']) {
    if (typeof v[k] === 'string') out[k] = (v[k] as string).slice(0, 80);
    else if (v[k] !== undefined) dropped++;
  }
  return { value: out, dropped };
}

export function sanitizeSettings(v: unknown): Sanitized<Record<string, unknown> | null> {
  if (v === null || v === undefined) return { value: null, dropped: 0 };
  if (!isPlainObject(v)) return { value: null, dropped: 1 };
  const out: Record<string, unknown> = {};
  let dropped = 0;
  if (typeof v.textScale === 'number' && Number.isFinite(v.textScale)) {
    out.textScale = Math.min(1.6, Math.max(0.8, v.textScale));
    if (out.textScale !== v.textScale) dropped++;
  } else if (v.textScale !== undefined) dropped++;
  for (const k of ['reduceMotion', 'soundOn']) {
    if (typeof v[k] === 'boolean') out[k] = v[k];
    else if (v[k] !== undefined) dropped++;
  }
  return { value: out, dropped };
}

export function sanitizeStringArray(v: unknown, maxItems = 500, maxLen = 80): Sanitized<string[]> {
  if (!Array.isArray(v)) return { value: [], dropped: v === undefined ? 0 : 1 };
  const seen = new Set<string>();
  let dropped = 0;
  for (const x of v) {
    if (typeof x !== 'string' || x.length > maxLen || seen.has(x)) { dropped++; continue; }
    seen.add(x);
    if (seen.size > maxItems) { dropped++; break; }
  }
  return { value: [...seen].slice(0, maxItems), dropped };
}

export function sanitizePlacements(v: unknown): Sanitized<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  let dropped = 0;
  if (!isPlainObject(v)) return { value: out, dropped: v === undefined ? 0 : 1 };
  for (const [k, val] of Object.entries(v)) {
    if (!['arabic', 'math', 'english'].includes(k)) { dropped++; continue; }
    if (val === null) out[k] = null;
    else if (typeof val === 'string' && val.length <= 80) out[k] = val;
    else dropped++;
  }
  return { value: out, dropped };
}

export function sanitizeAttemptLog(v: unknown): Sanitized<unknown[]> {
  if (!Array.isArray(v)) return { value: [], dropped: v === undefined ? 0 : 1 };
  let dropped = 0;
  const kept: unknown[] = [];
  for (const e of v.slice(-500)) {
    if (!isPlainObject(e)) { dropped++; continue; }
    kept.push(deepSanitize(e));
  }
  return { value: kept, dropped };
}

/**
 * Sanitizes one registry "extra" value (any exportable key beyond the
 * backup core fields). Expression writings get their tighter cap;
 * everything else passes the deep structural guard + per-key size cap.
 */
export function sanitizeExtraValue(key: string, v: unknown): Sanitized<unknown> {
  if (key.startsWith('expression-')) {
    if (typeof v !== 'string') return { value: '', dropped: 1 };
    const capped = v.slice(0, MAX_EXPRESSION_CHARS);
    return { value: capped, dropped: capped === v ? 0 : 1 };
  }
  const clean = deepSanitize(v);
  let json = '';
  try { json = JSON.stringify(clean) ?? ''; } catch { return { value: null, dropped: 1 }; }
  if (json.length > MAX_EXTRA_VALUE_CHARS) return { value: null, dropped: 1 };
  return { value: clean, dropped: 0 };
}

/** Validates a concrete key from a backup's extra map before writing it. */
export function isImportableExtraKey(key: string): boolean {
  const spec = specForKey(key);
  if (!spec || !spec.exportInBackup) return false;
  if (spec.prefix) {
    const suffix = key.slice(spec.key.length);
    return /^[A-Za-z0-9_-]{1,60}$/.test(suffix);
  }
  return true;
}
