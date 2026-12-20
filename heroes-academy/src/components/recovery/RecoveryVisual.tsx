// Visual renderer for Recovery lesson visuals (Role 5 RecoveryVisual).
// Every teach step works fully without audio: big glyphs, harakat cards,
// tap-to-count objects with numbers, ten-frame, sequences. Math numerals
// render Eastern Arabic (٠١٢٣ — math4.pdf standard).
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { toEasternDigits } from '../../recovery/progress';
import type { RecoveryVisual } from './lessons';

const HARAKA_FORMS: Record<string, string> = { fatha: 'َ', kasra: 'ِ', damma: 'ُ' };

export function RecoveryVisualView({
  visual,
  resetKey,
  interactive = true,
}: {
  visual?: RecoveryVisual;
  resetKey: string;
  interactive?: boolean;
}) {
  const scale = useTextScale();
  if (!visual) return null;
  switch (visual.kind) {
    case 'big-letter':
      return (
        <View style={s.center} accessibilityLabel={`حرف ${visual.glyph ?? ''} كبير`}>
          <Text style={{ fontSize: 120 * scale, fontWeight: '900', color: colors.violet, lineHeight: 140 * scale }}>
            {visual.glyph}
          </Text>
          {visual.highlight === 'dot-below' && (
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.orange }}>
              👇 نقطة واحدة تحت الحرف
            </Text>
          )}
        </View>
      );
    case 'harakat-cards': {
      const forms = visual.forms ?? (visual.harakat ?? []).map((h) => `${visual.glyph ?? ''}${HARAKA_FORMS[h] ?? ''}`);
      return <HarakatCards forms={forms} resetKey={resetKey} interactive={interactive} />;
    }
    case 'word-picture':
      return (
        <View style={s.center}>
          <Text style={{ fontSize: 72 * scale }}>{visual.emoji ?? '🖼️'}</Text>
          <Text style={{ fontSize: 44 * scale, fontWeight: '900', color: colors.text }}>
            {highlightFirst(visual.wordAr ?? '')}
          </Text>
          {visual.highlight === 'initial-ba' && (
            <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.orange }}>
              الحرف الأول ملوّن — إنه الباء
            </Text>
          )}
        </View>
      );
    case 'word-complete':
      return (
        <View style={s.center}>
          <Text style={{ fontSize: 56 * scale, fontWeight: '900', color: colors.text }}>
            {visual.wordAr ?? ''}
          </Text>
        </View>
      );
    case 'dot-compare': {
      const glyphs = visual.glyphs ?? [];
      const dots = visual.counts ?? visual.dots ?? [];
      return (
        <View style={s.row}>
          {glyphs.map((g, i) => (
            <View key={`${resetKey}-${i}`} style={[s.glyphCard, g === 'ب' && s.glyphCardTarget]}>
              <Text style={{ fontSize: 56 * scale, fontWeight: '900', color: colors.text }}>{g}</Text>
              <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.orange }}>
                {'●'.repeat(dots[i] ?? 0)} {toEasternDigits(dots[i] ?? 0)}
              </Text>
              <Text style={{ fontSize: 13 * scale, color: colors.muted }}>
                {i === 0 ? 'أسفل' : 'أعلى'}
              </Text>
            </View>
          ))}
        </View>
      );
    }
    case 'count-objects':
      return (
        <CountObjects
          emoji={visual.emoji ?? '⭐'}
          count={visual.count ?? 0}
          resetKey={resetKey}
          interactive={interactive && (visual.interactive === 'tap-count' || visual.tapToCount === true)}
          tapMode={visual.interactive === 'tap-count' || visual.tapToCount === true}
          positions={visual.positions}
        />
      );
    case 'ten-frame':
      return <TenFrame emoji={visual.emoji ?? '⭐'} count={visual.count ?? 0} resetKey={resetKey} />;
    case 'numeral-groups':
      return (
        <View style={s.center}>
          <Text style={{ fontSize: 72 * scale, fontWeight: '900', color: colors.sky }}>
            {visual.labelAr ?? toEasternDigits(visual.numeral ?? visual.value ?? visual.count ?? 0)}
          </Text>
          <CountObjects
            emoji={visual.emoji ?? '⭐'}
            count={visual.numeral ?? visual.value ?? visual.count ?? 0}
            resetKey={resetKey}
            interactive={interactive}
            tapMode={false}
          />
        </View>
      );
    case 'sequence': {
      const items = visual.items ?? [];
      return (
        <View style={s.row} accessibilityLabel="تسلسل أرقام">
          {items.map((n, i) => (
            <View key={`${resetKey}-${i}`} style={[s.seqCell, n === null && s.seqMissing]}>
              <Text style={{ fontSize: 30 * scale, fontWeight: '900', color: n === null ? colors.orange : colors.text }}>
                {n === null ? '؟' : toEasternDigits(n)}
              </Text>
            </View>
          ))}
        </View>
      );
    }
    case 'word-letters': {
      const letters = visual.letters ?? [];
      return (
        <View style={s.center}>
          {visual.emoji ? <Text style={{ fontSize: 56 * scale }}>{visual.emoji}</Text> : null}
          <Text style={{ fontSize: 40 * scale, fontWeight: '900', color: colors.text }}>{visual.wordAr ?? ''}</Text>
          <View style={s.row}>
            {letters.map((l, i) => (
              <View key={`${resetKey}-${i}`} style={s.seqCell}>
                <Text style={{ fontSize: 30 * scale, fontWeight: '900', color: colors.text }}>{l}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    }
    case 'compare-groups': {
      const groups = visual.groups ?? [];
      return (
        <View style={s.row}>
          {groups.map((g, gi) => (
            <View key={`${resetKey}-${gi}`} style={s.compareGroup}>
              <View style={s.compareObjects}>
                {Array.from({ length: g.count }, (_, i) => (
                  <Text key={i} style={{ fontSize: (g.size === 'big' ? 34 : 24) * scale }}>
                    {visual.emoji ?? '🥭'}
                  </Text>
                ))}
              </View>
            </View>
          ))}
        </View>
      );
    }
    default:
      return (
        <View style={s.center}>
          <Text style={{ fontSize: 56 * scale }}>{visual.emoji ?? '⭐'}</Text>
          {visual.glyph ? (
            <Text style={{ fontSize: 56 * scale, fontWeight: '900', color: colors.text }}>{visual.glyph}</Text>
          ) : null}
        </View>
      );
  }
}

function highlightFirst(word: string): string {
  return word;
}

function HarakatCards({ forms, resetKey, interactive }: { forms: string[]; resetKey: string; interactive: boolean }) {
  const scale = useTextScale();
  const [tapped, setTapped] = useState<boolean[]>(() => forms.map(() => false));
  useEffect(() => {
    setTapped(forms.map(() => false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);
  return (
    <View style={s.row}>
      {forms.map((form, i) => (
        <Pressable
          key={`${resetKey}-${i}`}
          focusable={interactive}
          accessibilityRole="button"
          accessibilityLabel={`المس ${form}`}
          accessibilityState={{ selected: !!tapped[i] }}
          style={[s.glyphCard, tapped[i] && s.glyphCardDone]}
          onPress={() => interactive && setTapped((p) => p.map((v, j) => (j === i ? true : v)))}
        >
          <Text style={{ fontSize: 52 * scale, fontWeight: '900', color: colors.text }}>{form}</Text>
          {tapped[i] ? <Text style={{ fontSize: 16 * scale, color: colors.success, fontWeight: '800' }}>✓</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

export function CountObjects({
  emoji,
  count,
  resetKey,
  interactive,
  tapMode,
  positions,
}: {
  emoji: string;
  count: number;
  resetKey: string;
  interactive: boolean;
  tapMode: boolean;
  positions?: [number, number][];
}) {
  const scale = useTextScale();
  const [tapped, setTapped] = useState<boolean[]>(() => Array.from({ length: count }, () => false));
  useEffect(() => {
    setTapped(Array.from({ length: count }, () => false));
  }, [resetKey, count]);
  const tappedCount = tapped.filter(Boolean).length;
  if (positions && positions.length === count) {
    return (
      <View style={s.center}>
        <View style={s.scatterBox} accessibilityLabel={`مجموعة من ${count}`}>
          {positions.map(([x, y], i) => (
            <Pressable
              key={`${resetKey}-${i}`}
              focusable={interactive}
              accessibilityRole="button"
              accessibilityLabel={`المس ${emoji} رقم ${i + 1}`}
              accessibilityState={{ selected: !!tapped[i] }}
              style={[s.scatterCell, { left: `${Math.min(88, x * 100)}%`, top: `${Math.min(84, y * 100)}%` }, tapped[i] && s.countCellDone]}
              onPress={() => interactive && setTapped((p) => p.map((v, j) => (j === i ? true : v)))}
            >
              <Text style={{ fontSize: 30 * scale }}>{emoji}</Text>
              {tapped[i] ? (
                <Text style={{ fontSize: 15 * scale, fontWeight: '900', color: colors.success }}>
                  {toEasternDigits(tapped.slice(0, i + 1).filter(Boolean).length)}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
        {tapMode && (
          <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: tappedCount === count ? colors.success : colors.muted }}>
            {tappedCount === count ? `أحسنت! عددت ${toEasternDigits(count)} 🎉` : `المس كل واحد لعدّه — ${toEasternDigits(tappedCount)} من ${toEasternDigits(count)}`}
          </Text>
        )}
      </View>
    );
  }
  return (
    <View style={s.center}>
      <View style={s.row}>
        {Array.from({ length: count }, (_, i) => (
          <Pressable
            key={`${resetKey}-${i}`}
            focusable={interactive}
            accessibilityRole="button"
            accessibilityLabel={`المس ${emoji} رقم ${i + 1}`}
            accessibilityState={{ selected: !!tapped[i] }}
            style={[s.countCell, tapped[i] && s.countCellDone]}
            onPress={() => interactive && setTapped((p) => p.map((v, j) => (j === i ? true : v)))}
          >
            <Text style={{ fontSize: 36 * scale }}>{emoji}</Text>
            {tapped[i] ? (
              <Text style={{ fontSize: 17 * scale, fontWeight: '900', color: colors.success }}>
                {toEasternDigits(tapped.slice(0, i + 1).filter(Boolean).length)}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </View>
      {tapMode && (
        <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: tappedCount === count ? colors.success : colors.muted }}>
          {tappedCount === count
            ? `أحسنت! عددت ${toEasternDigits(count)} 🎉`
            : `المس كل واحد لعدّه — ${toEasternDigits(tappedCount)} من ${toEasternDigits(count)}`}
        </Text>
      )}
    </View>
  );
}

function TenFrame({ emoji, count, resetKey }: { emoji: string; count: number; resetKey: string }) {
  const scale = useTextScale();
  const [filled, setFilled] = useState(0);
  useEffect(() => setFilled(0), [resetKey]);
  return (
    <View style={s.center}>
      <View style={s.tenFrame}>
        {Array.from({ length: 10 }, (_, i) => (
          <Pressable
            key={`${resetKey}-${i}`}
            focusable
            accessibilityRole="button"
            accessibilityLabel={`خانة ${i + 1}`}
            style={[s.tenCell, i < filled && s.tenCellFilled]}
            onPress={() => setFilled(Math.min(count, i + 1))}
          >
            <Text style={{ fontSize: 26 * scale }}>{i < filled ? emoji : '·'}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text }}>
        عندنا {toEasternDigits(filled)} — المس الخانات حتى {toEasternDigits(count)}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center', alignItems: 'center' },
  glyphCard: {
    minWidth: 88,
    minHeight: 104,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    padding: spacing.sm,
    gap: 2,
  },
  glyphCardTarget: { borderColor: colors.violet, backgroundColor: '#EDE9FE' },
  glyphCardDone: { backgroundColor: colors.correctBg, borderColor: colors.success },
  countCell: {
    minWidth: 64,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    padding: spacing.xs,
  },
  countCellDone: { backgroundColor: colors.correctBg, borderColor: colors.success },
  seqCell: {
    minWidth: 64,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  seqMissing: { borderColor: colors.orange, backgroundColor: colors.surfaceAlt },
  tenFrame: { flexDirection: 'row', flexWrap: 'wrap', width: 5 * 64 + 4 * 8, gap: 8, justifyContent: 'center' },
  tenCell: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  tenCellFilled: { backgroundColor: '#E0F2FE', borderColor: colors.sky },
  scatterBox: { width: '100%', maxWidth: 360, height: 240, position: 'relative' },
  scatterCell: {
    position: 'absolute',
    minWidth: 52,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    padding: 2,
  },
  compareGroup: {
    flex: 1,
    minWidth: 120,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    padding: spacing.sm,
    alignItems: 'center',
  },
  compareObjects: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, justifyContent: 'center' },
});
