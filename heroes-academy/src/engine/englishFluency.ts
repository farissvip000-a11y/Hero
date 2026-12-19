// English fluency + production helpers (round 2). Fluency reuses the shared
// human-observed computeFluency from fluency.ts — English reading speed is
// measured the same honest way (parent/self-timed observation), never by
// pretending the app scored the child's speech.

import { computeFluency, type FluencyObservationInput, type FluencyResult } from './fluency';

export function computeEnglishFluency(input: Omit<FluencyObservationInput, 'language'>): FluencyResult {
  return computeFluency({ ...input, language: 'english' });
}

function normalizeWord(w: string): string {
  return w.toLowerCase().replace(/[.,!?;:'"()]/g, '').trim();
}

/**
 * Checks a sentence built from word tiles against the target sentence.
 * Tolerant to letter case and end punctuation; word ORDER must match
 * (that is the skill being tested). Accepts either an array of chosen
 * words or a single typed string.
 */
export function checkSentenceBuild(words: string[] | string, target: string): boolean {
  const got = (Array.isArray(words) ? words : words.split(/\s+/)).map(normalizeWord).filter(Boolean);
  const want = target.split(/\s+/).map(normalizeWord).filter(Boolean);
  if (got.length !== want.length) return false;
  return got.every((w, i) => w === want[i]);
}

/** Which target words the child placed correctly, for gentle feedback. */
export function sentenceBuildFeedback(words: string[] | string, target: string): { correctPositions: boolean[]; missing: string[] } {
  const got = (Array.isArray(words) ? words : words.split(/\s+/)).map(normalizeWord).filter(Boolean);
  const want = target.split(/\s+/).map(normalizeWord).filter(Boolean);
  const correctPositions = want.map((w, i) => got[i] === w);
  const gotSet = new Set(got);
  return { correctPositions, missing: want.filter((w) => !gotSet.has(w)) };
}

/**
 * Checks a free short-sentence writing attempt against its word bank:
 * every content word must come from the bank (or be a known sight word),
 * and the sentence must contain at least `minWords` words. This evidences
 * independent production, not copying.
 */
export function checkIndependentSentence(
  sentence: string,
  wordBank: string[],
  sightWords: string[] = [],
  minWords = 3,
): { ok: boolean; unknownWords: string[]; wordCount: number } {
  const words = sentence.split(/\s+/).map(normalizeWord).filter(Boolean);
  const allowed = new Set([...wordBank, ...sightWords].map(normalizeWord));
  const unknownWords = words.filter((w) => !allowed.has(w));
  return { ok: words.length >= minWords && unknownWords.length === 0, unknownWords, wordCount: words.length };
}
