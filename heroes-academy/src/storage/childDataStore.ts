// Registry-driven child-data wipe / export / import (Role 14 audit
// M3/M4 fix). All key selection goes through CHILD_DATA_KEYS in
// src/engine/childData.ts — no hand-maintained key lists here.
//
// Wipe modes (director decisions):
//  - 'progress': parent "reset progress" — removes every child
//    progress key (incl. expression-* writings, fluency, deferred
//    tests, Recovery store, curriculum marks, shop ownership, field
//    sessions, and the profile unless keepProfile). Keeps settings,
//    PIN + guard, and audio-review verdicts (parent QA evidence).
//  - 'all': full erase (forgot-PIN flow). Removes everything the
//    registry marks wipeOnFullWipe, including profile, settings,
//    PIN and audit evidence. The UI must offer a backup export
//    first and require the strong «مسح» confirmation
//    (engine/parentSession.isWipeConfirmText) before calling this.
//
// Export writes backup v3: core fields + `extra` for every other
// registry-exportable key present on the device. Security keys are
// never exported. Import accepts v2/v3, verifies checksum, then
// writes only sanitized registry keys.

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  backupPresentKeys,
  exportableExactKeys,
  exportablePrefixes,
  isImportableExtraKey,
  selectImportClearKeys,
  selectWipeKeys,
  unregisteredKeys,
  type WipeMode,
} from '../engine/childData';
import {
  parseBackup,
  restoreBackupData,
  serializeBackup,
  type BackupData,
} from '../engine/backup';

export type { WipeMode };

const CORE_KEYS = new Set([
  'profile', 'rewards', 'mastery', 'settings', 'attemptLog',
  'grantedAchievements', 'sessionSettings',
]);
const PLACEMENT_DOMAINS = ['arabic', 'math', 'english'] as const;

async function readJsonValue(key: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw === null) return undefined;
    try { return JSON.parse(raw); } catch { return raw; }
  } catch {
    return undefined;
  }
}

async function writeJsonValue(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
}

/** Registry extras currently on the device (exportable, non-core keys). */
export async function collectBackupExtra(): Promise<Record<string, unknown>> {
  const extra: Record<string, unknown> = {};
  const exact = exportableExactKeys().filter((k) => !CORE_KEYS.has(k));
  const prefixes = exportablePrefixes();
  let allKeys: string[] = [];
  try { allKeys = [...(await AsyncStorage.getAllKeys())]; } catch { allKeys = []; }
  const wanted = new Set<string>(exact);
  for (const key of allKeys) {
    if (prefixes.some((p) => key.startsWith(p)) && isImportableExtraKey(key)) wanted.add(key);
  }
  for (const key of wanted) {
    const value = await readJsonValue(key);
    if (value !== undefined) extra[key] = value;
  }
  return extra;
}

/** Builds the full v3 backup payload from core getters + registry extras. */
export async function buildBackupData(core: Omit<BackupData, 'extra'>): Promise<BackupData> {
  return { ...core, extra: await collectBackupExtra() };
}

export async function exportChildBackup(core: Omit<BackupData, 'extra'>): Promise<string> {
  return serializeBackup(await buildBackupData(core));
}

export interface ImportOutcome {
  ok: boolean;
  error?: string;
  /** Malformed entries clamped/dropped by M4 sanitization. */
  sanitizedDropped?: number;
  /** Registry extra keys written. */
  extraKeysWritten?: string[];
  /** Stale registry keys cleared because the backup does not contain them (M-B). */
  clearedKeys?: string[];
}

/**
 * Imports a backup file as a TRUE full replace (re-audit M-B):
 * checksum + M4 sanitization first (corrupt or oversized files change
 * nothing), then writes core fields and every sanitized registry
 * extra, then clears every backup-exportable registry key present on
 * the device but absent from the backup — stale `expression-*`
 * writings, Recovery stores or placement results can no longer
 * survive an import the UI calls a full replacement. Writes happen
 * before the clear so a mid-import failure leaves a superset, never
 * an empty device; the parent UI additionally auto-exports the
 * current data (after a preview) before calling this.
 * `writeCore` performs the existing core writes so progress.ts keeps
 * ownership of its typed getters/setters.
 */
export async function importChildBackup(
  json: string,
  writeCore: (restored: ReturnType<typeof restoreBackupData>) => Promise<void>,
): Promise<ImportOutcome> {
  const parsed = parseBackup(json);
  if (parsed.ok === false) return { ok: false, error: parsed.error };
  const restored = restoreBackupData(parsed.data);
  await writeCore(restored);
  const written: string[] = [];
  for (const [key, value] of Object.entries(restored.extra)) {
    if (!isImportableExtraKey(key)) continue;
    // Placements are written by writeCore from the core placements map;
    // skip raw placement:* extras to avoid double-writing stale values.
    if (key.startsWith('placement:')) continue;
    await writeJsonValue(key, value);
    written.push(key);
  }
  // M-B: clear backup-covered keys the imported file does not account for.
  let allKeys: string[] = [];
  try { allKeys = [...(await AsyncStorage.getAllKeys())]; } catch { allKeys = []; }
  const present = backupPresentKeys(Object.keys(restored.extra), restored.placements);
  const clearedKeys = selectImportClearKeys(allKeys, present);
  for (let i = 0; i < clearedKeys.length; i += 50) {
    await AsyncStorage.multiRemove(clearedKeys.slice(i, i + 50));
  }
  return { ok: true, sanitizedDropped: restored.sanitizedDropped, extraKeysWritten: written, clearedKeys };
}

export interface WipeOutcome {
  removedKeys: string[];
  /** Keys in storage the registry does not know (must stay empty). */
  unregistered: string[];
}

/**
 * Removes every registry-selected key for the wipe mode, including
 * dynamic prefix keys (expression-*, placement:*, placementResult:*)
 * discovered via getAllKeys — the M3 completeness fix.
 */
export async function wipeChildData(mode: WipeMode, excludeKeys: string[] = []): Promise<WipeOutcome> {
  let allKeys: string[] = [];
  try { allKeys = [...(await AsyncStorage.getAllKeys())]; } catch { allKeys = []; }
  const excluded = new Set(excludeKeys);
  const removedKeys = selectWipeKeys(allKeys, mode).filter((k) => !excluded.has(k));
  // Chunked multiRemove (some platforms cap batch size).
  for (let i = 0; i < removedKeys.length; i += 50) {
    await AsyncStorage.multiRemove(removedKeys.slice(i, i + 50));
  }
  return { removedKeys, unregistered: unregisteredKeys(allKeys) };
}

export { PLACEMENT_DOMAINS };
