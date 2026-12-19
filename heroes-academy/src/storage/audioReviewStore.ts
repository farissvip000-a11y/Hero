// AsyncStorage persistence for the in-app human audio review (round 4).
// Pure verdict logic lives in src/engine/audioReview.ts.

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  deserializeReviewState,
  serializeReviewState,
  type ReviewState,
  type SerializedReviewState,
} from '../engine/audioReview';

export const AUDIO_REVIEW_KEY = 'ha.audioReview.v1';

export async function loadAudioReview(): Promise<SerializedReviewState> {
  try {
    return deserializeReviewState(await AsyncStorage.getItem(AUDIO_REVIEW_KEY));
  } catch {
    return deserializeReviewState(null);
  }
}

export async function saveAudioReview(state: ReviewState, reviewer: string): Promise<void> {
  try {
    await AsyncStorage.setItem(AUDIO_REVIEW_KEY, serializeReviewState(state, reviewer));
  } catch {
    // A failed save must never crash the review session; the in-memory
    // state remains and the next verdict retries the write.
  }
}

export async function clearAudioReview(): Promise<void> {
  try {
    await AsyncStorage.removeItem(AUDIO_REVIEW_KEY);
  } catch {
    // ignore
  }
}
