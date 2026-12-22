// Fariss self-recording for ANY lesson element (meeting 005, Team 4).
//
// Pure logic only: override identity, the Quran hard guard, and the
// single-file backup format. Byte storage lives in
// src/storage/lessonRecordingStore.ts (IndexedDB on web, files on
// native); playback precedence lives in src/audio/studioOverlay.ts +
// src/audio/speak.ts.
//
// Rank rule (Fariss order 2026-12-22): his own recording beats every
// generated/human bundled clip and plays immediately in the lesson on
// his device, labeled «بصوت فارس». The one absolute exception is the
// Quran: official-reciter audio only, never his voice, never TTS —
// quran_* keys are refused here, in the picker index, and in the
// overlay, so no path can attach a recording to a Quran clip.

export type RecordingLang = 'ar' | 'en';

export interface FarissOverrideMeta {
  /** Clip key this recording overrides, or fariss_<hash> when the
   *  element has no bundled clip yet (text-addressed). */
  key: string;
  /** Exact element text he recorded (as shown in the lesson). */
  text: string;
  lang: RecordingLang;
  subjectId: string;
  lessonId: string;
  lessonTitleAr: string;
  /** Element kind label shown in the picker (e.g. «جملة الدرس»). */
  kindAr: string;
  mime: string;
  durationMs: number;
  sizeBytes: number;
  createdAt: string;
  /** Always 'fariss' — the label source («بصوت فارس»). */
  source: 'fariss';
}

export const FARISS_VOICE_LABEL_AR = 'بصوت فارس';

/** Mirror of normalizeSpokenText() in src/audio/speak.ts. */
export function normalizeRecordingText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').replace(/[.!؟?]+$/u, '').trim();
}

/** Quran clip keys are quran_<surah>_<ayah> — never recordable. */
export function isQuranRecordingKey(key: string): boolean {
  return key.startsWith('quran_');
}

/** FNV-1a 32-bit, hex. Stable across devices for text-addressed keys. */
export function recordingTextHash(text: string, lang: RecordingLang): string {
  const s = `${lang}\n${normalizeRecordingText(text)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Text-addressed override key for an element with no bundled clip. */
export function farissTextKey(text: string, lang: RecordingLang): string {
  return `fariss_${recordingTextHash(text, lang)}`;
}

/**
 * The override key for a lesson element: its bundled clip key when one
 * exists (so every surface that plays that clip plays his voice), else
 * a text-addressed fariss_ key (speak.ts resolves it by text).
 * Returns null for Quran elements — recording them is refused.
 */
export function overrideKeyForElement(
  text: string,
  lang: RecordingLang,
  clipKey: string | null | undefined,
): string | null {
  if (clipKey) {
    if (isQuranRecordingKey(clipKey)) return null;
    return clipKey;
  }
  if (!normalizeRecordingText(text)) return null;
  return farissTextKey(text, lang);
}

export function isValidOverrideMeta(m: unknown): m is FarissOverrideMeta {
  if (!m || typeof m !== 'object') return false;
  const o = m as Record<string, unknown>;
  return (
    typeof o.key === 'string' && o.key.length > 0 && !isQuranRecordingKey(o.key) &&
    typeof o.text === 'string' && o.text.length > 0 &&
    (o.lang === 'ar' || o.lang === 'en') &&
    typeof o.subjectId === 'string' &&
    typeof o.lessonId === 'string' &&
    typeof o.lessonTitleAr === 'string' &&
    typeof o.kindAr === 'string' &&
    typeof o.mime === 'string' && o.mime.startsWith('audio/') &&
    typeof o.durationMs === 'number' && o.durationMs >= 0 &&
    typeof o.sizeBytes === 'number' && o.sizeBytes >= 0 &&
    typeof o.createdAt === 'string' &&
    o.source === 'fariss'
  );
}

// ---------------------------------------------------------------------------
// Single-file backup: one JSON file with base64 audio per recording.
// Chosen over zip so import needs no unzip dependency on web or native;
// the +33% size is acceptable for voice takes and the file stays
// inspectable. Newer createdAt wins per key on import merge.
// ---------------------------------------------------------------------------

export const FARISS_BACKUP_FORMAT = 'heroes-fariss-recordings';
export const FARISS_BACKUP_VERSION = 1;

export interface FarissBackupItem {
  meta: FarissOverrideMeta;
  dataBase64: string;
}

export interface FarissBackup {
  format: typeof FARISS_BACKUP_FORMAT;
  version: typeof FARISS_BACKUP_VERSION;
  exportedAt: string;
  labelAr: string;
  items: FarissBackupItem[];
}

export function buildFarissBackup(items: FarissBackupItem[], exportedAt: string): FarissBackup {
  return {
    format: FARISS_BACKUP_FORMAT,
    version: FARISS_BACKUP_VERSION,
    exportedAt,
    labelAr: 'تسجيلات فارس الصوتية — أكاديمية الأبطال',
    items: items.filter((i) => isValidOverrideMeta(i.meta) && typeof i.dataBase64 === 'string' && i.dataBase64.length > 0),
  };
}

export interface FarissBackupParse {
  ok: boolean;
  errorAr: string | null;
  items: FarissBackupItem[];
  /** Items dropped as invalid (incl. any Quran-keyed item). */
  dropped: number;
}

export function parseFarissBackup(text: string): FarissBackupParse {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errorAr: 'الملف ليس نسخة احتياطية صالحة (JSON تالف)', items: [], dropped: 0 };
  }
  const o = raw as Record<string, unknown> | null;
  if (!o || o.format !== FARISS_BACKUP_FORMAT || !Array.isArray(o.items)) {
    return { ok: false, errorAr: 'هذا الملف ليس نسخة تسجيلات فارس الاحتياطية', items: [], dropped: 0 };
  }
  if (o.version !== FARISS_BACKUP_VERSION) {
    return { ok: false, errorAr: `إصدار نسخة غير مدعوم: ${String(o.version)}`, items: [], dropped: 0 };
  }
  const items: FarissBackupItem[] = [];
  let dropped = 0;
  for (const it of o.items as unknown[]) {
    const item = it as { meta?: unknown; dataBase64?: unknown } | null;
    if (item && isValidOverrideMeta(item.meta) && typeof item.dataBase64 === 'string' && item.dataBase64.length > 0) {
      items.push({ meta: item.meta, dataBase64: item.dataBase64 });
    } else {
      dropped++;
    }
  }
  return { ok: true, errorAr: null, items, dropped };
}

/**
 * Merge decision for one imported item against what is already stored:
 * import wins only when there is nothing stored or it is newer.
 */
export function importWins(existing: FarissOverrideMeta | undefined, incoming: FarissOverrideMeta): boolean {
  if (!existing) return true;
  return incoming.createdAt > existing.createdAt;
}

/** Total bytes of a set of recordings (parent storage indicator). */
export function overridesTotalBytes(metas: FarissOverrideMeta[]): number {
  return metas.reduce((sum, m) => sum + (m.sizeBytes || 0), 0);
}
