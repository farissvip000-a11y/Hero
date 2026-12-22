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
//  - Final published lessons ('approved-only') may use APPROVED clips
//    only; trial builds use the labeled trial gate below (no device-TTS
//    substitution in either).
//  - Legacy trial surfaces keep pending clips playable EXCEPT blocked
//    ones, until their lessons migrate to the approved-only gate.
//  - Machine-verified trial playback (Fariss's bypass rule
//    «اتجاوزها لو اجتمعت دقتها», restored meeting 005 after the v0.10.0
//    tree silently removed it and silenced the recovery lessons): a
//    clip whose accuracy converged under independent machine checks
//    carries review status 'machine-verified' WITH a per-clip evidence
//    entry (review-status.json 'evidence': source + license/human
//    evidence + ASR/checks) and plays in TRIAL lessons/builds only,
//    labeled «تحقق آلي — اعتماد فارس النهائي لاحقًا» (partial
//    convergence: «تحقق آلي جزئي — …»). It is NOT 'approved': Fariss's
//    listening acceptance remains his, and his own recordings override
//    on approval. Quran clips additionally require an official reciter
//    with attribution (ayah-match + hashes). A clip merely replaced
//    ('replaced-pending-review') is NOT machine-verified until its
//    convergence evidence is recorded.
//  - Generated-pending trial playback (Fariss meeting 005 order
//    «شغل الأصوات بأي صورة ممكنة… أصوات لكل درس»): a generated clip
//    still awaiting Fariss's listening ('pending') plays in TRIAL
//    builds only, labeled «مولّد — اعتماد فارس النهائي لاحقًا». It is
//    never presented as approved or human, and the final
//    'approved-only' gate is unchanged. Quran is exempt from this path
//    absolutely (see hard ban below) — generated Quran audio can never
//    play, in any mode, for any reason.
//  - Held / needs-fix / rejected clips (e.g. taa' ar_name_16, whose
//    candidates never converged) are BLOCKED in every mode until
//    Fariss's recording/approval replaces them.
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
  | 'machine-verified'
  | 'machine-verified-quran'
  | 'pending'
  | 'blocked-text-mismatch'
  | 'blocked-quran-unverified'
  | 'blocked-held'
  | 'missing';

/** Quran recitation clips are keyed quran_<surah>_<ayah>. */
export function isQuranClipKey(key: string): boolean {
  return key.startsWith('quran_');
}

/**
 * True only for an official-reciter Quran clip carrying the converged
 * machine-verification status.
 */
export function isMachineVerifiedQuran(key: string, reviewStatus: string | undefined): boolean {
  return isQuranClipKey(key) && reviewStatus === 'machine-verified';
}

/** Honest label shown wherever a machine-verified clip surfaces. */
export const MACHINE_VERIFIED_LABEL_AR = 'تحقق آلي — اعتماد فارس النهائي لاحقًا';
/** Label for partial convergence (e.g. Qaida qaaf ar_name_21). */
export const MACHINE_VERIFIED_PARTIAL_LABEL_AR = 'تحقق آلي جزئي — اعتماد فارس النهائي لاحقًا';
/** Honest label for generated clips still awaiting Fariss's listening. */
export const GENERATED_PENDING_LABEL_AR = 'مولّد — اعتماد فارس النهائي لاحقًا';
/** Combined honest label when a step mixes verified + generated clips. */
export const TRIAL_AUDIO_LABEL_AR = 'تحقق آلي/مولّد — اعتماد فارس النهائي لاحقًا';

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
  // Held / needs-fix / rejected: known-bad audio stays silent in every
  // mode (taa' ar_name_16 is held pending Fariss's own recording).
  if (reviewStatus === 'held' || reviewStatus === 'needs-fix' || reviewStatus === 'rejected') {
    return 'blocked-held';
  }
  // Machine-verified non-Quran (restored meeting 005): a human recording
  // whose source/license/ASR checks converged and whose evidence is
  // recorded in review-status.json. Plays in TRIAL lessons labeled
  // «تحقق آلي — اعتماد فارس النهائي لاحقًا»; Fariss's listening
  // approval is still pending and his own recordings override.
  // 'replaced-pending-review' alone never qualifies — replacement is
  // not convergence.
  if (reviewStatus === 'machine-verified') {
    return 'machine-verified';
  }
  return 'pending';
}

/** Blocked clips never play anywhere (wrong or unverified words). */
export function isClipBlocked(u: ClipUsability): boolean {
  return (
    u === 'blocked-text-mismatch' ||
    u === 'blocked-quran-unverified' ||
    u === 'blocked-held'
  );
}

export type LessonGateMode = 'approved-only' | 'trial' | 'legacy-trial';

/**
 * May this clip be used inside a lesson?
 *  - 'approved-only' (final published lessons): approved clips only.
 *  - 'trial' (trial lessons/builds under Fariss's bypass rule +
 *    meeting 005 sound order): approved clips, machine-verified clips
 *    (official-reciter Quran with attribution, and non-Quran human
 *    recordings whose checks converged), and generated-pending
 *    non-Quran clips — all labeled honestly («تحقق آلي/مولّد — اعتماد
 *    فارس النهائي لاحقًا»); none of it is human approval. Blocked,
 *    held, missing, and unverified-Quran clips never play.
 *  - 'legacy-trial' (pre-MAX surfaces during migration): pending and
 *    machine-verified clips still play, blocked/missing never do.
 */
export function lessonAudioAllowed(u: ClipUsability, mode: LessonGateMode): boolean {
  if (mode === 'approved-only') return u === 'approved';
  if (mode === 'trial') {
    return (
      u === 'approved' ||
      u === 'machine-verified' ||
      u === 'machine-verified-quran' ||
      u === 'pending'
    );
  }
  return (
    u === 'approved' ||
    u === 'pending' ||
    u === 'machine-verified' ||
    u === 'machine-verified-quran'
  );
}
