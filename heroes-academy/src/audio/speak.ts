import { Platform, Vibration } from 'react-native';
import { Asset } from 'expo-asset';
import type { AudioPlayer } from 'expo-audio';

// Round 7 resilience: expo-audio/expo-speech web modules can throw at
// import time in some browsers ("Module implementation must be a
// class"), which used to kill ALL audio silently. Load them lazily
// with a guard; on web, fall back to HTMLAudioElement/speechSynthesis
// so recorded clips still play.
type AudioModule = typeof import('expo-audio');
type SpeechModule = typeof import('expo-speech');
let audioMod: AudioModule | null | undefined;
let speechMod: SpeechModule | null | undefined;
function loadAudioMod(): AudioModule | null {
  if (audioMod === undefined) {
    try { audioMod = require('expo-audio') as AudioModule; } catch { audioMod = null; }
  }
  return audioMod;
}
function loadSpeechMod(): SpeechModule | null {
  if (speechMod === undefined) {
    try { speechMod = require('expo-speech') as SpeechModule; } catch { speechMod = null; }
  }
  return speechMod;
}
let webAudioEl: { pause(): void } | null = null;
function playWebAudio(uri: string): boolean {
  try {
    const g = globalThis as { Audio?: new (src?: string) => { play(): Promise<void>; pause(): void } };
    if (!g.Audio) return false;
    if (webAudioEl) { try { webAudioEl.pause(); } catch { /* noop */ } }
    const el = new g.Audio(uri);
    webAudioEl = el;
    void el.play().catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}
function stopSpeech(): void {
  const sm = loadSpeechMod();
  if (sm) { try { sm.stop(); } catch { /* noop */ } return; }
  try { (globalThis as { speechSynthesis?: { cancel(): void } }).speechSynthesis?.cancel(); } catch { /* noop */ }
}
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  loadClipIndex, loadTextToKey, clipIndexSync, textToKeySync,
  resolveClipKey, clipUriSync, type ClipSource,
} from './clipSource';
// Meeting 005: clip resolution lives outside the Metro graph on web
// (static docs/audio + lazy JSON manifests — see clipSource.web.ts);
// native keeps the bundled clips.ts maps via clipSource.ts.
import { isBlockedClip, canUseInLesson } from './approval';
import { refreshStudioOverlay, studioTakeUri, hasFarissOverride } from './studioOverlay';
import { farissTextKey } from '../engine/lessonRecording';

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

// ---------------------------------------------------------------------------
// Warm player pool (Fariss 2026-12-21: «صوت مرات ما بنزل سريع»)
// Prefetch already downloads clip files into the SW cache, but playClip used
// to create a brand-new player on every tap, so the first tap still paid
// player creation + media load latency. Lesson prefetch now also warms a
// bounded pool of paused players; a tap reuses the warm player (seek to 0
// and play) for near-instant sound. Blocked/missing clips are never pooled.
// ---------------------------------------------------------------------------

const POOL_MAX_PLAYERS = 16;
const playerPool = new Map<string, AudioPlayer>();

function warmPlayer(key: string): void {
  const resolved = resolveKey(key);
  if (playerPool.has(resolved) || isBlockedClip(resolved)) return;
  const source = clipIndexSync()?.clips[resolved];
  if (!source) return;
  const am = loadAudioMod();
  if (!am) return;
  try {
    const player = am.createAudioPlayer(source);
    playerPool.set(resolved, player);
    // Evict oldest idle players beyond the cap (never the playing one).
    while (playerPool.size > POOL_MAX_PLAYERS) {
      const oldest = playerPool.keys().next().value as string | undefined;
      if (!oldest) break;
      const evicted = playerPool.get(oldest);
      playerPool.delete(oldest);
      if (evicted && evicted !== current) {
        try { evicted.remove(); } catch { /* already released */ }
      }
    }
  } catch { /* warming is best-effort; playClip falls back to a fresh player */ }
}

/** Number of warm (pre-created) players — diagnostics/tests. */
export function warmPlayerCount(): number {
  return playerPool.size;
}

function resolveKey(key: string): string {
  return resolveClipKey(key);
}

/** Load index (and optionally text maps); returns false on fetch failure. */
async function ensureClipIndex(): Promise<boolean> {
  try { await loadClipIndex(); return true; } catch { return false; }
}
async function ensureTextToKey(): Promise<boolean> {
  try { await loadTextToKey(); return true; } catch { return false; }
}

// ---------------------------------------------------------------------------
// Clip text lookup (text-sync support)
// ---------------------------------------------------------------------------
// Reverse of TEXT_TO_KEY, built lazily once. A UI that highlights the spoken
// word/sentence can call getClipText(key) (or getClipTexts for every surface
// form that maps to the clip) and highlight that text while the clip plays.

let textByKey: Map<string, string[]> | null = null;

function buildTextIndex(): Map<string, string[]> {
  if (textByKey && textByKey.size) return textByKey;
  const map = new Map<string, string[]>();
  const ttk = textToKeySync();
  if (!ttk) return map; // not loaded yet (web): diagnostics only, retry later
  for (const lang of ['ar', 'en'] as const) {
    for (const [text, key] of Object.entries(ttk[lang])) {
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
export async function hasClip(key: string): Promise<boolean> {
  if (!(await ensureClipIndex())) return false;
  return resolveKey(key) in (clipIndexSync()?.clips ?? {});
}

// ---------------------------------------------------------------------------
// Fallback logging
// ---------------------------------------------------------------------------

export type AudioFallbackReason = 'missing-clip' | 'playback-failed' | 'no-text-match' | 'blocked-text-mismatch' | 'lesson-tts-blocked';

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
  await ensureClipIndex(); // web: lazy manifest fetch on first audio use
  const resolved = resolveKey(key);
  // Round 7: studio approvals unlock instantly — refresh once per call
  // chain (cheap AsyncStorage read) so a fresh approval plays at once.
  await refreshStudioOverlay();
  const studioUri = studioTakeUri(resolved);
  // Lifecycle gate: a blocked clip's audio speaks different words than the
  // lesson shows — it must never reach the child (see engine/audioGate.ts).
  // Meeting 005: Fariss's own recording replaces that audio, so the ban
  // does not apply when his take is what will play (Quran keys can never
  // carry an override — enforced in studioOverlay/lessonRecording).
  if (!studioUri && isBlockedClip(resolved)) {
    recordFallback({
      reason: 'blocked-text-mismatch',
      key,
      resolvedKey: resolved !== key ? resolved : undefined,
      text: getClipText(resolved),
      lang: langOfKey(resolved),
    });
    return false;
  }
  const source: ClipSource | undefined = studioUri ? { uri: studioUri } : clipIndexSync()?.clips[resolved];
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
  // Meeting 005: Fariss's web recording is an IndexedDB blob: URL —
  // HTMLAudioElement plays it directly and immediately.
  if (Platform.OS === 'web' && studioUri && playWebAudio(studioUri)) return true;
  const am = loadAudioMod();
  if (!am) {
    // Web fallback: plain HTMLAudioElement playback of the clip file.
    const uri = studioUri ?? clipUri(resolved);
    if (uri && playWebAudio(uri)) return true;
    recordFallback({
      reason: 'playback-failed',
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
      await am.setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    }
    if (current) {
      try {
        current.pause();
        // Warm pooled players stay alive for the next tap; one-off players go.
        if (![...playerPool.values()].includes(current)) current.remove();
      } catch { /* already released */ }
      current = null;
    }
    stopSpeech();
    const warm = studioUri ? undefined : playerPool.get(resolved);
    if (warm) {
      current = warm;
      try { await warm.seekTo(0); } catch { /* fresh players start at 0 anyway */ }
      warm.play();
      return true;
    }
    current = am.createAudioPlayer(source);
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
  const sm = loadSpeechMod();
  if (sm) {
    try { sm.speak(text, { language: lang, rate: 0.9 }); return; } catch { /* fall through */ }
  }
  try {
    const g = globalThis as { speechSynthesis?: { speak(u: unknown): void }; SpeechSynthesisUtterance?: new (t: string) => { lang: string; rate: number } };
    if (g.speechSynthesis && g.SpeechSynthesisUtterance) {
      const u = new g.SpeechSynthesisUtterance(text);
      u.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
      u.rate = 0.9;
      g.speechSynthesis.speak(u);
    }
  } catch { /* TTS is best-effort fallback only */ }
}

/** Play the recorded clip for `key`; fall back to device TTS of `fallbackText` only if missing. */
export function speakByKey(key: string, fallbackText: string, lang: 'ar' | 'en' = 'ar'): void {
  // Blocked clips get NO device-TTS substitution (charter: recorded,
  // human-approved audio only for these lessons).
  if (isBlockedClip(resolveKey(key))) { void playClip(key); return; }
  void playClip(key).then((ok) => { if (!ok) tts(fallbackText, lang); });
}

// ---------------------------------------------------------------------------
// Lesson speech (M10 — no device-TTS substitution for lesson content)
// ---------------------------------------------------------------------------
// Published-lesson content speaks ONLY through recorded clips that pass
// the lifecycle gate (engine/audioGate.ts):
//   - 'approved-only' (Recovery Build lessons): approved clips only.
//   - 'legacy-trial' (pre-MAX curriculum lessons during migration):
//     pending clips may play, but a missing/blocked clip stays SILENT —
//     device TTS never substitutes for lesson words, letters, dictation
//     or reading texts (a wrong synthetic pronunciation teaches wrong).
// Boundary: non-lesson UI prompts (success/gentle feedback phrases and
// legacy practice surfaces not yet migrated) keep the logged TTS
// fallback in speakArabic/speakEnglish/speakByKey above until their
// migration; every fallback is recorded in the fallback log.

export type LessonAudioMode = 'approved-only' | 'trial' | 'legacy-trial';
export type LessonSpeakResult = 'played' | 'gate-blocked' | 'no-clip';

/** Play a lesson clip if the lifecycle gate allows it. Never uses TTS. */
export async function playLessonClip(key: string, mode: LessonAudioMode): Promise<LessonSpeakResult> {
  await ensureClipIndex();
  const resolved = resolveKey(key);
  // Meeting 005: Fariss's recording («بصوت فارس») ranks highest and plays
  // immediately in the lesson, above generated/human clips and the gate
  // that governs them. Quran keys never carry an override.
  await refreshStudioOverlay();
  if (hasFarissOverride(resolved)) {
    const ok = await playClip(key);
    return ok ? 'played' : 'no-clip';
  }
  if (!canUseInLesson(resolved, mode)) {
    recordFallback({
      reason: 'lesson-tts-blocked',
      key,
      resolvedKey: resolved !== key ? resolved : undefined,
      text: getClipText(resolved),
      lang: langOfKey(resolved),
    });
    return 'gate-blocked';
  }
  const ok = await playClip(key);
  return ok ? 'played' : 'no-clip';
}

/** True when a recorded clip exists for this exact spoken text. */
export async function hasClipForText(text: string, lang: 'ar' | 'en' = 'ar'): Promise<boolean> {
  if (!(await ensureTextToKey())) return false;
  const key = textToKeySync()?.[lang][normalizeSpokenText(text)];
  return !!key && (await hasClip(key));
}

/** Speak lesson text via its recorded clip only. Never uses TTS. */
export async function speakLessonText(
  text: string,
  lang: 'ar' | 'en' = 'ar',
  mode: LessonAudioMode = 'legacy-trial',
): Promise<LessonSpeakResult> {
  await ensureTextToKey();
  const key = textToKeySync()?.[lang][normalizeSpokenText(text)];
  if (!key) {
    // Element with no bundled clip yet: Fariss may have recorded it
    // (text-addressed override). His voice plays; otherwise silence.
    const farissKey = farissTextKey(text, lang);
    await refreshStudioOverlay();
    if (hasFarissOverride(farissKey)) {
      const ok = await playClip(farissKey);
      return ok ? 'played' : 'no-clip';
    }
    recordFallback({ reason: 'lesson-tts-blocked', text, lang });
    return 'no-clip';
  }
  return playLessonClip(key, mode);
}

/**
 * Instruction speech (meeting 005): header instructions speak ONLY
 * through a recorded/generated clip that passes the trial gate —
 * never device TTS (ar-u1-l1's instruction used to fall through to
 * device TTS, teaching a synthetic pronunciation as lesson audio).
 * Returns 'no-clip'/'gate-blocked' so the UI can show the honest
 * «قيد التسجيل» state instead of an enabled-but-silent button.
 */
export async function speakInstruction(
  text: string,
  lang: 'ar' | 'en' = 'ar',
): Promise<LessonSpeakResult> {
  return speakLessonText(text, lang, 'trial');
}

/** True when an instruction text has a gate-playable clip right now. */
export async function hasInstructionClip(text: string, lang: 'ar' | 'en' = 'ar'): Promise<boolean> {
  if (!(await ensureTextToKey())) return false;
  const key = textToKeySync()?.[lang][normalizeSpokenText(text)];
  return !!key && canUseInLesson(key, 'trial');
}

export function speakArabic(text: string): void {
  void ensureTextToKey().then(() => speakArabicLoaded(text));
}
function speakArabicLoaded(text: string): void {
  const key = textToKeySync()?.ar[normalizeSpokenText(text)];
  if (key) speakByKey(key, text, 'ar');
  else {
    const farissKey = farissTextKey(text, 'ar');
    void refreshStudioOverlay().then(() => {
      if (hasFarissOverride(farissKey)) void playClip(farissKey);
      else { recordFallback({ reason: 'no-text-match', text, lang: 'ar' }); tts(text, 'ar'); }
    });
  }
}

export function speakEnglish(text: string): void {
  void ensureTextToKey().then(() => speakEnglishLoaded(text));
}
function speakEnglishLoaded(text: string): void {
  const key = textToKeySync()?.en[normalizeSpokenText(text)];
  if (key) speakByKey(key, text, 'en');
  else {
    const farissKey = farissTextKey(text, 'en');
    void refreshStudioOverlay().then(() => {
      if (hasFarissOverride(farissKey)) void playClip(farissKey);
      else { recordFallback({ reason: 'no-text-match', text, lang: 'en' }); tts(text, 'en'); }
    });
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
  const uri = clipUriSync(resolveKey(key));
  if (uri) return uri;
  const source = clipIndexSync()?.clips[resolveKey(key)];
  if (source == null) return undefined;
  if (typeof source === 'object') return source.uri;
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
  if (!(await ensureClipIndex())) return 0;
  const pairs: { key: string; uri: string }[] = [];
  for (const key of keys) {
    const uri = clipUri(key);
    if (uri && !prefetched.has(uri)) pairs.push({ key, uri });
    if (pairs.length >= PREFETCH_MAX_CLIPS) break;
  }
  let done = 0;
  for (let i = 0; i < pairs.length; i += 4) {
    const batch = pairs.slice(i, i + 4);
    const results = await Promise.allSettled(batch.map((p) => fetch(p.uri)));
    results.forEach((r, j) => {
      if (r.status === 'fulfilled' && r.value.ok) {
        prefetched.add(batch[j].uri);
        done += 1;
        // File is cached now: warm its player so the child's tap is instant.
        warmPlayer(batch[j].key);
      }
    });
  }
  return done;
}

/** Prefetch the recorded clips for a lesson's spoken texts (bounded). */
export function prefetchLessonAudio(texts: (string | undefined)[], lang: 'ar' | 'en' = 'ar'): void {
  void ensureTextToKey().then((ok) => { if (ok) prefetchLessonAudioLoaded(texts, lang); });
}
function prefetchLessonAudioLoaded(texts: (string | undefined)[], lang: 'ar' | 'en'): void {
  const keys: string[] = [];
  for (const text of texts) {
    if (!text) continue;
    const key = textToKeySync()?.[lang][normalizeSpokenText(text)];
    if (key) keys.push(key);
  }
  if (!keys.length) return;
  if (Platform.OS !== 'web') {
    // Native: clips ship inside the app, so warming players is enough.
    keys.slice(0, POOL_MAX_PLAYERS).forEach(warmPlayer);
    return;
  }
  void prefetchClips(keys);
}

/**
 * Deferred core warming: after the app is interactive and the browser is
 * idle, fetch only the tiny core phrase set — and only on a fast,
 * unmetered connection (strict). Never warms the full audio library.
 */
export function scheduleWarmCoreAudio(): void {
  if (Platform.OS !== 'web' || typeof globalThis === 'undefined') return;
  const run = () => void prefetchClips(CORE_KEYS, true);
  const w = globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void };
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(run, { timeout: 8000 });
  else setTimeout(run, 4000);
}

// ---------------------------------------------------------------------------
// Service-worker audio-cache management (M9 — parent dashboard support)
// ---------------------------------------------------------------------------
// The SW owns the stable 'heroes-academy-audio-v1' runtime cache. These
// helpers ask it (MessageChannel request/response) for size accounting
// and per-lesson deletion so the parent dashboard can show how much
// space downloaded clips use and free it per lesson. Web-only; on
// native they resolve null/0 (clips ship inside the APK).

export interface AudioCacheStats {
  entries: number;
  /** Sum of cached response body sizes in bytes (measured in the SW). */
  bytes: number;
}

function swRequest<T>(type: string, payload: Record<string, unknown> = {}): Promise<T | null> {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  return navigator.serviceWorker.ready.then((reg) => new Promise<T | null>((resolve) => {
    const target = reg.active ?? navigator.serviceWorker.controller;
    if (!target) { resolve(null); return; }
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 5000);
    channel.port1.onmessage = (ev) => { clearTimeout(timer); resolve((ev.data ?? null) as T | null); };
    target.postMessage({ type, ...payload }, [channel.port2]);
  })).catch(() => null);
}

/** Cached-clip count + total bytes, or null when no SW controls the page. */
export function getAudioCacheStats(): Promise<AudioCacheStats | null> {
  return swRequest<AudioCacheStats>('AUDIO_CACHE_STATS');
}

/** Delete the cached clips for the given keys (per-lesson cleanup). */
export async function deleteCachedClips(keys: string[]): Promise<number> {
  await ensureClipIndex();
  const urls = keys.map((k) => clipUri(k)).filter((u): u is string => !!u);
  if (!urls.length) return 0;
  const res = await swRequest<{ deleted: number }>('DELETE_AUDIO_URLS', { urls });
  urls.forEach((u) => prefetched.delete(u));
  return res?.deleted ?? 0;
}

/** Delete every cached clip (parent "free space" action). */
export async function clearAudioCache(): Promise<boolean> {
  const res = await swRequest<{ cleared: boolean }>('CLEAR_AUDIO_CACHE');
  if (res?.cleared) prefetched.clear();
  return !!res?.cleared;
}

/**
 * Ask the SW to runtime-cache route/content chunk URLs ahead of use
 * (per-lesson offline packs). Bounded by the SW (≤64 URLs per message).
 */
export async function prefetchChunkUrls(urls: string[]): Promise<number> {
  const res = await swRequest<{ cached: number }>('PREFETCH_URLS', { urls });
  return res?.cached ?? 0;
}
