// Recorder for Fariss's lesson self-recording (meeting 005, Team 4).
// Web/PWA: MediaRecorder directly -> Blob -> IndexedDB (persistent).
// Native: expo-audio recorder -> file -> documentDirectory.
// One small state machine for both: idle -> recording -> preview.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { STUDIO_RECORDING_OPTIONS, setRecordingMode, useMicPermission } from './useStudio';
// Minimal web-media types: tsconfig has no DOM lib (React Native types),
// so the browser recorder surface is declared locally.
type WebMediaStreamTrack = { stop(): void };
type WebMediaStream = { getTracks(): WebMediaStreamTrack[] };
type WebMediaRecorder = {
  mimeType: string;
  state: string;
  ondataavailable: ((ev: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
  start(timeslice?: number): void;
  stop(): void;
};
type WebMediaRecorderCtor = {
  new (stream: WebMediaStream, opts?: { mimeType?: string; audioBitsPerSecond?: number }): WebMediaRecorder;
  isTypeSupported(mime: string): boolean;
};
const WebMediaRecorderImpl = (globalThis as { MediaRecorder?: WebMediaRecorderCtor }).MediaRecorder;



export interface LessonTake {
  /** Web: recorded blob. Native: recorder file URI. */
  blob?: Blob;
  fileUri?: string;
  mime: string;
  durationMs: number;
  sizeBytes: number;
  /** Playable preview URI (object URL on web, file URI on native). */
  previewUri: string;
}

export type RecorderPhase = 'idle' | 'recording' | 'preview' | 'error';

const MAX_DURATION_MS = 120_000; // a lesson element, not a lecture

export function useLessonRecorder() {
  const isWeb = Platform.OS === 'web';
  const mic = useMicPermission();
  const nativeRecorder = useAudioRecorder(STUDIO_RECORDING_OPTIONS);
  const nativeState = useAudioRecorderState(nativeRecorder, 100);

  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [take, setTake] = useState<LessonTake | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [errorAr, setErrorAr] = useState('');

  const mediaRecorderRef = useRef<WebMediaRecorder | null>(null);
  const streamRef = useRef<WebMediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  const discardTake = useCallback(() => {
    if (previewUrlRef.current) {
      try { URL.revokeObjectURL(previewUrlRef.current); } catch { /* noop */ }
      previewUrlRef.current = null;
    }
    setTake(null);
    setElapsedMs(0);
    setPhase('idle');
    setErrorAr('');
  }, []);

  useEffect(() => () => {
    clearTimer();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (previewUrlRef.current) {
      try { URL.revokeObjectURL(previewUrlRef.current); } catch { /* noop */ }
    }
  }, [clearTimer]);

  const stop = useCallback(async () => {
    clearTimer();
    if (isWeb) {
      const mr = mediaRecorderRef.current;
      if (mr && mr.state !== 'inactive') mr.stop(); // onstop builds the take
      return;
    }
    try {
      const durationMs = Math.round(nativeState.durationMillis || elapsedMs);
      await nativeRecorder.stop();
      await setRecordingMode(false);
      const uri = nativeRecorder.uri;
      if (!uri) {
        setErrorAr('لم ينتج التسجيل ملفًا — حاول مرة أخرى');
        setPhase('error');
        return;
      }
      setTake({
        fileUri: uri,
        mime: 'audio/mp4',
        durationMs,
        sizeBytes: 0,
        previewUri: uri,
      });
      setPhase('preview');
    } catch {
      setErrorAr('تعذّر إيقاف التسجيل — حاول مرة أخرى');
      setPhase('error');
    }
  }, [clearTimer, elapsedMs, isWeb, nativeRecorder, nativeState.durationMillis]);

  // Auto-stop at the cap so a forgotten recorder cannot fill the phone.
  useEffect(() => {
    if (phase === 'recording' && elapsedMs >= MAX_DURATION_MS) void stop();
  }, [elapsedMs, phase, stop]);

  const start = useCallback(async () => {
    setErrorAr('');
    discardTake();
    if (mic.permission !== 'granted') {
      const next = await mic.request();
      if (next !== 'granted' && !isWeb) {
        setErrorAr('إذن الميكروفون مرفوض — فعّله من إعدادات الجهاز ثم أعد المحاولة');
        setPhase('error');
        return;
      }
    }
    try {
      if (isWeb) {
        const nav = navigator as Navigator & {
          mediaDevices?: { getUserMedia(c: { audio: boolean }): Promise<WebMediaStream> };
        };
        if (!nav.mediaDevices?.getUserMedia || !WebMediaRecorderImpl) {
          setErrorAr('هذا المتصفح لا يدعم التسجيل — جرّب متصفحًا حديثًا');
          setPhase('error');
          return;
        }
        const stream = await nav.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const mime = WebMediaRecorderImpl.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : WebMediaRecorderImpl.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';
        const mr = mime ? new WebMediaRecorderImpl(stream, { mimeType: mime, audioBitsPerSecond: 48000 }) : new WebMediaRecorderImpl(stream);
        chunksRef.current = [];
        mr.ondataavailable = (ev) => { if (ev.data.size > 0) chunksRef.current.push(ev.data); };
        mr.onstop = () => {
          streamRef.current?.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
          const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
          const durationMs = Math.max(0, Date.now() - startedAtRef.current);
          const previewUri = URL.createObjectURL(blob);
          previewUrlRef.current = previewUri;
          setTake({ blob, mime: blob.type, durationMs, sizeBytes: blob.size, previewUri });
          setPhase('preview');
        };
        mediaRecorderRef.current = mr;
        startedAtRef.current = Date.now();
        mr.start(250);
      } else {
        await setRecordingMode(true);
        await nativeRecorder.prepareToRecordAsync();
        nativeRecorder.record();
        startedAtRef.current = Date.now();
      }
      setElapsedMs(0);
      setPhase('recording');
      timerRef.current = setInterval(() => {
        setElapsedMs(Date.now() - startedAtRef.current);
      }, 100);
    } catch {
      setErrorAr('تعذّر بدء التسجيل — تحقق من إذن الميكروفون وحاول مرة أخرى');
      setPhase('error');
    }
  }, [discardTake, isWeb, mic, nativeRecorder]);

  return {
    phase,
    take,
    elapsedMs: phase === 'recording' ? elapsedMs : take?.durationMs ?? 0,
    errorAr,
    micPermission: mic.permission,
    start,
    stop,
    discardTake,
    maxDurationMs: MAX_DURATION_MS,
  };
}
