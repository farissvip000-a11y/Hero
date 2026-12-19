// PIN gate shared by the round-4 parent tools (audio review, field test).
// Reuses the same guarded PIN check as the parent dashboard; when no PIN
// exists yet the parent is directed to set one in the parent screen first.

import { useEffect, useState, type ReactNode } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { colors, radii, spacing, MIN_TOUCH } from '../theme/colors';
import { ScreenHeader, PrimaryButton, Card } from './ui';
import { useTextScale } from './hooks';
import { hasParentPin, checkParentPinGuarded } from './engineAdapter';

export default function ParentPinGate({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const scale = useTextScale();
  const [pinExists, setPinExists] = useState<boolean | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => setPinExists(await hasParentPin()))();
  }, []);

  async function submitPin() {
    if (pin.length < 4) {
      setMsg('أدخل الرقم السري (4 أرقام على الأقل)');
      return;
    }
    const res = await checkParentPinGuarded(pin);
    if (res.ok) {
      setUnlocked(true);
      setMsg('');
    } else if (res.locked) {
      setMsg(`محاولات كثيرة خاطئة — حاول بعد ${res.retryAfterSec} ثانية`);
    } else {
      setMsg('الرقم السري غير صحيح');
    }
    setPin('');
  }

  if (unlocked) return <>{children}</>;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <ScreenHeader title={title} />
      <Card>
        <Text style={[s.body, { fontSize: 16 * scale }]}>
          🔒 هذه الأداة لولي الأمر فقط، ومحمية بالرقم السري.
        </Text>
        {pinExists === false ? (
          <>
            <Text style={[s.body, { fontSize: 15 * scale }]}>
              لم تُنشئ رقمًا سريًا بعد. أنشئه أولًا من شاشة ولي الأمر، ثم عد إلى هنا.
            </Text>
            <PrimaryButton
              label="الذهاب إلى شاشة ولي الأمر"
              onPress={() => router.push('/parent')}
              accessibilityLabel="الذهاب إلى شاشة ولي الأمر لإنشاء الرقم السري"
            />
          </>
        ) : (
          <>
            <TextInput
              accessibilityLabel="الرقم السري"
              style={[s.input, { fontSize: 22 * scale }]}
              keyboardType="numeric"
              secureTextEntry
              value={pin}
              onChangeText={setPin}
              placeholder="••••"
              placeholderTextColor={colors.muted}
            />
            {msg ? (
              <Text accessibilityRole="alert" style={[s.msg, { fontSize: 15 * scale }]}>
                {msg}
              </Text>
            ) : null}
            <PrimaryButton label="دخول" onPress={submitPin} accessibilityLabel="دخول بالرقم السري" />
          </>
        )}
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md },
  body: { color: colors.text, textAlign: 'right', writingDirection: 'rtl', lineHeight: 26 },
  input: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.button,
    paddingHorizontal: spacing.md,
    textAlign: 'center',
    color: colors.text,
    backgroundColor: colors.card,
  },
  msg: { color: colors.danger, textAlign: 'center' },
});
