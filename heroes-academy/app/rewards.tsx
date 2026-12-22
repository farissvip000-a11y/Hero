import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { ScreenHeader, Card } from '../src/components/ui';
import { useTextScale } from '../src/components/hooks';
import { getRewards, spendCoins, getAllMastery, getMasteryState, levelForXp, ACHIEVEMENTS_V2, getRewardSplitTotals, getAttemptLog, weeklySelfImprovement, gameContributionLog, grantAchievement, getGrantedAchievements, getFluencyRecords, getTransferRecords, type LearnerStats, type RewardsState, type SkillEvidence, type RewardSplitTotals } from '../src/components/engineAdapter';
import { GAME_SKILL_TITLES } from '../src/components/contentAdapter';
import Hero from '../src/components/Hero';
import StickerArt from '../src/components/art/StickerArt';
import Celebration from '../src/components/Celebration';
import { SHOP_ITEMS } from '../src/engine/rewards';
import { content } from '../src/content';

/**
 * اشتقاق إحصاءات المتعلم من أدلة الإتقان الحقيقية:
 * - lettersMastered: عدد حروف ar-** بحالة إتقان مؤقت/ثابت.
 * - unseenWordsRead: الإجابات المستقلة الصحيحة في ar-blending + ar-words-medium (فك رموز كلمات جديدة).
 * - storiesUnderstood: مجموع الإجابات المستقلة الصحيحة في مهارات القصص مقسومًا على 3 أسئلة لكل قصة.
 * - tablesMastered: عدد تقديري لجداول الضرب المتقنة: 0 قبل إتقان الضرب، ثم 1 + إجابة مستقلة صحيحة لكل 3 (حتى 9).
 * - reviewsCompleted: مجموع مراحل الاحتفاظ الناجحة عبر المهارات.
 * - weakImproved: مهارات دقتها في النصف الثاني من التاريخ أعلى من النصف الأول بـ20% فأكثر.
 */
function deriveStats(xp: number, all: Record<string, SkillEvidence>): LearnerStats {
  const states = Object.entries(all).map(([id, ev]) => ({ id, ev, state: getMasteryState(ev) }));
  const masteredCount = states.filter((x) => x.state === 'temp-mastered' || x.state === 'stable-mastered').length;
  const stableCount = states.filter((x) => x.state === 'stable-mastered').length;
  const lettersMastered = content.arabicLetters.filter((l) => ['temp-mastered', 'stable-mastered'].includes(getMasteryState(all[l.id]))).length;
  const unseenWordsRead = (all['ar-blending']?.independentCorrect ?? 0) + (all['ar-words-medium']?.independentCorrect ?? 0);
  const storiesUnderstood = Math.floor((['ar-stories-l1', 'ar-stories-l2', 'ar-stories-l3'].reduce((n, id) => n + (all[id]?.independentCorrect ?? 0), 0)) / 3);
  const reviewsCompleted = states.reduce((n, x) => n + (x.ev.retention.lastPassedAt ? x.ev.retention.stage : 0), 0);
  let weakImproved = 0;
  states.forEach(({ ev }) => {
    if (ev.history.length >= 4) {
      const half = Math.floor(ev.history.length / 2);
      const acc = (arr: typeof ev.history) => { const a = arr.reduce((s, h) => s + h.attempts, 0); const c = arr.reduce((s, h) => s + h.correct, 0); return a ? c / a : 0; };
      if (acc(ev.history.slice(half)) - acc(ev.history.slice(0, half)) >= 0.2) weakImproved += 1;
    }
  });
  const mulMastered = ['temp-mastered', 'stable-mastered'].includes(getMasteryState(all['math-multiplication']));
  return {
    xp, masteredCount, stableCount, lettersMastered, unseenWordsRead, storiesUnderstood,
    additionMastered: ['temp-mastered', 'stable-mastered'].includes(getMasteryState(all['math-add-carry'])) || ['temp-mastered', 'stable-mastered'].includes(getMasteryState(all['math-add-concrete'])),
    tablesMastered: mulMastered ? Math.min(9, 1 + Math.floor((all['math-multiplication']?.independentCorrect ?? 0) / 3)) : 0,
    reviewsCompleted, weakImproved,
  };
}
const ACHIEVEMENT_DESC_AR: Record<string, string> = {
  'letters-set': 'أتقن 7 حروف عربية', 'all-letters': 'أتقن الحروف الـ28', 'unseen-words': 'اقرأ 10 كلمات جديدة باستقلالية',
  'story-understood': 'افهم قصة كاملة', 'five-stories': 'افهم 5 قصص', 'addition-mastered': 'أتقن الجمع',
  'times-table': 'أتقن جدول ضرب', 'three-tables': 'أتقن 3 جداول ضرب', 'spaced-reviews': 'أكمل 5 مراجعات متباعدة',
  'weak-improved': 'حسّن مهارة كانت تحتاج تقوية', 'stable-mastery': 'حقق إتقانًا ثابتًا في مهارة', 'stable-five': 'إتقان ثابت في 5 مهارات',
};


export interface Sticker { id: string; emoji: string; titleAr: string; hintAr: string }
export const STICKERS: Sticker[] = [
  { id: 'first-letter', emoji: '🔤', titleAr: 'أول حرف', hintAr: 'أتقن أول حرف عربي' },
  { id: 'first-story', emoji: '📖', titleAr: 'أول قصة', hintAr: 'افهم أول قصة كاملة' },
  { id: 'first-game', emoji: '🎮', titleAr: 'أول لعبة', hintAr: 'العب لعبة وقيّم تحسّنك' },
  { id: 'math-star', emoji: '🔢', titleAr: 'نجم الأرقام', hintAr: 'أتقن مهارة رياضيات' },
  { id: 'english-explorer', emoji: '🌍', titleAr: 'مستكشف الإنجليزية', hintAr: 'أتقن مهارة إنجليزية' },
  { id: 'reader-owl', emoji: '🦉', titleAr: 'بومة القراءة', hintAr: 'افهم 5 قصص' },
  { id: 'fluency-star', emoji: '📈', titleAr: 'نجم الطلاقة', hintAr: 'أكمل قياس طلاقة بدقة عالية' },
  { id: 'deep-thinker', emoji: '🧠', titleAr: 'المفكر العميق', hintAr: 'أجب في تحدي الفهم' },
  { id: 'comeback-hero', emoji: '💪', titleAr: 'بطل العودة', hintAr: 'حسّن مهارة كانت ضعيفة' },
  { id: 'return-7', emoji: '📅', titleAr: 'بطل الأسبوع', hintAr: 'تعلّم في 7 أيام مختلفة' },
  { id: 'streak-3', emoji: '🔥', titleAr: 'سلسلة النار', hintAr: '3 إجابات صحيحة متتالية في مراجعة' },
  { id: 'golden-hero', emoji: '🏆', titleAr: 'البطل الذهبي', hintAr: 'إتقان ثابت في 5 مهارات' },
];

export default function Rewards() {
  const scale = useTextScale();
  const [r, setR] = useState<RewardsState>({ xp: 0, coins: 0, stars: 0 });
  const [stats, setStats] = useState<LearnerStats | null>(null);
  const [owned, setOwned] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [split, setSplit] = useState<RewardSplitTotals>({ participationXp: 0, masteryXp: 0 });
  const [weekly, setWeekly] = useState<ReturnType<typeof weeklySelfImprovement> | null>(null);
  const [contributions, setContributions] = useState<Awaited<ReturnType<typeof gameContributionLog>>>([]);
  const [earnedStickers, setEarnedStickers] = useState<string[]>([]);
  const [newStickers, setNewStickers] = useState<string[]>([]);
  useEffect(() => {
    (async () => {
      const rewards = await getRewards(); setR(rewards);
      setStats(deriveStats(rewards.xp, await getAllMastery()));
      setOwned(JSON.parse((await AsyncStorage.getItem('owned')) ?? '[]') as string[]);
      setSplit(await getRewardSplitTotals());
      setWeekly(weeklySelfImprovement(await getAttemptLog()));
      setContributions(await gameContributionLog());
      const all = await getAllMastery();
      const st = deriveStats(rewards.xp, all);
      const log = await getAttemptLog();
      const days = new Set(log.filter((e) => e.attempts > 0).map((e) => e.day));
      const fluency = await getFluencyRecords();
      const transfers = await getTransferRecords();
      const mathMastered = Object.entries(all).some(([id, ev]) => id.startsWith('math-') && ['temp-mastered', 'stable-mastered'].includes(getMasteryState(ev)));
      const enMastered = Object.entries(all).some(([id, ev]) => id.startsWith('en-') && ['temp-mastered', 'stable-mastered'].includes(getMasteryState(ev)));
      const earned: string[] = [];
      if (st.lettersMastered >= 1) earned.push('first-letter');
      if (st.storiesUnderstood >= 1) earned.push('first-story');
      if (transfers.length >= 1) earned.push('first-game');
      if (mathMastered) earned.push('math-star');
      if (enMastered) earned.push('english-explorer');
      if (st.storiesUnderstood >= 5) earned.push('reader-owl');
      if (fluency.some((f) => f.result.valid && f.result.accuracy >= 0.9)) earned.push('fluency-star');
      if ((all['math-word-problems']?.independentCorrect ?? 0) >= 1) earned.push('deep-thinker');
      if (st.weakImproved >= 1) earned.push('comeback-hero');
      if (days.size >= 7) earned.push('return-7');
      if (Object.values(all).some((ev) => ev.history.some((h) => h.correct >= 3))) earned.push('streak-3');
      if (st.stableCount >= 5) earned.push('golden-hero');
      const fresh: string[] = [];
      for (const id of earned) { if (await grantAchievement(`sticker:${id}`)) fresh.push(id); }
      setEarnedStickers(earned);
      setNewStickers(fresh);
    })();
  }, []);
  async function buy(id: string, price: number) {
    if (owned.includes(id)) return;
    if (await spendCoins(price)) {
      const next = [...owned, id]; setOwned(next);
      await AsyncStorage.setItem('owned', JSON.stringify(next));
      setR(await getRewards()); setMsg('🎉 مبروك! فتحت مكافأة جديدة');
    } else setMsg('اجمع عملات أكثر من الدروس والألعاب 💪');
  }
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🏆 مكافآتي" instructionAr="نقاطك من تعلّمك الحقيقي وحده" />
      <Card>
        <Text style={{ fontSize: 18 * scale, color: colors.text }}>المستوى: {levelForXp(r.xp)}</Text>
        <Text style={{ fontSize: 17 * scale, color: colors.text }}>⭐ النجوم: {r.stars}   🪙 العملات: {r.coins}   ✨ XP: {r.xp}</Text>
        <Text style={{ fontSize: 15 * scale, color: colors.text }}>🌱 نقاط المحاولة والمشاركة: {split.participationXp} XP</Text>
        <Text style={{ fontSize: 15 * scale, color: colors.text }}>🏅 نقاط الإتقان والاستقلالية: {split.masteryXp} XP</Text>
        <Text style={{ fontSize: 13 * scale, color: colors.muted }}>نقاطك لا تنقص أبدًا عند الخطأ؛ الخطأ جزء من التعلم. والعودة لتقوية مهارة ضعيفة تمنحك مكافأة إضافية.</Text>
      </Card>
      {weekly && (
        <Card>
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>📈 أنت مقابل نفسك</Text>
          <Text style={{ fontSize: 15 * scale, color: colors.text }}>هذا الأسبوع: {weekly.thisWeek.attempts} محاولة — دقة {Math.round(weekly.thisWeek.accuracy * 100)}%</Text>
          <Text style={{ fontSize: 15 * scale, color: colors.text }}>الأسبوع الماضي: {weekly.lastWeek.attempts} محاولة — دقة {Math.round(weekly.lastWeek.accuracy * 100)}%</Text>
          <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: weekly.improved ? colors.success : colors.text }}>{weekly.improved ? '🌟 أنت تتقدم مقارنة بنفسك!' : '🌱 كل محاولة جديدة تقرّبك من هدفك'}</Text>
        </Card>
      )}
      {contributions.length > 0 && (
        <Card>
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>🎮 ماذا علّمتك الألعاب؟</Text>
          {contributions.map((c) => (
            <Text key={c.gameId} style={{ fontSize: 14 * scale, color: colors.text }}>
              {GAME_SKILL_TITLES[c.gameId] ?? c.gameId}: {c.sessions} جلسة — تحسّن مستقل آخر مرة {c.lastGain > 0 ? `+${c.lastGain}` : c.lastGain}
            </Text>
          ))}
          <Text style={{ fontSize: 12 * scale, color: colors.muted }}>نقيس التحسّن بأسئلة مستقلة قبل اللعب وبعده، لا بالنقاط.</Text>
        </Card>
      )}
      <Hero mood={newStickers.length ? 'celebrate' : 'idle'} size={56} />
      {newStickers.length > 0 && (
        <Card>
          <Celebration show intensity="big" />
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>🎉 ملصق جديد: {newStickers.map((id) => STICKERS.find((x) => x.id === id)?.titleAr).join('، ')}</Text>
        </Card>
      )}
      <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>📒 ألبوم الملصقات ({earnedStickers.length}/{STICKERS.length})</Text>
      <View style={s.stickerGrid}>
        {STICKERS.map((st) => {
          const got = earnedStickers.includes(st.id);
          return (
            <View key={st.id} style={[s.sticker, got ? s.stickerGot : s.stickerLocked]} accessibilityLabel={got ? `ملصق ${st.titleAr}: حصلت عليه` : `ملصق مقفل: ${st.hintAr}`}>
              <StickerArt id={st.id} unlocked={got} size={58} />
              <Text style={{ fontSize: 13 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{got ? st.titleAr : '؟؟؟'}</Text>
              <Text style={{ fontSize: 11 * scale, color: colors.muted, textAlign: 'center' }}>{got ? 'حصلت عليه ✓' : st.hintAr}</Text>
            </View>
          );
        })}
      </View>
      <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>الأوسمة</Text>
      {stats && ACHIEVEMENTS_V2.map((a) => {
        const got = a.test(stats);
        return (
          <Card key={a.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <StickerArt id={a.id} unlocked={got} size={46} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17 * scale, color: colors.text }}>{a.title} {got ? '— حصلت عليه' : '— لم تحصل عليه بعد'}</Text>
                <Text style={{ fontSize: 13 * scale, color: colors.muted }}>{ACHIEVEMENT_DESC_AR[a.id] ?? ''}</Text>
              </View>
            </View>
          </Card>
        );
      })}
      <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>متجر البطل (عملات افتراضية)</Text>
      {SHOP_ITEMS.map((it) => (
        <Pressable key={it.id} accessibilityLabel={`${it.title} بسعر ${it.price} عملة${owned.includes(it.id) ? ' — عندك' : ''}`} accessibilityRole="button" style={s.shopCard} onPress={() => buy(it.id, it.price)}>
          <Text style={{ fontSize: 17 * scale, color: colors.text }}>{it.emoji} {it.title} — {it.price} 🪙 {owned.includes(it.id) ? '✅ عندك' : ''}</Text>
        </Pressable>))}
      {msg ? <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>{msg}</Text> : null}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  shopCard: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md, minHeight: MIN_TOUCH, justifyContent: 'center' },
  stickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sticker: { width: '31%', borderRadius: radii.card, padding: spacing.sm, alignItems: 'center', gap: 2, minHeight: 110, justifyContent: 'center' },
  stickerGot: { backgroundColor: '#FEF3C7', borderWidth: 2, borderColor: colors.gold },
  stickerLocked: { backgroundColor: colors.border, borderWidth: 2, borderColor: colors.muted },
});
