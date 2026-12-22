// Persistent chrome (meeting 004): one bottom bar OUTSIDE any ScrollView on
// every screen — الرئيسية / رجوع / تقدم — so the child always knows the way
// home. Breadcrumb answers «أين أنا؟» (subject ← lesson X of Y).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { colors, spacing } from '../theme/colors';
import { useTextScale } from './hooks';

export function BottomBar() {
  const scale = useTextScale();
  const pathname = usePathname();
  const onHome = pathname === '/home' || pathname === '/';
  const item = (label: string, icon: string, active: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      focusable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={[s.item, active && s.itemActive]}
      onPress={onPress}
    >
      <Text style={{ fontSize: 24 }}>{icon}</Text>
      <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: active ? '#FFFFFF' : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View style={s.bar} accessibilityLabel="شريط التنقل الثابت">
      {item('الرئيسية', '🏠', onHome, () => router.replace('/home' as never))}
      {item('رجوع', '⬅️', false, () => {
        if (router.canGoBack()) router.back();
        else router.replace('/home' as never);
      })}
      {item('تقدمي', '⭐', pathname === '/progress' || pathname === '/rewards', () =>
        router.push('/progress' as never))}
    </View>
  );
}

/** Lesson end: exactly two buttons — التالي / الرئيسية (meeting 004). */
export function LessonEnd({ nextRoute, nextLabel = 'الدرس التالي ▶️' }: { nextRoute: string | null; nextLabel?: string }) {
  const scale = useTextScale();
  return (
    <View style={s.endRow}>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel={nextLabel}
        style={[s.endBtn, s.endNext]}
        onPress={() => router.replace((nextRoute ?? '/home') as never)}
      >
        <Text style={{ fontSize: 20 * scale, fontWeight: '900', color: '#FFFFFF', textAlign: 'center' }}>{nextLabel}</Text>
      </Pressable>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel="الرئيسية"
        style={[s.endBtn, s.endHome]}
        onPress={() => router.replace('/home' as never)}
      >
        <Text style={{ fontSize: 20 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>🏠 الرئيسية</Text>
      </Pressable>
    </View>
  );
}

export function Breadcrumb({ text }: { text: string }) {
  const scale = useTextScale();
  return (
    <View style={s.crumb} accessibilityLabel={`أنت هنا: ${text}`}>
      <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.muted, textAlign: 'center' }}>
        📍 {text}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderTopWidth: 2,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
  },
  item: {
    flex: 1,
    minHeight: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    backgroundColor: colors.surfaceAlt,
  },
  itemActive: { backgroundColor: colors.violet },
  endRow: { flexDirection: 'row', gap: spacing.md },
  endBtn: { flex: 1, minHeight: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center', padding: spacing.md },
  endNext: { backgroundColor: colors.green },
  endHome: { backgroundColor: colors.card, borderWidth: 2, borderColor: colors.border },
  crumb: {
    backgroundColor: colors.surfaceAlt,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
});
