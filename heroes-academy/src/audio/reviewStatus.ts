// Human listening-review status for recorded clips (round 2, prompt 3).
//
// Source of truth: src/audio/review-status.json, maintained by
// scripts/audio-qa.py (preserves verdicts) and scripts/replace-clip.py
// (sets 'replaced-pending-review'). Every clip starts as 'pending':
// automated QA verifies files decode, but NO human has listened yet, so
// nothing here may be read as "pronunciation approved" until a reviewer
// sets 'approved' after listening (see AUDIO-REVIEW.md).
//
// This module deliberately does not import clip-meta.json (large tooling
// file); categories are derived from the key with the same rules as
// scripts/audio-qa.py — keep the two in sync.

import reviewData from './review-status.json';
import CLIP_KEYS from './clips-keys.json';

export type ReviewStatus =
  | 'pending'
  | 'approved'
  | 'needs-fix'
  | 'replaced-pending-review'
  // Converged machine verification under Fariss's bypass rule
  // («اتجاوزها لو اجتمعت دقتها», restored meeting 005): official-reciter
  // Quran clips (ayah-match + hashes + attribution) and non-Quran human
  // recordings (source/license/ASR checks converged, per-clip
  // 'evidence' entry in review-status.json). Plays in trial
  // lessons/builds labeled «تحقق آلي — اعتماد فارس النهائي لاحقًا»;
  // it is NOT human approval (see engine/audioGate.ts).
  | 'machine-verified'
  // Explicitly held: known-bad/unconverged audio (taa' ar_name_16)
  // blocked in every mode until Fariss records/approves a replacement.
  | 'held';

// Round 7 compact format: only non-pending verdicts are stored; every
// other bundled clip is 'pending' (no human has listened yet).
const EXCEPTIONS = (reviewData as { exceptions: Record<string, string> }).exceptions ?? {};
const PARTIAL_KEYS = new Set(
  ((reviewData as { partialKeys?: string[] }).partialKeys ?? []) as string[],
);

/** True when the clip's machine-verification convergence is only partial (Qaida qaaf). */
export function isPartialMachineVerified(key: string): boolean {
  return getClipReviewStatus(key) === 'machine-verified' && PARTIAL_KEYS.has(key);
}
const KEY_SET = new Set(CLIP_KEYS as string[]);

// Round 7 studio overlay: appKeys Fariss approved in Audio Studio on
// THIS device (his own takes). They report 'approved' so the lesson
// gate opens instantly; speak.ts plays the studio take for these keys.
// Bundled statuses still govern other devices until merge.
let studioApprovedKeys = new Set<string>();

export function setStudioApprovedKeys(keys: Iterable<string>): void {
  studioApprovedKeys = new Set(keys);
}

/** True when this clip is approved locally in the studio («معتمد محليًا»). */
export function isLocallyApproved(key: string): boolean {
  return studioApprovedKeys.has(key);
}

/** Human-readable note from review-status.json (why everything is pending). */
export const REVIEW_NOTE: string = (reviewData as { note: string }).note;

/** When review-status.json was last regenerated. */
export const REVIEW_UPDATED_AT: string = (reviewData as { updatedAt: string }).updatedAt;

const EN_TOPIC_PREFIXES = [
  'en_animals_', 'en_body_', 'en_clothes_', 'en_colors_', 'en_days_',
  'en_family_', 'en_food_', 'en_greetings_', 'en_home_', 'en_months_',
  'en_numbers_', 'en_school_',
];

/** Clip category from its key. Mirror of category_of() in scripts/audio-qa.py. */
export function clipCategory(key: string): string {
  if (/^ar_(sound|name|letter)_/.test(key)) return 'arabic-letter-sounds';
  if (key.startsWith('ar_haraka_') || key.startsWith('haraka_')) return 'harakat';
  if (/^ph_ph-(tanween|shadda|sukoon|long-vowels)/.test(key)) return 'harakat';
  if (key.startsWith('ph_') || key.startsWith('phstage_')) return 'arabic-phonics';
  if (key.startsWith('sim_')) return 'similar-letters';
  if (key.startsWith('ar_prompt_wordpic_') || key.startsWith('ar_word_')) return 'arabic-words';
  if (/^ar_story/.test(key)) return 'stories';
  if (key.startsWith('dict_')) return 'dictation';
  if (/^(ar_num_|ar_math_|ar_wp_|shop_q_)/.test(key)) return 'math';
  if (key.startsWith('ar_prompt_')) return 'arabic-prompts';
  if (/^(ar_instr_|ar_phrase_|ar_assess_)/.test(key)) return 'instructions-and-feedback';
  if (key.startsWith('en_letter_') || key.startsWith('en_name_')) return 'english-letter-sounds';
  if (key.startsWith('en_word_') || key.startsWith('ensightw_')) return 'english-words';
  if (EN_TOPIC_PREFIXES.some((p) => key.startsWith(p))) {
    return key.endsWith('_ex') ? 'english-sentences' : 'english-words';
  }
  if (key.startsWith('ensight_') || key.startsWith('enread')) return 'english-sentences';
  if (key.startsWith('enph_')) return 'english-phonics';
  if (key.startsWith('enwrite_')) return 'english-writing';
  if (key.startsWith('en_prompt_')) return 'english-prompts';
  return 'other';
}

/** Review status of one clip, or undefined for an unknown key. */
export function getClipReviewStatus(key: string): ReviewStatus | undefined {
  if (studioApprovedKeys.has(key)) return 'approved';
  const s = EXCEPTIONS[key] ?? (KEY_SET.has(key) ? 'pending' : undefined);
  return s === 'pending' || s === 'approved' || s === 'needs-fix' ||
    s === 'replaced-pending-review' || s === 'machine-verified' || s === 'held'
    ? s
    : undefined;
}

export interface ReviewSummary {
  total: number;
  /** Count per status across all clips. */
  byStatus: Record<ReviewStatus, number>;
  /** Count per category, each broken down by status. */
  byCategory: Record<string, Record<ReviewStatus, number>>;
  /** Percent of clips a human has approved (0 until review happens). */
  approvedPercent: number;
  /** Of the approved count, how many are studio-local approvals on this device. */
  locallyApproved: number;
}

function emptyCounts(): Record<ReviewStatus, number> {
  return { pending: 0, approved: 0, 'needs-fix': 0, 'replaced-pending-review': 0, 'machine-verified': 0, held: 0 };
}

/** Review progress for the parent dashboard / diagnostics. */
export function getReviewSummary(): ReviewSummary {
  const byStatus = emptyCounts();
  const byCategory: Record<string, Record<ReviewStatus, number>> = {};
  let total = 0;
  for (const key of KEY_SET) {
    const status = getClipReviewStatus(key) ?? 'pending';
    total += 1;
    byStatus[status] += 1;
    const cat = clipCategory(key);
    if (!byCategory[cat]) byCategory[cat] = emptyCounts();
    byCategory[cat][status] += 1;
  }
  let locallyApproved = 0;
  for (const key of studioApprovedKeys) if (KEY_SET.has(key)) locallyApproved += 1;
  return {
    total,
    byStatus,
    byCategory,
    approvedPercent: total === 0 ? 0 : Math.round((byStatus.approved / total) * 1000) / 10,
    locallyApproved,
  };
}
