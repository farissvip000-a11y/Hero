import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { I18nManager } from 'react-native';
import { migrateStorage } from '../src/components/engineAdapter';
import { loadSettingsCache, loadSessionSettingsCache } from '../src/components/hooks';
import { onAudioUnavailable, scheduleWarmCoreAudio } from '../src/audio/speak';
import { PreviewBanner, SessionBreakGuard } from '../src/components/ui';
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);
export default function Layout() {
  // M-E honest notice: brief banner when a tapped clip is unavailable
  // (missing/blocked) — recorded audio only, never device TTS.
  const [noAudio, setNoAudio] = useState(false);
  const noAudioTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    // Static speak import (2026-12-21 outage fix): the dynamic
    // import never resolved, so this banner never armed either.
    const unsub = onAudioUnavailable(() => {
      setNoAudio(true);
      if (noAudioTimer.current) clearTimeout(noAudioTimer.current);
      noAudioTimer.current = setTimeout(() => setNoAudio(false), 2600);
    });
    return () => { unsub(); if (noAudioTimer.current) clearTimeout(noAudioTimer.current); };
  }, []);
  // Cycle 3 bootstrap: content packs must be loaded before any screen
  // reads content (sync getters in src/content). The HTML splash covers
  // first paint; on failure show an honest retry instead of empty screens.
  const [contentReady, setContentReady] = useState(false);
  const [contentError, setContentError] = useState(false);
  const bootContent = () => {
    setContentError(false);
    void import('../src/content/loader')
      .then((m) => m.loadContentPacks())
      .then(() => setContentReady(true))
      .catch(() => setContentError(true));
  };
  useEffect(() => { bootContent(); }, []);
  useEffect(() => { void migrateStorage(); void loadSettingsCache(); void loadSessionSettingsCache(); }, []);
  // Deferred, connection-gated warming of the tiny core phrase set only
  // (web; no bulk audio warming — clips cache on first play / lesson open).
  useEffect(() => {
    // speak is statically imported since the 2026-12-21 outage fix;
    // this idle warm-up of the tiny core-phrase set stays harmless.
    const t = setTimeout(() => {
      try { scheduleWarmCoreAudio(); } catch (e) { console.error('[audio] warm core failed:', e); }
    }, 2500);
    return () => clearTimeout(t);
  }, []);
  if (!contentReady) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF7E6', padding: 24 }}>
        <Text style={{ fontSize: 26, fontWeight: '800', color: '#4C1D95', textAlign: 'center' }}>⭐ أكاديمية الأبطال</Text>
        {contentError ? (
          <>
            <Text style={{ fontSize: 17, color: '#6D28D9', textAlign: 'center', marginTop: 12 }}>تعذّر تحميل المحتوى. تأكد من الإنترنت ثم حاول مرة أخرى.</Text>
            <Text onPress={bootContent} accessibilityRole="button" style={{ fontSize: 18, fontWeight: '800', color: '#FFFFFF', backgroundColor: '#8B5CF6', paddingVertical: 12, paddingHorizontal: 28, borderRadius: 999, marginTop: 16, overflow: 'hidden' }}>حاول مرة أخرى</Text>
          </>
        ) : (
          <Text style={{ fontSize: 17, color: '#6D28D9', textAlign: 'center', marginTop: 12 }}>جاري التحميل… استعد يا بطل 🦸</Text>
        )}
      </View>
    );
  }
  return (
    // direction:'rtl' on the root: forceRTL alone does not flip RN Web
    // flex layout (button audit 2026-12-21, RC-1) — without this every
    // row packed left-to-right in an Arabic app.
    <View style={{ flex: 1, direction: 'rtl' }}>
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
