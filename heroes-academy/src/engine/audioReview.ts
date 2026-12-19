// In-app human audio review — pure logic (round 4, prompt 1).
//
// A reviewer listens to each core clip inside the app and records a verdict.
// Automated QA can only prove a file decodes; only a human verdict recorded
// here may be read as "pronunciation approved". Unreviewed clips stay
// 'pending' — never silently approved.
//
// Groups come from src/audio/review-groups.json (built by
// scripts/build-review-groups.py from AUDIO-REVIEW.md). Local verdicts live
// in AsyncStorage via src/storage/audioReviewStore.ts; this module is pure
// (no React Native imports) so it is unit-tested in tests/r4-audio-field.cjs.

export type ReviewVerdict = 'pending' | 'approved' | 'needs-fix' | 'rejected';

export type ReviewReason =
  | 'wrong-tone'
  | 'weak-voice'
  | 'short-madd'
  | 'confusable-letter'
  | 'unclear'
  | 'speed'
  | 'other';

export const REASON_LABELS_AR: Record<ReviewReason, string> = {
  // Owner defect reports (2026-12-19): harakat tone errors are the top
  // pronunciation risk («نبرة غلط» first chip), and the recorded voice
  // itself is rated 3/10 overall — voice quality is a top defect category.
  'wrong-tone': 'نبرة غلط',
  'weak-voice': 'صوت ضعيف/غير مناسب لطفل',
  'short-madd': 'مد قصير',
  'confusable-letter': 'حرف ملتبس',
  unclear: 'غير واضح',
  speed: 'سرعة',
  other: 'أخرى',
};

export const VERDICT_LABELS_AR: Record<ReviewVerdict, string> = {
  pending: 'لم يُراجَع بعد',
  approved: 'مقبول',
  'needs-fix': 'يحتاج تعديلًا',
  rejected: 'مرفوض',
};

export interface ClipReview {
  key: string;
  verdict: ReviewVerdict;
  /** Required in practice for needs-fix / rejected; null otherwise. */
  reason: ReviewReason | null;
  note: string;
  reviewer: string;
  /** ISO timestamp of the verdict, or null while pending. */
  reviewedAt: string | null;
}

export type ReviewState = Record<string, ClipReview>;

export interface ReviewClip {
  key: string;
  expectedText: string;
  /** True when the clip file was regenerated after any earlier review. */
  regenerated?: boolean;
  /** ISO timestamp of the regeneration; verdicts older than this are stale. */
  regeneratedAt?: string | null;
}

export interface ReviewGroup {
  id: string;
  number: number;
  titleAr: string;
  clips: ReviewClip[];
}

export interface GroupProgress {
  groupId: string;
  total: number;
  approved: number;
  needsFix: number;
  rejected: number;
  pending: number;
  reviewed: number;
  /** reviewed / total as 0–100, one decimal. */
  percentReviewed: number;
  /** approved / total as 0–100, one decimal. */
  percentApproved: number;
}

export function emptyReview(key: string): ClipReview {
  return { key, verdict: 'pending', reason: null, note: '', reviewer: '', reviewedAt: null };
}

export function getReview(state: ReviewState, key: string): ClipReview {
  return state[key] ?? emptyReview(key);
}

/**
 * The verdict that counts for a clip. A regenerated clip resets to
 * 'pending' until a human listens to the NEW file: any verdict recorded
 * before the regeneration timestamp is stale. A verdict recorded after it
 * (the reviewer re-listened) stands.
 */
export function effectiveVerdict(state: ReviewState, clip: ReviewClip): ReviewVerdict {
  const r = getReview(state, clip.key);
  if (!clip.regenerated || r.verdict === 'pending') return r.verdict;
  if (clip.regeneratedAt) {
    return r.reviewedAt && r.reviewedAt >= clip.regeneratedAt ? r.verdict : 'pending';
  }
  // No regeneration timestamp known: a timestamped verdict is assumed to
  // be a re-listen; an untimestamped one (e.g. bundled seed) is stale.
  return r.reviewedAt ? r.verdict : 'pending';
}

/** Normalize regenerated-clips data into key -> ISO timestamp (or null). */
export function normalizeRegeneratedData(
  data: unknown,
  fallbackIso: string | null = null,
): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  if (!data || typeof data !== 'object') return out;
  const d = data as { regeneratedAt?: unknown; keys?: unknown };
  const fileTs = typeof d.regeneratedAt === 'string' ? d.regeneratedAt : fallbackIso;
  const keys = d.keys ?? d;
  if (Array.isArray(keys)) {
    for (const k of keys) if (typeof k === 'string') out[k] = fileTs;
  } else if (keys && typeof keys === 'object') {
    for (const [k, v] of Object.entries(keys as Record<string, unknown>)) {
      if (k === 'version' || k === 'note' || k === 'regeneratedAt') continue;
      out[k] = typeof v === 'string' ? v : fileTs;
    }
  }
  return out;
}

/** Return groups with regenerated flags applied (input not mutated). */
export function applyRegenerated(
  groups: ReviewGroup[],
  regenerated: Record<string, string | null>,
): ReviewGroup[] {
  if (Object.keys(regenerated).length === 0) return groups;
  return groups.map((g) => ({
    ...g,
    clips: g.clips.map((c) =>
      c.key in regenerated
        ? { ...c, regenerated: true, regeneratedAt: regenerated[c.key] }
        : c,
    ),
  }));
}

// ---------------------------------------------------------------------------
// Priority ordering: harakat tone errors are the highest-risk defect
// (owner report 2026-12-19), so harakat clips are reviewed first, then
// letter sounds, then madd, then everything else.
// ---------------------------------------------------------------------------

export function clipPriorityTier(key: string): 0 | 1 | 2 | 3 {
  if (/^ar_haraka_\d+_(fatha|damma|kasra|sukun|shadda)$/.test(key)) return 0;
  if (/^ph_ph-(tanween|shadda|sukoon)-/.test(key) || key.startsWith('haraka_')) return 0;
  if (/^ar_(sound|letter|name)_/.test(key)) return 1;
  if (/^ar_haraka_\d+_madd/.test(key) || /^ph_ph-long-vowels-/.test(key)) return 2;
  return 3;
}

export interface OrderedClip {
  clip: ReviewClip;
  groupId: string;
  groupIndex: number;
  clipIndex: number;
}

/**
 * Review order. Global: priority tier, regenerated first within a tier,
 * then checklist order. Within one group: regenerated first, then
 * checklist order (regenerated clips jump to the front of their group).
 */
export function orderedClips(groups: ReviewGroup[], groupId?: string): OrderedClip[] {
  const entries: OrderedClip[] = [];
  const seen = new Set<string>();
  groups.forEach((g, gi) => {
    if (groupId && g.id !== groupId) return;
    g.clips.forEach((clip, ci) => {
      if (!groupId) {
        if (seen.has(clip.key)) return;
        seen.add(clip.key);
      }
      entries.push({ clip, groupId: g.id, groupIndex: gi, clipIndex: ci });
    });
  });
  const regenRank = (e: OrderedClip) => (e.clip.regenerated ? 0 : 1);
  entries.sort((a, b) => {
    if (!groupId) {
      const t = clipPriorityTier(a.clip.key) - clipPriorityTier(b.clip.key);
      if (t !== 0) return t;
    }
    const r = regenRank(a) - regenRank(b);
    if (r !== 0) return r;
    return a.groupIndex - b.groupIndex || a.clipIndex - b.clipIndex;
  });
  return entries;
}

/**
 * Groups ordered for the landing list: the harakat group first, then the
 * letter-sound group, then the rest. Ranked by average clip priority
 * (tier 0 weighs most), so a group that merely borrows one harakat key
 * does not jump ahead of the letter-sound group.
 */
export function groupsByPriority(groups: ReviewGroup[]): ReviewGroup[] {
  const score = (g: ReviewGroup) =>
    g.clips.length === 0
      ? 0
      : g.clips.reduce((sum, c) => sum + (3 - clipPriorityTier(c.key)), 0) / g.clips.length;
  return [...groups].sort((a, b) => score(b) - score(a) || a.number - b.number);
}

// ---------------------------------------------------------------------------
// Pronunciation card: the diacritized form the reviewer must hear.
// ---------------------------------------------------------------------------

const LETTER_CHARS = ['أ', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];
const LETTER_NAMES = ['ألف', 'باء', 'تاء', 'ثاء', 'جيم', 'حاء', 'خاء', 'دال', 'ذال', 'راء', 'زاي', 'سين', 'شين', 'صاد', 'ضاد', 'طاء', 'ظاء', 'عين', 'غين', 'فاء', 'قاف', 'كاف', 'لام', 'ميم', 'نون', 'هاء', 'واو', 'ياء'];
const FORM_SUFFIX: Record<string, string> = {
  fatha: '\u064E',
  damma: '\u064F',
  kasra: '\u0650',
  sukun: '\u0652',
  shadda: '\u0651\u064E',
  maddAlif: '\u0627',
  maddWaw: '\u0648',
  maddYa: '\u064A',
};

export interface PronunciationCard {
  /** Diacritized form to hear, e.g. «بَ» / «بِ» / «بُ» / «بْ» / «بَّ». */
  diacritized: string;
  /** Plain letter name, e.g. «باء»; '' when the clip is not a single letter. */
  letterName: string;
  letterChar: string;
}

export function pronunciationCard(clip: ReviewClip): PronunciationCard {
  const haraka = clip.key.match(/^ar_haraka_(\d+)_(\w+)$/);
  if (haraka) {
    const idx = parseInt(haraka[1], 10) - 1;
    const letterChar = LETTER_CHARS[idx] ?? '';
    // expectedText from clip-meta is already the exact diacritized form.
    const derived =
      idx === 0 && haraka[2] === 'maddAlif'
        ? 'آ'
        : letterChar + (FORM_SUFFIX[haraka[2]] ?? '');
    return {
      diacritized: clip.expectedText || derived,
      letterName: LETTER_NAMES[idx] ?? '',
      letterChar,
    };
  }
  const sound = clip.key.match(/^ar_(?:sound|letter|name)_(\d+)$/);
  if (sound) {
    const idx = parseInt(sound[1], 10) - 1;
    const letterChar = LETTER_CHARS[idx] ?? '';
    return {
      diacritized: letterChar + FORM_SUFFIX.fatha,
      letterName: LETTER_NAMES[idx] ?? '',
      letterChar,
    };
  }
  return { diacritized: clip.expectedText, letterName: '', letterChar: '' };
}

/** Record (or change) a verdict. Returns a new state; input is not mutated. */
export function applyVerdict(
  state: ReviewState,
  key: string,
  verdict: ReviewVerdict,
  opts: { reason?: ReviewReason | null; note?: string; reviewer?: string; nowIso?: string } = {},
): ReviewState {
  const prev = getReview(state, key);
  const next: ClipReview = {
    key,
    verdict,
    // A reason only makes sense for needs-fix / rejected.
    reason: verdict === 'needs-fix' || verdict === 'rejected' ? opts.reason ?? prev.reason : null,
    note: opts.note ?? prev.note,
    reviewer: opts.reviewer ?? prev.reviewer,
    reviewedAt: verdict === 'pending' ? null : opts.nowIso ?? new Date().toISOString(),
  };
  return { ...state, [key]: next };
}

/**
 * Merge local verdicts over the bundled review-status.json defaults.
 * Bundled 'approved' / 'needs-fix' seed the state only when the reviewer has
 * not recorded a local verdict for that key; 'pending' and
 * 'replaced-pending-review' both mean "not reviewed yet".
 */
export function mergeWithBundled(
  local: ReviewState,
  bundledStatuses: Record<string, string>,
): ReviewState {
  const merged: ReviewState = { ...local };
  for (const [key, status] of Object.entries(bundledStatuses)) {
    if (merged[key]) continue;
    if (status === 'approved' || status === 'needs-fix') {
      merged[key] = {
        key,
        verdict: status,
        reason: null,
        note: '',
        reviewer: '',
        reviewedAt: null,
      };
    }
  }
  return merged;
}

function percent(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 1000) / 10;
}

export function groupProgress(group: ReviewGroup, state: ReviewState): GroupProgress {
  let approved = 0;
  let needsFix = 0;
  let rejected = 0;
  let pending = 0;
  for (const clip of group.clips) {
    const v = effectiveVerdict(state, clip);
    if (v === 'approved') approved += 1;
    else if (v === 'needs-fix') needsFix += 1;
    else if (v === 'rejected') rejected += 1;
    else pending += 1;
  }
  const total = group.clips.length;
  const reviewed = total - pending;
  return {
    groupId: group.id,
    total,
    approved,
    needsFix,
    rejected,
    pending,
    reviewed,
    percentReviewed: percent(reviewed, total),
    percentApproved: percent(approved, total),
  };
}

/** Progress over distinct keys across all groups (duplicates counted once). */
export function totalProgress(groups: ReviewGroup[], state: ReviewState): GroupProgress {
  const seen = new Set<string>();
  const all: ReviewClip[] = [];
  for (const g of groups) {
    for (const c of g.clips) {
      if (!seen.has(c.key)) {
        seen.add(c.key);
        all.push(c);
      }
    }
  }
  return groupProgress({ id: 'all', number: 0, titleAr: 'الكل', clips: all }, state);
}

export interface QueuePosition {
  groupId: string;
  groupIndex: number;
  clipIndex: number;
  clip: ReviewClip;
}

/**
 * Next clip still awaiting a verdict. Global order is the priority order
 * (harakat first — see orderedClips); with `groupId` only that group is
 * searched, regenerated clips first. With `afterKey`, the search starts
 * strictly after that clip in the order and wraps, so auto-advance never
 * gets stuck on a skipped clip.
 */
export function nextUnreviewed(
  groups: ReviewGroup[],
  state: ReviewState,
  opts: { groupId?: string; afterKey?: string } = {},
): QueuePosition | null {
  const ordered = orderedClips(groups, opts.groupId);
  const pending = ordered.filter((e) => effectiveVerdict(state, e.clip) === 'pending');
  if (pending.length === 0) return null;
  const toPos = (e: OrderedClip): QueuePosition => ({
    groupId: e.groupId,
    groupIndex: e.groupIndex,
    clipIndex: e.clipIndex,
    clip: e.clip,
  });
  if (!opts.afterKey) return toPos(pending[0]);
  const afterIdx = ordered.findIndex((e) => e.clip.key === opts.afterKey);
  const later = pending.find((e) => ordered.indexOf(e) > afterIdx);
  return toPos(later ?? pending[0]);
}

/**
 * Voice-quality sampling queue (owner rated the recorded voice 3/10,
 * 2026-12-19): a short representative set across every group/category so
 * the reviewer can judge the VOICE itself early — before spending hours on
 * per-clip pronunciation verdicts that a voice replacement would redo.
 * Picks are spread across each group (first / middle / last distinct keys).
 */
export function voiceSampleQueue(groups: ReviewGroup[], perGroup = 3): OrderedClip[] {
  const out: OrderedClip[] = [];
  const seen = new Set<string>();
  for (const g of groupsByPriority(groups)) {
    const gi = groups.findIndex((x) => x.id === g.id);
    const picks: number[] = [];
    const n = g.clips.length;
    if (n === 0) continue;
    const wanted = Math.min(perGroup, n);
    for (let i = 0; i < wanted; i++) {
      picks.push(Math.floor(((i + 0.5) * n) / wanted));
    }
    for (const idx of picks) {
      const clip = g.clips[idx];
      if (seen.has(clip.key)) continue;
      seen.add(clip.key);
      out.push({ groupId: g.id, groupIndex: gi, clipIndex: idx, clip });
    }
  }
  return out;
}

/** Next pending clip inside the voice-quality sample, or null when done. */
export function nextVoiceSample(
  groups: ReviewGroup[],
  state: ReviewState,
  afterKey?: string,
): QueuePosition | null {
  const sample = voiceSampleQueue(groups);
  const pending = sample.filter((e) => effectiveVerdict(state, e.clip) === 'pending');
  if (pending.length === 0) return null;
  const toPos = (e: OrderedClip): QueuePosition => ({
    groupId: e.groupId,
    groupIndex: e.groupIndex,
    clipIndex: e.clipIndex,
    clip: e.clip,
  });
  if (!afterKey) return toPos(pending[0]);
  const afterIdx = sample.findIndex((e) => e.clip.key === afterKey);
  const later = pending.find((e) => sample.indexOf(e) > afterIdx);
  return toPos(later ?? pending[0]);
}

/** Share of reviewed clips flagged «صوت ضعيف/غير مناسب لطفل». */
export function voiceQualitySummary(groups: ReviewGroup[], state: ReviewState): {
  sampled: number;
  weakVoice: number;
  weakVoicePercent: number;
} {
  let sampled = 0;
  let weakVoice = 0;
  const seen = new Set<string>();
  for (const g of groups) {
    for (const clip of g.clips) {
      if (seen.has(clip.key)) continue;
      seen.add(clip.key);
      const r = getReview(state, clip.key);
      if (effectiveVerdict(state, clip) === 'pending') continue;
      sampled++;
      if (r.reason === 'weak-voice') weakVoice++;
    }
  }
  return {
    sampled,
    weakVoice,
    weakVoicePercent: sampled ? Math.round((weakVoice / sampled) * 1000) / 10 : 0,
  };
}

export interface RejectedEntry {
  key: string;
  expectedText: string;
  groupTitleAr: string;
  verdict: 'needs-fix' | 'rejected';
  reason: ReviewReason | null;
  reasonAr: string;
  note: string;
  reviewer: string;
  reviewedAt: string | null;
}

/** Every clip needing replacement/fixing, in checklist order, de-duplicated. */
export function rejectedQueue(groups: ReviewGroup[], state: ReviewState): RejectedEntry[] {
  const out: RejectedEntry[] = [];
  const seen = new Set<string>();
  for (const g of groups) {
    for (const clip of g.clips) {
      if (seen.has(clip.key)) continue;
      seen.add(clip.key);
      const r = getReview(state, clip.key);
      const v = effectiveVerdict(state, clip);
      if (v === 'needs-fix' || v === 'rejected') {
        out.push({
          key: clip.key,
          expectedText: clip.expectedText,
          groupTitleAr: g.titleAr,
          verdict: v,
          reason: r.reason,
          reasonAr: r.reason ? REASON_LABELS_AR[r.reason] : '',
          note: r.note,
          reviewer: r.reviewer,
          reviewedAt: r.reviewedAt,
        });
      }
    }
  }
  return out;
}

export function exportRejectedJson(groups: ReviewGroup[], state: ReviewState): string {
  return JSON.stringify(
    {
      kind: 'heroes-academy-audio-rejected-queue',
      version: 1,
      exportedAt: new Date().toISOString(),
      items: rejectedQueue(groups, state),
    },
    null,
    2,
  );
}

/** Full Arabic review report: totals, per-group progress, fix queue. */
export function exportArabicReport(
  groups: ReviewGroup[],
  state: ReviewState,
  opts: { reviewer?: string; dateAr?: string } = {},
): string {
  const total = totalProgress(groups, state);
  const lines: string[] = [
    'تقرير مراجعة الصوت البشرية — أكاديمية الأبطال',
    `المراجع: ${opts.reviewer || 'غير محدد'} — التاريخ: ${opts.dateAr ?? new Date().toISOString().slice(0, 10)}`,
    '',
    `الإجمالي: ${total.total} مقطعًا أساسيًا`,
    `مقبول: ${total.approved} — يحتاج تعديلًا: ${total.needsFix} — مرفوض: ${total.rejected} — لم يُراجَع بعد: ${total.pending}`,
    `نسبة المراجعة: ${total.percentReviewed}% — نسبة القبول: ${total.percentApproved}%`,
    '',
    'تقدم المجموعات:',
  ];
  for (const g of groups) {
    const p = groupProgress(g, state);
    lines.push(
      `- ${g.titleAr}: رُوجع ${p.reviewed}/${p.total} (${p.percentReviewed}%) — مقبول ${p.approved}، تعديل ${p.needsFix}، مرفوض ${p.rejected}`,
    );
  }
  const queue = rejectedQueue(groups, state);
  lines.push('', `قائمة الإصلاح والاستبدال (${queue.length}):`);
  if (queue.length === 0) lines.push('- لا شيء حتى الآن.');
  for (const e of queue) {
    const reason = e.reasonAr ? ` — السبب: ${e.reasonAr}` : '';
    const note = e.note ? ` — ملاحظة: ${e.note}` : '';
    lines.push(
      `- [${VERDICT_LABELS_AR[e.verdict]}] ${e.key} «${e.expectedText}» (${e.groupTitleAr})${reason}${note}`,
    );
  }
  lines.push(
    '',
    'ملاحظة: المقاطع غير المراجَعة ليست معتمدة؛ الاعتماد يكون فقط بعد سماع بشري كامل.',
  );
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Serialization (versioned; tolerant of old/partial payloads)
// ---------------------------------------------------------------------------

export interface SerializedReviewState {
  version: 1;
  reviewer: string;
  reviews: ReviewState;
}

export function serializeReviewState(state: ReviewState, reviewer: string): string {
  const payload: SerializedReviewState = { version: 1, reviewer, reviews: state };
  return JSON.stringify(payload);
}

const VERDICTS: ReviewVerdict[] = ['pending', 'approved', 'needs-fix', 'rejected'];
const REASONS: ReviewReason[] = [
  'wrong-tone', 'short-madd', 'confusable-letter', 'unclear', 'speed', 'other',
];

export function deserializeReviewState(raw: string | null): SerializedReviewState {
  const empty: SerializedReviewState = { version: 1, reviewer: '', reviews: {} };
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<SerializedReviewState>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.reviews !== 'object' || !parsed.reviews) {
      return empty;
    }
    const reviews: ReviewState = {};
    for (const [key, r] of Object.entries(parsed.reviews)) {
      if (!r || typeof r !== 'object') continue;
      const verdict = VERDICTS.includes(r.verdict) ? r.verdict : 'pending';
      reviews[key] = {
        key,
        verdict,
        // Legacy payloads used 'wrong-pronunciation' for what is now 'wrong-tone'.
        reason:
          r.reason === ('wrong-pronunciation' as ReviewReason)
            ? 'wrong-tone'
            : r.reason && REASONS.includes(r.reason)
              ? r.reason
              : null,
        note: typeof r.note === 'string' ? r.note : '',
        reviewer: typeof r.reviewer === 'string' ? r.reviewer : '',
        reviewedAt: typeof r.reviewedAt === 'string' ? r.reviewedAt : null,
      };
    }
    return {
      version: 1,
      reviewer: typeof parsed.reviewer === 'string' ? parsed.reviewer : '',
      reviews,
    };
  } catch {
    return empty;
  }
}
