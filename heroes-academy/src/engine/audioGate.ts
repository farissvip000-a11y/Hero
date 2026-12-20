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
  | 'pending'
  | 'blocked-text-mismatch'
  | 'missing';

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
  return charterState(reviewStatus) === 'approved' ? 'approved' : 'pending';
}

/** Blocked clips never play anywhere (wrong words for the child). */
export function isClipBlocked(u: ClipUsability): boolean {
  return u === 'blocked-text-mismatch';
}

/**
 * May this clip be used inside a published lesson?
 *  - 'approved-only' (Recovery Build lessons): approved clips only.
 *  - 'legacy-trial' (pre-MAX surfaces during the performance trial):
 *    pending clips still play, blocked/missing never do.
 */
export function lessonAudioAllowed(
  u: ClipUsability,
  mode: 'approved-only' | 'legacy-trial',
): boolean {
  if (mode === 'approved-only') return u === 'approved';
  return u === 'approved' || u === 'pending';
}
