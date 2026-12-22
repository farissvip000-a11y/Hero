import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { I18nManager } from 'react-native';
import { migrateStorage } from '../src/components/engineAdapter';
import { loadSettingsCache, loadSessionSettingsCache } from '../src/components/hooks';
import { PreviewBanner, SessionBreakGuard } from '../src/components/ui';
import { BottomBar } from '../src/components/Chrome';
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);
export default function Layout() {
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
      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false, freezeOnBlur: true }} />
      </View>
      {/* Persistent chrome outside any ScrollView (meeting 004) */}
      <BottomBar />
      <SessionBreakGuard />
    </View>
  );
}
