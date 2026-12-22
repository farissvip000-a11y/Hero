// Round 7 voice-gate wiring + meeting 005 Team 4 (Fariss self-recording).
//
// Two sources unlock/replace lesson audio instantly on Fariss's device:
//  1. The 153-clip Audio Studio: when he approves a take, the approved
//     take becomes the clip the lesson plays (native file: takes; web
//     blob takes die with the session, so they never unlock here).
//  2. Lesson self-recordings («بصوت فارس», any lesson element): his
//     recording ranks HIGHEST — it beats generated and human bundled
//     clips and plays immediately in the lesson. On web the blob lives
//     in IndexedDB (survives reload); on native it is a file: URI.
//     Quran keys are refused at every layer: official-reciter audio
//     only, his voice never attaches to a Quran clip.
//
// The bundled review-status.json still governs every other device until
// an export is merged; parent UI labels these «بصوت فارس» / «معتمد محليًا».

import manifestData from '../content/studio/sample-manifest.json';
import {
  deserializeStudioState,
  locallyApprovedAppKeys,
  selectedTake,
  type StudioManifest,
  type StudioState,
} from '../engine/audioStudio';
import {
  isQuranRecordingKey,
  isValidOverrideMeta,
  type FarissOverrideMeta,
} from '../engine/lessonRecording';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { farissIdbAvailable, idbGetOverride } from '../storage/farissIdb';

// Read the studio index directly (no expo-file-system import: its web
// module must stay out of the speak graph — see speak.ts Round 7 note).
async function loadStudioState(): Promise<StudioState> {
  try {
    return deserializeStudioState(await AsyncStorage.getItem('ha.audioStudio.v1'));
  } catch {
    return {};
  }
}
import { setStudioApprovedKeys } from './reviewStatus';

const MANIFEST = manifestData as unknown as StudioManifest;

let takeUris = new Map<string, string>();
let farissMetas = new Map<string, FarissOverrideMeta>();
// Object URLs minted from IndexedDB blobs, cached per key+createdAt so a
// re-record replaces (and revokes) the stale URL instead of leaking it.
const blobUrlCache = new Map<string, { createdAt: string; url: string }>();
let refreshPromise: Promise<string[]> | null = null;

interface FarissIndexEntry extends FarissOverrideMeta {
  uri: string;
}

async function loadFarissOverrides(): Promise<Map<string, string>> {
  const uris = new Map<string, string>();
  const metas = new Map<string, FarissOverrideMeta>();
  try {
    const raw = await AsyncStorage.getItem('ha.farissRecordings.v1');
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) { farissMetas = metas; return uris; }
    for (const e of parsed as FarissIndexEntry[]) {
      if (!isValidOverrideMeta(e) || typeof e.uri !== 'string') continue;
      if (isQuranRecordingKey(e.key)) continue; // absolute: never Quran
      metas.set(e.key, e);
      if (e.uri.startsWith('file:')) {
        uris.set(e.key, e.uri);
      } else if (e.uri === 'idb' && farissIdbAvailable()) {
        const cached = blobUrlCache.get(e.key);
        if (cached && cached.createdAt === e.createdAt) {
          uris.set(e.key, cached.url);
          continue;
        }
        const rec = await idbGetOverride(e.key).catch(() => null);
        if (rec?.blob && typeof URL !== 'undefined' && URL.createObjectURL) {
          if (cached) { try { URL.revokeObjectURL(cached.url); } catch { /* noop */ } }
          const url = URL.createObjectURL(rec.blob);
          blobUrlCache.set(e.key, { createdAt: e.createdAt, url });
          uris.set(e.key, url);
        }
      }
    }
    // Revoke URLs for recordings deleted since the last refresh.
    for (const [key, cached] of [...blobUrlCache.entries()]) {
      if (!metas.has(key)) {
        try { URL.revokeObjectURL(cached.url); } catch { /* noop */ }
        blobUrlCache.delete(key);
      }
    }
  } catch {
    // Overlay failure must never break bundled playback.
  }
  farissMetas = metas;
  return uris;
}

/** Reload studio approvals + Fariss recordings. Returns unlocked appKeys. */
export function refreshStudioOverlay(): Promise<string[]> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const state = await loadStudioState();
        const approved = new Set(locallyApprovedAppKeys(MANIFEST, state));
        const next = new Map<string, string>();
        for (const clip of MANIFEST.clips) {
          if (!clip.appKey || !approved.has(clip.appKey)) continue;
          if (isQuranRecordingKey(clip.appKey)) continue;
          const take = selectedTake(state, clip.key);
          if (take?.uri?.startsWith('file:')) next.set(clip.appKey, take.uri);
        }
        // Fariss lesson recordings rank highest: they overwrite any
        // studio-sample take for the same key.
        const fariss = await loadFarissOverrides();
        for (const [key, uri] of fariss) next.set(key, uri);
        takeUris = next;
        setStudioApprovedKeys(next.keys());
        return [...next.keys()];
      } catch {
        return [];
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

/** Playable studio/Fariss take URI for an app clip key, when present. */
export function studioTakeUri(appKey: string): string | undefined {
  if (isQuranRecordingKey(appKey)) return undefined;
  return takeUris.get(appKey);
}

/** True when Fariss's own recording overrides this key («بصوت فارس»). */
export function hasFarissOverride(appKey: string): boolean {
  return farissMetas.has(appKey) && takeUris.has(appKey);
}

/** Meta of Fariss's recording for a key (label/source display). */
export function farissOverrideMeta(appKey: string): FarissOverrideMeta | undefined {
  return farissMetas.get(appKey);
}

/** All Fariss recordings currently loaded (lesson badge / counts). */
export function farissOverrideMetas(): FarissOverrideMeta[] {
  return [...farissMetas.values()];
}
