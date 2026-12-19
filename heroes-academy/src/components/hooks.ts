import { useEffect, useState } from 'react';
import { getSettings, saveSettings, getSessionSettings, saveSessionSettings, isParentPreview, DEFAULT_SESSION_SETTINGS, type Settings, type SessionSettings } from './engineAdapter';
import { speakArabic as rawAr, speakEnglish as rawEn, speakLetter as rawLetter, successFeedback as rawSuccess, gentleFeedback as rawGentle } from '../audio/speak';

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
    speakArabic: (t: string) => { if (soundOn) rawAr(t); },
    speakEnglish: (t: string) => { if (soundOn) rawEn(t); },
    speakLetter: (n: string, w: string) => { if (soundOn) rawLetter(n, w); },
    successFeedback: () => { if (soundOn) rawSuccess(); },
    gentleFeedback: () => { if (soundOn) rawGentle(); },
  };
}
