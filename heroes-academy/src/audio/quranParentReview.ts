// Parent-only listening path for the 3 ear-priority ayahs (meeting 005,
// Team 3): 77:13, 78:32, 79:4 stay 'pending' — the child gate
// (engine/audioGate.ts blocked-quran-unverified) silences them on every
// child surface, which also silenced Fariss's own listening buttons in
// ParentTools and deadlocked his ear gate.
//
// This narrow helper is the ONLY bypass, and it is deliberately tiny:
//  - allowlist of exactly the 3 priority keys (anything else refused),
//  - imported ONLY by the PIN-gated parent screen (ParentTools),
//  - plays the official-reciter clip itself (never TTS, never a
//    substitute), labeled pending in the UI,
//  - changes no status: approval remains Fariss's after listening.
// Team 1 owns audioGate/approval — this file does not edit them; it
// documents the coordination point for integration.
import { buildRepeatQueue, QuranQueuePlayer } from './quranQueue';

export const PARENT_REVIEW_AYAH_KEYS = [
  'quran_079_004', // النازعات 79:4
  'quran_077_013', // المرسلات 77:13
  'quran_078_032', // النبأ 78:32
] as const;

const ALLOWLIST = new Set<string>(PARENT_REVIEW_AYAH_KEYS);

let player: QuranQueuePlayer | null = null;

/** True only for the 3 ear-priority ayahs awaiting Fariss's listening. */
export function isParentReviewAyah(key: string): boolean {
  return ALLOWLIST.has(key);
}

/**
 * Play one ear-priority ayah for parent review. Returns false for any
 * key outside the allowlist (child surfaces must use the normal gate).
 */
export async function playParentReviewAyah(key: string): Promise<boolean> {
  if (!ALLOWLIST.has(key)) return false;
  if (!player) player = new QuranQueuePlayer();
  const played = await player.play(buildRepeatQueue([key], 1));
  return played === 1;
}

export function stopParentReviewAyah(): void {
  player?.stop();
}
