// Round-4 parent tools entry cards. Mounted by the parent dashboard
// (app/parent.tsx) — this component takes no required props.

import { View, Text, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { colors, radii, spacing, MIN_TOUCH } from '../theme/colors';
import { useTextScale } from './hooks';
import { getReviewSummary } from '../audio/reviewStatus';
import manifestData from '../content/studio/sample-manifest.json';
import listeningPack from '../content/listening-pack.json';
import { PrimaryButton } from './ui';

export default function ParentTools() {
  const scale = useTextScale();
  const review = getReviewSummary();
  const studioTotal = (manifestData as { total?: number }).total ?? 153;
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
          استمع للمقاطع ({review.total} مقطعًا، المعتمد منها {review.byStatus.approved}) واعتمد كل مقطع أو علّمه للإصلاح، ثم صدّر قائمة الإصلاح.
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
          سجّل مقاطع النطق الـ{studioTotal} بصوتك، اضبط توقيت كلمات الأناشيد، واعتمادك بالسماع يفتح الصوت في الدرس فورًا على هذا الجهاز.
        </Text>
      </Pressable>
      <View style={[s.card, { borderColor: colors.sky }]}>
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>🎧 حزمة السماع (لفارس)</Text>
        <Text style={[s.cardBody, { fontSize: 14 * scale }]}>
          كل ما ينتظر سماعك في مكان واحد: ورقة الاستوديو ({listeningPack.studioSheet.total} مقطعًا)، أسماء الحروف ({listeningPack.letterNames.count})، الآيات ذات الأولوية، وعيّنات النشيد. الاعتماد البشري الحالي: {listeningPack.humanApproval.approved} من {listeningPack.humanApproval.total} — لا يُعدّ أي صوت معتمدًا قبل سماعك.
        </Text>
        {/* Ear-priority ayahs (pending): child gate blocks them everywhere;
            this PIN-gated parent screen is the only listening path
            (quranParentReview allowlist) so Fariss's ear gate can work. */}
        {listeningPack.priorityAyahs.map((a) => (
          <PrimaryButton key={a.key} label={`▶️ ${a.refAr} — ${a.reciterAr} (بانتظار سماعك)`} color={colors.sky} onPress={async () => { const { playParentReviewAyah } = await import('../audio/quranParentReview'); await playParentReviewAyah(a.key); }} />
        ))}
        {listeningPack.nasheedSamples.map((n) => (
          <PrimaryButton key={n.key} label={`▶️ ${n.labelAr}`} color={colors.violet} onPress={async () => { const speak = await import('../audio/speak'); await speak.playClip(n.key); }} />
        ))}
        <Text style={[s.cardBody, { fontSize: 13 * scale }]}>
          توقيت الأبيات: {listeningPack.verseTiming.totalVerses} بيتًا في المنهج؛ الموقّت آليًا الآن {listeningPack.verseTiming.timedWords} كلمة في {listeningPack.verseTiming.timedClips} مقطعًا. {listeningPack.verseTiming.noteAr}
        </Text>
      </View>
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
