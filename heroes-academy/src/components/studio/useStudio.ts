// Shared Audio Studio wiring: manifest + persisted state + recorder
// options. Screens stay thin; all rules live in src/engine/audioStudio.ts.

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioQuality,
  IOSOutputFormat,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type RecordingOptions,
} from 'expo-audio';
import manifestData from '../../content/studio/sample-manifest.json';
import { refreshStudioOverlay } from '../../audio/studioOverlay';
import {
  validateStudioManifest,
  type StudioManifest,
  type StudioState,
} from '../../engine/audioStudio';
import {
  loadStudioState,
  loadTimingOverrides,
  saveStudioState,
  saveTimingOverrides,
} from '../../storage/audioStudioStore';
import type { TimingOverrides } from '../../engine/timingEditor';

export const STUDIO_MANIFEST = manifestData as unknown as StudioManifest;

export const MANIFEST_CHECK = validateStudioManifest(STUDIO_MANIFEST);

/** m4a/AAC mono 44.1kHz ~64kbps with live metering (design §2/§4). */
export const STUDIO_RECORDING_OPTIONS: RecordingOptions = {
  isMeteringEnabled: true,
  extension: '.m4a',
  sampleRate: 44100,
  numberOfChannels: 1,
  bitRate: 64000,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.MEDIUM },
  web: { mimeType: 'audio/webm', bitsPerSecond: 64000 },
};

export type MicPermission = 'unknown' | 'granted' | 'denied';

export function useMicPermission(): {
  permission: MicPermission;
  request: () => Promise<MicPermission>;
} {
  const [permission, setPermission] = useState<MicPermission>('unknown');
  useEffect(() => {
    let live = true;
    getRecordingPermissionsAsync()
      .then((r) => {
        if (live) setPermission(r.granted ? 'granted' : 'denied');
      })
      .catch(() => {
        if (live) setPermission('denied');
      });
    return () => {
      live = false;
    };
  }, []);
  const request = useCallback(async (): Promise<MicPermission> => {
    try {
      const r = await requestRecordingPermissionsAsync();
      const next: MicPermission = r.granted ? 'granted' : 'denied';
      setPermission(next);
      return next;
    } catch {
      setPermission('denied');
      return 'denied';
    }
  }, []);
  return { permission, request };
}

/** Recording audio mode on/off (design §2: set before, restore after). */
export async function setRecordingMode(on: boolean): Promise<void> {
  try {
    await setAudioModeAsync({ allowsRecording: on, playsInSilentMode: true });
  } catch {
    // Mode failure surfaces as a recording error at prepare time.
  }
}

export interface StudioStore {
  loaded: boolean;
  state: StudioState;
  overrides: TimingOverrides;
  update: (next: StudioState) => void;
  updateOverrides: (next: TimingOverrides) => void;
}

export function useStudioStore(): StudioStore {
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<StudioState>({});
  const [overrides, setOverrides] = useState<TimingOverrides>({});
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    let live = true;
    (async () => {
      const [s, o] = await Promise.all([loadStudioState(), loadTimingOverrides()]);
      if (!live) return;
      setState(s);
      setOverrides(o);
      setLoaded(true);
    })();
    return () => {
      live = false;
    };
  }, []);

  const update = useCallback((next: StudioState) => {
    setState(next);
    // Round 7: a fresh approval unlocks lesson audio instantly.
    void saveStudioState(next).then(() => refreshStudioOverlay());
  }, []);

  const updateOverrides = useCallback((next: TimingOverrides) => {
    setOverrides(next);
    void saveTimingOverrides(next);
  }, []);

  return { loaded, state, overrides, update, updateOverrides };
}

export function clipTitleAr(clip: { letterName: string | null; haraka: string | null; group: string; recordText: string }): string {
  if (clip.group === 'nasheed1') return 'نشيد ابتهالات';
  if (clip.group === 'carrier20') return `كلمة حاملة: ${clip.recordText}`;
  const harakaAr: Record<string, string> = {
    fatha: 'فتحة',
    damma: 'ضمة',
    kasra: 'كسرة',
    maddAlif: 'مد بالألف',
    maddWaw: 'مد بالواو',
    maddYa: 'مد بالياء',
    shadda: 'شدة',
    sukun: 'سكون',
  };
  const h = clip.haraka ? harakaAr[clip.haraka] ?? clip.haraka : '';
  return `${clip.letterName ?? ''} — ${h}`.trim();
}

export function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  const tenth = Math.floor((ms % 1000) / 100);
  return `${s}.${tenth} ث`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}
