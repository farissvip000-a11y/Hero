import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { SCHEMA } from './schema';
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (Platform.OS === 'web') throw new Error('SQLite غير متاح على الويب؛ AsyncStorage هو المصدر الأساسي');
  if (!dbPromise) {
    dbPromise = (async () => { const db = await SQLite.openDatabaseAsync('heroes.db'); await db.execAsync(SCHEMA); return db; })();
  }
  return dbPromise;
}
export async function recordAttemptDb(childId: string, skillId: string, correct: boolean): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync('INSERT INTO attempts (child_id, skill_id, correct, response_ms, created_at) VALUES (?, ?, ?, ?, ?)', childId, skillId, correct ? 1 : 0, 0, new Date().toISOString());
  } catch { /* التخزين المحلي الاحتياطي في AsyncStorage يظل المصدر الأساسي */ }
}
