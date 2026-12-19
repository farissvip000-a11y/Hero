// Round-2 storage: fluency history (reading kept strictly separate from
// listening) and delayed reading-test records. Local-only AsyncStorage,
// own keys — does not touch progress.ts storage.

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  isDelayedDue,
  makeFluencyRecord,
  scheduleDelayedReading,
  type DelayedReadingRecord,
  type FluencyObservationInput,
  type FluencyRecord,
  type ReadingLanguage,
  type ReadingMode,
} from '../engine/fluency';

const FLUENCY_KEY = 'round2.fluencyRecords';
const DELAYED_KEY = 'round2.delayedReading';

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
async function writeJson(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

/** Saves a fluency observation (result computed via computeFluency). Mode is enforced: listening records are stored but never mixed into reading history queries by default. */
export async function saveFluencyRecord(input: FluencyObservationInput): Promise<FluencyRecord> {
  const record = makeFluencyRecord(input);
  const all = await readJson<FluencyRecord[]>(FLUENCY_KEY, []);
  all.push(record);
  await writeJson(FLUENCY_KEY, all);
  return record;
}

export async function getFluencyRecords(language?: ReadingLanguage, mode?: ReadingMode): Promise<FluencyRecord[]> {
  const all = await readJson<FluencyRecord[]>(FLUENCY_KEY, []);
  return all.filter((r) => (!language || r.language === language) && (!mode || r.mode === mode));
}

/** Reading history for one language+level (independent + assisted; listening excluded). */
export async function getFluencyHistory(language: ReadingLanguage, level: 1 | 2 | 3): Promise<FluencyRecord[]> {
  const all = await getFluencyRecords(language);
  return all
    .filter((r) => r.level === level && r.mode !== 'listening')
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** Listening results are stored separately from reading results. */
export async function getListeningRecords(language?: ReadingLanguage): Promise<FluencyRecord[]> {
  return getFluencyRecords(language, 'listening');
}

// ---------------------------------------------------------------------------
// Delayed reading tests (+7d / +30d retention checks)
// ---------------------------------------------------------------------------

export async function scheduleDelayedTests(skillId: string, passedAtISO: string): Promise<DelayedReadingRecord[]> {
  const sched = scheduleDelayedReading(skillId, passedAtISO);
  const all = await readJson<DelayedReadingRecord[]>(DELAYED_KEY, []);
  const fresh: DelayedReadingRecord[] = [
    { skillId, stage: 7, dueAt: sched.due7d },
    { skillId, stage: 30, dueAt: sched.due30d },
  ];
  const kept = all.filter((r) => !(r.skillId === skillId && !r.completedAt));
  await writeJson(DELAYED_KEY, [...kept, ...fresh]);
  return fresh;
}

export async function getDelayedTests(): Promise<DelayedReadingRecord[]> {
  return readJson<DelayedReadingRecord[]>(DELAYED_KEY, []);
}

export async function getDueDelayedTests(now: Date = new Date()): Promise<DelayedReadingRecord[]> {
  const all = await getDelayedTests();
  return all.filter((r) => isDelayedDue(r, now));
}

export async function completeDelayedTest(skillId: string, stage: 7 | 30, passed: boolean): Promise<DelayedReadingRecord | null> {
  const all = await getDelayedTests();
  const idx = all.findIndex((r) => r.skillId === skillId && r.stage === stage && !r.completedAt);
  if (idx < 0) return null;
  all[idx] = { ...all[idx], completedAt: new Date().toISOString(), passed };
  await writeJson(DELAYED_KEY, all);
  return all[idx];
}
