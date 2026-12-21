import { Platform, Vibration } from 'react-native';
import { Asset } from 'expo-asset';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

// expo-speech is required lazily under a guard: its web module
// registration has thrown in this build environment ("Module
// implementation must be a class"), and a static import would take
// down every route that statically imports speak (2026-12-21 audio
// outage fix: hooks imports speak statically now). Speech is used
// only to stop any stray device TTS before clip playback; child
// paths never speak synthetically (M-E), so a missing Speech module
// only loses that stop() call — logged, never silent.
type SpeechModule = typeof import('expo-speech');
let Speech: SpeechModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Speech = require('expo-speech') as SpeechModule;
} catch (e) {
  console.error('[audio] expo-speech unavailable (stop() disabled):', e);
}
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CLIPS, KEY_ALIAS, TEXT_TO_KEY } from './clips';
import { isBlockedClip, canUseInLesson } from './approval';

// أولوية الصوت: مقطع مسجّل فقط (assets/audio). لا بديل بنطق الجهاز (TTS)
// في أي مسار طفل (M-E): المقطع المفقود/المحجوب = صمت + إشعار صادق +
// سجل تشخيص لولي الأمر، لأن نطقًا آليًا خاطئًا يعلّم نطقًا خاطئًا.
// لتسجيلات بشرية حقيقية لاحقًا: استبدل ملفات .ogg بنفس المفاتيح (انظر AUDIO.md).
// Every unavailable-audio event is logged (in-memory ring buffer +
// AsyncStorage 'audioFallbackLog', capped at 100) so the parent dashboard can
// show exactly which clips are missing/failing. See getAudioFallbackLog().

/** Mirror of normalize() in scripts/generate-audio.py — keep both in sync. */
export function normalizeSpokenText(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    // Math prompts use ASCII '-' while clips are keyed with '−' (U+2212):
    // normalize digit-dash-digit so subtraction clips resolve (audio
    // matrix 2026-12-21 P1.4). Mirrored in scripts/generate-audio.py.
    .replace(/(\d)\s*-\s*(\d)/g, '$1 \u2212 $2')
    .replace(/[.!؟?]+$/u, '')
    .trim();
}

const AR_DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;
function stripDiacritics(t: string): string {
  return t.replace(AR_DIACRITICS, '');
}

// Diacritic-insensitive fallback index (audio matrix P1.1): stories and
// poem vocab speak diacritized text while clips are keyed to the plain
// form. Exact match always wins; the stripped index only fills gaps.
let strippedIndexAr: Record<string, string> | null = null;
function resolveTextKey(text: string, lang: 'ar' | 'en'): string | undefined {
  const norm = normalizeSpokenText(text);
  const exact = TEXT_TO_KEY[lang][norm];
  if (exact) return exact;
  if (lang !== 'ar') return undefined;
  // Letter-screen header: «اسمع حرف {name} وتدرّب عليه» — clips exist as
  // ar_instr_letter_XX speaking «نتعلم حرف…» (P1.2).
  const m = /^اسمع حرف (.+) وتدرّب عليه$/.exec(norm);
  if (m) {
    const names = ['ألف','باء','تاء','ثاء','جيم','حاء','خاء','دال','ذال','راء','زاي','سين','شين','صاد','ضاد','طاء','ظاء','عين','غين','فاء','قاف','كاف','لام','ميم','نون','هاء','واو','ياء'];
    const i = names.indexOf(m[1]);
    if (i >= 0) return `ar_instr_letter_${String(i + 1).padStart(2, '0')}`;
  }
  if (!strippedIndexAr) {
    strippedIndexAr = {};
    for (const [t, k] of Object.entries(TEXT_TO_KEY.ar)) {
      const st = stripDiacritics(t);
      if (!(st in strippedIndexAr)) strippedIndexAr[st] = k;
    }
  }
  return strippedIndexAr[stripDiacritics(norm)];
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

/**
 * Record an audio failure from outside speak.ts (module wiring, UI
 * callers) into the same parent-visible fallback log + console.
 * Failures must never be swallowed silently (2026-12-21 outage:
 * a failed dynamic import died in .catch(()=>undefined) and every
 * tap was silent with zero diagnostics).
 */
export function logAudioFailure(detail: string, key?: string): void {
  console.error('[audio] failure:', detail, key ?? '');
  recordFallback({ reason: 'playback-failed', key, text: detail, lang: key ? langOfKey(key) : 'ar' });
  notifyAudioUnavailable();
}

// M-E honest notice: child surfaces show a brief "audio not available yet"
// banner instead of silently doing nothing (and never TTS-substituting).
// _layout subscribes once; speak* notifies on every unavailable clip.
const noAudioListeners = new Set<() => void>();
export function onAudioUnavailable(cb: () => void): () => void {
  noAudioListeners.add(cb);
  return () => { noAudioListeners.delete(cb); };
}
function notifyAudioUnavailable(): void {
  for (const cb of [...noAudioListeners]) { try { cb(); } catch { /* notice only */ } }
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
    try { Speech?.stop(); } catch { /* stop is best-effort */ }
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

/**
 * Play the recorded clip for `key`. M-E: NO device-TTS substitution in any
 * child path — a missing/blocked/failed clip stays silent, logs a fallback
 * event for the parent dashboard, and raises the honest "audio not
 * available yet" notice. `fallbackText`/`lang` are kept for call-site
 * compatibility and diagnostics only; they are never spoken synthetically.
 */
export function speakByKey(key: string, fallbackText: string, lang: 'ar' | 'en' = 'ar'): void {
  void fallbackText; void lang;
  void playClip(key).then((ok) => { if (!ok) notifyAudioUnavailable(); });
}

// ---------------------------------------------------------------------------
// Lesson speech (M10 — no device-TTS substitution for lesson content)
// ---------------------------------------------------------------------------
// Published-lesson content speaks ONLY through recorded clips that pass
// the lifecycle gate (engine/audioGate.ts):
//   - 'approved-only' (final Recovery lessons): approved clips only.
//   - 'trial' (trial builds): approved + machine-verified clips
//     (labeled «تحقق آلي — اعتماد فارس النهائي عند عودته»).
//   - 'legacy-trial' (pre-MAX curriculum lessons during migration):
//     pending clips may play, but a missing/blocked clip stays SILENT —
//     device TTS never substitutes for lesson words, letters, dictation
//     or reading texts (a wrong synthetic pronunciation teaches wrong).
// Boundary (M-E, closed): legacy practice surfaces (dictation, harakat,
// games, assessment, stories, English) go through speakArabic/
// speakEnglish/speakByKey above, which are now clip-only too — approved/
// recorded clips or honest silence+notice, never device TTS. Every
// unavailable-audio event is recorded in the fallback log.

export type LessonAudioMode = 'approved-only' | 'trial' | 'legacy-trial';
export type LessonSpeakResult = 'played' | 'gate-blocked' | 'no-clip';

/** Play a lesson clip if the lifecycle gate allows it. Never uses TTS. */
export async function playLessonClip(key: string, mode: LessonAudioMode): Promise<LessonSpeakResult> {
  const resolved = resolveKey(key);
  if (!canUseInLesson(resolved, mode)) {
    recordFallback({
      reason: 'lesson-tts-blocked',
      key,
      resolvedKey: resolved !== key ? resolved : undefined,
      text: getClipText(resolved),
      lang: langOfKey(resolved),
    });
    notifyAudioUnavailable();
    return 'gate-blocked';
  }
  const ok = await playClip(key);
  if (!ok) notifyAudioUnavailable();
  return ok ? 'played' : 'no-clip';
}

/** True when a recorded clip exists for this exact spoken text. */
export function hasClipForText(text: string, lang: 'ar' | 'en' = 'ar'): boolean {
  const key = resolveTextKey(text, lang);
  if (key && hasClip(key)) return true;
  // Compositional math coverage counts as audible.
  return lang === 'ar' && /\d/.test(text) && mathSegments(text) !== null;
}

/** Speak lesson text via its recorded clip only. Never uses TTS. */
export async function speakLessonText(
  text: string,
  lang: 'ar' | 'en' = 'ar',
  mode: LessonAudioMode = 'legacy-trial',
): Promise<LessonSpeakResult> {
  const key = resolveTextKey(text, lang);
  if (!key) {
    recordFallback({ reason: 'lesson-tts-blocked', text, lang });
    return 'no-clip';
  }
  return playLessonClip(key, mode);
}

export function speakArabic(text: string): void {
  const key = resolveTextKey(text, 'ar');
  if (key) speakByKey(key, text, 'ar');
  else if (/\d/.test(text) && mathSegments(text)) {
    // Generated math prompts: speak compositionally (fragments +
    // number clips) instead of staying silent (audio matrix 2026-12-21).
    void speakMathText(text);
  } else {
    // M-E: no recorded clip for this text — honest silence + notice, no TTS.
    recordFallback({ reason: 'no-text-match', text, lang: 'ar' });
    notifyAudioUnavailable();
  }
}

// ---------------------------------------------------------------------------
// Compositional math speech: a generated prompt («ما العدد الذي يأتي قبل 17
// مباشرة؟», «45 + 38 = ؟») is split into number tokens and text fragments;
// each maps to a recorded clip (num_N, frag_*) played in sequence. Returns
// null when any segment has no clip — the button then stays honestly
// disabled instead of enabled-but-silent.
const MATH_SEG_SPLIT = /(\d+|[+\-\u2212×=؟/])/;
export function mathSegments(text: string): string[] | null {
  const keys: string[] = [];
  for (const seg of text.split(MATH_SEG_SPLIT)) {
    if (!seg) continue;
    if (/^\d+$/.test(seg)) {
      const n = parseInt(seg, 10);
      if (n > 999 || !hasClip(`num_${n}`)) return null;
      keys.push(`num_${n}`);
      continue;
    }
    const frag = seg.trim().replace(/^[؟.:،\s]+|[؟.:،\s]+$/gu, '').trim();
    if (!frag) continue;
    const key = resolveTextKey(frag, 'ar');
    if (!key || !hasClip(key)) return null;
    keys.push(key);
  }
  return keys.length ? keys : null;
}

export async function speakMathText(text: string): Promise<void> {
  const keys = mathSegments(text);
  if (!keys) {
    recordFallback({ reason: 'no-text-match', text, lang: 'ar' });
    notifyAudioUnavailable();
    return;
  }
  for (const key of keys) await playClipAndWait(key);
}

export function speakEnglish(text: string): void {
  const key = resolveTextKey(text, 'en');
  if (key) speakByKey(key, text, 'en');
  else {
    recordFallback({ reason: 'no-text-match', text, lang: 'en' });
    notifyAudioUnavailable();
  }
}

export function speakLetter(name: string, word: string): void {
  speakArabic(`${name}، ${word}`);
}

/**
 * Play a sequence of Arabic texts back-to-back, each via its own clip
 * (fluency texts: per-sentence flu_* clips exist, the joined text has
 * none — audio matrix P1.3). Missing sentences are skipped with the
 * honest notice, never TTS-substituted.
 */
export async function speakSequenceArabic(texts: string[]): Promise<void> {
  for (const text of texts) {
    const key = resolveTextKey(text, 'ar');
    if (!key) {
      recordFallback({ reason: 'no-text-match', text, lang: 'ar' });
      notifyAudioUnavailable();
      continue;
    }
    await playClipAndWait(key);
  }
}

async function playClipAndWait(key: string): Promise<void> {
  const resolved = resolveKey(key);
  const source = CLIPS[resolved];
  if (!source || isBlockedClip(resolved)) {
    recordFallback({ reason: !source ? 'missing-clip' : 'blocked-text-mismatch', key, text: getClipText(resolved), lang: 'ar' });
    notifyAudioUnavailable();
    return;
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
    const player = createAudioPlayer(source);
    current = player;
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => { if (!settled) { settled = true; resolve(); } };
      const sub = player.addListener('playbackStatusUpdate', (st: { didJustFinish?: boolean; duration?: number }) => {
        if (st.didJustFinish) { sub.remove(); done(); }
      });
      player.play();
      setTimeout(done, 30000);
    });
  } catch {
    recordFallback({ reason: 'playback-failed', key, text: getClipText(resolved), lang: 'ar' });
    notifyAudioUnavailable();
  }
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
    const key = resolveTextKey(text, lang);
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
