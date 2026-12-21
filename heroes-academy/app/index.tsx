// Splash / welcome — Design v3: sky scene, v3 hero (happy), giant
// 48px title (CHECKS_V3 §6). Trial until Fariss re-rates.
import { View, Text, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { getProfile } from '../src/components/engineAdapter';
import { HeroMascotV2 } from '../src/components/recovery/HeroMascotV2';
import { colors, spacing, typeV3, v3 } from '../src/theme/colors';
import { PrimaryButton } from '../src/components/ui';
import { useTextScale, useSpeak } from '../src/components/hooks';
export default function Welcome() {
  const scale = useTextScale();
  const speak = useSpeak();
  return (
    <View style={s.wrap}>
      <View style={s.banner} accessibilityLabel="زخرفة الترحيب">
        <Text style={{ fontSize: 26, textAlign: 'center' }}>🌈 ⭐ 🎈 🦸 🎈 ⭐ 🌈</Text>
      </View>
      <HeroMascotV2 expression="happy" size={170} labelAr="البطل يرحب بك" />
      <Text style={{ fontSize: typeV3.giant * scale, fontWeight: '900', color: v3.ar2, textAlign: 'center' }}>أكاديمية الأبطال</Text>
      <Text style={{ fontSize: 17 * scale, color: colors.muted, textAlign: 'center', lineHeight: 26 * scale }}>كل يوم تتعلم حاجة جديدة، كل يوم بتصبح بطلاً!</Text>
      <View style={s.worldRow}>
        <Text style={{ fontSize: 30 }}>🔤</Text><Text style={{ fontSize: 30 }}>🔢</Text><Text style={{ fontSize: 30 }}>🌍</Text><Text style={{ fontSize: 30 }}>🎮</Text><Text style={{ fontSize: 30 }}>📖</Text>
      </View>
      <View style={s.btnCol}>
        <PrimaryButton label="🔊 اسمع الترحيب" color={colors.sky} onPress={() => speak.speakArabic('أهلاً بك في أكاديمية الأبطال. كل يوم تتعلم حاجة جديدة، كل يوم بتصبح بطلاً')} />
        <PrimaryButton label="🚀 ابدأ رحلتي" onPress={async () => { const p = await getProfile(); router.push(p ? '/home' : '/profile'); }} />
        <PrimaryButton label="👨‍👩‍👧 دخول ولي الأمر" color={colors.orange} onPress={() => router.push('/parent')} />
        <PrimaryButton label="⚙️ الإعدادات" color={colors.info} onPress={() => router.push('/settings' as never)} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: v3.sky3, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  banner: { backgroundColor: '#FDE68A', borderRadius: 24, borderWidth: 2, borderColor: colors.gold, paddingVertical: 10, paddingHorizontal: spacing.lg, width: '100%' },
  worldRow: { flexDirection: 'row', gap: spacing.md, justifyContent: 'center' },
  btnCol: { width: '100%', maxWidth: 420, gap: spacing.md },
});
