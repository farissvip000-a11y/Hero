// Persistence for Fariss's lesson recordings (meeting 005, Team 4).
//
// Web/PWA (his main path): audio blobs in IndexedDB
// (src/storage/farissIdb.ts) — survive reload and app updates.
// Native: files under documentDirectory/fariss-recordings/<key>.m4a.
// Both keep a small meta index in AsyncStorage ('ha.farissRecordings.v1',
// registered in engine/childData.ts) so the playback overlay can find
// overrides without opening the byte store for every clip; the overlay
// itself reads the index + IndexedDB only (no expo-file-system import).
//
// Export/import: ONE backup file (JSON + base64, see
// engine/lessonRecording.ts). Web downloads/uploads it directly;
// native exports through the share sheet. Native import needs a file
// picker dependency the app does not bundle — the UI says so honestly
// instead of faking it; the PWA path is complete.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { Platform, Share } from 'react-native';
import {
  buildFarissBackup,
  importWins,
  isValidOverrideMeta,
  parseFarissBackup,
  type FarissBackupItem,
  type FarissOverrideMeta,
} from '../engine/lessonRecording';
import { base64ToBytes, bytesToBase64 } from '../engine/studioZip';
import {
  farissIdbAvailable,
  idbClearOverrides,
  idbDeleteOverride,
  idbGetOverride,
  idbListOverrides,
  idbPutOverride,
} from './farissIdb';
import { refreshStudioOverlay } from '../audio/studioOverlay';

export const FARISS_RECORDINGS_KEY = 'ha.farissRecordings.v1';

export interface FarissIndexEntry extends FarissOverrideMeta {
  /** Native file:// URI, or 'idb' when the blob lives in IndexedDB. */
  uri: string;
}

const isWeb = Platform.OS === 'web';

export async function loadFarissIndex(): Promise<FarissIndexEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(FARISS_RECORDINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is FarissIndexEntry =>
        isValidOverrideMeta(e) && typeof (e as FarissIndexEntry).uri === 'string',
    );
  } catch {
    return [];
  }
}

async function saveFarissIndex(entries: FarissIndexEntry[]): Promise<void> {
  await AsyncStorage.setItem(FARISS_RECORDINGS_KEY, JSON.stringify(entries));
  // A fresh attach/delete changes lesson playback immediately.
  await refreshStudioOverlay();
}

function nativeDir(): string | null {
  return FileSystem.documentDirectory ? `${FileSystem.documentDirectory}fariss-recordings/` : null;
}

function nativeFileUri(key: string): string | null {
  const dir = nativeDir();
  return dir ? `${dir}${key}.m4a` : null;
}

/**
 * Attach (or replace) Fariss's recording for one element. `blob` on
 * web; on native pass the recorder file URI and it is moved into place.
 */
export async function attachFarissRecording(
  meta: FarissOverrideMeta,
  source: { blob?: Blob; fileUri?: string },
): Promise<FarissIndexEntry> {
  let uri: string;
  let sizeBytes = meta.sizeBytes;
  if (isWeb) {
    if (!farissIdbAvailable()) throw new Error('IndexedDB غير متاح في هذا المتصفح');
    if (!source.blob) throw new Error('لا توجد بيانات تسجيل للحفظ');
    await idbPutOverride(meta, source.blob);
    uri = 'idb';
    sizeBytes = source.blob.size;
  } else {
    const target = nativeFileUri(meta.key);
    if (!target || !source.fileUri) throw new Error('لا توجد مساحة تخزين للتسجيل على هذا الجهاز');
    await FileSystem.makeDirectoryAsync(nativeDir() as string, { intermediates: true }).catch(() => undefined);
    await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => undefined);
    await FileSystem.moveAsync({ from: source.fileUri, to: target });
    const info = await FileSystem.getInfoAsync(target).catch(() => null);
    if (info && info.exists && 'size' in info) sizeBytes = info.size;
    uri = target;
  }
  const entry: FarissIndexEntry = { ...meta, sizeBytes, uri };
  const index = await loadFarissIndex();
  const next = [...index.filter((e) => e.key !== meta.key), entry];
  await saveFarissIndex(next);
  return entry;
}

export async function deleteFarissRecording(key: string): Promise<void> {
  const index = await loadFarissIndex();
  const entry = index.find((e) => e.key === key);
  if (isWeb) {
    if (farissIdbAvailable()) await idbDeleteOverride(key).catch(() => undefined);
  } else if (entry?.uri.startsWith('file:')) {
    await FileSystem.deleteAsync(entry.uri, { idempotent: true }).catch(() => undefined);
  }
  await saveFarissIndex(index.filter((e) => e.key !== key));
}

/** Playable URI for one stored recording (preview in the studio). */
export async function farissRecordingUri(entry: FarissIndexEntry): Promise<string | null> {
  if (entry.uri.startsWith('file:') || entry.uri.startsWith('blob:')) return entry.uri;
  if (isWeb && farissIdbAvailable()) {
    const rec = await idbGetOverride(entry.key).catch(() => null);
    if (rec?.blob) return URL.createObjectURL(rec.blob);
  }
  return null;
}

async function readEntryBytes(entry: FarissIndexEntry): Promise<Uint8Array | null> {
  try {
    if (isWeb) {
      const rec = farissIdbAvailable() ? await idbGetOverride(entry.key) : null;
      if (!rec?.blob) return null;
      return new Uint8Array(await rec.blob.arrayBuffer());
    }
    if (!entry.uri.startsWith('file:')) return null;
    const b64 = await FileSystem.readAsStringAsync(entry.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return base64ToBytes(b64);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Export / import — one backup file with every recording
// ---------------------------------------------------------------------------

export interface FarissExportOutcome {
  ok: boolean;
  errorAr: string | null;
  count: number;
  fileName: string | null;
}

export async function exportFarissBackup(): Promise<FarissExportOutcome> {
  const index = await loadFarissIndex();
  if (!index.length) {
    return { ok: false, errorAr: 'لا توجد تسجيلات بعد لتصديرها', count: 0, fileName: null };
  }
  const items: FarissBackupItem[] = [];
  for (const entry of index) {
    const bytes = await readEntryBytes(entry);
    if (!bytes) {
      return {
        ok: false,
        errorAr: `تعذّرت قراءة تسجيل «${entry.text.slice(0, 40)}» — لم تُنشأ النسخة حتى لا تخرج ناقصة`,
        count: 0,
        fileName: null,
      };
    }
    const { uri: _uri, ...meta } = entry;
    items.push({ meta, dataBase64: bytesToBase64(bytes) });
  }
  const backup = buildFarissBackup(items, new Date().toISOString());
  const text = JSON.stringify(backup);
  const fileName = `heroes-fariss-recordings-${backup.exportedAt.slice(0, 10)}.json`;

  if (isWeb) {
    try {
      const doc = (globalThis as { document?: { createElement(tag: string): any } }).document;
      if (!doc) throw new Error('no document');
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = doc.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { ok: true, errorAr: null, count: items.length, fileName };
    } catch {
      return { ok: false, errorAr: 'تعذّر تنزيل ملف النسخة الاحتياطية في المتصفح', count: 0, fileName: null };
    }
  }

  const dir = FileSystem.cacheDirectory ?? nativeDir();
  if (!dir) return { ok: false, errorAr: 'لا توجد مساحة تخزين للتصدير', count: 0, fileName: null };
  const path = `${dir}${fileName}`;
  try {
    await FileSystem.writeAsStringAsync(path, text);
  } catch {
    return { ok: false, errorAr: 'فشلت كتابة ملف النسخة الاحتياطية', count: 0, fileName: null };
  }
  try {
    await Share.share({ url: path, title: 'نسخة تسجيلات فارس الاحتياطية' });
  } catch {
    // Share dismissed: file is saved; UI shows the name.
  }
  return { ok: true, errorAr: null, count: items.length, fileName };
}

export interface FarissImportOutcome {
  ok: boolean;
  errorAr: string | null;
  imported: number;
  skippedOlder: number;
  dropped: number;
}

/** Import a backup file's text. Newer recording per key wins. */
export async function importFarissBackupText(text: string): Promise<FarissImportOutcome> {
  const parsed = parseFarissBackup(text);
  if (!parsed.ok) {
    return { ok: false, errorAr: parsed.errorAr, imported: 0, skippedOlder: 0, dropped: parsed.dropped };
  }
  const index = await loadFarissIndex();
  const byKey = new Map(index.map((e) => [e.key, e]));
  let imported = 0;
  let skippedOlder = 0;
  for (const item of parsed.items) {
    const existing = byKey.get(item.meta.key);
    if (!importWins(existing, item.meta)) {
      skippedOlder++;
      continue;
    }
    const bytes = base64ToBytes(item.dataBase64);
    if (isWeb) {
      if (!farissIdbAvailable()) {
        return { ok: false, errorAr: 'IndexedDB غير متاح في هذا المتصفح', imported, skippedOlder, dropped: parsed.dropped };
      }
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: item.meta.mime });
      await idbPutOverride(item.meta, blob);
      byKey.set(item.meta.key, { ...item.meta, sizeBytes: bytes.length, uri: 'idb' });
    } else {
      const target = nativeFileUri(item.meta.key);
      if (!target) {
        return { ok: false, errorAr: 'لا توجد مساحة تخزين للاستيراد', imported, skippedOlder, dropped: parsed.dropped };
      }
      await FileSystem.makeDirectoryAsync(nativeDir() as string, { intermediates: true }).catch(() => undefined);
      await FileSystem.writeAsStringAsync(target, item.dataBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      byKey.set(item.meta.key, { ...item.meta, sizeBytes: bytes.length, uri: target });
    }
    imported++;
  }
  await saveFarissIndex([...byKey.values()]);
  return { ok: true, errorAr: null, imported, skippedOlder, dropped: parsed.dropped };
}

/** Wipe every Fariss recording on this device (parent action, confirmed in UI). */
export async function clearFarissRecordings(): Promise<void> {
  const index = await loadFarissIndex();
  if (isWeb) {
    if (farissIdbAvailable()) await idbClearOverrides().catch(() => undefined);
  } else {
    for (const e of index) {
      if (e.uri.startsWith('file:')) {
        await FileSystem.deleteAsync(e.uri, { idempotent: true }).catch(() => undefined);
      }
    }
  }
  await saveFarissIndex([]);
}

/** Reconcile index with IndexedDB (web): drop index rows whose blob vanished. */
export async function reconcileFarissIndex(): Promise<FarissIndexEntry[]> {
  const index = await loadFarissIndex();
  if (!isWeb || !farissIdbAvailable()) return index;
  const records = await idbListOverrides().catch(() => []);
  const have = new Set(records.map((r) => r.key));
  const alive = index.filter((e) => e.uri !== 'idb' || have.has(e.key));
  if (alive.length !== index.length) await saveFarissIndex(alive);
  return alive;
}
