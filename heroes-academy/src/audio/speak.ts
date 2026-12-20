import { Platform, Vibration } from 'react-native';
import { Asset } from 'expo-asset';
import * as Speech from 'expo-speech';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CLIPS, KEY_ALIAS, TEXT_TO_KEY } from './clips';
import { isBlockedClip } from './approval';

// أولوية الصوت: مقطع مسجّل (assets/audio) ثم نطق الجهاز احتياطيًا فقط عند غياب المقطع.
// لتسجيلات بشرية حقيقية لاحقًا: استبدل ملفات .ogg بنفس المفاتيح (انظر AUDIO.md).
// Round 2: every fallback to device TTS is logged (in-memory ring buffer +
// AsyncStorage 'audioFallbackLog', capped at 100) so the parent dashboard can
// show exactly which clips are missing/failing. See getAudioFallbackLog().

/** Mirror of normalize() in scripts/generate-audio.py — keep both in sync. */
export function normalizeSpokenText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').replace(/[.!؟?]+$/u, '').trim();
}

let current: AudioPlayer | null = null;
let modeReady = false;

function resolveKey(key: string): string {
  return KEY_ALIAS[key] ?? key;
}

// ---------------------------------------------------------------------------
// Clip text lookup (text-sync support)
// ---------------------------------------------------------------------------
// Reverse of TEXT_TO_KEY, built lazily once. A UI that highlights the spoken
// word/sentence can call getClipText(key) (or getClipTexts for every surface
// form that maps to the clip) and highlight that text while the clip plays.

let textByKey: Map<string, string[]> | null = null;

function buildTextIndex(): Map<string, string[]> {
  if (textByKey) return textByKey;
  const map = new Map<string, string[]>();
  for (const lang of ['ar', 'en'] as const) {
    for (const [text, key] of Object.entries(TEXT_TO_KEY[lang])) {
      const list = map.get(key);
      if (list) list.push(text);
      else map.set(key, [text]);
    }
  }
  textByKey = map;
  return map;
}

/** Primary spoken text for a clip key (alias-aware), or undefined. */
export function getClipText(key: string): string | undefined {
  return buildTextIndex().get(resolveKey(key))?.[0];
}

/** Every text form that resolves to this clip (for sync highlighting). */
export function getClipTexts(key: string): string[] {
  return buildTextIndex().get(resolveKey(key)) ?? [];
}

/** True when a recorded clip exists for the key (alias-aware). */
export function hasClip(key: string): boolean {
  return resolveKey(key) in CLIPS;
}

// ---------------------------------------------------------------------------
// Fallback logging
// ---------------------------------------------------------------------------

export type AudioFallbackReason = 'missing-clip' | 'playback-failed' | 'no-text-match' | 'blocked-text-mismatch';

export interface AudioFallbackEvent {
  /** Epoch milliseconds. */
  ts: number;
  reason: AudioFallbackReason;
  /** Key requested by the caller, when known. */
  key?: string;
  /** Key after alias resolution, when different. */
  resolvedKey?: string;
  /** Spoken text that fell back to device TTS. */
  text?: string;
  lang: 'ar' | 'en';
}

const FALLBACK_LOG_KEY = 'audioFallbackLog';
const FALLBACK_LOG_MAX = 100;

let fallbackLog: AudioFallbackEvent[] = [];
let hydrated = false;

function langOfKey(key: string): 'ar' | 'en' {
  return /^(en_|enph_|ensight|enread|enwrite)/.test(key) ? 'en' : 'ar';
}

function persistFallbackLog(): void {
  void AsyncStorage.setItem(FALLBACK_LOG_KEY, JSON.stringify(fallbackLog)).catch(
    () => undefined,
  );
}

/** Load the persisted fallback log into memory (runs once, lazily). */
export async function loadAudioFallbackLog(): Promise<AudioFallbackEvent[]> {
  if (!hydrated) {
    hydrated = true;
    try {
      const raw = await AsyncStorage.getItem(FALLBACK_LOG_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as AudioFallbackEvent[];
        if (Array.isArray(stored)) {
          fallbackLog = [...stored, ...fallbackLog].slice(-FALLBACK_LOG_MAX);
        }
      }
    } catch {
      // Diagnostics only: a broken log must never break playback.
    }
  }
  return [...fallbackLog];
}

function recordFallback(event: Omit<AudioFallbackEvent, 'ts'>): void {
  fallbackLog = [...fallbackLog, { ...event, ts: Date.now() }].slice(-FALLBACK_LOG_MAX);
  persistFallbackLog();
}

/** Recent TTS-fallback events, oldest first (max 100). For parent diagnostics. */
export function getAudioFallbackLog(): AudioFallbackEvent[] {
  void loadAudioFallbackLog();
  return [...fallbackLog];
}

/** Clear the fallback log (memory + AsyncStorage). */
export function clearAudioFallbackLog(): void {
  fallbackLog = [];
  void AsyncStorage.removeItem(FALLBACK_LOG_KEY).catch(() => undefined);
}

void loadAudioFallbackLog();

// ---------------------------------------------------------------------------
// Playback
// ---------------------------------------------------------------------------

/** Play a recorded clip by key. Returns false when no clip exists or playback fails. */
export async function playClip(key: string): Promise<boolean> {
  const resolved = resolveKey(key);
  // Lifecycle gate: a blocked clip's audio speaks different words than the
  // lesson shows — it must never reach the child (see engine/audioGate.ts).
  if (isBlockedClip(resolved)) {
    recordFallback({
      reason: 'blocked-text-mismatch',
      key,
      resolvedKey: resolved !== key ? resolved : undefined,
      text: getClipText(resolved),
      lang: langOfKey(resolved),
    });
    return false;
  }
  const source = CLIPS[resolved];
  if (!source) {
    recordFallback({
      reason: 'missing-clip',
      key,
      resolvedKey: resolved !== key ? resolved : undefined,
      text: getClipText(resolved),
      lang: langOfKey(resolved),
    });
    return false;
  }
  try {
    if (!modeReady) {
      modeReady = true;
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    }
    if (current) {
      try { current.pause(); current.remove(); } catch { /* already released */ }
      current = null;
    }
    Speech.stop();
    current = createAudioPlayer(source);
    current.play();
    return true;
  } catch {
    recordFallback({
      reason: 'playback-failed',
      key,
      resolvedKey: resolved !== key ? resolved : undefined,
      text: getClipText(resolved),
      lang: langOfKey(resolved),
    });
    return false;
  }
}

function tts(text: string, lang: 'ar' | 'en'): void {
  Speech.speak(text, { language: lang, rate: 0.9 });
}

/** Play the recorded clip for `key`; fall back to device TTS of `fallbackText` only if missing. */
export function speakByKey(key: string, fallbackText: string, lang: 'ar' | 'en' = 'ar'): void {
  // Blocked clips get NO device-TTS substitution (charter: recorded,
  // human-approved audio only for these lessons).
  if (isBlockedClip(resolveKey(key))) { void playClip(key); return; }
  void playClip(key).then((ok) => { if (!ok) tts(fallbackText, lang); });
}

export function speakArabic(text: string): void {
  const key = TEXT_TO_KEY.ar[normalizeSpokenText(text)];
  if (key) speakByKey(key, text, 'ar');
  else {
    recordFallback({ reason: 'no-text-match', text, lang: 'ar' });
    tts(text, 'ar');
  }
}

export function speakEnglish(text: string): void {
  const key = TEXT_TO_KEY.en[normalizeSpokenText(text)];
  if (key) speakByKey(key, text, 'en');
  else {
    recordFallback({ reason: 'no-text-match', text, lang: 'en' });
    tts(text, 'en');
  }
}

export function speakLetter(name: string, word: string): void {
  speakArabic(`${name}، ${word}`);
}

export function successFeedback(): void {
  Vibration.vibrate(60);
  speakByKey('ar_phrase_success', 'أحسنت يا بطل', 'ar');
}

export function gentleFeedback(): void {
  speakByKey('ar_phrase_gentle', 'محاولة جميلة، جرّب مرة أخرى', 'ar');
}

// ---------------------------------------------------------------------------
// Lazy audio prefetch (Cycle 1 performance fix)
// ---------------------------------------------------------------------------
// The service worker no longer warms all 2255 clips on install (that made
// first load ~14MB and the app looked hung on slow mobile data). Clips are
// cached by the SW on first play. On top of that we prefetch only:
//   - the current lesson's clips when the lesson opens (small, bounded), and
//   - a tiny core set (feedback/welcome phrases) at idle time, only on an
//     unmetered/fast connection when the browser exposes one.
// Bulk warming of the full library stays OFF by default.

const PREFETCH_MAX_CLIPS = 48; // hard cap per lesson prefetch
const CORE_KEYS = [
  'ar_phrase_success',
  'ar_phrase_gentle',
  'ar_phrase_welcome',
  'ar_phrase_encourage',
  'ar_phrase_celebrate',
];

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

function connectionAllowsPrefetch(strict: boolean): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  if (navigator.onLine === false) return false;
  const conn = (navigator as { connection?: NetworkInformationLike }).connection;
  if (!conn) return !strict; // unknown connection: lesson prefetch yes, idle warming no
  if (conn.saveData) return false;
  const t = conn.effectiveType;
  if (t === 'slow-2g' || t === '2g') return false;
  if (strict && t !== '4g') return false;
  return true;
}

function clipUri(key: string): string | undefined {
  const source = CLIPS[resolveKey(key)];
  if (source == null) return undefined;
  try {
    return Asset.fromModule(source).uri || undefined;
  } catch {
    return undefined;
  }
}

const prefetched = new Set<string>();

/** Fetch clip files so the SW runtime cache stores them for offline play. */
export async function prefetchClips(keys: string[], strictConnection = false): Promise<number> {
  if (!connectionAllowsPrefetch(strictConnection)) return 0;
  const uris: string[] = [];
  for (const key of keys) {
    const uri = clipUri(key);
    if (uri && !prefetched.has(uri)) uris.push(uri);
    if (uris.length >= PREFETCH_MAX_CLIPS) break;
  }
  let done = 0;
  for (let i = 0; i < uris.length; i += 4) {
    const batch = uris.slice(i, i + 4);
    const results = await Promise.allSettled(batch.map((u) => fetch(u)));
    results.forEach((r, j) => {
      if (r.status === 'fulfilled' && r.value.ok) {
        prefetched.add(batch[j]);
        done += 1;
      }
    });
  }
  return done;
}

/** Prefetch the recorded clips for a lesson's spoken texts (bounded). */
export function prefetchLessonAudio(texts: (string | undefined)[], lang: 'ar' | 'en' = 'ar'): void {
  const keys: string[] = [];
  for (const text of texts) {
    if (!text) continue;
    const key = TEXT_TO_KEY[lang][normalizeSpokenText(text)];
    if (key) keys.push(key);
  }
  if (keys.length) void prefetchClips(keys);
}

/**
 * Deferred core warming: after the app is interactive and the browser is
 * idle, fetch only the tiny core phrase set — and only on a fast,
 * unmetered connection (strict). Never warms the full audio library.
 */
export function scheduleWarmCoreAudio(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const run = () => void prefetchClips(CORE_KEYS, true);
  const w = window as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void };
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(run, { timeout: 8000 });
  else setTimeout(run, 4000);
}
