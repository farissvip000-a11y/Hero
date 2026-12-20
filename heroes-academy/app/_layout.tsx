import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { I18nManager } from 'react-native';
import { migrateStorage } from '../src/components/engineAdapter';
import { loadSettingsCache, loadSessionSettingsCache } from '../src/components/hooks';
import { scheduleWarmCoreAudio } from '../src/audio/speak';
import { PreviewBanner, SessionBreakGuard } from '../src/components/ui';
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);
export default function Layout() {
  useEffect(() => { void migrateStorage(); void loadSettingsCache(); void loadSessionSettingsCache(); }, []);
  // Deferred, connection-gated warming of the tiny core phrase set only
  // (web; no bulk audio warming — clips cache on first play / lesson open).
  useEffect(() => { scheduleWarmCoreAudio(); }, []);
  return (
    <View style={{ flex: 1 }}>
      <PreviewBanner />
      <Stack screenOptions={{ headerShown: false }} />
      <SessionBreakGuard />
    </View>
  );
}
