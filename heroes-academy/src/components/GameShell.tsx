import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, Animated } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH, GAME_THEMES } from '../theme/colors';
import { ScreenHeader, ChoiceButton, PrimaryButton, Card, BidiText } from './ui';
import { hasClipForText } from '../audio/speak';
import { useTextScale, useSpeak, useSettings } from './hooks';
import Hero from './Hero';
import GameArt, { GAME_ART_KEYS } from './art/GameArt';

/** Animated per-game decoration: original SVG emblem with a gentle motion. */
function GameDecoration({ gameId, artKey }: { gameId?: string; artKey?: string }) {
  const { reduceMotion } = useSettings();
  const move = useRef(new Animated.Value(0)).current;
  const theme = gameId ? GAME_THEMES[gameId] : undefined;
  useEffect(() => {
    if (reduceMotion || !gameId) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(move, { toValue: 1, duration: gameId === 'number-train' ? 2200 : 900, useNativeDriver: true }),
      Animated.timing(move, { toValue: 0, duration: gameId === 'number-train' ? 2200 : 900, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [gameId, reduceMotion, move]);
  if (!theme) return null;
  const tx = move.interpolate({ inputRange: [0, 1], outputRange: gameId === 'number-train' ? [-70, 70] : [0, 0] });
  const ty = move.interpolate({ inputRange: [0, 1], outputRange: gameId === 'shop' || gameId === 'word-builder' ? [0, -10] : [0, 0] });
  const sc = move.interpolate({ inputRange: [0, 1], outputRange: gameId === 'maze' || gameId === 'letter-hunter' ? [1, 1.25] : [1, 1] });
  const rot = move.interpolate({ inputRange: [0, 1], outputRange: gameId === 'daily' ? ['0deg', '40deg'] : ['0deg', '0deg'] });
  const opacity = move.interpolate({ inputRange: [0, 1], outputRange: gameId === 'maze' ? [0.55, 1] : [1, 1] });
  const key = artKey ?? gameId;
  const hasArt = !!key && (GAME_ART_KEYS as readonly string[]).includes(key);
  return (
    <View style={[s.decorBand, { backgroundColor: theme.banner, borderColor: theme.accent }]} accessibilityLabel="رسمة اللعبة">
      {hasArt ? (
        <Animated.View style={{ opacity, transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }, { rotate: rot }] }}>
          <GameArt game={key as string} size={64} />
        </Animated.View>
      ) : (
        <Animated.Text style={{ fontSize: 34, opacity, transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }, { rotate: rot }] }}>{theme.decor}</Animated.Text>
      )}
    </View>
  );
}
import {
  buildTransferTest, scoreTransfer, scheduleGameDelayedTest, getDueGameDelayedTests, completeGameDelayedTest,
  saveTransferRecord, GAME_SKILLS, recordAttempt, recordActivityType, type TransferItem, type TransferSet,
} from './engineAdapter';
import { buildQuestionForSkill } from './questionBank';
import { skillTitle } from './contentAdapter';
import Celebration from './Celebration';

export type Difficulty = 1 | 2 | 3;
export const DIFFICULTY_LABELS: Record<Difficulty, string> = { 1: 'سهل', 2: 'متوسط', 3: 'صعب' };

function TransferQuiz({ titleAr, items, onDone }: { titleAr: string; items: TransferItem[]; onDone: (answers: (string | null)[]) => void }) {
  const scale = useTextScale();
  const speak = useSpeak();
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(string | null)[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const item = items[idx];
  if (!item) return null;
  async function answer(v: string) {
    if (picked) return;
    setPicked(v);
    await recordAttempt(item.skillId, v === item.answer, { independent: true, hintLevel: 0 });
  }
  function next() {
    const nextAnswers = [...answers, picked];
    if (idx + 1 >= items.length) { onDone(nextAnswers); return; }
    setAnswers(nextAnswers);
    setIdx(idx + 1);
    setPicked(null);
  }
  return (
    <Card>
      <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{titleAr}</Text>
      <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>ثلاثة أسئلة قصيرة بنفسك، دون نقاط ودون ضغط — سؤال {idx + 1} من {items.length}</Text>
      {item.visual ? <Text style={{ fontSize: 22 * scale, textAlign: 'center' }}>{item.visual}</Text> : null}
      <BidiText style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{item.promptAr}</BidiText>
      {item.audioText && <PrimaryButton label={hasClipForText(item.audioText as string, item.audioEnglish ? 'en' : 'ar') ? "🔊 اسمع" : "🔇 الصوت قيد التسجيل"} disabled={!hasClipForText(item.audioText as string, item.audioEnglish ? 'en' : 'ar')} color={colors.sky} onPress={() => (item.audioEnglish ? speak.speakEnglish(item.audioText as string) : speak.speakArabic(item.audioText as string))} />}
      <View style={s.row}>
        {[...new Set(item.options)].map((o) => (
          <ChoiceButton key={o} label={o} state={picked === o ? (o === item.answer ? 'correct' : 'wrong') : picked && o === item.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />
        ))}
      </View>
      {picked && (
        <>
          <Text style={{ fontSize: 15 * scale, color: colors.text, textAlign: 'center' }}>{picked === item.answer ? '🎉 صحيح!' : '💪 لا بأس، هذا قياس هادئ'}</Text>
          <PrimaryButton label={idx + 1 >= items.length ? 'انتهيت' : 'التالي'} color={colors.green} onPress={next} />
        </>
      )}
    </Card>
  );
}

type Phase = 'delayed' | 'pre' | 'play' | 'post' | 'result';

export function GameShell({ titleAr, skillTitleAr, instructionAr, difficulty, onDifficulty, practice, onPractice, gameId, artKey, children }: {
  titleAr: string; skillTitleAr: string; instructionAr: string;
  difficulty: Difficulty; onDifficulty: (d: Difficulty) => void;
  practice: boolean; onPractice: (p: boolean) => void; gameId?: string; artKey?: string; children: ReactNode;
}) {
  const scale = useTextScale();
  const transferEnabled = !!gameId && !practice;
  const [phase, setPhase] = useState<Phase>('play');
  const [preScore, setPreScore] = useState<number | null>(null);
  const [postScore, setPostScore] = useState<number | null>(null);
  const [seed] = useState(() => Math.floor(Math.random() * 100000) + 1);
  const [delayedDue, setDelayedDue] = useState(false);
  const [delayedResult, setDelayedResult] = useState<string>('');

  useEffect(() => {
    void recordActivityType('game');
    if (!gameId) return;
    (async () => {
      const due = await getDueGameDelayedTests(gameId);
      if (due.length && !practice) { setDelayedDue(true); setPhase('delayed'); }
      else setPhase(practice ? 'play' : 'pre');
    })();
  }, [gameId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (practice && (phase === 'pre' || phase === 'delayed')) setPhase('play'); }, [practice, phase]);

  const itemsFor = (set: TransferSet): TransferItem[] =>
    gameId ? buildTransferTest(gameId, seed, (skillId, s, d) => buildQuestionForSkill(skillId, s, d), set) : [];
  const preItems = useMemo(() => itemsFor('pre'), [gameId, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const postItems = useMemo(() => itemsFor('post'), [gameId, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const delayedItems = useMemo(() => itemsFor('delayed'), [gameId, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const primarySkill = gameId ? (GAME_SKILLS[gameId]?.[0] ?? '') : '';

  async function finishPre(answers: (string | null)[]) {
    setPreScore(scoreTransfer(preItems, answers).independentCorrect);
    setPhase('play');
  }
  async function finishPost(answers: (string | null)[]) {
    const post = scoreTransfer(postItems, answers).independentCorrect;
    setPostScore(post);
    if (gameId) {
      await saveTransferRecord({
        gameId, skillId: primarySkill,
        preCorrect: preScore ?? 0, postCorrect: post, total: postItems.length,
        gain: post - (preScore ?? 0), at: new Date().toISOString(),
      });
      await scheduleGameDelayedTest(gameId, primarySkill);
    }
    setPhase('result');
  }
  async function finishDelayed(answers: (string | null)[]) {
    const res = scoreTransfer(delayedItems, answers);
    const passed = res.independentCorrect >= 2;
    if (gameId) await completeGameDelayedTest(gameId, passed);
    setDelayedResult(passed ? '🎉 ما زلت تتذكر المهارة بعد أسبوع!' : '💪 سنقوّي هذه المهارة من جديد بلطف');
    setDelayedDue(false);
    setPhase('pre');
  }
  const gain = (postScore ?? 0) - (preScore ?? 0);

  const theme = gameId ? GAME_THEMES[gameId] : undefined;
  return (
    <ScrollView contentContainerStyle={[s.wrap, theme ? { backgroundColor: theme.soft } : null]}>
      <ScreenHeader title={titleAr} instructionAr={instructionAr} />
      <GameDecoration gameId={gameId} artKey={artKey} />
      <Hero mood={phase === 'result' ? (gain > 0 ? 'celebrate' : 'encourage') : 'idle'} size={48} showLine={false} />
      <View style={s.skillChip} accessibilityLabel={`المهارة التي تتدرب عليها: ${skillTitleAr}`}>
        <Text style={{ fontSize: 14 * scale, fontWeight: '800', color: colors.text }}>🎯 تتدرّب على: {skillTitleAr}</Text>
      </View>
      <View style={s.row}>
        {([1, 2, 3] as Difficulty[]).map((d) => (
          <Pressable focusable key={d} accessibilityLabel={`مستوى الصعوبة ${DIFFICULTY_LABELS[d]}`} accessibilityRole="button" accessibilityState={{ selected: difficulty === d }}
            style={[s.chip, difficulty === d && s.chipOn]} onPress={() => onDifficulty(d)}>
            <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.text }}>{DIFFICULTY_LABELS[d]}</Text>
          </Pressable>
        ))}
        <Pressable focusable accessibilityLabel={practice ? 'وضع التدريب مفعّل: بدون مؤقت وتلميحات حرة وبدون قياس نقل' : 'تفعيل وضع التدريب'} accessibilityRole="switch" accessibilityState={{ checked: practice }}
          style={[s.chip, practice && s.chipPractice]} onPress={() => onPractice(!practice)}>
          <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.text }}>🌱 وضع التدريب {practice ? '✓' : ''}</Text>
        </Pressable>
      </View>
      {practice && <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>وضع التدريب: لا مؤقت، ولا قياس قبل/بعد، والتلميحات لا تنقص مكافأتك</Text>}
      {delayedResult ? <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>{delayedResult}</Text> : null}

      {transferEnabled && phase === 'delayed' && delayedDue ? (
        <TransferQuiz titleAr="📅 اختبار تذكّر بعد أسبوع" items={delayedItems} onDone={finishDelayed} />
      ) : transferEnabled && phase === 'pre' ? (
        <TransferQuiz titleAr="🌱 قبل اللعب: جرّب بنفسك" items={preItems} onDone={finishPre} />
      ) : transferEnabled && phase === 'post' ? (
        <TransferQuiz titleAr="🌟 بعد اللعب: جرّب من جديد" items={postItems} onDone={finishPost} />
      ) : transferEnabled && phase === 'result' ? (
        <Card>
          <Celebration show={gain > 0} />
          <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
            {gain > 0 ? `🌟 تحسّنت في مهارة «${skillTitle(primarySkill)}»!` : gain === 0 ? `💪 حافظت على مستواك في «${skillTitle(primarySkill)}»` : `🌱 ما زلنا نتدرّب على «${skillTitle(primarySkill)}» معًا`}
          </Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>قبل اللعب: {preScore ?? 0} من {postItems.length} — بعد اللعب: {postScore ?? 0} من {postItems.length}. سنعيد القياس بعد 7 أيام.</Text>
          <PrimaryButton label="العب من جديد" color={colors.green} onPress={() => { setPreScore(null); setPostScore(null); setPhase('pre'); }} />
        </Card>
      ) : (
        <>
          {children}
          {transferEnabled && phase === 'play' && preScore !== null && (
            <PrimaryButton label="أنهيت اللعب — قياس قصير" color={colors.violet} onPress={() => setPhase('post')} accessibilityHint="ثلاثة أسئلة هادئة لقياس تحسّنك" />
          )}
        </>
      )}
    </ScrollView>
  );
}

/** حالة جولة لعبة: تلميحات ومحاولات خاطئة لحساب المكافأة العادلة. */
export function useRoundReward() {
  const [hintLevel, setHintLevel] = useState(0);
  const [wrongTaps, setWrongTaps] = useState(0);
  return {
    hintLevel, setHintLevel, wrongTaps,
    noteWrong: () => setWrongTaps((w) => w + 1),
    reset: () => { setHintLevel(0); setWrongTaps(0); },
    rewardInputs: (practice: boolean) => {
      const effectiveHint = practice ? 0 : Math.max(hintLevel, wrongTaps > 2 ? 3 : 0);
      return { independent: effectiveHint === 0 && wrongTaps <= 2, hintLevel: effectiveHint };
    },
  };
}

const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1, alignItems: 'stretch' },
  skillChip: { backgroundColor: colors.surfaceAlt, borderRadius: radii.chip, paddingVertical: 8, paddingHorizontal: 16, minHeight: MIN_TOUCH, justifyContent: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  chip: { minHeight: MIN_TOUCH, backgroundColor: colors.card, borderRadius: radii.chip, paddingHorizontal: 16, justifyContent: 'center', borderWidth: 2, borderColor: colors.border },
  chipOn: { backgroundColor: colors.gold, borderColor: colors.gentleWrong },
  chipPractice: { backgroundColor: colors.correctBg, borderColor: colors.success },
  decorBand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, borderRadius: radii.card, borderWidth: 2, paddingVertical: 10, paddingHorizontal: spacing.lg, width: '100%', overflow: 'hidden' },
});
