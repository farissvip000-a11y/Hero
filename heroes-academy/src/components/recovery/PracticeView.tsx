// Recovery practice activities with the 3-level scaffold ladder
// (PRODUCT_SPEC_01 §2.5): 1) visual hint, 2) choices 4→2,
// 3) worked example + similar item. Correct after scaffold still counts
// as practice success; hint level is recorded for the parent record.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { ChoiceButton, PrimaryButton, isolate } from '../ui';
import { RecoveryVisualView } from './RecoveryVisual';
import { AudioGateButton } from './AudioGateButton';
import Celebration from '../Celebration';
import { HeroMascotV2 } from './HeroMascotV2';
import { toEasternDigits } from '../../recovery/progress';
import type { LessonOption, LessonPracticeItem, LessonTeachStep } from './lessons';

const HINT_TEXT_AR: Record<string, string> = {
  'glow-dot-below': 'انظر إلى النقطة: الباء لها نقطة واحدة أسفلها 👇',
  'highlight-initial-ba': 'انظر إلى أول حرف في الكلمة — إنه ملوّن',
  'glow-haraka': 'انظر إلى الحركة: فوق الحرف أم تحته؟',
  'count-dots': 'عدّ النقاط: الباء ١ أسفل، التاء ٢ أعلى، الثاء ٣ أعلى',
  'count-one-by-one': 'عدّ واحدًا واحدًا: المس كل شيء وقل رقمه',
  'tap-count-highlight': 'المس كل شيء مرة واحدة وعدّه',
  'show-sequence': 'الأرقام تمشي بالترتيب: بعد كل رقم يأتي الذي يليه',
  'draw-line': 'صل الرقم بالمجموعة التي فيها نفس العدد',
};

export interface PracticeResult {
  solved: boolean;
  firstTryCorrect: boolean;
  hintLevel: number;
}

export function PracticeView({
  item,
  teachSteps,
  itemKey,
  onDone,
}: {
  item: LessonPracticeItem;
  teachSteps: LessonTeachStep[];
  itemKey: string;
  onDone: (result: PracticeResult) => void;
}) {
  const scale = useTextScale();
  const [wrongCount, setWrongCount] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const [reshuffleSeed, setReshuffleSeed] = useState(0);
  const firstTryRef = useRef<boolean | null>(null);

  useEffect(() => {
    setWrongCount(0);
    setPicked(null);
    setSolved(false);
    setShowExample(false);
    setReshuffleSeed(0);
    firstTryRef.current = null;
  }, [itemKey]);

  const hintLevel = wrongCount === 0 ? 0 : wrongCount === 1 ? 1 : wrongCount === 2 ? 2 : 3;
  const workedExample = teachSteps.find((t) => t.id === item.scaffold.workedExampleStep);

  const visibleOptions = useMemo<LessonOption[]>(() => {
    let opts = item.options;
    if (reshuffleSeed > 0) {
      opts = [...opts].sort((a, b) => (a.id.charCodeAt(1) + reshuffleSeed) % 3 - ((b.id.charCodeAt(1) + reshuffleSeed) % 3));
    }
    if (hintLevel >= 2 && item.correctId) {
      const correct = opts.find((o) => o.id === item.correctId);
      const distractor = opts.find((o) => o.id !== item.correctId);
      if (correct && distractor) {
        opts = opts.filter((o) => o.id === correct.id || o.id === distractor.id);
      }
    }
    return opts;
  }, [item, hintLevel, reshuffleSeed]);

  function pick(optionId: string) {
    if (solved) return;
    if (firstTryRef.current === null) firstTryRef.current = optionId === item.correctId;
    setPicked(optionId);
    if (optionId === item.correctId) {
      setSolved(true);
    } else {
      const next = wrongCount + 1;
      setWrongCount(next);
      if (next >= 3) setShowExample(true);
    }
  }

  // QA-012: only a real matching game (≥2 pairs) renders the pairs board;
  // an empty/absent pairs list falls through to the authored options.
  if (item.kind === 'match-pairs' && item.pairs && item.pairs.length >= 2) {
    return (
      <MatchPairsView
        item={item}
        itemKey={itemKey}
        onDone={(firstTry, solved = true) =>
          onDone({ solved, firstTryCorrect: firstTry, hintLevel: solved ? (firstTry ? 0 : 1) : 3 })
        }
      />
    );
  }

  return (
    <View style={s.card}>
      <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.violet, textAlign: 'center' }}>
        ✏️ تدرّب
      </Text>
      <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center', lineHeight: 32 * scale }}>
        {isolate(item.promptAr)}
      </Text>
      {item.visual ? <RecoveryVisualView visual={item.visual} resetKey={itemKey} /> : null}
      <AudioGateButton
        input={{
          audioKeys: item.audioKey ? [item.audioKey] : [],
          audioSource: item.audioSource,
          contentCategory: item.contentCategory,
          reciter: item.reciter,
          quranText: item.quranText,
        }}
      />

      {hintLevel >= 1 && !solved && (
        <View style={s.hintBox} accessibilityLabel="تلميح بصري">
          <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.text, textAlign: 'center', lineHeight: 24 * scale }}>
            💡 {HINT_TEXT_AR[item.scaffold.hintVisual] ?? 'انظر جيدًا إلى الصورة وحاول مرة أخرى'}
          </Text>
        </View>
      )}

      {visibleOptions.length === 0 ? (
        // Never-trap fallback (QA-012): an item with nothing tappable must
        // still let the child move on — recorded honestly as not solved.
        <>
          <Text style={{ fontSize: 17 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>
            🌿 هيا نكمل اللعب
          </Text>
          <PrimaryButton
            label="التالي ▶️"
            onPress={() => onDone({ solved: false, firstTryCorrect: false, hintLevel: 3 })}
          />
        </>
      ) : showExample && workedExample && !solved ? (
        <View style={s.exampleBox}>
          <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.sky, textAlign: 'center' }}>
            👀 مثال محلول — {workedExample.titleAr}
          </Text>
          <RecoveryVisualView visual={workedExample.visual} resetKey={`${itemKey}-ex`} interactive={false} />
          <Text style={{ fontSize: 16 * scale, color: colors.text, textAlign: 'center', lineHeight: 25 * scale }}>
            {isolate(workedExample.bodyAr)}
          </Text>
          <PrimaryButton
            label="الآن جرّب بنفسك"
            color={colors.sky}
            onPress={() => {
              setShowExample(false);
              setPicked(null);
              setReshuffleSeed((v) => v + 1);
            }}
          />
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {visibleOptions.map((opt) => (
            <OptionButton
              key={`${itemKey}-${opt.id}-${reshuffleSeed}`}
              option={opt}
              state={
                solved && opt.id === item.correctId
                  ? 'correct'
                  : picked === opt.id && opt.id !== item.correctId
                    ? 'wrong'
                    : 'idle'
              }
              onPress={() => pick(opt.id)}
            />
          ))}
        </View>
      )}

      {solved ? (
        <>
          <Celebration show tier="answer" />
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.success, textAlign: 'center' }}>
            🎉 أحسنت يا بطل!
          </Text>
          <PrimaryButton
            label="التالي ▶️"
            onPress={() =>
              onDone({
                solved: true,
                firstTryCorrect: firstTryRef.current === true,
                hintLevel,
              })
            }
          />
        </>
      ) : picked !== null && !showExample ? (
        <View style={{ alignItems: 'center', gap: spacing.xs }}>
          <HeroMascotV2 expression="encouraging" size={72} labelAr="البطل يشجعك" />
          <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.orange, textAlign: 'center' }}>
            قريب! انظر إلى التلميح وحاول مرة أخرى 💪
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function OptionButton({
  option,
  state,
  onPress,
}: {
  option: LessonOption;
  state: 'idle' | 'selected' | 'correct' | 'wrong' | 'disabled';
  onPress: () => void;
}) {
  const scale = useTextScale();
  if (option.visual) {
    return (
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel="اختيار بصري"
        accessibilityState={{ selected: state === 'selected' || state === 'correct', disabled: state === 'disabled' }}
        disabled={state === 'disabled'}
        style={[s.visualOption, state === 'correct' && s.optCorrect, state === 'wrong' && s.optWrong, state === 'selected' && s.optSelected]}
        onPress={onPress}
      >
        {/* QA-015: option visuals must never swallow the option's own tap. */}
        <View pointerEvents="none">
          <RecoveryVisualView visual={option.visual} resetKey={option.id} interactive={false} />
        </View>
        {state === 'correct' ? (
          <Text style={{ fontSize: 18 * scale, color: colors.success, fontWeight: '900' }}>✓ ⭐</Text>
        ) : null}
      </Pressable>
    );
  }
  const label = option.emoji ? `${option.emoji} ${option.label}` : option.label;
  return <ChoiceButton label={label} big state={state} onPress={onPress} />;
}

function MatchPairsView({
  item,
  itemKey,
  onDone,
}: {
  item: LessonPracticeItem;
  itemKey: string;
  onDone: (firstTry: boolean, solved?: boolean) => void;
}) {
  const scale = useTextScale();
  const pairs = item.pairs ?? [];
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [wrongFlash, setWrongFlash] = useState<string | null>(null);
  const mistakesRef = useRef(0);

  useEffect(() => {
    setSelectedLeft(null);
    setMatched(new Set());
    setWrongFlash(null);
    mistakesRef.current = 0;
  }, [itemKey]);

  const rights = useMemo(() => {
    // Deterministic rotation so pairs are not aligned by position.
    if (pairs.length < 2) return pairs;
    return [...pairs.slice(1), pairs[0]];
  }, [pairs]);

  const allMatched = matched.size === pairs.length && pairs.length > 0;

  // Defense in depth (QA-012): an empty board can never trap the child.
  if (pairs.length < 2) {
    return (
      <View style={s.card}>
        <Text style={{ fontSize: 17 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>
          🌿 هيا نكمل اللعب
        </Text>
        <PrimaryButton label="التالي ▶️" onPress={() => onDone(false, false)} />
      </View>
    );
  }

  function tapRight(pairId: string) {
    if (!selectedLeft || matched.has(pairId)) return;
    if (selectedLeft === pairId) {
      setMatched((prev) => new Set(prev).add(pairId));
      setSelectedLeft(null);
      setWrongFlash(null);
    } else {
      mistakesRef.current += 1;
      setWrongFlash(pairId);
    }
  }

  return (
    <View style={s.card}>
      <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.violet, textAlign: 'center' }}>
        ✏️ تدرّب — طابق
      </Text>
      <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
        {isolate(item.promptAr)}
      </Text>
      <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>
        المس العنصر أولًا ثم المس صورته المطابقة
      </Text>
      <View style={s.matchRow}>
        <View style={{ flex: 1, gap: spacing.sm }}>
          {pairs.map((p) => (
            <Pressable
              key={`L-${p.id}`}
              focusable
              accessibilityRole="button"
              accessibilityLabel={`العنصر ${p.leftLabel}`}
              accessibilityState={{ selected: selectedLeft === p.id, disabled: matched.has(p.id) }}
              disabled={matched.has(p.id)}
              style={[s.matchCell, selectedLeft === p.id && s.optSelected, matched.has(p.id) && s.optCorrect]}
              onPress={() => setSelectedLeft(p.id)}
            >
              <Text style={{ fontSize: 30 * scale, fontWeight: '900', color: colors.text }}>
                {/^\d+$/.test(p.leftLabel) ? toEasternDigits(p.leftLabel) : p.leftLabel}
              </Text>
              {matched.has(p.id) ? <Text style={{ fontSize: 16 * scale, color: colors.success, fontWeight: '900' }}>✓</Text> : null}
            </Pressable>
          ))}
        </View>
        <View style={{ flex: 1, gap: spacing.sm }}>
          {rights.map((p) => (
            <Pressable
              key={`R-${p.id}`}
              focusable
              accessibilityRole="button"
              accessibilityLabel={`الصورة ${p.rightLabel || p.rightEmoji || ''}`}
              accessibilityState={{ disabled: matched.has(p.id) }}
              disabled={matched.has(p.id)}
              style={[s.matchCell, matched.has(p.id) && s.optCorrect, wrongFlash === p.id && s.optWrong]}
              onPress={() => tapRight(p.id)}
            >
              {p.rightVisual ? (
                <RecoveryVisualView visual={p.rightVisual} resetKey={p.id} interactive={false} />
              ) : (
                <Text style={{ fontSize: 30 * scale, fontWeight: '800', color: colors.text }}>
                  {p.rightEmoji ? `${p.rightEmoji} ` : ''}
                  {p.rightLabel}
                </Text>
              )}
              {matched.has(p.id) ? <Text style={{ fontSize: 16 * scale, color: colors.success, fontWeight: '900' }}>✓</Text> : null}
            </Pressable>
          ))}
        </View>
      </View>
      {wrongFlash && !allMatched ? (
        <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.orange, textAlign: 'center' }}>
          ليست هذه — انظر إلى أول حرف وحاول مرة أخرى 💪
        </Text>
      ) : null}
      {allMatched && (
        <>
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.success, textAlign: 'center' }}>
            🎉 أحسنت يا بطل! طابقت الكل
          </Text>
          <PrimaryButton label="التالي ▶️" onPress={() => onDone(mistakesRef.current === 0)} />
        </>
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
  hintBox: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.gold,
    padding: spacing.md,
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
  },
  exampleBox: {
    backgroundColor: '#E0F2FE',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.sky,
    padding: spacing.md,
    gap: spacing.sm,
  },
  visualOption: {
    minHeight: 72,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.sm,
    gap: spacing.xs,
  },
  optCorrect: { backgroundColor: colors.correctBg, borderColor: colors.success },
  optWrong: { backgroundColor: colors.wrongBg, borderColor: colors.gentleWrong },
  optSelected: { borderColor: colors.violet, backgroundColor: '#EDE9FE' },
  matchRow: { flexDirection: 'row', gap: spacing.md },
  matchCell: {
    minHeight: 72,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.sm,
    gap: 2,
  },
});
