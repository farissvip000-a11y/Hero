// Visual renderer for Recovery lesson visuals (Role 5 RecoveryVisual).
// Every teach step works fully without audio: big glyphs, harakat cards,
// tap-to-count objects with numbers, ten-frame, sequences. Math numerals
// render Eastern Arabic (٠١٢٣ — math4.pdf standard).
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { colors, radii, spacing } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { toEasternDigits } from '../../recovery/progress';
import { bigLetterIsTarget, harakaTargetIndex, scatterRects } from '../../engine/recoveryGuards';
import type { RecoveryVisual } from './lessons';
import { isApprovedClip, isMachineVerifiedQuranClip } from '../../audio/approval';
import { parseQuranKey, queueForAyah, sharedQuranPlayer } from '../../audio/quranQueue';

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
    case 'big-letter': {
      // QA-014: target=true marks the model letter («المس الحرف المماثل») —
      // render it lit inside a target frame, never as a plain glyph.
      const isTarget = bigLetterIsTarget(visual);
      return (
        <View style={s.center} accessibilityLabel={isTarget ? `الحرف الهدف ${visual.glyph ?? ''}` : `حرف ${visual.glyph ?? ''} كبير`}>
          <View style={isTarget ? s.bigTargetFrame : undefined}>
            <Text style={{ fontSize: 120 * scale, fontWeight: '900', color: colors.violet, lineHeight: 140 * scale }}>
              {visual.glyph}
            </Text>
          </View>
          {isTarget && (
            <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.violet }}>
              ⭐ هذا هو الحرف — ابحث عن مثله
            </Text>
          )}
          {visual.highlight === 'dot-below' && (
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.orange }}>
              👇 نقطة واحدة تحت الحرف
            </Text>
          )}
        </View>
      );
    }
    case 'harakat-cards': {
      const forms = visual.forms ?? (visual.harakat ?? []).map((h) => `${visual.glyph ?? ''}${HARAKA_FORMS[h] ?? ''}`);
      // QA-014: the lit haraka named by visual.target must actually light up.
      return <HarakatCards forms={forms} targetIndex={harakaTargetIndex(visual)} resetKey={resetKey} interactive={interactive} />;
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
      return <TenFrame emoji={visual.emoji ?? '⭐'} count={visual.count ?? 0} resetKey={resetKey} interactive={interactive} />;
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
    case 'quran-ayahs': {
      // Verbatim Tanzil ayahs, one row each (meeting 005 Team 3: tap a
      // row to hear that ayah; the playing ayah highlights; a pending
      // ear-priority ayah is honest text-only «قريبًا» — never TTS).
      return <QuranAyahsView ayahs={visual.ayahs ?? []} interactive={interactive} />;
    }
    case 'hadith-card': {
      // Verbatim hadith text with its takhrij always shown beneath it.
      return (
        <View style={{ gap: spacing.xs, alignItems: 'stretch' }}>
          <Text style={{ fontSize: 20 * scale, fontWeight: '700', color: colors.text, textAlign: 'center', lineHeight: 31 * scale }}>
            {visual.text ?? ''}
          </Text>
          {visual.takhrijAr ? (
            <Text style={{ fontSize: 14 * scale, fontWeight: '700', color: colors.muted, textAlign: 'center' }}>
              {visual.takhrijAr}
            </Text>
          ) : null}
        </View>
      );
    }
    case 'word-meanings': {
      const words = visual.words ?? [];
      return (
        <View style={{ gap: spacing.xs, alignItems: 'stretch' }}>
          {words.map((w, i) => (
            <Text key={i} style={{ fontSize: 19 * scale, color: colors.text, textAlign: 'center', lineHeight: 29 * scale }}>
              <Text style={{ fontWeight: '900' }}>{w.wordAr}</Text>
              {' : '}
              {w.meaningAr}
            </Text>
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

function QuranAyahsView({
  ayahs,
  interactive,
}: {
  ayahs: { n: number; text: string; audioKey: string }[];
  interactive: boolean;
}) {
  const scale = useTextScale();
  const [currentKey, setCurrentKey] = useState<string | null>(
    sharedQuranPlayer.current?.key ?? null,
  );
  useEffect(() => {
    const unsub = sharedQuranPlayer.subscribe((e) => {
      setCurrentKey(e.type === 'item' ? e.item.key : null);
    });
    return unsub;
  }, []);
  return (
    <View style={{ gap: spacing.xs, alignItems: 'stretch' }}>
      {ayahs.map((a) => {
        const playable = isApprovedClip(a.audioKey) || isMachineVerifiedQuranClip(a.audioKey);
        const isCurrent = currentKey === a.audioKey;
        const rowStyle = [
          s.ayahRow,
          isCurrent && s.ayahRowCurrent,
          !playable && s.ayahRowPending,
        ];
        const content = (
          <Text
            style={{
              fontSize: 21 * scale,
              fontWeight: isCurrent ? '900' : '700',
              color: colors.text,
              textAlign: 'center',
              lineHeight: 32 * scale,
            }}
          >
            {isCurrent ? '🔊 ' : ''}
            {a.text} ﴿{toEasternDigits(a.n)}﴾
            {!playable ? ' · التلاوة قريبًا' : ''}
          </Text>
        );
        if (!interactive || !playable) {
          return (
            <View
              key={a.n}
              style={rowStyle}
              accessibilityLabel={
                playable
                  ? `الآية ${toEasternDigits(a.n)}`
                  : `الآية ${toEasternDigits(a.n)}: التلاوة بصوت القارئ قريبًا`
              }
            >
              {content}
            </View>
          );
        }
        return (
          <Pressable
            key={a.n}
            focusable
            accessibilityRole="button"
            accessibilityLabel={`اسمع الآية ${toEasternDigits(a.n)} بصوت القارئ`}
            accessibilityState={{ selected: isCurrent }}
            style={rowStyle}
            onPress={() => {
              const parsed = parseQuranKey(a.audioKey);
              if (!parsed) return;
              void sharedQuranPlayer.play(
                queueForAyah(parsed.surah, parsed.ayah, 1, {
                  isPlayable: (k) => isApprovedClip(k) || isMachineVerifiedQuranClip(k),
                }),
              );
            }}
          >
            {content}
          </Pressable>
        );
      })}
    </View>
  );
}

function HarakatCards({
  forms,
  targetIndex,
  resetKey,
  interactive,
}: {
  forms: string[];
  targetIndex: number;
  resetKey: string;
  interactive: boolean;
}) {
  const scale = useTextScale();
  const [tapped, setTapped] = useState<boolean[]>(() => forms.map(() => false));
  useEffect(() => {
    setTapped(forms.map(() => false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);
  return (
    <View style={s.row}>
      {forms.map((form, i) => {
        const isTarget = i === targetIndex;
        const cardStyle = [
          s.glyphCard,
          isTarget && s.glyphCardTarget,
          tapped[i] && s.glyphCardDone,
        ];
        const content = (
          <>
            <Text style={{ fontSize: 52 * scale, fontWeight: '900', color: colors.text }}>{form}</Text>
            {isTarget ? (
              <Text style={{ fontSize: 15 * scale, color: colors.violet, fontWeight: '900' }}>⭐ المضاءة</Text>
            ) : tapped[i] ? (
              <Text style={{ fontSize: 16 * scale, color: colors.success, fontWeight: '800' }}>✓</Text>
            ) : null}
          </>
        );
        // QA-015: a non-interactive card is a plain View with pointerEvents
        // none — it can never swallow a tap meant for its parent option.
        if (!interactive) {
          return (
            <View
              key={`${resetKey}-${i}`}
              pointerEvents="none"
              accessibilityLabel={isTarget ? `الحركة المضاءة ${form}` : form}
              style={cardStyle}
            >
              {content}
            </View>
          );
        }
        return (
          <Pressable
            key={`${resetKey}-${i}`}
            focusable
            accessibilityRole="button"
            accessibilityLabel={isTarget ? `الحركة المضاءة ${form}` : `المس ${form}`}
            accessibilityState={{ selected: !!tapped[i] || isTarget }}
            style={cardStyle}
            onPress={() => setTapped((p) => p.map((v, j) => (j === i ? true : v)))}
          >
            {content}
          </Pressable>
        );
      })}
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
  const { width: screenW } = useWindowDimensions();
  const [tapped, setTapped] = useState<boolean[]>(() => Array.from({ length: count }, () => false));
  useEffect(() => {
    setTapped(Array.from({ length: count }, () => false));
  }, [resetKey, count]);
  const tappedCount = tapped.filter(Boolean).length;
  const ordinal = (i: number) => toEasternDigits(tapped.slice(0, i + 1).filter(Boolean).length);
  const tapHint = tapMode && interactive ? (
    <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: tappedCount === count ? colors.success : colors.muted }}>
      {tappedCount === count
        ? `أحسنت! عددت ${toEasternDigits(count)} 🎉`
        : `المس كل واحد لعدّه — ${toEasternDigits(tappedCount)} من ${toEasternDigits(count)}`}
    </Text>
  ) : null;
  if (positions && positions.length === count) {
    // QA-013: FIXED pixel box — a percentage box inside a centred option
    // card shrink-wrapped to one cell and collapsed every x together.
    // scatterRects honours the data fractions with zero cell overlaps.
    const boxW = Math.min(320, Math.max(240, screenW - 96));
    const rects = scatterRects(positions, boxW, boxW);
    return (
      <View style={s.center}>
        <View style={[s.scatterBox, { width: boxW, height: boxW }]} accessibilityLabel={`مجموعة من ${count}`}>
          {rects.map((r, i) => {
            const cellStyle = [
              s.scatterCell,
              { left: r.left, top: r.top, width: r.size, height: r.size },
              tapped[i] && s.countCellDone,
            ];
            const content = (
              <>
                <Text style={{ fontSize: Math.round(r.size * 0.62) * scale }}>{emoji}</Text>
                {tapped[i] ? (
                  <Text style={{ fontSize: 13 * scale, fontWeight: '900', color: colors.success }}>{ordinal(i)}</Text>
                ) : null}
              </>
            );
            if (!interactive) {
              return (
                <View key={`${resetKey}-${i}`} pointerEvents="none" style={cellStyle}>
                  {content}
                </View>
              );
            }
            return (
              <Pressable
                key={`${resetKey}-${i}`}
                focusable
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`المس ${emoji} رقم ${i + 1}`}
                accessibilityState={{ selected: !!tapped[i] }}
                style={cellStyle}
                onPress={() => setTapped((p) => p.map((v, j) => (j === i ? true : v)))}
              >
                {content}
              </Pressable>
            );
          })}
        </View>
        {tapHint}
      </View>
    );
  }
  return (
    <View style={s.center}>
      <View style={s.row}>
        {Array.from({ length: count }, (_, i) => {
          const content = (
            <>
              <Text style={{ fontSize: 36 * scale }}>{emoji}</Text>
              {tapped[i] ? (
                <Text style={{ fontSize: 17 * scale, fontWeight: '900', color: colors.success }}>{ordinal(i)}</Text>
              ) : null}
            </>
          );
          if (!interactive) {
            return (
              <View key={`${resetKey}-${i}`} pointerEvents="none" style={s.countCell}>
                {content}
              </View>
            );
          }
          return (
            <Pressable
              key={`${resetKey}-${i}`}
              focusable
              accessibilityRole="button"
              accessibilityLabel={`المس ${emoji} رقم ${i + 1}`}
              accessibilityState={{ selected: !!tapped[i] }}
              style={[s.countCell, tapped[i] && s.countCellDone]}
              onPress={() => setTapped((p) => p.map((v, j) => (j === i ? true : v)))}
            >
              {content}
            </Pressable>
          );
        })}
      </View>
      {tapHint}
    </View>
  );
}

function TenFrame({
  emoji,
  count,
  resetKey,
  interactive,
}: {
  emoji: string;
  count: number;
  resetKey: string;
  interactive: boolean;
}) {
  const scale = useTextScale();
  const [filled, setFilled] = useState(0);
  useEffect(() => setFilled(0), [resetKey]);
  // QA-016: a test prompt shows the quantity statically — no tapping,
  // and no caption that would hand the child the count.
  const shown = interactive ? filled : count;
  return (
    <View style={s.center}>
      <View style={s.tenFrame} accessibilityLabel={`إطار عشرة فيه ${count}`}>
        {Array.from({ length: 10 }, (_, i) => {
          const cellStyle = [s.tenCell, i < shown && s.tenCellFilled];
          const content = <Text style={{ fontSize: 26 * scale }}>{i < shown ? emoji : '·'}</Text>;
          if (!interactive) {
            return (
              <View key={`${resetKey}-${i}`} pointerEvents="none" style={cellStyle}>
                {content}
              </View>
            );
          }
          return (
            <Pressable
              key={`${resetKey}-${i}`}
              focusable
              accessibilityRole="button"
              accessibilityLabel={`خانة ${i + 1}`}
              style={cellStyle}
              onPress={() => setFilled(Math.min(count, i + 1))}
            >
              {content}
            </Pressable>
          );
        })}
      </View>
      {interactive ? (
        <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text }}>
          عندنا {toEasternDigits(filled)} — المس الخانات حتى {toEasternDigits(count)}
        </Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', gap: spacing.sm },
  ayahRow: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  ayahRowCurrent: { borderColor: colors.success, backgroundColor: colors.correctBg },
  ayahRowPending: { backgroundColor: colors.surfaceAlt },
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
  // QA-013: fixed pixel size set inline (width/height) — never a
  // percentage that shrink-wraps inside a centred option card.
  scatterBox: { position: 'relative', alignSelf: 'center' },
  scatterCell: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    padding: 1,
  },
  bigTargetFrame: {
    borderWidth: 4,
    borderColor: colors.violet,
    backgroundColor: '#EDE9FE',
    borderRadius: radii.card,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignItems: 'center',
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
