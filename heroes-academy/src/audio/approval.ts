// Data wiring for the audio lifecycle gate (see src/engine/audioGate.ts).
// Approved clips drop in by key: when Fariss approves a re-recorded clip,
// its review-status becomes 'approved' (and poem timings are re-aligned
// for real), and every gate below opens for that key with no code change.

import { CLIPS } from './clips';
import { getClipReviewStatus } from './reviewStatus';
import TIMINGS from './timings.json';
import {
  clipUsability,
  isClipBlocked,
  lessonAudioAllowed,
  type ClipUsability,
  type TimingGateMeta,
} from '../engine/audioGate';

const TIMING_MAP = TIMINGS as unknown as Record<string, TimingGateMeta>;

export type { ClipUsability };

export function getClipUsability(key: string): ClipUsability {
  return clipUsability(key, !!CLIPS[key], getClipReviewStatus(key), TIMING_MAP[key]);
}

/** True when the clip must never play (audio speaks different words). */
export function isBlockedClip(key: string): boolean {
  return isClipBlocked(getClipUsability(key));
}

/** Approved-only gate for published Recovery lessons. */
export function isApprovedClip(key: string): boolean {
  return getClipUsability(key) === 'approved';
}

export function canUseInLesson(
  key: string,
  mode: 'approved-only' | 'legacy-trial',
): boolean {
  return lessonAudioAllowed(getClipUsability(key), mode);
}

/** Arabic notice shown instead of playing a blocked/unapproved clip. */
export const AUDIO_PENDING_NOTICE_AR =
  '🔇 صوت هذا الدرس قيد التسجيل الصحيح — تدرّب الآن بالقراءة واللمس، وسيصلك الصوت المعتمد قريبًا.';
