import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { colors, radii, spacing, MIN_TOUCH } from '../theme/colors';
import { useSettings } from './hooks';
import { isBlockedClip, AUDIO_PENDING_NOTICE_AR } from '../audio/approval';
import { refreshStudioOverlay, studioTakeUri, hasFarissOverride } from '../audio/studioOverlay';
import {
  findActiveWord, lineRange, wordReplayPosition, splitDisplayWords,
  type ClipTimings,
} from '../engine/wordSync';

export interface SyncLine { text: string; clipKey: string; }
// Cycle 2: full word timings (439KB) load lazily via dynamic import so
// they stay out of the initial JS bundle; until they arrive, lines
// highlight whole (never a wrong word) and audio still plays.
let TIMING_MAP: Record<string, ClipTimings> = {};
let timingsPromise: Promise<void> | null = null;
function loadTimings(): Promise<void> {
  if (!timingsPromise) {
    timingsPromise = import('../audio/timings.json').then((m) => {
      TIMING_MAP = (m as { default: unknown }).default as Record<string, ClipTimings>;
    }).catch(() => { timingsPromise = null; });
  }
  return timingsPromise;
}
// Cycle 2: the clip asset map also loads lazily (same async chunk as
// the speak module) so it stays out of the initial bundle.
// Meeting 005: clip sources resolve via clipSource (web: static
// docs/audio + lazy manifest, clips.ts outside the Metro graph;
// native: bundled maps). No direct clips.ts import here.
let CLIPS_MAP: Record<string, number | { uri: string }> = {};
let clipsPromise: Promise<void> | null = null;
function loadClips(): Promise<void> {
  if (!clipsPromise) {
    clipsPromise = import('../audio/clipSource').then((m) => m.loadClipIndex()).then((idx) => {
      CLIPS_MAP = idx.clips;
    }).catch(() => { clipsPromise = null; });
  }
  return clipsPromise;
}
const SPEEDS = [0.8, 0.9, 1.0, 1.1];
const FONT_SIZES = [28, 32, 36];
/** expo-audio reports currentTime/duration in ms on web, seconds on native. */
const IS_WEB = Platform.OS === 'web';
const statusPosMs = (st: any): number => (IS_WEB ? (st.currentTime ?? 0) : (st.currentTime ?? 0) * 1000);
const seekArg = (ms: number): number => (IS_WEB ? ms : ms / 1000);

/**
 * قارئ متزامن: يعرض النص ويظلّل الكلمة المنطوقة الآن (وزن 800 + خلفية تركواز فاتحة، بلا تكبير).
 * التظليل يقوده موضع التشغيل الفعلي (updateInterval 60ms) لا مؤقت JS.
 * عند غياب توقيتات كلمات موثوقة يُظلَّل البيت كاملًا (لا كلمة خاطئة أبدًا).
 */
export default function SyncReader({ lines, titleAr }: { lines: SyncLine[]; titleAr?: string }) {
  const { reduceMotion, soundOn } = useSettings();
  const [mode, setMode] = useState<'follow' | 'myself'>('follow');
  const [lineIdx, setLineIdx] = useState(0);
  const [activeWord, setActiveWord] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(2);
  const [fontIdx, setFontIdx] = useState(1);
  const [pauseVerses, setPauseVerses] = useState(true);
  const playerRef = useRef<AudioPlayer | null>(null);
  const scrollRef = useRef<ScrollView | null>(null);
  const lineY = useRef<Record<number, number>>({});
  const stateRef = useRef({ lineIdx: 0, mode: 'follow' as 'follow' | 'myself', pauseVerses: true, speed: 1.0 });
  stateRef.current = { lineIdx, mode, pauseVerses, speed: SPEEDS[speedIdx] };

  const [, setTimingsReady] = useState(0);
  const [, setOverlayReady] = useState(0);
  useEffect(() => { void Promise.all([loadTimings(), loadClips()]).then(() => setTimingsReady((n) => n + 1)); void refreshStudioOverlay().then(() => setOverlayReady((n) => n + 1)); }, []);
  const timingsFor = useCallback((i: number): ClipTimings | undefined => TIMING_MAP[lines[i]?.clipKey], [lines]);
  /** Word timings are trusted only when the clip is approved (all words aligned, confident). */
  const approvedFor = useCallback((i: number): ClipTimings | undefined => {
    if (hasFarissOverride(lines[i]?.clipKey ?? '')) return undefined; // timings belong to the bundled clip, not Fariss's take
    const t = timingsFor(i);
    if (!t || t.reviewStatus !== 'approved') return undefined;
    const display = splitDisplayWords(lines[i]?.text ?? '');
    return t.words.length === display.length ? t : undefined;
  }, [lines, timingsFor]);
  const wordsFor = useCallback((i: number): string[] => splitDisplayWords(lines[i]?.text ?? ''), [lines]);

  const finishedLine = useRef(-1);
  const handleStatus = useCallback((st: any) => {
    const posMs = statusPosMs(st);
    if (stateRef.current.mode === 'follow') {
      const t = approvedFor(stateRef.current.lineIdx);
      if (t) {
        const aw = findActiveWord(t.words, posMs);
        setActiveWord((prev) => (prev === aw ? prev : aw));
      }
    }
    const durMs = IS_WEB ? (st.duration ?? 0) : (st.duration ?? 0) * 1000;
    const finished = st.didJustFinish || (durMs > 0 && posMs >= durMs - 60 && !st.playing);
    if (finished && finishedLine.current !== stateRef.current.lineIdx) {
      finishedLine.current = stateRef.current.lineIdx;
      const cur = stateRef.current.lineIdx;
      if (cur + 1 < lines.length) {
        const go = () => loadLineRef.current(cur + 1, 0, true);
        if (stateRef.current.pauseVerses) setTimeout(go, 700); else go();
      } else { setPlaying(false); setActiveWord(-1); }
    }
  }, [lines, approvedFor]);
  const loadLineRef = useRef<(i: number, seekMs?: number, autoplay?: boolean) => void>(() => {});

  const loadLine = useCallback((i: number, seekMs = 0, autoplay = true) => {
    const key = lines[i]?.clipKey;
    // Meeting 005: Fariss's own recording («بصوت فارس») ranks highest and
    // replaces the bundled clip, so the blocked-clip ban does not apply
    // when his take is what plays. Refresh first so a just-attached
    // recording plays immediately.
    void refreshStudioOverlay().then(() => {
    const overrideUri = key ? studioTakeUri(key) : undefined;
    // Lifecycle gate: blocked audio (speaks different words than shown)
    // never plays; the line stays readable with a clear notice.
    if (key && !overrideUri && isBlockedClip(key)) {
      playerRef.current?.remove(); playerRef.current = null;
      setLineIdx(i); setActiveWord(-1); setPlaying(false);
      return;
    }
    const src = overrideUri ? { uri: overrideUri } : key ? CLIPS_MAP[key] : undefined;
    if (!src) {
      // Clip map still loading (lazy chunk): load, then retry this line.
      if (key) void loadClips().then(() => loadLineRef.current(i, seekMs, autoplay));
      return;
    }
    playerRef.current?.remove();
    finishedLine.current = -1;
    const p = createAudioPlayer(src, 60);
    playerRef.current = p;
    setLineIdx(i); setActiveWord(-1);
    p.setPlaybackRate(stateRef.current.speed, 'high');
    p.addListener('playbackStatusUpdate', (st: any) => {
      if (!st?.isLoaded) return;
      handleStatus(st);
    });
    // Web fallback: expo-audio web may not deliver status events; poll the
    // player's actual currentTime (real playback position, not a wall clock).
    const poll = setInterval(() => {
      if (playerRef.current !== p) { clearInterval(poll); return; }
      const st: any = (p as any).currentStatus;
      if (st?.isLoaded) handleStatus(st);
    }, 60);
    if (seekMs > 0) { p.seekTo(seekArg(seekMs)).catch(() => {}); }
    if (autoplay) { p.play(); setPlaying(true); } else setPlaying(false);
    });
  }, [lines, approvedFor, handleStatus]);
  loadLineRef.current = loadLine;

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    return () => { playerRef.current?.remove(); playerRef.current = null; };
  }, []);

  useEffect(() => { // تمرير هادئ عند تغير البيت
    const y = lineY.current[lineIdx];
    if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - 40), animated: !reduceMotion });
  }, [lineIdx, reduceMotion]);

  function togglePlay() {
    const p = playerRef.current;
    if (!p) { loadLine(lineIdx, 0, true); return; }
    if (playing) { p.pause(); setPlaying(false); } else { p.play(); setPlaying(true); }
  }
  function replayWord() {
    const t = approvedFor(lineIdx); const p = playerRef.current;
    if (!t || !p) return;
    const w = t.words[activeWord >= 0 ? activeWord : 0];
    if (!w) return;
    p.seekTo(seekArg(wordReplayPosition(w))).catch(() => {}); p.play(); setPlaying(true);
  }
  function replayLine() { loadLine(lineIdx, 0, true); }
  function tapWord(li: number, wi: number) {
    const t = approvedFor(li);
    const w = t?.words[wi];
    if (li === lineIdx && playerRef.current && w) {
      playerRef.current.seekTo(seekArg(w.startMs)).catch(() => {});
      playerRef.current.play(); setPlaying(true);
    } else {
      loadLine(li, w ? w.startMs : 0, true);
    }
  }
  function cycleSpeed() {
    const next = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(next);
    playerRef.current?.setPlaybackRate(SPEEDS[next], 'high');
  }

  const fontSize = FONT_SIZES[fontIdx];
  return (
    <View style={s.wrap}>
      {titleAr ? <Text style={[s.title, { fontSize: 20 }]}>{titleAr}</Text> : null}
      <View style={s.controls}>
        <Pressable accessibilityLabel={playing ? 'إيقاف' : 'تشغيل'} accessibilityRole="button" disabled={!!(lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey)))} accessibilityState={{ disabled: !!(lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey))) }} style={[s.bigBtn, lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey)) ? s.bigBtnDisabled : null]} onPress={togglePlay}>
          <Text style={s.bigBtnText}>{lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey)) ? '🔇 الصوت قيد التسجيل' : playing ? '⏸ إيقاف' : '▶ تشغيل'}</Text>
        </Pressable>
        <Pressable accessibilityLabel="أعد الكلمة" accessibilityRole="button" disabled={!!(lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey)))} accessibilityState={{ disabled: !!(lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey))) }} style={[s.btn, lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey)) ? s.btnDisabled : null]} onPress={replayWord}><Text style={s.btnText}>🔁 الكلمة</Text></Pressable>
        <Pressable accessibilityLabel="أعد البيت" accessibilityRole="button" disabled={!!(lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey)))} accessibilityState={{ disabled: !!(lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey))) }} style={[s.btn, lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey)) ? s.btnDisabled : null]} onPress={replayLine}><Text style={s.btnText}>↩ البيت</Text></Pressable>
        <Pressable accessibilityLabel="سرعة القراءة" accessibilityRole="button" style={s.btn} onPress={cycleSpeed}><Text style={s.btnText}>{SPEEDS[speedIdx]}×</Text></Pressable>
      </View>
      <View style={s.controls}>
        <Pressable accessibilityLabel="وضع أستمع وأتابع" accessibilityRole="button" accessibilityState={{ selected: mode === 'follow' }} style={[s.chip, mode === 'follow' && s.chipOn]} onPress={() => setMode('follow')}><Text style={s.chipText}>🎧 أستمع وأتابع</Text></Pressable>
        <Pressable accessibilityLabel="وضع أقرأ بنفسي" accessibilityRole="button" accessibilityState={{ selected: mode === 'myself' }} style={[s.chip, mode === 'myself' && s.chipOn]} onPress={() => { setMode('myself'); setActiveWord(-1); }}><Text style={s.chipText}>📖 أقرأ بنفسي</Text></Pressable>
        <Pressable accessibilityLabel="حجم الخط" accessibilityRole="button" style={s.chip} onPress={() => setFontIdx((fontIdx + 1) % FONT_SIZES.length)}><Text style={s.chipText}>حجم {fontSize}</Text></Pressable>
        <Pressable accessibilityLabel="وقفة بين الأبيات" accessibilityRole="button" accessibilityState={{ selected: pauseVerses }} style={[s.chip, pauseVerses && s.chipOn]} onPress={() => setPauseVerses(!pauseVerses)}><Text style={s.chipText}>⏳ وقفة بين الأبيات</Text></Pressable>
      </View>
      <ScrollView ref={scrollRef} style={s.scroll} contentContainerStyle={{ paddingBottom: 24 }}>
        {lines.map((line, li) => {
          const words = wordsFor(li);
          const hasTimings = !!approvedFor(li);
          const lineActive = mode === 'follow' && li === lineIdx && playing;
          return (
            <View key={li} onLayout={(e) => { lineY.current[li] = e.nativeEvent.layout.y; }}
              style={[s.line, lineActive && !hasTimings && s.lineActive]}>
              <Text style={{ lineHeight: fontSize * 1.8, textAlign: 'center' }}>
                {words.map((w, wi) => {
                  const active = mode === 'follow' && li === lineIdx && wi === activeWord;
                  return (
                    <Text key={wi} onPress={() => tapWord(li, wi)}
                      style={{ fontSize, fontWeight: active ? '800' : '500', color: colors.text, backgroundColor: active ? '#99F6E4' : 'transparent' }}>
                      {w}{wi < words.length - 1 ? ' ' : ''}
                    </Text>
                  );
                })}
              </Text>
            </View>
          );
        })}
      </ScrollView>
      {lines[lineIdx] && (isBlockedClip(lines[lineIdx].clipKey) && !hasFarissOverride(lines[lineIdx].clipKey)) ? <Text style={s.note}>{AUDIO_PENDING_NOTICE_AR}</Text> : null}
      {!soundOn ? <Text style={s.note}>الصوت مغلق من الإعدادات — فعّله لتسمع القصيدة.</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, gap: spacing.sm },
  title: { fontWeight: '800', color: colors.text, textAlign: 'center' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  bigBtn: { minHeight: MIN_TOUCH + 8, minWidth: 130, backgroundColor: colors.violet, borderRadius: radii.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  bigBtnText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  bigBtnDisabled: { backgroundColor: colors.muted, opacity: 0.75 },
  btnDisabled: { opacity: 0.5, borderColor: colors.muted },
  btn: { minHeight: MIN_TOUCH, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.border, borderRadius: radii.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  btnText: { fontWeight: '700', color: colors.text, fontSize: 15 },
  chip: { minHeight: MIN_TOUCH, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.border, borderRadius: radii.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  chipOn: { backgroundColor: '#CCFBF1', borderColor: '#0F766E' },
  chipText: { fontWeight: '700', color: colors.text, fontSize: 14 },
  scroll: { flex: 1, backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md },
  line: { paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12 },
  lineActive: { backgroundColor: '#CCFBF1' },
  note: { color: colors.muted, textAlign: 'center' },
});
