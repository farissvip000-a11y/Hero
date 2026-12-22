// Quran repeat engine (meeting 005, Team 3): ayah repeat ×1/3/5/10/∞,
// range from–to ×rounds, whole-surah loop — for memorization/tilawa.
//
// ABSOLUTE RULE (Fariss 2026-12-20): Quran audio is the official reciter
// only (Mishary Rashid Alafasy). This engine plays bundled reciter clips
// by key and has NO TTS/synthetic fallback of any kind. Gate discipline:
// the caller passes `isPlayable` (approval.ts machine-verified/approved
// check); a key that fails the gate never enters the queue — pending
// ear-priority ayahs (77:13, 78:32, 79:4) are skipped in child UI and
// play only via the PIN-gated parent path (quranParentReview.ts).
//
// Two layers:
//  1. Pure queue logic (buildRepeatQueue / queueFor*) — unit-tested
//     headlessly in tests/quran-queue.test.cjs.
//  2. QuranQueuePlayer — plays one clip, awaits expo-audio
//     `playbackStatusUpdate` with didJustFinish, with a safety timeout
//     (clip duration from quran-durations.json + 3s) so a lost finish
//     event can never hang the queue. Backend is injectable for tests.
import DURATIONS from './quran-durations.json';

export const BASMALA_CLIP = 'quran_basmala';

/** Ayah counts for the 8 grade-4 surahs (book order unit 1). */
export const SURAH_AYAH_COUNTS: Record<number, number> = {
  91: 15, // الشمس حفظ
  84: 25, // الانشقاق حفظ
  81: 29, // التكوير حفظ
  83: 36, // المطففين حفظ
  80: 42, // عبس حفظ
  78: 40, // النبأ تلاوة
  79: 46, // النازعات تلاوة
  77: 50, // المرسلات تلاوة
};

export type RepeatCount = number | 'infinite';

export interface QueueItem {
  key: string;
  /** Surah number, or 1 for the independent basmala clip. */
  surah: number;
  /** Ayah number within the surah (1 for basmala, shown unnumbered). */
  ayah: number;
  /** 1-based round (pass over the key list). */
  round: number;
  /** Total rounds, or 'infinite'. */
  rounds: RepeatCount;
  /** 1-based position inside this round. */
  indexInRound: number;
  /** Keys per round (after gate filtering). */
  roundSize: number;
}

export function ayahKey(surah: number, ayah: number): string {
  return `quran_${String(surah).padStart(3, '0')}_${String(ayah).padStart(3, '0')}`;
}

export function parseQuranKey(key: string): { surah: number; ayah: number } | null {
  if (key === BASMALA_CLIP) return { surah: 1, ayah: 1 };
  const m = /^quran_(\d{3})_(\d{3})$/.exec(key);
  if (!m) return null;
  return { surah: parseInt(m[1], 10), ayah: parseInt(m[2], 10) };
}

function assertCount(count: RepeatCount, what: string): void {
  if (count === 'infinite') return;
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`${what} must be a positive integer or 'infinite', got ${count}`);
  }
}

function assertSurah(surah: number): number {
  const total = SURAH_AYAH_COUNTS[surah];
  if (!total) throw new RangeError(`surah ${surah} is not in the grade-4 set`);
  return total;
}

export interface QueueOptions {
  /** Gate check per key; failing keys are excluded (never substituted). */
  isPlayable?: (key: string) => boolean;
}

/**
 * Pure queue: repeat `keys` for `rounds` rounds (or forever).
 * Keys failing the gate are dropped before round 1; an all-blocked
 * queue is empty (caller shows the honest pending notice).
 */
export function* buildRepeatQueue(
  keys: string[],
  rounds: RepeatCount,
  opts: QueueOptions = {},
): Generator<QueueItem> {
  assertCount(rounds, 'rounds');
  const playable = opts.isPlayable ? keys.filter(opts.isPlayable) : keys.slice();
  if (playable.length === 0) return;
  let round = 0;
  while (rounds === 'infinite' || round < rounds) {
    round += 1;
    for (let i = 0; i < playable.length; i++) {
      const parsed = parseQuranKey(playable[i]);
      yield {
        key: playable[i],
        surah: parsed?.surah ?? 0,
        ayah: parsed?.ayah ?? 0,
        round,
        rounds,
        indexInRound: i + 1,
        roundSize: playable.length,
      };
    }
  }
}

/** Repeat a single ayah ×count (UI offers 1/3/5/10/∞). */
export function queueForAyah(
  surah: number,
  ayah: number,
  count: RepeatCount,
  opts: QueueOptions = {},
): Generator<QueueItem> {
  const total = assertSurah(surah);
  if (!Number.isInteger(ayah) || ayah < 1 || ayah > total) {
    throw new RangeError(`ayah ${ayah} out of range 1..${total} for surah ${surah}`);
  }
  return buildRepeatQueue([ayahKey(surah, ayah)], count, opts);
}

/** Play ayahs from–to (inclusive) ×rounds. Bounds are strict. */
export function queueForRange(
  surah: number,
  from: number,
  to: number,
  rounds: RepeatCount,
  opts: QueueOptions = {},
): Generator<QueueItem> {
  const total = assertSurah(surah);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > total || from > to) {
    throw new RangeError(
      `range ${from}..${to} invalid for surah ${surah} (1..${total}, from ≤ to)`,
    );
  }
  const keys: string[] = [];
  for (let a = from; a <= to; a++) keys.push(ayahKey(surah, a));
  return buildRepeatQueue(keys, rounds, opts);
}

/**
 * Whole surah ×rounds (loop with 'infinite'). The independent basmala
 * clip plays once at the start by default (never glued into ayah 1,
 * never numbered); pass basmala:'each-round' or 'none' to change.
 */
export function* queueForSurah(
  surah: number,
  rounds: RepeatCount,
  opts: QueueOptions & { basmala?: 'once' | 'each-round' | 'none' } = {},
): Generator<QueueItem> {
  const total = assertSurah(surah);
  assertCount(rounds, 'rounds');
  const basmalaMode = opts.basmala ?? 'once';
  const ayahKeys: string[] = [];
  for (let a = 1; a <= total; a++) ayahKeys.push(ayahKey(surah, a));
  const playableAyahs = opts.isPlayable ? ayahKeys.filter(opts.isPlayable) : ayahKeys;
  const basmalaPlayable = !opts.isPlayable || opts.isPlayable(BASMALA_CLIP);
  if (playableAyahs.length === 0) return;
  let round = 0;
  while (rounds === 'infinite' || round < rounds) {
    round += 1;
    const withBasmala =
      basmalaPlayable && (basmalaMode === 'each-round' || (basmalaMode === 'once' && round === 1));
    const keys = withBasmala ? [BASMALA_CLIP, ...playableAyahs] : playableAyahs;
    for (let i = 0; i < keys.length; i++) {
      const parsed = parseQuranKey(keys[i]);
      yield {
        key: keys[i],
        surah: parsed?.surah ?? surah,
        ayah: parsed?.ayah ?? 0,
        round,
        rounds,
        indexInRound: i + 1,
        roundSize: keys.length,
      };
    }
  }
}

/** Clip duration (seconds) from the verified source registry. */
export function clipDurationSec(key: string): number | undefined {
  return (DURATIONS as Record<string, number>)[key];
}

// ---------------------------------------------------------------- player

export interface ClipBackend {
  /** Start the clip; resolves when it finishes (or safety timeout). */
  play(key: string): Promise<void>;
  /** Stop whatever is playing right now. */
  stop(): void;
}

export type PlayerEvent =
  | { type: 'item'; item: QueueItem }
  | { type: 'done'; reason: 'finished' | 'stopped' | 'error'; played: number };

export class QuranQueuePlayer {
  private backend: ClipBackend;
  private listeners = new Set<(e: PlayerEvent) => void>();
  private generation = 0;
  private currentItem: QueueItem | null = null;
  private playedCount = 0;

  constructor(backend?: ClipBackend) {
    this.backend = backend ?? createExpoBackend();
  }

  get current(): QueueItem | null {
    return this.currentItem;
  }

  get playing(): boolean {
    return this.currentItem !== null;
  }

  subscribe(listener: (e: PlayerEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(e: PlayerEvent): void {
    for (const l of [...this.listeners]) {
      try {
        l(e);
      } catch {
        /* a broken listener must not break recitation */
      }
    }
  }

  /**
   * Play a queue to completion (or stop()). Starting a new queue stops
   * the previous one. Resolves with the number of clips played.
   */
  async play(queue: Iterable<QueueItem>): Promise<number> {
    const gen = ++this.generation;
    this.backend.stop();
    let played = 0;
    this.playedCount = 0;
    try {
      for (const item of queue) {
        if (gen !== this.generation) break;
        this.currentItem = item;
        this.emit({ type: 'item', item });
        await this.backend.play(item.key);
        if (gen !== this.generation) break;
        played += 1;
        this.playedCount = played;
      }
    } catch {
      if (gen === this.generation) {
        this.currentItem = null;
        this.emit({ type: 'done', reason: 'error', played });
      }
      return played;
    }
    if (gen === this.generation) {
      this.currentItem = null;
      this.emit({ type: 'done', reason: 'finished', played });
    }
    return played;
  }

  /** Immediate stop: current clip silenced, queue abandoned. */
  stop(): void {
    if (this.currentItem === null) {
      this.generation += 1;
      this.backend.stop();
      return;
    }
    this.generation += 1;
    this.backend.stop();
    this.currentItem = null;
    this.emit({ type: 'done', reason: 'stopped', played: this.playedCount });
  }
}

/**
 * expo-audio backend. Both imports are dynamic (same reason as
 * playApprovedClip: nothing audio-related evaluates at route load).
 * Waits for didJustFinish; safety timeout = duration + 3s from the
 * registry (fallback 30s) so a lost event never hangs the queue.
 */
export function createExpoBackend(): ClipBackend {
  let player: {
    pause: () => void;
    remove: () => void;
    play: () => void;
    addListener: (
      event: string,
      cb: (status: { didJustFinish?: boolean }) => void,
    ) => { remove: () => void };
  } | null = null;
  let settle: (() => void) | null = null;
  let modeReady = false;

  const release = () => {
    if (player) {
      try {
        player.pause();
        player.remove();
      } catch {
        /* already released */
      }
      player = null;
    }
  };

  return {
    async play(key: string): Promise<void> {
      release();
      const [clipSource, audio] = await Promise.all([
        import('./clipSource'),
        import('expo-audio'),
      ]);
      const index = await clipSource.loadClipIndex();
      const source = index.clips[clipSource.resolveClipKey(key)];
      if (!source) throw new Error(`quran clip missing: ${key}`);
      if (!modeReady) {
        modeReady = true;
        await audio.setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
      }
      const p = audio.createAudioPlayer(source) as unknown as NonNullable<typeof player>;
      player = p;
      const timeoutMs = ((clipDurationSec(key) ?? 27) + 3) * 1000;
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          try {
            sub.remove();
          } catch {
            /* listener already gone */
          }
          if (settle === finish) settle = null;
          resolve();
        };
        const timer = setTimeout(finish, timeoutMs);
        const sub = p.addListener('playbackStatusUpdate', (status) => {
          if (status?.didJustFinish) finish();
        });
        settle = finish;
        p.play();
      });
      if (player === p) release();
    },
    stop(): void {
      release();
      if (settle) settle();
    },
  };
}

/**
 * Shared player for the lesson UI: ayah rows (RecoveryVisual) and the
 * repeat bar (AudioGateButton) subscribe to the same current item, so
 * the playing ayah highlights in both places and any new tap stops the
 * previous queue.
 */
export const sharedQuranPlayer = new QuranQueuePlayer();
