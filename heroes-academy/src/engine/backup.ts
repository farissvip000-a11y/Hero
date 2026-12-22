// Pure backup serialization/verification (storage wraps these with
// AsyncStorage reads/writes). A backup is JSON with a SHA-256 checksum
// over the canonical data string; corrupt files are rejected before any
// existing data is touched.
//
// Backup v3 (Role 14 audit M3/M4 fix):
//  - `extra` carries every registry-exportable AsyncStorage key beyond
//    the core fields (see src/engine/childData.ts CHILD_DATA_KEYS), so
//    export/import cover Recovery progress, expression writings,
//    fluency/deferred records, audio verdicts and field sessions —
//    not only the round-1/2 core.
//  - parseBackup enforces a hard size cap and M4 type sanitization
//    (identity on well-formed data; malformed entries are clamped or
//    dropped and counted, never trusted blindly).
//  - v2 files remain readable (sanitized on the way in).

import { sha256Hex } from './sha256';
import { migrateMasteryRecord } from './migrate';
import type { SkillEvidence } from './mastery';
import {
  MAX_BACKUP_CHARS,
  deepSanitize,
  isImportableExtraKey,
  sanitizeAttemptLog,
  sanitizeExtraValue,
  sanitizePlacements,
  sanitizeProfile,
  sanitizeRewards,
  sanitizeSettings,
  sanitizeStringArray,
} from './childData';

export const BACKUP_APP = 'heroes-academy';
export const BACKUP_VERSION = 3;
/** Oldest backup version still accepted on import. */
export const BACKUP_MIN_SUPPORTED_VERSION = 2;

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
  /** v3: registry-exportable keys beyond the core fields, by storage key. */
  extra?: Record<string, unknown>;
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
  /** Sanitized registry extras, ready to write by storage key. */
  extra: Record<string, unknown>;
  /** Count of malformed entries clamped/dropped during sanitization. */
  sanitizedDropped: number;
}

const MAX_MASTERY_ENTRIES = 500;

function sanitizeMasteryRaw(v: unknown): { value: Record<string, unknown>; dropped: number } {
  const out: Record<string, unknown> = {};
  let dropped = 0;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { value: out, dropped: 1 };
  for (const [id, rec] of Object.entries(v as Record<string, unknown>)) {
    if (id === '__proto__' || id === 'constructor' || id === 'prototype' || id.length > 80) { dropped++; continue; }
    if (Object.keys(out).length >= MAX_MASTERY_ENTRIES) { dropped++; continue; }
    out[id] = deepSanitize(rec);
  }
  return { value: out, dropped };
}

function sanitizeExtraMap(v: unknown): { value: Record<string, unknown>; dropped: number } {
  const out: Record<string, unknown> = {};
  let dropped = 0;
  if (v === undefined) return { value: out, dropped };
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { value: out, dropped: 1 };
  for (const [key, val] of Object.entries(v as Record<string, unknown>)) {
    if (!isImportableExtraKey(key)) { dropped++; continue; }
    const s = sanitizeExtraValue(key, val);
    dropped += s.dropped;
    if (s.value !== null && s.value !== '') out[key] = s.value;
    else if (key.startsWith('expression-') && s.value === '') out[key] = '';
    else if (s.dropped === 0) out[key] = s.value;
  }
  return { value: out, dropped };
}

/**
 * M4 sanitization of a parsed backup payload. Identity on well-formed
 * data (clean backups round-trip unchanged); malformed fields are
 * clamped/filtered and counted in `dropped`.
 */
export function sanitizeBackupData(data: BackupData): { data: BackupData; dropped: number } {
  let dropped = 0;
  const profile = sanitizeProfile(data.profile); dropped += profile.dropped;
  const rewards = sanitizeRewards(data.rewards); dropped += rewards.dropped;
  const mastery = sanitizeMasteryRaw(data.mastery); dropped += mastery.dropped;
  const settings = sanitizeSettings(data.settings); dropped += settings.dropped;
  const placements = sanitizePlacements(data.placements); dropped += placements.dropped;
  const out: BackupData = {
    profile: profile.value,
    rewards: rewards.value,
    mastery: mastery.value,
    settings: settings.value,
    placements: placements.value,
  };
  if (data.attemptLog !== undefined) {
    const log = sanitizeAttemptLog(data.attemptLog); dropped += log.dropped;
    out.attemptLog = log.value;
  }
  if (data.grantedAchievements !== undefined) {
    const ach = sanitizeStringArray(data.grantedAchievements); dropped += ach.dropped;
    out.grantedAchievements = ach.value;
  }
  if (data.sessionSettings !== undefined) {
    out.sessionSettings = deepSanitize(data.sessionSettings);
  }
  if (data.extra !== undefined) {
    const extra = sanitizeExtraMap(data.extra); dropped += extra.dropped;
    out.extra = extra.value;
  }
  return { data: out, dropped };
}

/**
 * Pure restore step shared by storage import and the second-profile
 * audit test: sanitizes (M4), normalizes every mastery record to v2
 * evidence. Assumes parseBackup already verified the checksum —
 * corrupt files never reach this function.
 */
export function restoreBackupData(data: BackupData): RestoredBackup {
  const { data: clean, dropped } = sanitizeBackupData(data);
  const mastery: Record<string, SkillEvidence> = {};
  for (const [id, rec] of Object.entries((clean.mastery ?? {}) as Record<string, unknown>)) {
    mastery[id] = migrateMasteryRecord(rec);
  }
  return {
    profile: clean.profile ?? null,
    rewards: clean.rewards,
    mastery,
    settings: clean.settings ?? null,
    placements: clean.placements ?? {},
    attemptLog: Array.isArray(clean.attemptLog) ? clean.attemptLog.slice(-500) : [],
    grantedAchievements: Array.isArray(clean.grantedAchievements)
      ? [...new Set(clean.grantedAchievements.filter((x): x is string => typeof x === 'string'))]
      : [],
    sessionSettings: clean.sessionSettings ?? null,
    extra: clean.extra ?? {},
    sanitizedDropped: dropped,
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
  | { ok: true; data: BackupData; exportedAt: string; sanitizedDropped: number }
  | { ok: false; error: string };

export function parseBackup(json: string): ParseBackupResult {
  // M4: hard size cap before parsing (blocks memory abuse via huge files).
  if (typeof json !== 'string' || json.length > MAX_BACKUP_CHARS) {
    return { ok: false, error: 'الملف كبير جدًا: لا يمكن أن تكون هذه نسخة احتياطية صالحة.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'الملف غير صالح: لا يمكن قراءته كنسخة احتياطية.' };
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'الملف غير صالح: بنية النسخة الاحتياطية مفقودة.' };
  const file = parsed as Partial<BackupFile>;
  if (file.app !== BACKUP_APP) return { ok: false, error: 'هذا الملف ليس نسخة احتياطية من أكاديمية الأبطال.' };
  if (
    typeof file.version !== 'number' ||
    file.version < BACKUP_MIN_SUPPORTED_VERSION ||
    file.version > BACKUP_VERSION
  ) {
    return { ok: false, error: 'إصدار النسخة الاحتياطية غير مدعوم.' };
  }
  if (!file.data || typeof file.data !== 'object') return { ok: false, error: 'النسخة الاحتياطية لا تحتوي على بيانات.' };
  if (typeof file.checksum !== 'string' || sha256Hex(canonicalStringify(file.data)) !== file.checksum) {
    return { ok: false, error: 'النسخة الاحتياطية تالفة: لم يتطابق التحقق من السلامة.' };
  }
  const data = file.data as BackupData;
  if (!data.mastery || typeof data.mastery !== 'object' || !data.rewards || typeof data.rewards !== 'object') {
    return { ok: false, error: 'النسخة الاحتياطية ناقصة: بيانات التقدم مفقودة.' };
  }
  // M4: sanitize after integrity verification; corrupt files never reach here.
  const { data: clean, dropped } = sanitizeBackupData(data);
  return { ok: true, data: clean, exportedAt: file.exportedAt ?? '', sanitizedDropped: dropped };
}

// ---------------------------------------------------------------------------
// M-G (Round 7): optional passphrase encryption for exported backups.
// A plain backup contains the child's name, writings and attempt
// timestamps — the parent UI warns about this before sharing and offers
// AES-GCM encryption (PBKDF2-SHA256, 150k iterations) so a shared file
// reveals nothing without the passphrase. WebCrypto is available on web
// and in Node tests; where it is unavailable, encryption reports
// unavailable honestly instead of pretending.
// ---------------------------------------------------------------------------

export interface EncryptedBackupEnvelope {
  app: string;
  encrypted: true;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltB64: string;
  ivB64: string;
  dataB64: string;
}

type SubtleLike = {
  importKey: (format: string, keyData: ArrayBuffer, algorithm: unknown, extractable: boolean, usages: string[]) => Promise<unknown>;
  deriveKey: (algorithm: unknown, baseKey: unknown, derivedKeyAlgorithm: unknown, extractable: boolean, usages: string[]) => Promise<unknown>;
  encrypt: (algorithm: unknown, key: unknown, data: ArrayBuffer) => Promise<ArrayBuffer>;
  decrypt: (algorithm: unknown, key: unknown, data: ArrayBuffer) => Promise<ArrayBuffer>;
};

function subtleCrypto(): SubtleLike | null {
  const c = (globalThis as { crypto?: { subtle?: SubtleLike; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  return c?.subtle ?? null;
}

function randomBytes(n: number): Uint8Array {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  const out = new Uint8Array(n);
  if (c?.getRandomValues) return c.getRandomValues(out);
  for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveAesKey(subtle: SubtleLike, passphrase: string, salt: Uint8Array, iterations: number): Promise<unknown> {
  const base = await subtle.importKey('raw', new TextEncoder().encode(passphrase).buffer as ArrayBuffer, 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt: salt.buffer as ArrayBuffer, iterations, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export function backupEncryptionAvailable(): boolean {
  return subtleCrypto() !== null;
}

export async function encryptBackupText(plainJson: string, passphrase: string): Promise<string | null> {
  const subtle = subtleCrypto();
  if (!subtle || !passphrase) return null;
  const iterations = 150000;
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveAesKey(subtle, passphrase, salt, iterations);
  const cipher = await subtle.encrypt({ name: 'AES-GCM', iv: iv.buffer as ArrayBuffer }, key,
    new TextEncoder().encode(plainJson).buffer as ArrayBuffer);
  const envelope: EncryptedBackupEnvelope = {
    app: BACKUP_APP, encrypted: true, kdf: 'PBKDF2-SHA256', iterations,
    saltB64: bytesToB64(salt), ivB64: bytesToB64(iv), dataB64: bytesToB64(new Uint8Array(cipher)),
  };
  return JSON.stringify(envelope, null, 2);
}

export function isEncryptedBackupText(text: string): boolean {
  try {
    const p = JSON.parse(text) as Partial<EncryptedBackupEnvelope>;
    return p?.app === BACKUP_APP && p?.encrypted === true && typeof p.dataB64 === 'string';
  } catch {
    return false;
  }
}

export async function decryptBackupText(text: string, passphrase: string): Promise<string | null> {
  const subtle = subtleCrypto();
  if (!subtle || !passphrase) return null;
  try {
    const env = JSON.parse(text) as EncryptedBackupEnvelope;
    if (env.app !== BACKUP_APP || env.encrypted !== true) return null;
    const key = await deriveAesKey(subtle, passphrase, b64ToBytes(env.saltB64), env.iterations);
    const plain = await subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(env.ivB64).buffer as ArrayBuffer }, key,
      b64ToBytes(env.dataB64).buffer as ArrayBuffer);
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}
