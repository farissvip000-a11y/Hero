// Game A — «ابحث عن الحرف» (GAMES_SPECS_01 §1): Ba-family letter hunt,
// L1–L5 adaptive ladder, fully visual (approved-audio layer later).
import { GameRound } from '../../../src/components/recovery/GameRound';
import { buildLetterRound } from '../../../src/engine/recoveryGames';

export default function LetterGame() {
  return (
    <GameRound
      titleAr="ابحث عن الحرف 🔤"
      skillId="ar-letter-ba"
      buildRound={(level, seed) => buildLetterRound(level, seed)}
    />
  );
}
