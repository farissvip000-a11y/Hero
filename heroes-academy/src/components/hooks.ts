import { useEffect, useState } from 'react';
import { getSettings, saveSettings, getSessionSettings, saveSessionSettings, isParentPreview, DEFAULT_SESSION_SETTINGS, type Settings, type SessionSettings } from './engineAdapter';
import type { LessonAudioMode, LessonSpeakResult } from '../audio/speak';

// Cycle 2: the speak module (clip map + expo-audio/speech) loads lazily
// so it stays out of the initial JS bundle. First speak call pays one
// chunk fetch (runtime-cached by the SW afterwards); _layout preloads
// it at idle so taps stay instant in practice.
type SpeakModule = typeof import('../audio/speak');
let speakMod: SpeakModule | null = null;
let speakPromise: Promise<SpeakModule> | null = null;
export function loadSpeak(): Promise<SpeakModule> {
  if (!speakPromise) {
    speakPromise = import('../audio/speak').then((m) => { speakMod = m; return m; });
  }
  return speakPromise;
}
function withSpeak(fn: (m: SpeakModule) => void): void {
  if (speakMod) fn(speakMod);
  else void loadSpeak().then(fn).catch(() => undefined);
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
    speakEnglish: (t: string) => { if (soundOn) withSpeak((m) => m.speakEnglish(t)); },
    // Lesson content: recorded clips only, never device TTS (M10).
    speakLessonArabic: (t: string, mode: LessonAudioMode = 'legacy-trial') => { if (soundOn) withSpeak((m) => { void m.speakLessonText(t, 'ar', mode); }); },
    speakLessonEnglish: (t: string, mode: LessonAudioMode = 'legacy-trial') => { if (soundOn) withSpeak((m) => { void m.speakLessonText(t, 'en', mode); }); },
    speakLetter: (n: string, w: string) => { if (soundOn) withSpeak((m) => m.speakLetter(n, w)); },
    // Header instructions: clip-only, never device TTS (meeting 005).
    // Resolves 'no-clip' so the header shows «قيد التسجيل» honestly.
    speakInstruction: (t: string, lang: 'ar' | 'en' = 'ar'): Promise<LessonSpeakResult | 'sound-off'> =>
      soundOn
        ? loadSpeak().then((m) => m.speakInstruction(t, lang)).catch(() => 'no-clip' as const)
        : Promise.resolve('sound-off' as const),
    hasInstructionClip: (t: string, lang: 'ar' | 'en' = 'ar'): Promise<boolean> =>
      loadSpeak().then((m) => m.hasInstructionClip(t, lang)).catch(() => false),
    successFeedback: () => { if (soundOn) withSpeak((m) => m.successFeedback()); },
    gentleFeedback: () => { if (soundOn) withSpeak((m) => m.gentleFeedback()); },
  };
}
