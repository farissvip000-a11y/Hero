// World growth (Design v3, motion-v3 §3): five stages — seed → sprout
// → flower → palm → house. Growth only; the world never shrinks.
import { StyleSheet, Text, View } from 'react-native';
import { radii, spacing, v3 } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { WORLD_GROWTH_STAGES, worldGrowthStage, type RecoveryStore } from '../../recovery/progress';

export function WorldGrowth({ store, compact = false }: { store: RecoveryStore; compact?: boolean }) {
  const scale = useTextScale();
  const stage = worldGrowthStage(store);
  const current = WORLD_GROWTH_STAGES[stage];
  return (
    <View
      style={s.wrap}
      accessibilityLabel={`نمو عالمك: ${current.titleAr}، المرحلة ${stage + 1} من ${WORLD_GROWTH_STAGES.length}`}
    >
      <View style={s.row}>
        {WORLD_GROWTH_STAGES.map((st, i) => (
          <View key={st.id} style={[s.stage, i === stage && s.stageNow]}>
            <Text style={{ fontSize: (compact ? 24 : 30) * scale, opacity: i <= stage ? 1 : 0.3 }}>
              {st.icon}
            </Text>
            {!compact ? (
              <Text
                style={{
                  fontSize: 12 * scale,
                  fontWeight: '900',
                  color: i <= stage ? v3.growthInk : '#475569',
                }}
              >
                {st.titleAr}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
      {!compact ? (
        <Text style={{ fontSize: 14 * scale, fontWeight: '800', color: v3.growthInk, textAlign: 'center' }}>
          عالمك ينمو مع كل إتقان — الآن: {current.titleAr} {current.icon}
        </Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    backgroundColor: v3.growthBg,
    borderRadius: radii.card,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  row: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs },
  stage: {
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 16,
    gap: 1,
  },
  stageNow: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: v3.sc1 },
});
