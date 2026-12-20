// Shared game-round driver: demo on first entry, items auto-advance,
// star segments fill with independent answers, ladder adapts invisibly,
// round stars land in starsBySkill (never deducted). Games feed
// practice evidence only — mastery stays with Tests A/B.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { DemoOverlay, GameEndScreen, RecoveryGameShell } from './GameShell';
import { GameItemView } from './GameItemView';
import {
  nextLadderLevel,
  roundStar,
  type GameItem,
  type ItemEvidence,
} from '../../engine/recoveryGames';
import {
  loadRecoveryStore,
  localDateString,
  saveRecoveryStore,
  type RecoveryStore,
} from '../../recovery/progress';
import { emptyStore } from '../../engine/recoveryProgress';

export function GameRound({
  titleAr,
  skillId,
  buildRound,
  pathStones,
}: {
  titleAr: string;
  skillId: string;
  buildRound: (level: number, seed: number) => GameItem[];
  /** Hero Path mode: lit stones across the top. */
  pathStones?: boolean;
}) {
  const scale = useTextScale();
  const [store, setStore] = useState<RecoveryStore>(emptyStore());
  const [items, setItems] = useState<GameItem[]>([]);
  const [index, setIndex] = useState(0);
  const [evidence, setEvidence] = useState<ItemEvidence[]>([]);
  const [demoVisible, setDemoVisible] = useState(true);
  const [finished, setFinished] = useState(false);
  const [starEarned, setStarEarned] = useState(false);
  const [roundsPlayed, setRoundsPlayed] = useState(0);
  const [resting, setResting] = useState(false);
  const levelRef = useRef(1);
  const recentRef = useRef<boolean[]>([]);
  const loadedRef = useRef(false);

  const startRound = useCallback(
    (fromStore: RecoveryStore, showDemo: boolean) => {
      const level = fromStore.gameLevels[skillId] ?? 1;
      levelRef.current = level;
      const seed = Date.now() % 100000 + roundsPlayed * 131;
      setItems(buildRound(level, seed));
      setIndex(0);
      setEvidence([]);
      setFinished(false);
      setStarEarned(false);
      setDemoVisible(showDemo);
    },
    [buildRound, roundsPlayed, skillId],
  );

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    void (async () => {
      const s = await loadRecoveryStore();
      setStore(s);
      startRound(s, true);
    })();
  }, [startRound]);

  const independentSoFar = evidence.filter((e) => e.firstTapCorrect).length;
  const current = items[index];

  async function onItemDone(ev: ItemEvidence) {
    const nextEvidence = [...evidence, ev];
    setEvidence(nextEvidence);
    recentRef.current = [...recentRef.current, ev.firstTapCorrect].slice(-4);

    if (index + 1 < items.length) {
      setIndex(index + 1);
      return;
    }

    // Round complete: persist star, ladder, same-day counts.
    const s = await loadRecoveryStore();
    const today = localDateString(new Date());
    const dayCounts: Record<string, number> = {};
    for (const e of nextEvidence) {
      const key = `${today}:${e.itemKey}`;
      dayCounts[e.itemKey] = s.gameItemDayCounts[key] ?? 0;
      s.gameItemDayCounts[key] = (s.gameItemDayCounts[key] ?? 0) + 1;
    }
    const { star } = roundStar(nextEvidence, dayCounts);
    if (star) {
      s.rewards.starsBySkill[skillId] = (s.rewards.starsBySkill[skillId] ?? 0) + 1;
      s.rewards.stars += 1;
    }
    s.gameLevels[skillId] = nextLadderLevel(levelRef.current, recentRef.current);
    const st = s.skillStates[skillId];
    if (st) {
      st.practiceTotal += nextEvidence.length;
      st.practiceCorrect += nextEvidence.filter((e) => e.firstTapCorrect).length;
      st.lastSeenAt = new Date().toISOString();
    }
    await saveRecoveryStore(s);
    setStore(s);
    setStarEarned(star);
    setFinished(true);
    const played = roundsPlayed + 1;
    setRoundsPlayed(played);
    if (played >= 3) setResting(true);
  }

  return (
    <View style={{ flex: 1 }}>
      <RecoveryGameShell
        titleAr={titleAr}
        starFilled={independentSoFar}
        starTotal={items.length || 6}
        onReplayDemo={() => setDemoVisible(true)}
      >
        <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          {pathStones && (
            <View style={s.pathRow} accessibilityLabel="حجارة طريق البطل">
              {items.map((_, i) => (
                <View key={i} style={[s.stone, i < index && s.stoneLit, i === index && s.stoneNow]}>
                  <Text style={{ fontSize: 20 * scale }}>{i < index ? '⭐' : i === index ? '🦸' : '🪨'}</Text>
                </View>
              ))}
              <Text style={{ fontSize: 24 * scale }}>🏠</Text>
            </View>
          )}
          {resting && finished ? (
            <View style={s.restCard}>
              <Text style={{ fontSize: 44 * scale, textAlign: 'center' }}>🌿🦸</Text>
              <Text style={{ fontSize: 20 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
                وقت راحة يا بطل
              </Text>
              <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center', lineHeight: 23 * scale }}>
                لعبت ٣ جولات رائعة. خذ نفسًا واشرب ماء، ثم عد متى شئت.
              </Text>
              <GameEndScreen
                starEarned={starEarned}
                starFilled={independentSoFar}
                starTotal={items.length || 6}
                onReplay={() => {
                  setResting(false);
                  setRoundsPlayed(0);
                  startRound(store, false);
                }}
              />
            </View>
          ) : finished ? (
            <GameEndScreen
              starEarned={starEarned}
              starFilled={independentSoFar}
              starTotal={items.length || 6}
              onReplay={() => startRound(store, false)}
            />
          ) : current ? (
            <GameItemView
              item={current}
              itemKey={`${skillId}-${roundsPlayed}-${index}`}
              onDone={(ev) => void onItemDone(ev)}
            />
          ) : (
            <Text style={{ fontSize: 18 * scale, color: colors.muted, textAlign: 'center' }}>جاري التحضير…</Text>
          )}
        </ScrollView>
      </RecoveryGameShell>
      {current && (
        <DemoOverlay
          visible={demoVisible}
          correctLabel={current.options.find((o) => o.id === current.correctId)?.label ?? ''}
          options={current.options.map((o) => o.label)}
          onDone={() => setDemoVisible(false)}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  pathRow: { flexDirection: 'row', gap: spacing.xs, justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' },
  stone: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stoneLit: { backgroundColor: '#FEF3C7', borderColor: colors.gold },
  stoneNow: { borderColor: colors.violet, borderWidth: 3 },
  restCard: { gap: spacing.md },
});
