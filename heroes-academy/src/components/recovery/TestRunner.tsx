// Recovery test runner (Test A / Test B / review): tap an answer and
// the next question appears automatically with a neutral response —
// no correct/wrong feedback, no hints (MEASUREMENT_01 §1.1). Latency
// per item is recorded for the fastTap quality flag.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { PrimaryButton, isolate } from '../ui';
import { CountObjects } from './RecoveryVisual';
import { RecoveryVisualView } from './RecoveryVisual';
import { OptionButton } from './PracticeView';
import type { AnsweredItem } from '../../recovery/progress';
import type { LessonBankItem } from './lessons';

export function TestRunner({
  titleAr,
  items,
  runKey,
  onFinish,
}: {
  titleAr: string;
  items: LessonBankItem[];
  runKey: string;
  onFinish: (answers: AnsweredItem[]) => void;
}) {
  const scale = useTextScale();
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const answersRef = useRef<AnsweredItem[]>([]);
  const shownAtRef = useRef<number>(Date.now());
  const advancingRef = useRef(false);

  useEffect(() => {
    setIndex(0);
    setPicked(null);
    answersRef.current = [];
    shownAtRef.current = Date.now();
    advancingRef.current = false;
  }, [runKey]);

  const item = items[index];
  const [produced, setProduced] = useState(0);
  if (!item) return null;
  const isProduce = item.kind === 'produce-quantity';

  function finishProduce() {
    if (advancingRef.current || !isProduce) return;
    advancingRef.current = true;
    const latencyMs = Date.now() - shownAtRef.current;
    answersRef.current = [
      ...answersRef.current,
      {
        itemId: item.id,
        skillTag: item.skillTag,
        chosenId: `produced-${produced}`,
        correct: produced === (item.target ?? -1),
        latencyMs,
      },
    ];
    setPicked('done');
    setTimeout(() => {
      if (index + 1 >= items.length) {
        onFinish(answersRef.current);
      } else {
        setIndex(index + 1);
        setPicked(null);
        setProduced(0);
        shownAtRef.current = Date.now();
        advancingRef.current = false;
      }
    }, 450);
  }

  function pick(optionId: string) {
    if (advancingRef.current) return;
    advancingRef.current = true;
    const latencyMs = Date.now() - shownAtRef.current;
    setPicked(optionId);
    answersRef.current = [
      ...answersRef.current,
      {
        itemId: item.id,
        skillTag: item.skillTag,
        chosenId: optionId,
        correct: optionId === item.correctId,
        latencyMs,
      },
    ];
    setTimeout(() => {
      if (index + 1 >= items.length) {
        onFinish(answersRef.current);
      } else {
        setIndex(index + 1);
        setPicked(null);
        shownAtRef.current = Date.now();
        advancingRef.current = false;
      }
    }, 450);
  }

  return (
    <View style={s.card}>
      <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.orange, textAlign: 'center' }}>
        🏁 {titleAr} — {index + 1} من {items.length}
      </Text>
      <View style={s.dots} accessibilityLabel={`السؤال ${index + 1} من ${items.length}`}>
        {items.map((_, i) => (
          <View key={i} style={[s.dot, i < index ? s.dotDone : i === index ? s.dotNow : s.dotTodo]} />
        ))}
      </View>
      <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center', lineHeight: 32 * scale }}>
        {isolate(item.promptAr)}
      </Text>
      {isProduce ? (
        <ProduceTray
          item={item}
          runKey={`${runKey}-${item.id}`}
          produced={produced}
          onProducedChange={setProduced}
          onDone={finishProduce}
        />
      ) : item.visual ? (
        <RecoveryVisualView visual={item.visual} resetKey={`${runKey}-${item.id}`} />
      ) : null}
      <View style={{ gap: spacing.sm }}>
        {item.options.map((opt) => (
          <OptionButton
            key={`${runKey}-${item.id}-${opt.id}`}
            option={opt}
            state={picked === opt.id ? 'selected' : 'idle'}
            onPress={() => pick(opt.id)}
          />
        ))}
      </View>
      {isProduce ? null : picked !== null ? (
        <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.sky, textAlign: 'center' }}>
          أحسنت المحاولة 🌟
        </Text>
      ) : (
        <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>
          المس إجابتك
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center', flexWrap: 'wrap' },
  dot: { width: 14, height: 14, borderRadius: 7 },
  dotDone: { backgroundColor: colors.success },
  dotNow: { backgroundColor: colors.orange },
  dotTodo: { backgroundColor: colors.border },
});


/** produce-quantity: tap objects to produce the target count, then «تم». */
function ProduceTray({
  item,
  runKey,
  produced,
  onProducedChange,
  onDone,
}: {
  item: LessonBankItem;
  runKey: string;
  produced: number;
  onProducedChange: (n: number) => void;
  onDone: () => void;
}) {
  const scale = useTextScale();
  const tray = item.trayCount ?? item.visual?.count ?? 10;
  const emoji = item.visual?.emoji ?? '⭐';
  return (
    <View style={{ gap: spacing.sm, alignItems: 'center' }}>
      <ProduceObjects
        emoji={emoji}
        count={tray}
        positions={item.visual?.positions}
        resetKey={runKey}
        onCountChange={onProducedChange}
      />
      <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.text }}>
        لمست: {produced}
      </Text>
      <PrimaryButton label="تم ✓" color={colors.green} onPress={onDone} />
    </View>
  );
}

function ProduceObjects({
  emoji,
  count,
  positions,
  resetKey,
  onCountChange,
}: {
  emoji: string;
  count: number;
  positions?: [number, number][];
  resetKey: string;
  onCountChange: (n: number) => void;
}) {
  const [tapped, setTapped] = useState<boolean[]>(() => Array.from({ length: count }, () => false));
  useEffect(() => {
    setTapped(Array.from({ length: count }, () => false));
    onCountChange(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);
  function toggle(i: number) {
    setTapped((prev) => {
      const next = prev.map((v, j) => (j === i ? !v : v));
      onCountChange(next.filter(Boolean).length);
      return next;
    });
  }
  if (positions && positions.length === count) {
    return (
      <View style={{ width: '100%', maxWidth: 360, height: 240, position: 'relative' }}>
        {positions.map(([x, y], i) => (
          <View
            key={i}
            style={{ position: 'absolute', left: `${Math.min(88, x * 100)}%`, top: `${Math.min(84, y * 100)}%` }}
          >
            <ProduceCell emoji={emoji} active={!!tapped[i]} onPress={() => toggle(i)} />
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' }}>
      {Array.from({ length: count }, (_, i) => (
        <ProduceCell key={i} emoji={emoji} active={!!tapped[i]} onPress={() => toggle(i)} />
      ))}
    </View>
  );
}

function ProduceCell({ emoji, active, onPress }: { emoji: string; active: boolean; onPress: () => void }) {
  const scale = useTextScale();
  return (
    <View
      accessibilityRole="button"
      accessibilityLabel={`المس ${emoji}`}
      accessibilityState={{ selected: active }}
      style={{
        minWidth: 56,
        minHeight: 56,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 16,
        borderWidth: 2,
        borderColor: active ? colors.success : colors.border,
        backgroundColor: active ? colors.correctBg : colors.card,
      }}
      onTouchStart={onPress}
    >
      <Text style={{ fontSize: 30 * scale }}>{emoji}</Text>
      {active ? <Text style={{ fontSize: 14 * scale, color: colors.success, fontWeight: '900' }}>✓</Text> : null}
    </View>
  );
}
