// Game C — «طريق البطل» (GAMES_SPECS_01 §3): mixed review stones
// reusing Game A/B mechanics. Stone priority: due reviews → weak
// skills → new practice. Stones only light up, never go dark.
import { useEffect, useState } from 'react';
import { GameRound } from '../../../src/components/recovery/GameRound';
import { buildStoneItem, pickReviewStones, type GameItem } from '../../../src/engine/recoveryGames';
import {
  getSkillState,
  isReviewDue,
  loadRecoveryStore,
  needsParentSupport,
} from '../../../src/recovery/progress';

export default function HeroPathGame() {
  const [stones, setStones] = useState<GameItem[] | null>(null);

  useEffect(() => {
    void (async () => {
      const s = await loadRecoveryStore();
      const now = new Date();
      const ar = getSkillState(s, 'ar-letter-ba');
      const ma = getSkillState(s, 'ma-count-1-10');
      const picks = pickReviewStones([
        {
          skillId: 'ar-letter-ba',
          game: 'letter',
          level: s.gameLevels['ar-letter-ba'] ?? 1,
          reviewDue: isReviewDue(ar, now),
          weak: needsParentSupport(ar) || ar.consecutiveFails > 0,
          started: ar.status !== 'not-started',
        },
        {
          skillId: 'ma-count-1-10',
          game: 'count',
          level: s.gameLevels['ma-count-1-10'] ?? 1,
          reviewDue: isReviewDue(ma, now),
          weak: needsParentSupport(ma) || ma.consecutiveFails > 0,
          started: ma.status !== 'not-started',
        },
      ]);
      setStones(picks.map((p, i) => buildStoneItem(p, 4242 + i * 97)));
    })();
  }, []);

  if (!stones) return null;
  return (
    <GameRound
      titleAr="طريق البطل 🛤️"
      skillId="ar-letter-ba"
      pathStones
      buildRound={() => stones}
    />
  );
}
