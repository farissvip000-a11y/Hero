// Recovery store — AsyncStorage wiring over the pure engine
// (src/engine/recoveryProgress.ts). One key, canonical shape:
// skillStates + permanent testRecords + capped itemResponses +
// lessonProgress + rewards (PRODUCT_SPEC_01 §3 / MEASUREMENT_01 §3.4).
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  RECOVERY_PROGRESS_KEY,
  emptyStore,
  type RecoveryStore,
} from '../engine/recoveryProgress';

export type {
  RecoveryStore,
  SkillState,
  TestRecord,
  LessonProgress,
  AnsweredItem,
  RecordTestOutcome,
  HeroPiece,
  WorldGrowthStage,
} from '../engine/recoveryProgress';
export {
  getSkillState,
  effectiveStatus,
  isTestBUnlocked,
  isReviewDue,
  needsParentSupport,
  selectTestItems,
  seenItemIds,
  recordTest,
  recordPlacement,
  recordPractice,
  buildRemediation,
  HERO_PIECES,
  isPieceUnlocked,
  nextPiece,
  unlockedPieceCount,
  WORLD_GROWTH_STAGES,
  worldGrowthStage,
  lessonAvailability,
  recoveryAudioAllowed,
  QURAN_PENDING_NOTICE_AR,
  QURAN_MACHINE_VERIFIED_LABEL_AR,
  AUDIO_PENDING_LESSON_AR,
  toEasternDigits,
  localDateString,
  REVIEW_QUESTION_COUNT,
  REVIEW_PASS_MIN,
} from '../engine/recoveryProgress';

function isStoreShape(v: unknown): v is RecoveryStore {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.skillStates === 'object' &&
    o.skillStates !== null &&
    Array.isArray(o.testRecords) &&
    Array.isArray(o.itemResponses) &&
    typeof o.lessonProgress === 'object' &&
    o.lessonProgress !== null &&
    typeof o.rewards === 'object' &&
    o.rewards !== null
  );
}

export async function loadRecoveryStore(): Promise<RecoveryStore> {
  try {
    const raw = await AsyncStorage.getItem(RECOVERY_PROGRESS_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as unknown;
    if (!isStoreShape(parsed)) return emptyStore();
    return { ...emptyStore(), ...parsed };
  } catch {
    return emptyStore();
  }
}

export async function saveRecoveryStore(store: RecoveryStore): Promise<void> {
  try {
    await AsyncStorage.setItem(RECOVERY_PROGRESS_KEY, JSON.stringify(store));
  } catch {
    // Saving must never crash a lesson; the next save retries.
  }
}

/** Load → mutate (engine functions mutate the store) → save → return. */
export async function updateRecoveryStore<T>(
  fn: (store: RecoveryStore) => T,
): Promise<{ store: RecoveryStore; result: T }> {
  const store = await loadRecoveryStore();
  const result = fn(store);
  await saveRecoveryStore(store);
  return { store, result };
}

export const APP_VERSION = '0.1.0';
