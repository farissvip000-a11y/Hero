// Cycle 3 (web): content packs are fetched JSON assets (public/content/,
// content-hashed filenames from packs-manifest.json), runtime-cached by
// the service worker (cacheFirst for .json) so lessons work offline
// after the first online load. Keeps ~1.17MB of curriculum JSON out of
// the JS bundle (parse/execute cost + JS cache busting on content edits).
import manifest from './packs-manifest.json';

type PackManifest = Record<string, { file: string; bytes: number; sha256: string }>;
const MANIFEST = manifest as PackManifest;

const cache = new Map<string, unknown>();
let recoveryPack: { index: { lessons: string[] }; docs: Record<string, unknown> } | null = null;
let loaded = false;
let loading: Promise<void> | null = null;

function basePath(): string {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/Hero')) return '/Hero';
  return '';
}

export function contentLoaded(): boolean { return loaded; }

export function getContentKey<T = unknown>(key: string): T | undefined {
  return cache.get(key) as T | undefined;
}

export function getRecoveryPack(): { index: { lessons: string[] }; docs: Record<string, unknown> } | null {
  return recoveryPack;
}

export async function loadContentPacks(): Promise<void> {
  if (loaded) return;
  if (loading) return loading;
  loading = (async () => {
    const base = basePath();
    await Promise.all(Object.entries(MANIFEST).map(async ([pack, info]) => {
      const res = await fetch(`${base}/content/${info.file}`);
      if (!res.ok) throw new Error(`content pack ${pack}: HTTP ${res.status}`);
      const data = await res.json() as Record<string, unknown>;
      if (pack === 'recovery') {
        recoveryPack = data as { index: { lessons: string[] }; docs: Record<string, unknown> };
      } else {
        for (const [k, v] of Object.entries(data)) cache.set(k, v);
      }
    }));
    loaded = true;
  })();
  try { await loading; } catch (e) { loading = null; throw e; }
}
