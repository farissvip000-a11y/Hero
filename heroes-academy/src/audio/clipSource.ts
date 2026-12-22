// Clip resolution layer (meeting 005 integration).
//
// Native (Expo): clips ship inside the app — this module re-exports the
// bundled maps from clips.ts (9074 require()s) and every lookup is
// synchronous-ready. Web uses clipSource.web.ts instead (Metro platform
// resolution): clips.ts is NOT in the web module graph at all — the
// 9074-require graph killed `expo export` with EMFILE/OOM. On web, clip
// files are static docs/audio/<file> and the key/text maps are lazy JSON
// manifests fetched on first audio use and runtime-cached by the SW.
//
// Both files expose the identical API; callers must not import clips.ts
// directly (that would drag it back into the web graph).
import { CLIPS, KEY_ALIAS, TEXT_TO_KEY } from './clips';

export type ClipSource = number | { uri: string };
export interface ClipIndex {
  clips: Record<string, ClipSource>;
  alias: Record<string, string>;
}
export type TextToKey = { ar: Record<string, string>; en: Record<string, string> };

const INDEX: ClipIndex = { clips: CLIPS, alias: KEY_ALIAS };

/** Key -> source + alias map. Native: immediate. Web: lazy manifest fetch. */
export function loadClipIndex(): Promise<ClipIndex> {
  return Promise.resolve(INDEX);
}

/** Spoken-text -> clip key maps. Native: immediate. Web: lazy manifest. */
export function loadTextToKey(): Promise<TextToKey> {
  return Promise.resolve(TEXT_TO_KEY);
}

/** Loaded index if available synchronously, else null (web pre-fetch). */
export function clipIndexSync(): ClipIndex | null {
  return INDEX;
}

/** Loaded text maps if available synchronously, else null. */
export function textToKeySync(): TextToKey | null {
  return TEXT_TO_KEY;
}

/** Alias-aware key resolution using whatever is loaded (identity pre-load). */
export function resolveClipKey(key: string): string {
  return KEY_ALIAS[key] ?? key;
}

/** Direct file URI for a resolved key when known synchronously (web). */
export function clipUriSync(_resolvedKey: string): string | undefined {
  return undefined; // native sources are bundled modules, not URLs
}
