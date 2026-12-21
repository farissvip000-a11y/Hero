import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { ScreenHeader, Card } from '../src/components/ui';
import { useSettings, updateSettings, useSessionSettings, updateSessionSettings } from '../src/components/hooks';

const TEXT_SIZES = [
  { label: 'عادي', value: 1 },
  { label: 'كبير', value: 1.2 },
  { label: 'كبير جدًا', value: 1.4 },
] as const;
const BREAK_OPTIONS = [
  { label: 'كل 8 دقائق', value: 8 },
  { label: 'كل 12 دقيقة', value: 12 },
  { label: 'كل 20 دقيقة', value: 20 },
  { label: 'بدون تنبيه', value: 0 },
] as const;

export default function Settings() {
  const settings = useSettings();
  const session = useSessionSettings();
  const scale = settings.textScale;
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="⚙️ الإعدادات" instructionAr="اختر ما يناسبك من الخط والصوت والراحة" />
      <Card>
        <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>حجم الخط</Text>
        <View style={s.row}>
          {TEXT_SIZES.map((t) => (
            <Pressable key={t.value} accessibilityLabel={`حجم خط ${t.label}`} accessibilityRole="button" accessibilityState={{ selected: settings.textScale === t.value }}
              style={[s.chip, settings.textScale === t.value && s.chipOn]} onPress={() => void updateSettings({ textScale: t.value })}>
              <Text style={{ fontSize: 16 * t.value, fontWeight: '800', color: colors.text }}>{t.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={{ fontSize: 16 * scale, color: colors.muted }}>هذا مثال على حجم الخط الذي اخترته</Text>
      </Card>
      <Card>
        <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>الحركة والصوت</Text>
        <Pressable accessibilityLabel="تقليل الحركة" accessibilityRole="switch" accessibilityState={{ checked: settings.reduceMotion }}
          style={s.toggle} onPress={() => void updateSettings({ reduceMotion: !settings.reduceMotion })}>
          <Text style={[s.toggleLabel, { fontSize: 17 * scale, color: colors.text }]}>تقليل الحركة (بدون احتفالات متحركة)</Text>
          <Text style={[s.toggleValue, { fontSize: 17 * scale, fontWeight: '800', color: colors.violet }]}>{settings.reduceMotion ? '✓ مفعّل' : 'غير مفعّل'}</Text>
        </Pressable>
        <Pressable accessibilityLabel="الصوت" accessibilityRole="switch" accessibilityState={{ checked: settings.soundOn }}
          style={s.toggle} onPress={() => void updateSettings({ soundOn: !settings.soundOn })}>
          <Text style={[s.toggleLabel, { fontSize: 17 * scale, color: colors.text }]}>الصوت والتعليمات الصوتية</Text>
          <Text style={[s.toggleValue, { fontSize: 17 * scale, fontWeight: '800', color: colors.violet }]}>{settings.soundOn ? '✓ يعمل' : 'صامت'}</Text>
        </Pressable>
      </Card>
      <Card>
        <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>استراحات الجلسة</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>نقترح استراحة قصيرة بعد فترة تعلّم متواصلة.</Text>
        <View style={s.row}>
          {BREAK_OPTIONS.map((b) => (
            <Pressable key={b.value} accessibilityLabel={`تنبيه الاستراحة ${b.label}`} accessibilityRole="button" accessibilityState={{ selected: session.breakAfterMinutes === b.value }}
              style={[s.chip, session.breakAfterMinutes === b.value && s.chipOn]} onPress={() => void updateSessionSettings({ breakAfterMinutes: b.value })}>
              <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.text }}>{b.label}</Text>
            </Pressable>
          ))}
        </View>
      </Card>
      <Card>
        <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>وضع البداية والقراءة</Text>
        <Pressable accessibilityLabel="وضع البداية المبسّط" accessibilityRole="switch" accessibilityState={{ checked: session.beginnerMode === true }}
          style={s.toggle} onPress={() => void updateSessionSettings({ beginnerMode: session.beginnerMode === true ? null : true })}>
          <Text style={[s.toggleLabel, { fontSize: 17 * scale, color: colors.text }]}>وضع البداية المبسّط (خطوة واحدة واضحة)</Text>
          <Text style={[s.toggleValue, { fontSize: 17 * scale, fontWeight: '800', color: colors.violet }]}>{session.beginnerMode === true ? '✓ مفعّل دائمًا' : session.beginnerMode === false ? 'موقوف' : 'تلقائي'}</Text>
        </Pressable>
        <Pressable accessibilityLabel="إيقاف وضع البداية دائمًا" accessibilityRole="switch" accessibilityState={{ checked: session.beginnerMode === false }}
          style={s.toggle} onPress={() => void updateSessionSettings({ beginnerMode: session.beginnerMode === false ? null : false })}>
          <Text style={[s.toggleLabel, { fontSize: 17 * scale, color: colors.text }]}>إظهار كل العوالم دائمًا</Text>
          <Text style={[s.toggleValue, { fontSize: 17 * scale, fontWeight: '800', color: colors.violet }]}>{session.beginnerMode === false ? '✓ مفعّل' : 'غير مفعّل'}</Text>
        </Pressable>
        <Pressable accessibilityLabel="التشكيل افتراضيًا في قياس الطلاقة" accessibilityRole="switch" accessibilityState={{ checked: session.diacriticsDefault }}
          style={s.toggle} onPress={() => void updateSessionSettings({ diacriticsDefault: !session.diacriticsDefault })}>
          <Text style={[s.toggleLabel, { fontSize: 17 * scale, color: colors.text }]}>إظهار التشكيل افتراضيًا في القراءة</Text>
          <Text style={[s.toggleValue, { fontSize: 17 * scale, fontWeight: '800', color: colors.violet }]}>{session.diacriticsDefault ? '✓ يعمل' : 'متوقف'}</Text>
        </Pressable>
      </Card>
      <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>تُحفظ الإعدادات على هذا الجهاز فقط وتعمل دون إنترنت.</Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: 56, flex: 1, backgroundColor: colors.card, borderRadius: radii.chip, paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: colors.border },
  chipOn: { backgroundColor: colors.gold, borderColor: colors.gentleWrong },
  toggle: { minHeight: MIN_TOUCH, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, gap: 12 },
  toggleLabel: { flex: 1 },
  toggleValue: { minWidth: 96, textAlign: 'center', backgroundColor: colors.surfaceAlt, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10, overflow: 'hidden' },
});
