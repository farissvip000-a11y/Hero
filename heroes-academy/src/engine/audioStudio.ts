// Audio Studio pure logic (AUDIO_STUDIO_DESIGN, Role 3 design / Role 4 build).
//
// The studio records Fariss's own voice for the 153-clip pronunciation
// sample queue, manages takes, exports a replace-clip package, and gates
// every re-recorded clip behind his explicit listening approval.
// Hard rules encoded here:
//  - No Quran content ever enters a recording queue (official reciters
//    only — Fariss rule 2026-12-20 19:27 CAT).
//  - A recorded clip is NEVER auto-approved: approval requires an
//    explicit listened=true action from the parent (Hu evidence).
//  - Lesson audio stays governed by review-status.json; studio approval
//    is local evidence that travels in the export package and only opens
//    the lesson gate after the intake merge. Labels say so honestly.

export type StudioGroup = 'harakat84' | 'madd_shadda48' | 'carrier20' | 'nasheed1';

export interface StudioClip {
  key: string;
  appKey: string | null;
  group: StudioGroup;
  order: number;
  letter: string | null;
  letterName: string | null;
  haraka: string | null;
  recordText: string;
  text: string;
  carrierFrame: string | null;
  carrierWord: string | null;
  performance: string | null;
  durationRule: string | null;
}

export interface StudioManifest {
  total: number;
  counts: Record<string, number>;
  spotLetters: string[];
  clips: StudioClip[];
}

export type ClipStudioStatus = 'unrecorded' | 'recorded' | 'needs-redo' | 'exported';
/** Replace-clip lifecycle after a take exists (charter vocabulary). */
export type StudioReviewState = 'none' | 're-recorded' | 'approved' | 'needs-correction';

export interface StudioTake {
  id: string;
  uri: string;
  durationMs: number;
  createdAt: string;
  /** Measured peak level in dBFS when metering was available. */
  peakDb: number | null;
  /** On-device level-only silence flag (no ASR on phone). */
  likelySilent: boolean;
  /** File size when known; estimated from duration otherwise. */
  sizeBytes: number | null;
}

export interface ClipStudioState {
  status: ClipStudioStatus;
  takes: StudioTake[];
  selectedTakeId: string | null;
  reviewState: StudioReviewState;
  exportedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string;
}

export type StudioState = Record<string, ClipStudioState>;

export function emptyClipState(): ClipStudioState {
  return {
    status: 'unrecorded',
    takes: [],
    selectedTakeId: null,
    reviewState: 'none',
    exportedAt: null,
    reviewedAt: null,
    reviewNote: '',
  };
}

export function getClipState(state: StudioState, key: string): ClipStudioState {
  return state[key] ?? emptyClipState();
}

export function selectedTake(state: StudioState, key: string): StudioTake | null {
  const cs = getClipState(state, key);
  return cs.takes.find((t) => t.id === cs.selectedTakeId) ?? null;
}

// ---------------------------------------------------------------------------
// Manifest validation + Quran guard
// ---------------------------------------------------------------------------

const QURAN_PATTERN = /quran|surah|ayah|tilawa|hifz/i;

export interface ManifestValidation {
  ok: boolean;
  problems: string[];
}

export function validateStudioManifest(m: StudioManifest): ManifestValidation {
  const problems: string[] = [];
  if (m.clips.length !== 153) problems.push(`clip count ${m.clips.length} != 153`);
  const keys = new Set<string>();
  for (const c of m.clips) {
    if (keys.has(c.key)) problems.push(`duplicate key ${c.key}`);
    keys.add(c.key);
    if (QURAN_PATTERN.test(c.key) || (c.appKey && QURAN_PATTERN.test(c.appKey))) {
      problems.push(`Quran clip forbidden in studio queue: ${c.key}`);
    }
    if (!c.recordText || !c.recordText.trim()) problems.push(`${c.key}: empty recordText`);
  }
  const orders = m.clips.map((c) => c.order).sort((a, b) => a - b);
  if (orders.some((o, i) => o !== i + 1)) problems.push('orders are not 1..153');
  const counts: Record<string, number> = {};
  for (const c of m.clips) counts[c.group] = (counts[c.group] ?? 0) + 1;
  const expected: Record<string, number> = { harakat84: 84, madd_shadda48: 48, carrier20: 20, nasheed1: 1 };
  for (const [g, n] of Object.entries(expected)) {
    if (counts[g] !== n) problems.push(`group ${g}: ${counts[g] ?? 0} != ${n}`);
  }
  if (m.spotLetters.length !== 12) problems.push(`spotLetters ${m.spotLetters.length} != 12`);
  return { ok: problems.length === 0, problems };
}

export function isSpotLetter(m: StudioManifest, clip: StudioClip): boolean {
  return clip.letter !== null && m.spotLetters.includes(clip.letter);
}

// ---------------------------------------------------------------------------
// Ordered batches (Fariss recording plan: 7 letters per sitting)
// ---------------------------------------------------------------------------

export interface StudioBatch {
  id: string;
  titleAr: string;
  clips: StudioClip[];
}

function lettersInOrder(clips: StudioClip[]): string[] {
  const seen: string[] = [];
  for (const c of clips) {
    if (c.letterName && !seen.includes(c.letterName)) seen.push(c.letterName);
  }
  return seen;
}

export function buildBatches(m: StudioManifest): StudioBatch[] {
  const batches: StudioBatch[] = [];
  const byGroup = (g: StudioGroup) => m.clips.filter((c) => c.group === g);

  // Harakat: 28 letters × 3 — four sittings of 7 letters (21 clips each).
  const harakat = byGroup('harakat84');
  const hLetters = lettersInOrder(harakat);
  for (let i = 0; i < hLetters.length; i += 7) {
    const slice = hLetters.slice(i, i + 7);
    batches.push({
      id: `harakat-${i / 7 + 1}`,
      titleAr: `الحركات — دفعة ${i / 7 + 1} (${slice[0]} إلى ${slice[slice.length - 1]})`,
      clips: harakat.filter((c) => c.letterName && slice.includes(c.letterName)),
    });
  }

  // Madd/shadda spot set: 12 letters × 4 — two sittings of 6 letters.
  const madd = byGroup('madd_shadda48');
  const mLetters = lettersInOrder(madd);
  for (let i = 0; i < mLetters.length; i += 6) {
    const slice = mLetters.slice(i, i + 6);
    batches.push({
      id: `madd-${i / 6 + 1}`,
      titleAr: `المد والشدة — دفعة ${i / 6 + 1} (${slice[0]} إلى ${slice[slice.length - 1]})`,
      clips: madd.filter((c) => c.letterName && slice.includes(c.letterName)),
    });
  }

  // Carrier words: two sittings of 10.
  const carrier = byGroup('carrier20');
  for (let i = 0; i < carrier.length; i += 10) {
    batches.push({
      id: `carrier-${i / 10 + 1}`,
      titleAr: `الكلمات الحاملة — دفعة ${i / 10 + 1}`,
      clips: carrier.slice(i, i + 10),
    });
  }

  batches.push({ id: 'nasheed-1', titleAr: 'النشيد — ابتهالات', clips: byGroup('nasheed1') });
  return batches;
}

export interface QueueProgress {
  recorded: number;
  total: number;
  percent: number;
  needsRedo: number;
  awaitingApproval: number;
  approved: number;
}

export function queueProgress(m: StudioManifest, state: StudioState): QueueProgress {
  let recorded = 0;
  let needsRedo = 0;
  let awaitingApproval = 0;
  let approved = 0;
  for (const c of m.clips) {
    const cs = getClipState(state, c.key);
    if (cs.selectedTakeId) recorded++;
    if (cs.status === 'needs-redo') needsRedo++;
    if (cs.reviewState === 're-recorded') awaitingApproval++;
    if (cs.reviewState === 'approved') approved++;
  }
  return {
    recorded,
    total: m.clips.length,
    percent: m.clips.length ? (recorded / m.clips.length) * 100 : 0,
    needsRedo,
    awaitingApproval,
    approved,
  };
}

/** Next clip without a selected take, scanning from `afterOrder` (wraps). */
export function nextUnrecorded(
  m: StudioManifest,
  state: StudioState,
  afterOrder = 0,
): StudioClip | null {
  const ordered = [...m.clips].sort((a, b) => a.order - b.order);
  const pending = ordered.filter((c) => !getClipState(state, c.key).selectedTakeId);
  if (!pending.length) return null;
  return pending.find((c) => c.order > afterOrder) ?? pending[0];
}

export function searchClips(m: StudioManifest, query: string): StudioClip[] {
  const q = query.trim();
  if (!q) return m.clips;
  return m.clips.filter(
    (c) =>
      c.letter === q ||
      (c.letterName ?? '').includes(q) ||
      c.recordText.includes(q) ||
      c.key.includes(q),
  );
}

// ---------------------------------------------------------------------------
// Recording rules: auto-stop, metering, silence flag
// ---------------------------------------------------------------------------

export const SHORT_CLIP_MAX_MS = 6000;
export const NASHEED_MAX_MS = 30000;
export const CLIP_PEAK_DB = -1; // repeated peaks at/above this = clipping risk
export const QUIET_PEAK_DB = -35; // peak below this = too quiet (design §4)
export const SILENT_PEAK_DB = -45; // peak below this = likely silent take

export function maxDurationMs(clip: StudioClip): number {
  return clip.group === 'nasheed1' ? NASHEED_MAX_MS : SHORT_CLIP_MAX_MS;
}

export function shouldAutoStop(clip: StudioClip, elapsedMs: number, extended = false): boolean {
  if (extended && clip.group === 'nasheed1') return false;
  return elapsedMs >= maxDurationMs(clip);
}

/** Metering dBFS → 0..1 bar level (-60dB floor). */
export function meteringLevel(db: number | undefined | null): number {
  if (db === undefined || db === null || !Number.isFinite(db)) return 0;
  return Math.min(1, Math.max(0, (db + 60) / 60));
}

export type LevelVerdict = 'clipping' | 'ok' | 'quiet' | 'silent' | 'unknown';

export function levelVerdict(peakDb: number | null): LevelVerdict {
  if (peakDb === null || !Number.isFinite(peakDb)) return 'unknown';
  if (peakDb >= CLIP_PEAK_DB) return 'clipping';
  if (peakDb < SILENT_PEAK_DB) return 'silent';
  if (peakDb < QUIET_PEAK_DB) return 'quiet';
  return 'ok';
}

export function isLikelySilent(peakDb: number | null): boolean {
  return levelVerdict(peakDb) === 'silent';
}

// ---------------------------------------------------------------------------
// Takes lifecycle (never auto-delete, never auto-approve)
// ---------------------------------------------------------------------------

export function addTake(state: StudioState, key: string, take: StudioTake): StudioState {
  const cs = getClipState(state, key);
  const takes = [...cs.takes, take];
  return {
    ...state,
    [key]: {
      ...cs,
      takes,
      // First take becomes the local selection; re-recording keeps the
      // previous selection until Fariss picks the new one explicitly.
      selectedTakeId: cs.selectedTakeId ?? take.id,
      status: cs.status === 'needs-redo' ? 'recorded' : 'recorded',
      reviewState: cs.reviewState === 'approved' ? 're-recorded' : cs.reviewState === 'none' ? 're-recorded' : cs.reviewState,
      reviewedAt: cs.reviewState === 'approved' ? null : cs.reviewedAt,
    },
  };
}

export function selectTake(state: StudioState, key: string, takeId: string): StudioState {
  const cs = getClipState(state, key);
  if (!cs.takes.some((t) => t.id === takeId)) return state;
  return {
    ...state,
    [key]: {
      ...cs,
      selectedTakeId: takeId,
      status: 'recorded',
      reviewState: cs.reviewState === 'approved' ? 're-recorded' : cs.reviewState === 'none' ? 're-recorded' : cs.reviewState,
      reviewedAt: cs.reviewState === 'approved' ? null : cs.reviewedAt,
    },
  };
}

export function deleteTake(state: StudioState, key: string, takeId: string): StudioState {
  const cs = getClipState(state, key);
  const takes = cs.takes.filter((t) => t.id !== takeId);
  const selectedTakeId =
    cs.selectedTakeId === takeId ? (takes.length ? takes[takes.length - 1].id : null) : cs.selectedTakeId;
  return {
    ...state,
    [key]: {
      ...cs,
      takes,
      selectedTakeId,
      status: takes.length ? cs.status : 'unrecorded',
      reviewState: takes.length ? cs.reviewState : 'none',
    },
  };
}

// ---------------------------------------------------------------------------
// Replace-clip approval flow: re-recorded → (Fariss listens) → approved
// ---------------------------------------------------------------------------

export interface ApprovalResult {
  state: StudioState;
  ok: boolean;
  errorAr: string | null;
}

/**
 * Approve a re-recorded clip. Requires listened=true (Fariss actually
 * played the take in the approvals screen) — there is no other path to
 * 'approved', and nothing calls this automatically.
 */
export function approveClip(
  state: StudioState,
  key: string,
  opts: { listened: boolean; nowIso: string; note?: string },
): ApprovalResult {
  const cs = getClipState(state, key);
  if (!opts.listened) {
    return { state, ok: false, errorAr: 'استمع للمقطع أولًا ثم اعتمده — لا اعتماد دون سماع' };
  }
  if (!cs.selectedTakeId) {
    return { state, ok: false, errorAr: 'لا توجد لقطة مختارة لاعتمادها' };
  }
  if (cs.reviewState !== 're-recorded') {
    return { state, ok: false, errorAr: 'المقطع ليس في حالة «أعيد تسجيله» بانتظار الاعتماد' };
  }
  return {
    state: {
      ...state,
      [key]: { ...cs, reviewState: 'approved', reviewedAt: opts.nowIso, reviewNote: opts.note ?? cs.reviewNote },
    },
    ok: true,
    errorAr: null,
  };
}

export function requestRedo(
  state: StudioState,
  key: string,
  opts: { nowIso: string; note?: string },
): ApprovalResult {
  const cs = getClipState(state, key);
  if (!cs.selectedTakeId) {
    return { state, ok: false, errorAr: 'لا توجد لقطة لطلب إعادة تسجيلها' };
  }
  return {
    state: {
      ...state,
      [key]: {
        ...cs,
        status: 'needs-redo',
        reviewState: 'needs-correction',
        reviewedAt: opts.nowIso,
        reviewNote: opts.note ?? cs.reviewNote,
      },
    },
    ok: true,
    errorAr: null,
  };
}

/** Clips waiting on Fariss's listening decision, in manifest order. */
export function approvalQueue(m: StudioManifest, state: StudioState): StudioClip[] {
  return m.clips.filter((c) => getClipState(state, c.key).reviewState === 're-recorded');
}

/**
 * appKeys Fariss approved locally in the studio. These open the lesson
 * gate only after the export package is merged (review-status.json);
 * the UI must label them «معتمد محليًا» until then.
 */
export function locallyApprovedAppKeys(m: StudioManifest, state: StudioState): string[] {
  return m.clips
    .filter((c) => c.appKey && getClipState(state, c.key).reviewState === 'approved')
    .map((c) => c.appKey as string);
}

// ---------------------------------------------------------------------------
// Storage limits (design §5): 200MB cap, warn at 80%
// ---------------------------------------------------------------------------

export const STUDIO_CAP_BYTES = 200 * 1024 * 1024;
export const STUDIO_WARN_RATIO = 0.8;
/** m4a 64kbps ≈ 8 bytes/ms — estimate when the real size is unknown. */
export const ESTIMATED_BYTES_PER_MS = 8;

export function takeBytes(take: StudioTake): number {
  return take.sizeBytes ?? Math.round(take.durationMs * ESTIMATED_BYTES_PER_MS);
}

export function studioTotalBytes(state: StudioState): number {
  let total = 0;
  for (const cs of Object.values(state)) for (const t of cs.takes) total += takeBytes(t);
  return total;
}

export type StorageLevel = 'ok' | 'warn' | 'full';

export interface StorageStatus {
  totalBytes: number;
  capBytes: number;
  percent: number;
  level: StorageLevel;
  unselectedTakes: number;
}

export function storageStatus(state: StudioState): StorageStatus {
  const totalBytes = studioTotalBytes(state);
  let unselectedTakes = 0;
  for (const cs of Object.values(state)) {
    unselectedTakes += cs.takes.filter((t) => t.id !== cs.selectedTakeId).length;
  }
  const percent = (totalBytes / STUDIO_CAP_BYTES) * 100;
  const level: StorageLevel =
    totalBytes >= STUDIO_CAP_BYTES ? 'full' : totalBytes >= STUDIO_CAP_BYTES * STUDIO_WARN_RATIO ? 'warn' : 'ok';
  return { totalBytes, capBytes: STUDIO_CAP_BYTES, percent, level, unselectedTakes };
}

/** Free-space gate before a recording starts (design §5). */
export function canRecord(state: StudioState, freeBytes: number | null): { ok: boolean; errorAr: string | null } {
  const st = storageStatus(state);
  if (st.level === 'full') {
    return { ok: false, errorAr: 'امتلأت مساحة الاستوديو (200MB) — احذف لقطات غير مختارة أو صدّر ثم احذف' };
  }
  if (freeBytes !== null && freeBytes < 5 * 1024 * 1024) {
    return { ok: false, errorAr: 'مساحة الجهاز الحرة أقل من 5MB — حرّر مساحة قبل التسجيل' };
  }
  return { ok: true, errorAr: null };
}

// ---------------------------------------------------------------------------
// Export package (design §6): selected takes named by sample key + manifest
// ---------------------------------------------------------------------------

export interface StudioExportClip {
  key: string;
  appKey: string | null;
  file: string;
  durationMs: number;
  takeId: string;
  recordedAt: string;
  lifecycle: 're-recorded' | 'approved';
}

export interface StudioExport {
  version: 1;
  exportedAt: string;
  clips: StudioExportClip[];
}

export function exportFileName(key: string): string {
  return `${key}.m4a`;
}

export function buildStudioExport(m: StudioManifest, state: StudioState, nowIso: string): StudioExport {
  const clips: StudioExportClip[] = [];
  for (const c of m.clips) {
    const cs = getClipState(state, c.key);
    const take = selectedTake(state, c.key);
    if (!take) continue;
    clips.push({
      key: c.key,
      appKey: c.appKey,
      file: exportFileName(c.key),
      durationMs: take.durationMs,
      takeId: take.id,
      recordedAt: take.createdAt,
      lifecycle: cs.reviewState === 'approved' ? 'approved' : 're-recorded',
    });
  }
  return { version: 1, exportedAt: nowIso, clips };
}

export function markExported(state: StudioState, exp: StudioExport): StudioState {
  const next: StudioState = { ...state };
  for (const c of exp.clips) {
    const cs = getClipState(next, c.key);
    next[c.key] = { ...cs, status: 'exported', exportedAt: exp.exportedAt };
  }
  return next;
}

// ---------------------------------------------------------------------------
// Persistence (sanitized round-trip, same pattern as audioReview)
// ---------------------------------------------------------------------------

export interface SerializedStudioState {
  version: 1;
  clips: StudioState;
}

const STATUSES: ClipStudioStatus[] = ['unrecorded', 'recorded', 'needs-redo', 'exported'];
const REVIEW_STATES: StudioReviewState[] = ['none', 're-recorded', 'approved', 'needs-correction'];

export function serializeStudioState(state: StudioState): string {
  const payload: SerializedStudioState = { version: 1, clips: state };
  return JSON.stringify(payload);
}

export function deserializeStudioState(raw: string | null): StudioState {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Partial<SerializedStudioState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.clips || typeof parsed.clips !== 'object') return {};
    const out: StudioState = {};
    for (const [key, cs] of Object.entries(parsed.clips)) {
      if (!cs || typeof cs !== 'object') continue;
      const takes: StudioTake[] = Array.isArray(cs.takes)
        ? cs.takes
            .filter((t): t is StudioTake => !!t && typeof t === 'object' && typeof t.id === 'string' && typeof t.uri === 'string')
            .map((t) => ({
              id: t.id,
              uri: t.uri,
              durationMs: typeof t.durationMs === 'number' && Number.isFinite(t.durationMs) ? Math.max(0, Math.round(t.durationMs)) : 0,
              createdAt: typeof t.createdAt === 'string' ? t.createdAt : '',
              peakDb: typeof t.peakDb === 'number' && Number.isFinite(t.peakDb) ? t.peakDb : null,
              likelySilent: t.likelySilent === true,
              sizeBytes: typeof t.sizeBytes === 'number' && Number.isFinite(t.sizeBytes) ? Math.max(0, Math.round(t.sizeBytes)) : null,
            }))
        : [];
      const selectedTakeId =
        typeof cs.selectedTakeId === 'string' && takes.some((t) => t.id === cs.selectedTakeId)
          ? cs.selectedTakeId
          : takes.length
            ? takes[takes.length - 1].id
            : null;
      out[key] = {
        status: STATUSES.includes(cs.status) ? cs.status : takes.length ? 'recorded' : 'unrecorded',
        takes,
        selectedTakeId,
        reviewState: REVIEW_STATES.includes(cs.reviewState) ? cs.reviewState : takes.length ? 're-recorded' : 'none',
        exportedAt: typeof cs.exportedAt === 'string' ? cs.exportedAt : null,
        reviewedAt: typeof cs.reviewedAt === 'string' ? cs.reviewedAt : null,
        reviewNote: typeof cs.reviewNote === 'string' ? cs.reviewNote.slice(0, 500) : '',
      };
    }
    return out;
  } catch {
    return {};
  }
}
