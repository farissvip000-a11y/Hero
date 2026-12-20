// «اقرأ للطفل» adult card (PRODUCT_SPEC_01 §2.1): while approved audio
// is pending, a parent may read the step text aloud. Parent-gated only —
// the child path shows just a small parent entry button; the text card
// itself lives behind the PIN gate and never appears in the child flow.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { isolate } from '../ui';
import ParentPinGate from '../ParentPinGate';
import type { LessonTeachStep } from './lessons';

export function ReadToChildEntry({ step }: { step: LessonTeachStep }) {
  const scale = useTextScale();
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel="بطاقة اقرأ للطفل لولي الأمر"
        style={s.entryBtn}
        onPress={() => setOpen(true)}
      >
        <Text style={{ fontSize: 14 * scale, fontWeight: '700', color: colors.muted }}>
          👨‍👩‍👧 لولي الأمر: اقرأ للطفل
        </Text>
      </Pressable>
    );
  }

  return (
    <ParentPinGate title="📖 اقرأ للطفل" requireFreshAuth>
      <View style={s.card}>
        <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
          اقرأ هذا النص لطفلك بصوتك، ثم دعه يحاول بنفسه
        </Text>
        <Text style={{ fontSize: 20 * scale, fontWeight: '700', color: colors.text, textAlign: 'center', lineHeight: 30 * scale }}>
          {isolate(step.titleAr)}
        </Text>
        <Text style={{ fontSize: 19 * scale, color: colors.text, textAlign: 'center', lineHeight: 29 * scale }}>
          {isolate(step.bodyAr)}
        </Text>
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel="إغلاق بطاقة اقرأ للطفل"
          style={s.closeBtn}
          onPress={() => setOpen(false)}
        >
          <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: '#fff' }}>إغلاق</Text>
        </Pressable>
      </View>
    </ParentPinGate>
  );
}

const s = StyleSheet.create({
  entryBtn: {
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
  },
  card: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.gold,
    padding: spacing.md,
    gap: spacing.sm,
  },
  closeBtn: {
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.violet,
    paddingHorizontal: spacing.lg,
  },
});
