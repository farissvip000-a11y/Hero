// Recovery clip playback through expo-audio only (Recovery never
// uses TTS — PRODUCT_SPEC_01 A7 — so no TTS path exists here).
//
// 2026-12-21 audio outage: this module used dynamic import() for
// clips + expo-audio, the same asyncRequire failure that killed
// hooks' speak loading (chunk emitted but unreferenced from the
// entry bundle → import never resolves → silent taps). Imports are
// STATIC now so playback depends on no chunk fetch, and failures
// log to console + the parent-visible fallback log instead of
// returning a silent false. (speak.ts is safe to import for the
// logger: its expo-speech require is guarded since this fix.)
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { CLIPS } from '../../audio/clips';
import { isBlockedClip } from '../../audio/approval';
import { logAudioFailure } from '../../audio/speak';

let current: AudioPlayer | null = null;
let modeReady = false;

export async function playApprovedClip(key: string): Promise<boolean> {
  if (isBlockedClip(key)) {
    logAudioFailure('blocked clip refused in Recovery playback', key);
    return false;
  }
  const source = CLIPS[key];
  if (!source) {
    logAudioFailure('clip key missing from CLIPS map', key);
    return false;
  }
  try {
    if (!modeReady) {
      modeReady = true;
      await setAudioModeAsync({ playsInSilentMode: true }).catch((e) => {
        console.error('[audio] setAudioModeAsync failed:', e);
      });
    }
    if (current) {
      try {
        current.pause();
        current.remove();
      } catch {
        /* already released */
      }
      current = null;
    }
    const player = createAudioPlayer(source);
    current = player;
    player.play();
    return true;
  } catch (e) {
    logAudioFailure(`createAudioPlayer/play threw: ${e instanceof Error ? e.message : String(e)}`, key);
    return false;
  }
}
