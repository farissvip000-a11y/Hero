// Audio Studio persistence: AsyncStorage index (ha.audioStudio.v1,
// ha.timingsOverride.v1 — both registered in CHILD_DATA_KEYS) plus take
// files under documentDirectory/audio-studio/<clipKey>/take-<n>.m4a
// (AUDIO_STUDIO_DESIGN §5). Pure state logic lives in
// src/engine/audioStudio.ts; this module only moves bytes.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { Platform, Share } from 'react-native';
import {
  buildStudioExport,
  deserializeStudioState,
  exportFileName,
  markExported,
  selectedTake,
  serializeStudioState,
  type StudioExport,
  type StudioManifest,
  type StudioState,
  type StudioTake,
} from '../engine/audioStudio';
import {
  deserializeTimingOverrides,
  serializeTimingOverrides,
  type TimingOverrides,
} from '../engine/timingEditor';
import { base64ToBytes, buildZip, bytesToBase64, utf8Encode, type ZipEntry } from '../engine/studioZip';

export const AUDIO_STUDIO_KEY = 'ha.audioStudio.v1';
export const TIMINGS_OVERRIDE_KEY = 'ha.timingsOverride.v1';

export async function loadStudioState(): Promise<StudioState> {
  try {
    return deserializeStudioState(await AsyncStorage.getItem(AUDIO_STUDIO_KEY));
  } catch {
    return {};
  }
}

export async function saveStudioState(state: StudioState): Promise<void> {
  try {
    await AsyncStorage.setItem(AUDIO_STUDIO_KEY, serializeStudioState(state));
  } catch {
    // A failed index write must not crash the recording session; the
    // in-memory state remains and the next change retries the write.
  }
}

export async function loadTimingOverrides(): Promise<TimingOverrides> {
  try {
    return deserializeTimingOverrides(await AsyncStorage.getItem(TIMINGS_OVERRIDE_KEY));
  } catch {
    return {};
  }
}

export async function saveTimingOverrides(o: TimingOverrides): Promise<void> {
  try {
    await AsyncStorage.setItem(TIMINGS_OVERRIDE_KEY, serializeTimingOverrides(o));
  } catch {
    // Same contract as saveStudioState.
  }
}

// ---------------------------------------------------------------------------
// Take files
// ---------------------------------------------------------------------------

export function studioRootDir(): string | null {
  return FileSystem.documentDirectory ? `${FileSystem.documentDirectory}audio-studio/` : null;
}

export function takeFileUri(clipKey: string, takeNumber: number): string | null {
  const root = studioRootDir();
  return root ? `${root}${clipKey}/take-${takeNumber}.m4a` : null;
}

/**
 * Move a finished recording into the studio folder. On web there is no
 * documentDirectory: the recorder's blob URI is kept as-is and the UI
 * labels web takes as session-only (native APK is the recording path).
 */
export async function persistTakeFile(
  clipKey: string,
  takeNumber: number,
  recorderUri: string,
): Promise<{ uri: string; sizeBytes: number | null }> {
  const target = takeFileUri(clipKey, takeNumber);
  if (!target) return { uri: recorderUri, sizeBytes: null };
  const dir = `${studioRootDir()}${clipKey}/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  await FileSystem.moveAsync({ from: recorderUri, to: target });
  const info = await FileSystem.getInfoAsync(target).catch(() => null);
  return { uri: target, sizeBytes: info && info.exists && 'size' in info ? info.size : null };
}

export async function deleteTakeFile(uri: string): Promise<void> {
  if (!uri.startsWith('file:')) return;
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

export async function freeDiskBytes(): Promise<number | null> {
  try {
    return await FileSystem.getFreeDiskStorageAsync();
  } catch {
    return null;
  }
}

async function readTakeBytes(take: StudioTake): Promise<Uint8Array | null> {
  try {
    if (take.uri.startsWith('file:')) {
      const b64 = await FileSystem.readAsStringAsync(take.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return base64ToBytes(b64);
    }
    // Web blob: URI from the recorder.
    const res = await fetch(take.uri);
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Export: ZIP of selected takes + studio-export.json (design §6)
// ---------------------------------------------------------------------------

export interface ExportOutcome {
  ok: boolean;
  errorAr: string | null;
  exported: StudioExport | null;
  missingKeys: string[];
  savedPath: string | null;
}

export async function exportStudioPackage(
  manifest: StudioManifest,
  state: StudioState,
): Promise<ExportOutcome> {
  const nowIso = new Date().toISOString();
  const exp = buildStudioExport(manifest, state, nowIso);
  if (!exp.clips.length) {
    return { ok: false, errorAr: 'لا توجد لقطات مختارة للتصدير بعد', exported: null, missingKeys: [], savedPath: null };
  }
  const entries: ZipEntry[] = [];
  const missingKeys: string[] = [];
  for (const c of exp.clips) {
    const take = selectedTake(state, c.key);
    const bytes = take ? await readTakeBytes(take) : null;
    if (!bytes) {
      missingKeys.push(c.key);
      continue;
    }
    entries.push({ name: exportFileName(c.key), data: bytes });
  }
  if (missingKeys.length) {
    return {
      ok: false,
      errorAr: `تعذّرت قراءة ${missingKeys.length} ملف تسجيل — لم يُنشأ التصدير حتى لا يخرج ناقصًا`,
      exported: null,
      missingKeys,
      savedPath: null,
    };
  }
  entries.push({ name: 'studio-export.json', data: utf8Encode(JSON.stringify(exp, null, 1)) });
  const zip = buildZip(entries, nowIso);
  const fileName = `heroes-studio-export-${nowIso.slice(0, 10)}.zip`;

  if (Platform.OS === 'web') {
    try {
      const doc = (globalThis as { document?: { createElement: (t: string) => { href: string; download: string; click: () => void } } }).document;
      if (!doc) throw new Error('no document');
      const blob = new Blob([zip.buffer as ArrayBuffer], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = doc.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      return { ok: true, errorAr: null, exported: exp, missingKeys: [], savedPath: fileName };
    } catch {
      return { ok: false, errorAr: 'تعذّر تنزيل ملف التصدير في المتصفح', exported: null, missingKeys: [], savedPath: null };
    }
  }

  const dir = FileSystem.cacheDirectory ?? studioRootDir();
  if (!dir) {
    return { ok: false, errorAr: 'لا توجد مساحة تخزين متاحة للتصدير على هذا الجهاز', exported: null, missingKeys: [], savedPath: null };
  }
  const path = `${dir}${fileName}`;
  try {
    await FileSystem.writeAsStringAsync(path, bytesToBase64(zip), {
      encoding: FileSystem.EncodingType.Base64,
    });
  } catch {
    return { ok: false, errorAr: 'فشلت كتابة ملف التصدير — تحقق من مساحة الجهاز', exported: null, missingKeys: [], savedPath: null };
  }
  try {
    await Share.share({ url: path, title: 'حزمة تسجيلات استوديو الصوت' });
  } catch {
    // Share sheet dismissed/failed: the file is saved; the UI shows its path.
  }
  return { ok: true, errorAr: null, exported: exp, missingKeys: [], savedPath: path };
}

export { markExported };
