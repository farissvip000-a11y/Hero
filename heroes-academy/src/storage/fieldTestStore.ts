// AsyncStorage persistence for field-test sessions (round 4).
// Pure session logic lives in src/engine/fieldTest.ts. All data is local
// to the device and uses child pseudonyms only.

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  deserializeFieldTests,
  serializeFieldTests,
  type FieldSession,
} from '../engine/fieldTest';

export const FIELD_TEST_KEY = 'ha.fieldTest.v1';

export async function loadFieldSessions(): Promise<FieldSession[]> {
  try {
    return deserializeFieldTests(await AsyncStorage.getItem(FIELD_TEST_KEY)).sessions;
  } catch {
    return [];
  }
}

export async function saveFieldSessions(sessions: FieldSession[]): Promise<void> {
  try {
    await AsyncStorage.setItem(FIELD_TEST_KEY, serializeFieldTests(sessions));
  } catch {
    // Keep the in-memory list; the next change retries the write.
  }
}

/** Insert or replace one session, newest first. Returns the new list. */
export async function upsertFieldSession(session: FieldSession): Promise<FieldSession[]> {
  const sessions = await loadFieldSessions();
  const idx = sessions.findIndex((s) => s.id === session.id);
  const next =
    idx >= 0
      ? sessions.map((s) => (s.id === session.id ? session : s))
      : [session, ...sessions];
  await saveFieldSessions(next);
  return next;
}

export async function deleteFieldSession(id: string): Promise<FieldSession[]> {
  const next = (await loadFieldSessions()).filter((s) => s.id !== id);
  await saveFieldSessions(next);
  return next;
}
