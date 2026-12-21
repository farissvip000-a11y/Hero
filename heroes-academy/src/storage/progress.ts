// Local-only storage v2. All child data stays on the device (AsyncStorage);
// nothing is sent anywhere. V1 records migrate lazily on first read and via
// migrateStorage(), without data loss. Legacy exported APIs keep working
// with their original signatures (SkillProgress is now an alias of the v2
// SkillEvidence, so existing screens type-check unchanged).

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  applyAttempt,
  applyIndependentTest,
  emptyEvidence,
  getMasteryState,
  isDueForRetention,
  overallAccuracy,
  type SkillEvidence,
} from '../engine/mastery';
import { isLegacyRecord, migrateMasteryRecord } from '../engine/migrate';
import { type BackupData } from '../engine/backup';
import { CHILD_DATA_KEYS as CHILD_DATA_REGISTRY } from '../engine/childData';
import { exportChildBackup, importChildBackup, wipeChildData } from './childDataStore';
import type { PlacementResult } from '../engine/placement';
import { normalizeSessionSettings, type SessionSettings } from '../engine/sessionPacing';
import {
  makePinRecord,
  nextPinGuardState,
  verifyPinRecord,
  type AttemptLogEntry,
  type PinGuardState,
} from '../engine/parentAudit';

export type { SessionSettings, AttemptLogEntry };

export type { SkillEvidence };
/** Backward-compatible alias: screens written against v1 keep compiling. */
export type SkillProgress = SkillEvidence;

export interface Profile { name: string; age: string; grade: string; avatar: string; }
export interface RewardsState { xp: number; coins: number; stars: number; }
export interface AppSettings { textScale: number; reduceMotion: boolean; soundOn: boolean; }

export const STORAGE_VERSION = 2;
export const DEFAULT_SETTINGS: AppSettings = { textScale: 1, reduceMotion: false, soundOn: true };

const today = () => new Date().toISOString().slice(0, 10);
async function readJson<T>(key: string, fallback: T): Promise<T> {
  try { const raw = await AsyncStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
}
async function writeJson(key: string, value: unknown): Promise<void> { await AsyncStorage.setItem(key, JSON.stringify(value)); }

// ---------------------------------------------------------------------------
// Migration
// ---------------------------------------------------------------------------

/** Upgrades stored v1 mastery records to v2 evidence and stamps the version. Idempotent. */
export async function migrateStorage(): Promise<void> {
  const version = Number((await AsyncStorage.getItem('storageVersion')) ?? 1);
  const raw = await readJson<Record<string, unknown>>('mastery', {});
  const needsMigration = version < STORAGE_VERSION || Object.values(raw).some((r) => isLegacyRecord(r));
  if (needsMigration) {
    const migrated: Record<string, SkillEvidence> = {};
    for (const [id, rec] of Object.entries(raw)) migrated[id] = migrateMasteryRecord(rec);
    await writeJson('mastery', migrated);
  }
  if (version < STORAGE_VERSION) await AsyncStorage.setItem('storageVersion', String(STORAGE_VERSION));
}

// ---------------------------------------------------------------------------
// Profile & rewards
// ---------------------------------------------------------------------------

export async function getProfile(): Promise<Profile | null> { return readJson<Profile | null>('profile', null); }
export async function saveProfile(p: Profile): Promise<void> { await writeJson('profile', p); }

export async function getRewards(): Promise<RewardsState> { return readJson<RewardsState>('rewards', { xp: 0, coins: 0, stars: 0 }); }
export async function addXp(amount: number): Promise<RewardsState> {
  const r = await getRewards();
  r.xp += amount; r.coins += Math.floor(amount / 10); if (amount >= 20) r.stars += 1;
  await writeJson('rewards', r); return r;
}
/** Adds an exact reward computed by engine computeReward (no re-derivation). */
export async function applyReward(reward: { xp: number; coins: number; stars: number }): Promise<RewardsState> {
  const r = await getRewards();
  r.xp += reward.xp; r.coins += reward.coins; r.stars += reward.stars;
  await writeJson('rewards', r); return r;
}
export async function spendCoins(amount: number): Promise<boolean> {
  const r = await getRewards(); if (r.coins < amount) return false;
  r.coins -= amount; await writeJson('rewards', r); return true;
}

// ---------------------------------------------------------------------------
// Mastery evidence
// ---------------------------------------------------------------------------

export async function getAllMastery(): Promise<Record<string, SkillEvidence>> {
  const raw = await readJson<Record<string, unknown>>('mastery', {});
  const entries = Object.entries(raw);
  if (entries.some(([, r]) => isLegacyRecord(r))) {
    const migrated: Record<string, SkillEvidence> = {};
    for (const [id, rec] of entries) migrated[id] = migrateMasteryRecord(rec);
    await writeJson('mastery', migrated);
    await AsyncStorage.setItem('storageVersion', String(STORAGE_VERSION));
    return migrated;
  }
  const out: Record<string, SkillEvidence> = {};
  for (const [id, rec] of entries) out[id] = migrateMasteryRecord(rec);
  return out;
}

export interface RecordAttemptOptions {
  independent?: boolean;
  hintLevel?: number;
  errorType?: string;
  now?: Date;
}

/** Records one attempt and saves immediately. Two-argument legacy calls keep working. */
export async function recordAttempt(skillId: string, correct: boolean, opts?: RecordAttemptOptions): Promise<SkillEvidence> {
  const all = await getAllMastery();
  const now = opts?.now ?? new Date();
  const hintLevel = Math.max(0, Math.floor(opts?.hintLevel ?? 0));
  const next = applyAttempt(all[skillId] ?? emptyEvidence(), {
    correct,
    independent: opts?.independent,
    hintLevel: opts?.hintLevel,
    errorType: opts?.errorType,
    now,
  });
  all[skillId] = next;
  await writeJson('mastery', all);
  // Round 2: also append to the capped attempt log (date-bucketed parent trend).
  await recordAttemptLog({
    at: now.toISOString(),
    skillId,
    correct,
    independent: (opts?.independent ?? true) && hintLevel === 0,
    hintLevel,
    errorType: opts?.errorType,
  });
  return next;
}

// ---------------------------------------------------------------------------
// Attempt log (round 2): capped at 500 entries, newest last
// ---------------------------------------------------------------------------

export const ATTEMPT_LOG_CAP = 500;

export async function getAttemptLog(): Promise<AttemptLogEntry[]> {
  const log = await readJson<AttemptLogEntry[]>('attemptLog', []);
  return Array.isArray(log) ? log : [];
}

/** Appends one attempt-log entry, dropping the oldest beyond the cap. */
export async function recordAttemptLog(entry: AttemptLogEntry): Promise<AttemptLogEntry[]> {
  const log = await getAttemptLog();
  log.push(entry);
  const capped = log.slice(-ATTEMPT_LOG_CAP);
  await writeJson('attemptLog', capped);
  return capped;
}

/** Records a whole independent test result (score out of total) for a skill. */
export async function recordIndependentTest(skillId: string, score: number, total: number, now?: Date): Promise<SkillEvidence> {
  const all = await getAllMastery();
  const next = applyIndependentTest(all[skillId] ?? emptyEvidence(), score, total, now ?? new Date());
  all[skillId] = next;
  await writeJson('mastery', all);
  return next;
}

export function masteryScore(p: SkillEvidence): number { return overallAccuracy(p); }
export function isMastered(p: SkillEvidence): boolean {
  const state = getMasteryState(p);
  return state === 'temp-mastered' || state === 'stable-mastered';
}
export function isStableMastered(p: SkillEvidence): boolean { return getMasteryState(p) === 'stable-mastered'; }

/**
 * Skills due for review: overdue retention checks first (oldest first),
 * then skills whose short-review date has passed (stable-mastered excluded).
 */
export async function getDueReviews(now: Date = new Date()): Promise<string[]> {
  const all = await getAllMastery();
  const retentionDue: { id: string; due: string }[] = [];
  const shortDue: { id: string; due: string }[] = [];
  for (const [id, ev] of Object.entries(all)) {
    if (ev.attempts === 0) continue;
    if (isDueForRetention(ev, now)) {
      retentionDue.push({ id, due: ev.retention.nextDueAt ?? '' });
    } else if (ev.nextReview && ev.nextReview <= today() && getMasteryState(ev, now) !== 'stable-mastered') {
      shortDue.push({ id, due: ev.nextReview });
    }
  }
  retentionDue.sort((x, y) => x.due.localeCompare(y.due));
  shortDue.sort((x, y) => x.due.localeCompare(y.due));
  return [...retentionDue.map((x) => x.id), ...shortDue.map((x) => x.id)];
}

export async function getWeakSkills(limit = 8): Promise<string[]> {
  const all = await getAllMastery();
  return Object.entries(all)
    .filter(([, p]) => (p.attempts >= 2 && masteryScore(p) < 0.7) || getMasteryState(p) === 'needs-review')
    .sort((a, b) => masteryScore(a[1]) - masteryScore(b[1]))
    .slice(0, limit)
    .map(([id]) => id);
}

export async function getMasteredSkills(): Promise<string[]> {
  const all = await getAllMastery();
  return Object.entries(all).filter(([, p]) => isMastered(p)).map(([id]) => id);
}

export async function getStableMasteredSkills(): Promise<string[]> {
  const all = await getAllMastery();
  return Object.entries(all).filter(([, p]) => isStableMastered(p)).map(([id]) => id);
}

// ---------------------------------------------------------------------------
// Settings (accessibility)
// ---------------------------------------------------------------------------

export async function getSettings(): Promise<AppSettings> {
  const stored = await readJson<Partial<AppSettings>>('settings', {});
  return { ...DEFAULT_SETTINGS, ...stored };
}
export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const next = { ...(await getSettings()), ...patch };
  await writeJson('settings', next);
  return next;
}

// ---------------------------------------------------------------------------
// Session pacing settings (round 2) + granted achievements (anti-farm)
// ---------------------------------------------------------------------------

export async function getSessionSettings(): Promise<SessionSettings> {
  return normalizeSessionSettings(await readJson<Partial<SessionSettings>>('sessionSettings', {}));
}

export async function saveSessionSettings(patch: Partial<SessionSettings>): Promise<SessionSettings> {
  const next = normalizeSessionSettings({ ...(await getSessionSettings()), ...patch });
  await writeJson('sessionSettings', next);
  return next;
}

export async function getGrantedAchievements(): Promise<string[]> {
  const granted = await readJson<string[]>('grantedAchievements', []);
  return Array.isArray(granted) ? [...new Set(granted.filter((x) => typeof x === 'string'))] : [];
}

export interface GrantAchievementResult {
  granted: boolean;
  alreadyGranted: boolean;
  grantedAchievements: string[];
}

/** Idempotent: granting the same achievement twice grants it once (no farm on reload/reset of UI state). */
export async function grantAchievement(id: string): Promise<GrantAchievementResult> {
  const granted = await getGrantedAchievements();
  if (granted.includes(id)) return { granted: false, alreadyGranted: true, grantedAchievements: granted };
  const next = [...granted, id];
  await writeJson('grantedAchievements', next);
  return { granted: true, alreadyGranted: false, grantedAchievements: next };
}

export async function hasAchievement(id: string): Promise<boolean> {
  return (await getGrantedAchievements()).includes(id);
}

// ---------------------------------------------------------------------------
// Parent PIN (salted, iterated SHA-256; legacy hashes migrate on success)
// ---------------------------------------------------------------------------

function makeSalt(): string {
  let s = '';
  for (let i = 0; i < 16; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s + Date.now().toString(16);
}

export async function hasParentPin(): Promise<boolean> { return (await AsyncStorage.getItem('parentPin')) !== null; }

/** Exactly 4 digits, enforced in the storage layer (SECURITY_PARENT_01 §7.2). */
export async function setParentPin(pin: string): Promise<boolean> {
  if (!/^\d{4}$/.test(pin)) return false;
  await AsyncStorage.setItem('parentPin', makePinRecord(pin, makeSalt()));
  await writeJson('pinGuard', { failures: 0, lockedUntil: 0 });
  return true;
}

export async function checkParentPin(pin: string): Promise<boolean> {
  const stored = await AsyncStorage.getItem('parentPin');
  const { ok, needsUpgrade } = verifyPinRecord(stored, pin);
  // Legacy v1 hash: transparently upgrade storage to v2 on success.
  if (ok && needsUpgrade) await setParentPin(pin);
  return ok;
}

export interface PinGuardResult { ok: boolean; locked: boolean; retryAfterSec: number; }

/** PIN check with brute-force protection: 5 failures lock entry for 60 seconds (director decision). */
export async function checkParentPinGuarded(pin: string): Promise<PinGuardResult> {
  const guard = await readJson<PinGuardState>('pinGuard', { failures: 0, lockedUntil: 0 });
  const now = Date.now();
  if (guard.lockedUntil > now) {
    const locked = nextPinGuardState(guard, false, now);
    return { ok: false, locked: true, retryAfterSec: locked.retryAfterSec };
  }
  const outcome = nextPinGuardState(guard, await checkParentPin(pin), now);
  await writeJson('pinGuard', outcome.state);
  return { ok: outcome.ok, locked: outcome.locked, retryAfterSec: outcome.retryAfterSec };
}

// ---------------------------------------------------------------------------
// Backup export / import (local file content; checksum-verified)
// ---------------------------------------------------------------------------

const PLACEMENT_DOMAINS = ['arabic', 'math', 'english'] as const;

export async function exportBackup(): Promise<string> {
  const placements: Record<string, string | null> = {};
  for (const d of PLACEMENT_DOMAINS) placements[d] = await getPlacement(d);
  const core: Omit<BackupData, 'extra'> = {
    profile: await getProfile(),
    rewards: await getRewards(),
    mastery: await getAllMastery(),
    settings: await getSettings(),
    placements,
    attemptLog: await getAttemptLog(),
    grantedAchievements: await getGrantedAchievements(),
    sessionSettings: await getSessionSettings(),
  };
  // v3: registry extras (Recovery, expression writings, fluency, …)
  return exportChildBackup(core);
}

/**
 * Validates app/version/checksum + M4 sanitization first; corrupt
 * backups change nothing. True full replace (re-audit M-B): core
 * fields absent from the backup are REMOVED (not left stale), and
 * importChildBackup clears backup-covered registry keys the file
 * does not contain. Returns how many stale keys were cleared.
 */
export async function importBackup(json: string): Promise<{ ok: boolean; error?: string; clearedCount?: number }> {
  const outcome = await importChildBackup(json, async (restored) => {
    if (restored.profile) await writeJson('profile', restored.profile);
    else await AsyncStorage.removeItem('profile');
    await writeJson('rewards', restored.rewards);
    await writeJson('mastery', restored.mastery);
    if (restored.settings) await writeJson('settings', { ...DEFAULT_SETTINGS, ...(restored.settings as Partial<AppSettings>) });
    else await AsyncStorage.removeItem('settings');
    await writeJson('attemptLog', restored.attemptLog);
    await writeJson('grantedAchievements', restored.grantedAchievements);
    if (restored.sessionSettings) await writeJson('sessionSettings', normalizeSessionSettings(restored.sessionSettings as Partial<SessionSettings>));
    else await AsyncStorage.removeItem('sessionSettings');
    for (const d of PLACEMENT_DOMAINS) {
      const placed = restored.placements?.[d];
      if (placed) await AsyncStorage.setItem(`placement:${d}`, placed);
      else await AsyncStorage.removeItem(`placement:${d}`);
    }
    await AsyncStorage.setItem('storageVersion', String(STORAGE_VERSION));
  });
  return outcome.ok
    ? { ok: true, clearedCount: outcome.clearedKeys?.length ?? 0 }
    : { ok: false, error: outcome.error };
}

// ---------------------------------------------------------------------------
// Session time, placement, reset
// ---------------------------------------------------------------------------

export async function addSessionSeconds(seconds: number): Promise<void> {
  const total = Number((await AsyncStorage.getItem('totalSeconds')) ?? 0);
  await AsyncStorage.setItem('totalSeconds', String(total + seconds));
}
export async function getTotalMinutes(): Promise<number> { return Math.round(Number((await AsyncStorage.getItem('totalSeconds')) ?? 0) / 60); }
export async function saveAssessment(subject: string, placedSkill: string): Promise<void> { await AsyncStorage.setItem(`placement:${subject}`, placedSkill); }
export async function getPlacement(subject: string): Promise<string | null> { return AsyncStorage.getItem(`placement:${subject}`); }

/** Stores a full placement result and sets the domain's start skill. */
export async function savePlacementResult(result: PlacementResult): Promise<void> {
  await writeJson(`placementResult:${result.domain}`, result);
  if (result.startSkillId) await saveAssessment(result.domain, result.startSkillId);
}
export async function getPlacementResult(domain: 'arabic' | 'math' | 'english'): Promise<PlacementResult | null> {
  return readJson<PlacementResult | null>(`placementResult:${domain}`, null);
}

/**
 * Every child-data key (SECURITY_PARENT_01 §1.1/§7.4 + Role 14 audit
 * M3). Derived from the unified CHILD_DATA_KEYS registry in
 * src/engine/childData.ts — the single source of truth for wipe,
 * export and import dispositions. Kept as a string list for existing
 * callers; new code should use the registry / childDataStore.
 */
export const CHILD_DATA_KEYS: string[] = [
  ...CHILD_DATA_REGISTRY.filter(
    (s) => !s.prefix && !['storageVersion', 'parentPin', 'pinGuard', 'settings', 'sessionSettings', 'parentPreview'].includes(s.key),
  ).map((s) => s.key),
  'placement:arabic', 'placement:math', 'placement:english',
  'placementResult:arabic', 'placementResult:math', 'placementResult:english',
];

export const CHILD_DATA_KEY_PREFIXES: string[] = CHILD_DATA_REGISTRY.filter((s) => s.prefix).map((s) => s.key);

/**
 * Clears all child progress (registry-complete: fluency, deferred
 * tests, expression-* writings, Recovery store, field sessions);
 * keeps the parent PIN + guard, accessibility settings and
 * audio-review verdicts. `keepProfile` preserves the child profile
 * shell when the parent asks.
 */
export async function resetAllProgress(opts: { keepProfile?: boolean } = {}): Promise<void> {
  await wipeChildData('progress', opts.keepProfile ? ['profile'] : []);
}

/**
 * Forgot-PIN recovery (director decision): wipes the PIN, the guard, and
 * ALL child data including audio-review verdicts. The parent UI offers
 * an export first and requires the strong «مسح» confirmation; the wipe
 * itself is the deterrent.
 */
export async function wipeForPinReset(): Promise<void> {
  await wipeChildData('all');
}
