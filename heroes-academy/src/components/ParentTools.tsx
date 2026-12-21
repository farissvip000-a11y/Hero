// Round-4 parent tools entry cards. Mounted by the parent dashboard
// (app/parent.tsx) — this component takes no required props.

import { View, Text, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { colors, radii, spacing, MIN_TOUCH } from '../theme/colors';
import { useTextScale } from './hooks';

export default function ParentTools() {
  const scale = useTextScale();
  return (
    <View style={s.wrap}>
      <Text accessibilityRole="header" style={[s.title, { fontSize: 18 * scale }]}>
        🧰 أدوات الاعتماد والمراجعة
      </Text>
      <Pressable
        accessibilityLabel="مراجعة الصوت: الاستماع للمقاطع الأساسية واعتمادها"
        accessibilityHint="يفتح شاشة مراجعة الصوت البشرية"
        accessibilityRole="button"
        style={[s.card, { borderColor: colors.violet }]}
        onPress={() => router.push('/parent-audio-review')}
      >
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>🎧 مراجعة الصوت</Text>
        <Text style={[s.cardBody, { fontSize: 14 * scale }]}>
          استمع للمقاطع الأساسية الـ751 واعتمد كل مقطع أو علّمه للإصلاح، ثم صدّر قائمة الإصلاح.
        </Text>
      </Pressable>
      <Pressable
        accessibilityLabel="استوديو الصوت: تسجيل المقاطع بصوت ولي الأمر واعتمادها"
        accessibilityHint="يفتح استوديو تسجيل الصوت المحمي بالرقم السري"
        accessibilityRole="button"
        style={[s.card, { borderColor: colors.orange }]}
        onPress={() => router.push('/parent-studio')}
      >
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>🎙️ استوديو الصوت</Text>
        <Text style={[s.cardBody, { fontSize: 14 * scale }]}>
          سجّل مقاطع النطق الـ153 بصوتك، اضبط توقيت كلمات الأناشيد، واعتمد كل مقطع بسماعك قبل أن يعمل في درس الطفل.
        </Text>
      </Pressable>
      <Pressable
        accessibilityLabel="وضع التجربة الميدانية: ملاحظة طفل حقيقي أثناء التعلم"
        accessibilityHint="يفتح شاشة التجربة الميدانية الموجهة"
        accessibilityRole="button"
        style={[s.card, { borderColor: colors.green }]}
        onPress={() => router.push('/parent-field-test')}
      >
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>🔎 وضع التجربة الميدانية</Text>
        <Text style={[s.cardBody, { fontSize: 14 * scale }]}>
          جلسة ملاحظة موجهة مع طفل حقيقي: فهم التعليمات، أول نجاح، المساعدة، والتعب — مع تقرير جاهز للمشاركة.
        </Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: spacing.sm },
  title: { fontWeight: '800', color: colors.text, textAlign: 'right', writingDirection: 'rtl' },
  card: {
    minHeight: MIN_TOUCH,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardTitle: { fontWeight: '800', color: colors.text, textAlign: 'right', writingDirection: 'rtl' },
  cardBody: { color: colors.muted, textAlign: 'right', writingDirection: 'rtl', lineHeight: 22 },
});
