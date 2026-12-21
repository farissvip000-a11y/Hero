// Full per-clip machine-verification evidence (review-status.json).
// Lazy module: import dynamically from parent/review surfaces so the
// evidence payload never rides in the initial bundle.
import reviewData from './review-status.json';
import type { ClipEvidence } from './reviewStatus';

const EVIDENCE = ((reviewData as { evidence?: Record<string, ClipEvidence> }).evidence ?? {}) as Record<string, ClipEvidence>;

/** Machine-verification evidence for one clip, if recorded. */
export function getClipEvidence(key: string): ClipEvidence | undefined {
  return EVIDENCE[key];
}
