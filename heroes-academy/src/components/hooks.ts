import { useEffect, useState } from 'react';
import { getSettings, saveSettings, getSessionSettings, saveSessionSettings, isParentPreview, DEFAULT_SESSION_SETTINGS, type Settings, type SessionSettings } from './engineAdapter';
import * as speak from '../audio/speak';
import type { LessonAudioMode } from '../audio/speak';

// 2026-12-21 audio outage root cause: speak was loaded via dynamic
// import(), but Metro emitted speak-*.js without referencing it from
// the entry bundle, so asyncRequire could never load it — every
// speak call died silently in .catch(()=>undefined) (zero Audio
// construction, zero .ogg requests, zero errors). speak is now a
// STATIC import: the clips map already ships in the entry bundle,
// and playback can never depend on a chunk fetch again. Failures
// are logged to the parent-visible fallback log + console, never
// swallowed. _layout's idle preload stays as a harmless no-op.
type SpeakModule = typeof speak;
export function loadSpeak(): Promise<SpeakModule> {
  return Promise.resolve(speak);
}
/** Log an audio failure from UI callers (fallback log + console). */
export function logSpeakFailure(detail: string): void {
  speak.logAudioFailure(detail);
}
function withSpeak(fn: (m: SpeakModule) => void): void {
  try {
    fn(speak);
  } catch (e) {
    speak.logAudioFailure(`speak call threw: ${e instanceof Error ? e.message : String(e)}`);
  }
}

let cache: Settings = { textScale: 1, reduceMotion: false, soundOn: true };
let loaded = false;
const listeners = new Set<(s: Settings) => void>();
function notify() { listeners.forEach((fn) => fn(cache)); }
export async function loadSettingsCache(): Promise<Settings> {
  cache = await getSettings(); loaded = true; notify(); return cache;
}
export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  cache = await saveSettings(patch); loaded = true; notify(); return cache;
}
export function useSettings(): Settings {
  const [s, setS] = useState<Settings>(cache);
  useEffect(() => {
    const fn = (next: Settings) => setS(next);
    listeners.add(fn);
    if (!loaded) void loadSettingsCache();
    return () => { listeners.delete(fn); };
  }, []);
  return s;
}
export function useTextScale(): number { return useSettings().textScale; }

// ---------- Round-2 session settings (break pacing, beginner mode, diacritics) ----------
let sessionCache: SessionSettings = { ...DEFAULT_SESSION_SETTINGS };
let sessionLoaded = false;
const sessionListeners = new Set<(s: SessionSettings) => void>();
function notifySession() { sessionListeners.forEach((fn) => fn(sessionCache)); }
export async function loadSessionSettingsCache(): Promise<SessionSettings> {
  sessionCache = await getSessionSettings(); sessionLoaded = true; notifySession(); return sessionCache;
}
export async function updateSessionSettings(patch: Partial<SessionSettings>): Promise<SessionSettings> {
  sessionCache = await saveSessionSettings(patch); sessionLoaded = true; notifySession(); return sessionCache;
}
export function useSessionSettings(): SessionSettings {
  const [s, setS] = useState<SessionSettings>(sessionCache);
  useEffect(() => {
    const fn = (next: SessionSettings) => setS(next);
    sessionListeners.add(fn);
    if (!sessionLoaded) void loadSessionSettingsCache();
    return () => { sessionListeners.delete(fn); };
  }, []);
  return s;
}
export function useParentPreview(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => { void isParentPreview().then(setOn); }, []);
  return on;
}
/** نطق يحترم إعداد الصوت. */
export function useSpeak() {
  const { soundOn } = useSettings();
  return {
    soundOn,
    speakArabic: (t: string) => { if (soundOn) withSpeak((m) => m.speakArabic(t)); },
    speakSequenceArabic: (ts: string[]) => { if (soundOn) withSpeak((m) => { void m.speakSequenceArabic(ts); }); },
    speakEnglish: (t: string) => { if (soundOn) withSpeak((m) => m.speakEnglish(t)); },
    // Lesson content: recorded clips only, never device TTS (M10).
    speakLessonArabic: (t: string, mode: LessonAudioMode = 'legacy-trial') => { if (soundOn) withSpeak((m) => { void m.speakLessonText(t, 'ar', mode); }); },
    speakLessonEnglish: (t: string, mode: LessonAudioMode = 'legacy-trial') => { if (soundOn) withSpeak((m) => { void m.speakLessonText(t, 'en', mode); }); },
    speakLetter: (n: string, w: string) => { if (soundOn) withSpeak((m) => m.speakLetter(n, w)); },
    // Play a recorded clip by key (clip-only; missing clip = honest notice).
    speakKey: (key: string, fallback: string) => { if (soundOn) withSpeak((m) => m.speakByKey(key, fallback, 'ar')); },
    successFeedback: () => { if (soundOn) withSpeak((m) => m.successFeedback()); },
    gentleFeedback: () => { if (soundOn) withSpeak((m) => m.gentleFeedback()); },
  };
}
