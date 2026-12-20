// Game B — «قطار العدّ» (GAMES_SPECS_01 §2): count 1–10 wagons,
// tap-counting, sequences, comparison. Eastern Arabic numerals.
import { GameRound } from '../../../src/components/recovery/GameRound';
import { buildCountRound } from '../../../src/engine/recoveryGames';

export default function CountGame() {
  return (
    <GameRound
      titleAr="قطار العدّ 🚆"
      skillId="ma-count-1-10"
      buildRound={(level, seed) => buildCountRound(level, seed)}
    />
  );
}
