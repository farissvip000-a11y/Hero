// Audio lifecycle gate (MAX program, deputy charter Cycle 001).
//
// Charter lifecycle states: pending / needs-correction / re-recorded /
// approved / rejected. Rules enforced here:
//  - A clip whose recorded audio speaks a DIFFERENT text than the lesson
//    displays (text-mismatch) is BLOCKED: it must never play to a child.
//    Detected for poem clips re-timed against restored book texts
//    (timings entry: textVersion >= 2 + alignmentMethod
//    'estimated-proportional' + reviewStatus 'needs_review' means the
//    audio still speaks the pre-restoration invented verse).
//  - Published Recovery lessons may use APPROVED clips only; pending
//    clips are unusable there (no device-TTS substitution either).
//  - Legacy trial surfaces keep pending clips playable EXCEPT blocked
//    ones, until their lessons migrate to the approved-only gate.
//  - Quran exception (director decision under Fariss's bypass rule
//    «اتجاوزها لو اجتمعت دقتها», 2026-12-20): an official-reciter clip
//    whose ayah match converged under machine verification (reciter
//    source + ayah-match verification + hashes + attribution) carries
//    review status 'machine-verified' and plays in TRIAL lessons only,
//    labeled «تحقق آلي — قبول فارس معلّق». It is NOT 'approved': Fariss's
//    listening acceptance remains his. Non-Quran clips can never use
//    this path — their acceptability is decided by Fariss's ear alone.
//  - Quran hard ban (Fariss 19:27): a quran_* clip that is neither
//    human-approved nor machine-verified is BLOCKED everywhere — no
//    pending/synthetic Quran audio can reach a child on any surface.
//
// Pure logic only (no JSON imports) so tests can cover it; the data
// wiring lives in src/audio/approval.ts.

export type CharterAudioState =
  | 'pending'
  | 'needs-correction'
  | 're-recorded'
  | 'approved'
  | 'rejected';

export type ClipUsability =
  | 'approved'
  | 'machine-verified-quran'
  | 'pending'
  | 'blocked-text-mismatch'
  | 'blocked-quran-unverified'
  | 'missing';

/** Quran recitation clips are keyed quran_<surah>_<ayah>. */
export function isQuranClipKey(key: string): boolean {
  return key.startsWith('quran_');
}

/**
 * True only for an official-reciter Quran clip carrying the converged
 * machine-verification status. The status is meaningless (and ignored)
 * on non-Quran keys by design.
 */
export function isMachineVerifiedQuran(key: string, reviewStatus: string | undefined): boolean {
  return isQuranClipKey(key) && reviewStatus === 'machine-verified';
}

export interface TimingGateMeta {
  reviewStatus?: string;
  alignmentMethod?: string;
  textVersion?: number;
}

/** Map the stored review vocabulary onto charter lifecycle states. */
export function charterState(reviewStatus: string | undefined): CharterAudioState {
  switch (reviewStatus) {
    case 'approved':
      return 'approved';
    case 'needs-fix':
    case 'needs-correction':
      return 'needs-correction';
    case 'replaced-pending-review':
    case 're-recorded':
      return 're-recorded';
    case 'rejected':
      return 'rejected';
    default:
      return 'pending';
  }
}

/**
 * True when the clip's audio is known to speak a different text than the
 * one now displayed. Poem clips aligned 'estimated-proportional' against
 * restored book texts (textVersion >= 2) still carry pre-restoration
 * audio; they stay blocked until re-recorded with the book text and
 * human-approved.
 */
export function isTextMismatch(key: string, timing?: TimingGateMeta): boolean {
  if (!key.startsWith('poem_')) return false;
  if (!timing) return false;
  return (
    (timing.textVersion ?? 1) >= 2 &&
    timing.alignmentMethod === 'estimated-proportional' &&
    timing.reviewStatus !== 'approved'
  );
}

export function clipUsability(
  key: string,
  hasClip: boolean,
  reviewStatus: string | undefined,
  timing?: TimingGateMeta,
): ClipUsability {
  if (!hasClip) return 'missing';
  if (isTextMismatch(key, timing)) return 'blocked-text-mismatch';
  if (charterState(reviewStatus) === 'approved') return 'approved';
  if (isMachineVerifiedQuran(key, reviewStatus)) return 'machine-verified-quran';
  // Quran hard ban: unverified recitation audio never plays anywhere.
  if (isQuranClipKey(key)) return 'blocked-quran-unverified';
  return 'pending';
}

/** Blocked clips never play anywhere (wrong or unverified words). */
export function isClipBlocked(u: ClipUsability): boolean {
  return u === 'blocked-text-mismatch' || u === 'blocked-quran-unverified';
}

export type LessonGateMode = 'approved-only' | 'trial' | 'legacy-trial';

/**
 * May this clip be used inside a lesson?
 *  - 'approved-only' (final published lessons): approved clips only.
 *  - 'trial' (trial lessons under Fariss's bypass rule): approved clips
 *    plus machine-verified official-reciter Quran clips (labeled
 *    «تحقق آلي — قبول فارس معلّق» with reciter attribution). Non-Quran
 *    pending clips stay unusable — Fariss's listening decides them.
 *  - 'legacy-trial' (pre-MAX surfaces during migration): pending clips
 *    still play, blocked/missing never do.
 */
export function lessonAudioAllowed(u: ClipUsability, mode: LessonGateMode): boolean {
  if (mode === 'approved-only') return u === 'approved';
  if (mode === 'trial') return u === 'approved' || u === 'machine-verified-quran';
  return u === 'approved' || u === 'pending' || u === 'machine-verified-quran';
}
