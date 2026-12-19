// Pure backup serialization/verification (storage wraps these with
// AsyncStorage reads/writes). A backup is JSON with a SHA-256 checksum
// over the canonical data string; corrupt files are rejected before any
// existing data is touched.

import { sha256Hex } from './sha256';
import { migrateMasteryRecord } from './migrate';
import type { SkillEvidence } from './mastery';

export const BACKUP_APP = 'heroes-academy';
export const BACKUP_VERSION = 2;

export interface BackupData {
  profile: unknown;
  rewards: unknown;
  mastery: unknown;
  settings: unknown;
  placements: Record<string, string | null>;
  /** Round 2 additions (optional so round-1 backups still restore). */
  attemptLog?: unknown;
  grantedAchievements?: unknown;
  sessionSettings?: unknown;
}

export interface RestoredBackup {
  profile: unknown;
  rewards: unknown;
  mastery: Record<string, SkillEvidence>;
  settings: unknown;
  placements: Record<string, string | null>;
  attemptLog: unknown[];
  grantedAchievements: string[];
  sessionSettings: unknown;
}

/**
 * Pure restore step shared by storage import and the second-profile
 * audit test: normalizes every mastery record to v2 evidence and
 * sanitizes the round-2 collections. Assumes parseBackup already
 * verified the checksum — corrupt files never reach this function.
 */
export function restoreBackupData(data: BackupData): RestoredBackup {
  const mastery: Record<string, SkillEvidence> = {};
  for (const [id, rec] of Object.entries((data.mastery ?? {}) as Record<string, unknown>)) {
    mastery[id] = migrateMasteryRecord(rec);
  }
  return {
    profile: data.profile ?? null,
    rewards: data.rewards,
    mastery,
    settings: data.settings ?? null,
    placements: data.placements ?? {},
    attemptLog: Array.isArray(data.attemptLog) ? data.attemptLog.slice(-500) : [],
    grantedAchievements: Array.isArray(data.grantedAchievements)
      ? [...new Set(data.grantedAchievements.filter((x): x is string => typeof x === 'string'))]
      : [],
    sessionSettings: data.sessionSettings ?? null,
  };
}

export interface BackupFile {
  app: string;
  version: number;
  exportedAt: string;
  data: BackupData;
  checksum: string;
}

/** Deterministic JSON: object keys sorted recursively. */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`;
  const keys = Object.keys(value as Record<string, unknown>).sort();
  const parts = keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify((value as Record<string, unknown>)[k])}`);
  return `{${parts.join(',')}}`;
}

export function serializeBackup(data: BackupData, exportedAt: string = new Date().toISOString()): string {
  const checksum = sha256Hex(canonicalStringify(data));
  const file: BackupFile = { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt, data, checksum };
  return JSON.stringify(file, null, 2);
}

export type ParseBackupResult =
  | { ok: true; data: BackupData; exportedAt: string }
  | { ok: false; error: string };

export function parseBackup(json: string): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'الملف غير صالح: لا يمكن قراءته كنسخة احتياطية.' };
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'الملف غير صالح: بنية النسخة الاحتياطية مفقودة.' };
  const file = parsed as Partial<BackupFile>;
  if (file.app !== BACKUP_APP) return { ok: false, error: 'هذا الملف ليس نسخة احتياطية من أكاديمية الأبطال.' };
  if (file.version !== BACKUP_VERSION) return { ok: false, error: 'إصدار النسخة الاحتياطية غير مدعوم.' };
  if (!file.data || typeof file.data !== 'object') return { ok: false, error: 'النسخة الاحتياطية لا تحتوي على بيانات.' };
  if (typeof file.checksum !== 'string' || sha256Hex(canonicalStringify(file.data)) !== file.checksum) {
    return { ok: false, error: 'النسخة الاحتياطية تالفة: لم يتطابق التحقق من السلامة.' };
  }
  const data = file.data as BackupData;
  if (!data.mastery || typeof data.mastery !== 'object' || !data.rewards || typeof data.rewards !== 'object') {
    return { ok: false, error: 'النسخة الاحتياطية ناقصة: بيانات التقدم مفقودة.' };
  }
  return { ok: true, data, exportedAt: file.exportedAt ?? '' };
}
