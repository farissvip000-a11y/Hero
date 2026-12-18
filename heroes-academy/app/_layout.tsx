import { Stack } from 'expo-router';
import { I18nManager } from 'react-native';
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);
export default function Layout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
