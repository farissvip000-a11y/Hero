// Connection state for Recovery screens. Web: navigator.onLine + online/
// offline events. Native has no NetInfo dependency in this build, so it
// reports 'unknown' and the UI leans on the offline-first design instead
// of guessing.
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { colors, radii, spacing, MIN_TOUCH } from '../../theme/colors';
import { useTextScale } from '../hooks';

export type ConnectionState = 'online' | 'offline' | 'unknown';

export function useConnectionState(): ConnectionState {
  const [state, setState] = useState<ConnectionState>(() => {
    if (Platform.OS !== 'web') return 'unknown';
    const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
    return nav?.onLine === false ? 'offline' : 'online';
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const win = globalThis as {
      addEventListener?: (t: string, fn: () => void) => void;
      removeEventListener?: (t: string, fn: () => void) => void;
      navigator?: { onLine?: boolean };
    };
    if (!win.addEventListener || !win.removeEventListener) return;
    const sync = () => setState(win.navigator?.onLine === false ? 'offline' : 'online');
    win.addEventListener('online', sync);
    win.addEventListener('offline', sync);
    sync();
    return () => {
      win.removeEventListener?.('online', sync);
      win.removeEventListener?.('offline', sync);
    };
  }, []);

  return state;
}

const COPY: Record<ConnectionState, { icon: string; titleAr: string; bodyAr: string; bg: string }> = {
  online: {
    icon: '🟢',
    titleAr: 'متصل بالإنترنت',
    bodyAr: 'كل الدروس جاهزة، وستعمل أيضًا دون إنترنت بعد فتحها مرة واحدة.',
    bg: '#DCFCE7',
  },
  offline: {
    icon: '📴',
    titleAr: 'لا يوجد إنترنت الآن',
    bodyAr: 'لا مشكلة يا بطل — الدروس التي فتحتها من قبل تعمل دون إنترنت.',
    bg: '#FEF3C7',
  },
  unknown: {
    icon: '📶',
    titleAr: 'حالة الاتصال غير معروفة',
    bodyAr: 'الدروس تعمل دون إنترنت بعد فتحها مرة واحدة على هذا الجهاز.',
    bg: '#E0F2FE',
  },
};

export function ConnectionBanner({ detailed = false }: { detailed?: boolean }) {
  const scale = useTextScale();
  const state = useConnectionState();
  const copy = COPY[state];
  return (
    <View
      style={[s.banner, { backgroundColor: copy.bg }]}
      accessibilityLabel={`حالة الاتصال: ${copy.titleAr}`}
    >
      <Text style={{ fontSize: 26 * scale }}>{copy.icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>
          {copy.titleAr}
        </Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted, lineHeight: 20 * scale }}>
          {copy.bodyAr}
        </Text>
      </View>
      {!detailed && (
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel="عرض حالة الاتصال والدروس المتاحة دون إنترنت"
          style={s.moreBtn}
          onPress={() => router.push('/recovery/connection')}
        >
          <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.sky }}>
            التفاصيل
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
    minHeight: MIN_TOUCH,
  },
  moreBtn: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.button,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
