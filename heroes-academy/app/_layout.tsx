import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { I18nManager } from 'react-native';
import { migrateStorage } from '../src/components/engineAdapter';
import { loadSettingsCache, loadSessionSettingsCache } from '../src/components/hooks';
import { PreviewBanner, SessionBreakGuard } from '../src/components/ui';
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);
export default function Layout() {
  // M-E honest notice: brief banner when a tapped clip is unavailable
  // (missing/blocked) — recorded audio only, never device TTS.
  const [noAudio, setNoAudio] = useState(false);
  const noAudioTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let unsub: (() => void) | undefined;
    void import('../src/audio/speak').then((m) => {
      unsub = m.onAudioUnavailable(() => {
        setNoAudio(true);
        if (noAudioTimer.current) clearTimeout(noAudioTimer.current);
        noAudioTimer.current = setTimeout(() => setNoAudio(false), 2600);
      });
    }).catch(() => undefined);
    return () => { if (unsub) unsub(); if (noAudioTimer.current) clearTimeout(noAudioTimer.current); };
  }, []);
  useEffect(() => { void migrateStorage(); void loadSettingsCache(); void loadSessionSettingsCache(); }, []);
  // Deferred, connection-gated warming of the tiny core phrase set only
  // (web; no bulk audio warming — clips cache on first play / lesson open).
  useEffect(() => {
    // Cycle 2: speak module is a lazy chunk — preload it (and its tiny
    // core-phrase warming) after first paint so taps stay instant
    // without paying its bytes in the initial bundle.
    const t = setTimeout(() => {
      void import('../src/audio/speak').then((m) => m.scheduleWarmCoreAudio()).catch(() => undefined);
    }, 2500);
    return () => clearTimeout(t);
  }, []);
  return (
    <View style={{ flex: 1 }}>
      <PreviewBanner />
      {noAudio ? (
        <View accessibilityLiveRegion="polite" style={{ backgroundColor: '#FEF3C7', paddingVertical: 8, paddingHorizontal: 16 }}>
          <Text style={{ textAlign: 'center', fontSize: 15, fontWeight: '700', color: '#92400E' }}>🔇 الصوت غير متاح لهذا المحتوى بعد — تابع بصريًا يا بطل</Text>
        </View>
      ) : null}
      <Stack screenOptions={{ headerShown: false }} />
      <SessionBreakGuard />
    </View>
  );
}
