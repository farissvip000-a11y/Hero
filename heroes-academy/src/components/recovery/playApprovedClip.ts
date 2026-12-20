// Recovery clip playback without speak.ts: speak.ts statically imports
// expo-speech, whose web registration throws in this build environment
// ("Module implementation must be a class") and unmounts the lesson
// route. Recovery never uses TTS (PRODUCT_SPEC_01 A7), so it plays
// approved recorded clips through expo-audio only. Both imports are
// dynamic so nothing audio-related evaluates at route load.
import { isBlockedClip } from '../../audio/approval';

let current: { pause: () => void; remove: () => void } | null = null;
let modeReady = false;

export async function playApprovedClip(key: string): Promise<boolean> {
  if (isBlockedClip(key)) return false;
  try {
    const [{ CLIPS }, audio] = await Promise.all([
      import('../../audio/clips'),
      import('expo-audio'),
    ]);
    const source = CLIPS[key];
    if (!source) return false;
    if (!modeReady) {
      modeReady = true;
      await audio.setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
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
    const player = audio.createAudioPlayer(source);
    current = player;
    player.play();
    return true;
  } catch {
    return false;
  }
}
