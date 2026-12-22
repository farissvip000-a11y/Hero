// IndexedDB byte store for Fariss's lesson recordings (web/PWA).
//
// Deliberately import-free (no expo modules): src/audio/studioOverlay.ts
// reads from here on the child playback path, and the expo-file-system
// web module must stay out of that graph (see speak.ts Round 7 note).
// Recordings survive reloads, app updates, and SW cache clears —
// IndexedDB is untouched by the service worker.
//
// One object store 'overrides', keyPath 'key', value {key, meta, blob}.

import type { FarissOverrideMeta } from '../engine/lessonRecording';

export interface FarissIdbRecord {
  key: string;
  meta: FarissOverrideMeta;
  blob: Blob;
}

const DB_NAME = 'heroes-fariss-recordings';
const DB_VERSION = 1;
const STORE = 'overrides';

export function farissIdbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
    });
    // A failed open must not poison later attempts.
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
        t.onerror = () => reject(t.error ?? new Error('IndexedDB transaction failed'));
      }),
  );
}

export async function idbPutOverride(meta: FarissOverrideMeta, blob: Blob): Promise<void> {
  const record: FarissIdbRecord = { key: meta.key, meta, blob };
  await tx('readwrite', (s) => s.put(record));
}

export async function idbGetOverride(key: string): Promise<FarissIdbRecord | null> {
  const rec = await tx<FarissIdbRecord | undefined>('readonly', (s) => s.get(key));
  return rec ?? null;
}

export async function idbListOverrides(): Promise<FarissIdbRecord[]> {
  const all = await tx<FarissIdbRecord[]>('readonly', (s) => s.getAll());
  return Array.isArray(all) ? all : [];
}

export async function idbDeleteOverride(key: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(key));
}

export async function idbClearOverrides(): Promise<void> {
  await tx('readwrite', (s) => s.clear());
}
