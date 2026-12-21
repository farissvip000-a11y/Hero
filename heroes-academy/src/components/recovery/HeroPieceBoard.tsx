// Hero piece board (Design v3, unlock-v3): 12 named pieces — unlocked
// colored, the next piece glowing as a clear goal, locked pieces with
// a lock. Pieces unlock by mastery only and are never lost. The glow
// pulse stops under reduced-motion (same information, no motion).
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';
import { colors, radii, spacing, v3 } from '../../theme/colors';
import { useTextScale } from '../hooks';
import {
  HERO_PIECES,
  isPieceUnlocked,
  nextPiece,
  toEasternDigits,
  unlockedPieceCount,
  type RecoveryStore,
} from '../../recovery/progress';

export function HeroPieceBoard({
  store,
  columns = 4,
  highlightId,
}: {
  store: RecoveryStore;
  columns?: number;
  highlightId?: string;
}) {
  const scale = useTextScale();
  const next = nextPiece(store);
  const count = unlockedPieceCount(store);
  const pulse = useRef(new Animated.Value(1)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (alive) setReduceMotion(v);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.05, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  return (
    <View style={s.wrap}>
      <Text
        accessibilityRole="header"
        style={{ fontSize: 22 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}
      >
        🧩 قطع البطل — {toEasternDigits(count)} من {toEasternDigits(HERO_PIECES.length)}
      </Text>
      <View style={s.board}>
        {HERO_PIECES.map((piece) => {
          const unlocked = isPieceUnlocked(store, piece);
          const isNext = next?.id === piece.id;
          const highlighted = highlightId === piece.id;
          const cell = (
            <View
              style={[
                s.piece,
                unlocked ? s.pieceGot : isNext ? s.pieceNext : s.pieceLocked,
                highlighted && s.pieceHighlight,
              ]}
              accessibilityLabel={
                unlocked
                  ? `${piece.titleAr} — مفتوحة`
                  : isNext
                    ? `${piece.titleAr} — القطعة التالية، تُفتح بالإتقان`
                    : `${piece.titleAr} — مقفلة، تُفتح بالإتقان`
              }
            >
              <Text style={{ fontSize: 30 * scale, opacity: unlocked ? 1 : isNext ? 0.85 : 0.45 }}>
                {piece.icon}
              </Text>
              <Text
                style={{
                  fontSize: 13 * scale,
                  fontWeight: '900',
                  textAlign: 'center',
                  // Locked ink #475569: #64748B measured 4.34:1 on the
                  // locked bg in rendered DOM (below AA 4.5) — darkened.
                  color: unlocked ? v3.pieceGotInk : isNext ? v3.pieceNextInk : '#475569',
                }}
              >
                {unlocked ? piece.titleAr : isNext ? 'التالي ✨' : `🔒 ${piece.titleAr}`}
              </Text>
            </View>
          );
          return (
            <View key={piece.id} style={{ width: `${100 / columns}%`, padding: 4 }}>
              {isNext && !reduceMotion ? (
                <Animated.View style={{ transform: [{ scale: pulse }] }}>{cell}</Animated.View>
              ) : (
                cell
              )}
            </View>
          );
        })}
      </View>
      <Text style={{ fontSize: 14 * scale, fontWeight: '800', color: v3.growthInk, textAlign: 'center' }}>
        كل قطعة تُفتح بالإتقان فقط ولا تُفقد أبدًا
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: spacing.sm },
  board: { flexDirection: 'row', flexWrap: 'wrap' },
  piece: {
    minHeight: 88,
    borderRadius: 20,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 4,
    gap: 2,
  },
  pieceGot: { backgroundColor: v3.pieceGotBg, borderColor: v3.ar1 },
  pieceNext: { backgroundColor: v3.pieceNextBg, borderColor: v3.goldDeep, borderStyle: 'dashed' },
  pieceLocked: { backgroundColor: '#F1F5F9', borderColor: colors.border },
  pieceHighlight: { borderColor: v3.gold, borderWidth: 5 },
});
