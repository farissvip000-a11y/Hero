// Welcome (meeting 004): returning child goes straight to the ONE home;
// first run gets one giant primary action. Settings live behind ولي الأمر (PIN).
import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { getProfile } from '../src/components/engineAdapter';
import Hero from '../src/components/Hero';
import { colors, radii, spacing } from '../src/theme/colors';
import { useTextScale, useSpeak } from '../src/components/hooks';
import { versionLineAr } from '../src/version';

export default function Welcome() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    void getProfile().then((p) => {
      if (p) router.replace('/home' as never);
      else setChecked(true);
    }).catch(() => setChecked(true));
  }, []);
  return (
    <View style={s.wrap}>
      <Hero mood="welcome" size={130} />
      <Text accessibilityRole="header" style={{ fontSize: 38 * scale, fontWeight: '900', color: colors.violet, textAlign: 'center' }}>
        أكاديمية الأبطال
      </Text>
      <Text style={{ fontSize: 18 * scale, color: colors.muted, textAlign: 'center', lineHeight: 28 * scale }}>
        كل يوم تتعلم حاجة جديدة، كل يوم بتصبح بطلاً!
      </Text>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel="ابدأ رحلتي"
        style={s.primary}
        onPress={() => router.push((checked ? '/profile' : '/home') as never)}
      >
        <Text style={{ fontSize: 30 * scale, fontWeight: '900', color: '#FFFFFF' }}>ابدأ رحلتي 🚀</Text>
      </Pressable>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel="اسمع الترحيب"
        style={s.secondary}
        onPress={() => speak.speakArabic('أهلاً بك في أكاديمية الأبطال. كل يوم تتعلم حاجة جديدة، كل يوم بتصبح بطلاً')}
      >
        <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>🔊 اسمع الترحيب</Text>
      </Pressable>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel="دخول ولي الأمر"
        accessibilityHint="يفتح لوحة ولي الأمر بعد الرقم السري"
        style={s.adult}
        onPress={() => router.push('/parent' as never)}
      >
        <Text style={{ fontSize: 17 * scale, fontWeight: '900', color: colors.violet }}>👨‍👩‍👧 ولي الأمر</Text>
      </Pressable>
      <Text style={{ fontSize: 12 * scale, color: colors.muted }}>{versionLineAr()}</Text>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  primary: { backgroundColor: colors.green, borderRadius: radii.card, minHeight: 88, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#14532D' },
  secondary: { backgroundColor: colors.card, borderRadius: radii.card, minHeight: 56, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.border },
  adult: { minHeight: 56, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderRadius: radii.card, borderWidth: 3, borderColor: colors.violet, paddingHorizontal: spacing.md },
});
