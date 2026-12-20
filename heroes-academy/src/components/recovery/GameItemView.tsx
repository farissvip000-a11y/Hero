// One game item (GAMES_SPECS_01 §0.5): big ≥72dp tiles; a wrong tap
// highlights the visual evidence and retries the same item; after two
// wrong taps the correct tile is guided (pulses) so the child finishes
// with success — recorded as guided, never punished. No ✗ marks.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { isolate } from '../ui';
import { CountObjects } from './RecoveryVisual';
import { dotCount, scoreItem, type GameItem, type ItemEvidence } from '../../engine/recoveryGames';
import { toEasternDigits } from '../../recovery/progress';

export function GameItemView({
  item,
  itemKey,
  onDone,
}: {
  item: GameItem;
  itemKey: string;
  onDone: (evidence: ItemEvidence) => void;
}) {
  const scale = useTextScale();
  const [wrongCount, setWrongCount] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);
  const [countedAll, setCountedAll] = useState(!item.tapCount);
  const firstPickRef = useRef<string | null>(null);
  const shownAtRef = useRef(Date.now());

  useEffect(() => {
    setWrongCount(0);
    setPicked(null);
    setSolved(false);
    setCountedAll(!item.tapCount);
    firstPickRef.current = null;
    shownAtRef.current = Date.now();
  }, [itemKey, item.tapCount]);

  const guided = wrongCount >= 2;
  const hintTier = wrongCount === 0 ? 0 : wrongCount === 1 ? 1 : 2;

  function pick(optionId: string) {
    if (solved) return;
    if (firstPickRef.current === null) firstPickRef.current = optionId;
    setPicked(optionId);
    if (optionId === item.correctId) {
      setSolved(true);
      const evidence = scoreItem(
        item,
        firstPickRef.current ?? optionId,
        wrongCount,
        hintTier,
        Date.now() - shownAtRef.current,
      );
      setTimeout(() => onDone(evidence), 700);
    } else {
      setWrongCount((w) => w + 1);
    }
  }

  return (
    <View style={s.card}>
      <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center', lineHeight: 29 * scale }}>
        {isolate(item.promptAr)}
      </Text>

      {item.kind === 'letter' && (
        <View style={s.promptBox}>
          {item.wordEmoji ? (
            <Text style={{ fontSize: 64 * scale }}>{item.wordEmoji}</Text>
          ) : (
            <Text style={{ fontSize: 72 * scale, fontWeight: '900', color: colors.violet }}>
              {item.targetGlyph ?? item.visualPrompt}
            </Text>
          )}
          {item.showWord && item.wordAr ? (
            <Text style={{ fontSize: 36 * scale, fontWeight: '900', color: colors.text }}>
              {item.highlightInitial ? (
                <>
                  <Text style={{ color: colors.orange }}>{item.wordAr.charAt(0)}</Text>
                  {item.wordAr.slice(1)}
                </>
              ) : (
                item.wordAr
              )}
            </Text>
          ) : null}
        </View>
      )}

      {item.kind === 'count' && item.count !== undefined && (
        <CountObjects
          emoji={item.objectEmoji ?? '⭐'}
          count={item.count}
          resetKey={itemKey}
          interactive={!!item.tapCount}
          tapMode={!!item.tapCount}
        />
      )}

      {item.kind === 'sequence' && item.sequence && (
        <View style={s.seqRow}>
          {item.sequence.map((n, i) => (
            <View key={i} style={[s.seqCell, n === null && s.seqMissing]}>
              <Text style={{ fontSize: 30 * scale, fontWeight: '900', color: n === null ? colors.orange : colors.text }}>
                {n === null ? '؟' : toEasternDigits(n)}
              </Text>
            </View>
          ))}
        </View>
      )}

      {item.kind === 'compare' && item.compareCounts && (
        <View style={s.compareRow}>
          {item.compareCounts.map((c, gi) => (
            <View key={gi} style={s.compareGroup}>
              <View style={s.compareObjects}>
                {Array.from({ length: c }, (_, i) => (
                  <Text key={i} style={{ fontSize: 26 * scale }}>{item.objectEmoji ?? '⭐'}</Text>
                ))}
              </View>
              <Text style={{ fontSize: 15 * scale, color: colors.muted, fontWeight: '700' }}>
                المجموعة {gi === 0 ? 'الأولى' : 'الثانية'}
              </Text>
            </View>
          ))}
        </View>
      )}

      {wrongCount === 1 && !solved && (
        <View style={s.hintBox} accessibilityLabel="تلميح بصري">
          <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>
            {item.kind === 'letter'
              ? '💡 انظر إلى النقاط: الباء نقطة واحدة أسفلها'
              : item.kind === 'count'
                ? '💡 عدّ واحدًا واحدًا ببطء'
                : item.kind === 'sequence'
                  ? '💡 الأرقام تمشي بالترتيب'
                  : '💡 عدّ كل مجموعة ثم قارن'}
          </Text>
          {item.kind === 'letter' && (
            <View style={s.dotRow}>
              {item.options.map((o) => (
                <Text key={o.id} style={{ fontSize: 15 * scale, color: colors.orange, fontWeight: '800' }}>
                  {o.label}: {'●'.repeat(dotCount(o.label))}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}

      <View style={s.tiles}>
        {item.options.map((opt) => {
          const isCorrect = opt.id === item.correctId;
          const state = solved && isCorrect ? 'correct' : picked === opt.id && !isCorrect ? 'wrong' : 'idle';
          return (
            <Pressable
              key={opt.id}
              focusable
              accessibilityRole="button"
              accessibilityLabel={`اختيار ${opt.label}`}
              accessibilityState={{ selected: state === 'correct' }}
              style={[
                s.tile,
                state === 'correct' && s.tileCorrect,
                state === 'wrong' && s.tileWrong,
                guided && isCorrect && !solved && s.tileGuided,
              ]}
              onPress={() => pick(opt.id)}
            >
              <Text style={{ fontSize: 40 * scale, fontWeight: '900', color: colors.text }}>
                {item.kind === 'letter' ? opt.label : toEasternDigits(opt.label)}
              </Text>
              {state === 'correct' ? (
                <Text style={{ fontSize: 18 * scale }}>🎉</Text>
              ) : guided && isCorrect && !solved ? (
                <Text style={{ fontSize: 16 * scale }}>👆</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {solved ? (
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.success, textAlign: 'center' }}>
          🎉 أحسنت يا بطل!
        </Text>
      ) : guided ? (
        <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.sky, textAlign: 'center' }}>
          انظر إلى الإصبع — المس البلاطة المضيئة 👆
        </Text>
      ) : picked !== null ? (
        <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.orange, textAlign: 'center' }}>
          قريب! انظر جيدًا وحاول مرة أخرى 💪
        </Text>
      ) : null}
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
  promptBox: { alignItems: 'center', gap: spacing.xs },
  hintBox: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.gold,
    padding: spacing.md,
    gap: spacing.xs,
  },
  dotRow: { flexDirection: 'row', gap: spacing.md, justifyContent: 'center', flexWrap: 'wrap' },
  tiles: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', flexWrap: 'wrap' },
  tile: {
    minWidth: 88,
    minHeight: 96,
    borderRadius: radii.card,
    borderWidth: 3,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.sm,
    gap: 2,
  },
  tileCorrect: { backgroundColor: colors.correctBg, borderColor: colors.success },
  tileWrong: { backgroundColor: colors.wrongBg, borderColor: colors.gentleWrong },
  tileGuided: { borderColor: colors.sky, backgroundColor: '#E0F2FE', borderWidth: 4 },
  seqRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
  seqCell: {
    minWidth: 64,
    minHeight: 64,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seqMissing: { borderColor: colors.orange, backgroundColor: colors.surfaceAlt },
  compareRow: { flexDirection: 'row', gap: spacing.md, justifyContent: 'center' },
  compareGroup: {
    flex: 1,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    padding: spacing.sm,
    alignItems: 'center',
    gap: spacing.xs,
  },
  compareObjects: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, justifyContent: 'center' },
});
