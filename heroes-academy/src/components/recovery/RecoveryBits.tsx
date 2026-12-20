// Small shared Recovery UI pieces: progress stars and the tap-to-read
// visual activity that carries teach steps while audio is pending.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../../theme/colors';
import { useTextScale } from '../hooks';

export function StarsRow({ stars }: { stars: number }) {
  const scale = useTextScale();
  const label =
    stars >= 3 ? 'أتقنت الدرس' : stars === 2 ? 'تقدم ممتاز' : stars === 1 ? 'بدأت الدرس' : 'لم تبدأ بعد';
  return (
    <View
      style={s.starsRow}
      accessibilityLabel={`نجوم التقدم: ${stars} من ٣ — ${label}`}
    >
      {[0, 1, 2].map((i) => (
        <Text key={i} style={{ fontSize: 26 * scale, opacity: i < stars ? 1 : 0.25 }}>
          ⭐
        </Text>
      ))}
      <Text style={{ fontSize: 14 * scale, fontWeight: '700', color: colors.muted }}>{label}</Text>
    </View>
  );
}

/**
 * Visual activity for teach steps: the child taps each token (letter
 * group / star / apple) to mark it read or counted. Big targets, no
 * failure state — this is what carries the step while audio is pending.
 */
export function TapVisual({ visual, resetKey }: { visual: string; resetKey: string }) {
  const scale = useTextScale();
  const tokens = visual.split(/\s+/).filter(Boolean);
  const [tapped, setTapped] = useState<boolean[]>(() => tokens.map(() => false));

  useEffect(() => {
    setTapped(tokens.map(() => false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const doneCount = tapped.filter(Boolean).length;
  const allDone = tokens.length > 0 && doneCount === tokens.length;

  return (
    <View style={s.visualWrap}>
      <View style={s.visualRow}>
        {tokens.map((tok, i) => (
          <Pressable
            key={`${resetKey}-${i}`}
            focusable
            accessibilityRole="button"
            accessibilityLabel={`المس ${tok}`}
            accessibilityState={{ selected: !!tapped[i] }}
            style={[s.token, tapped[i] && s.tokenDone]}
            onPress={() =>
              setTapped((prev) => prev.map((v, j) => (j === i ? true : v)))
            }
          >
            <Text style={{ fontSize: 34 * scale, fontWeight: '800', color: colors.text }}>
              {tok}
            </Text>
            {tapped[i] ? (
              <Text style={{ fontSize: 16 * scale, color: colors.success, fontWeight: '800' }}>✓</Text>
            ) : null}
          </Pressable>
        ))}
      </View>
      <Text
        style={{
          fontSize: 15 * scale,
          fontWeight: '700',
          color: allDone ? colors.success : colors.muted,
          textAlign: 'center',
        }}
      >
        {allDone
          ? 'أحسنت! لمست كل العناصر 🎉'
          : `المس كل عنصر واقرأه أو عدّه — ${doneCount} من ${tokens.length}`}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  visualWrap: { gap: spacing.sm, alignItems: 'center' },
  visualRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    justifyContent: 'center',
  },
  token: {
    minHeight: 72,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  tokenDone: { backgroundColor: colors.correctBg, borderColor: colors.success },
});
