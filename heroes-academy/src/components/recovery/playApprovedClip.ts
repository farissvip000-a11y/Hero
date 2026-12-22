// Recovery clip playback without speak.ts: speak.ts statically imports
// expo-speech, whose web registration throws in this build environment
// ("Module implementation must be a class") and unmounts the lesson
// route. Recovery never uses TTS (PRODUCT_SPEC_01 A7), so it plays
// approved recorded clips through expo-audio only. Both imports are
// dynamic so nothing audio-related evaluates at route load.
import { isBlockedClip } from '../../audio/approval';
import { refreshStudioOverlay, studioTakeUri } from '../../audio/studioOverlay';

let current: { pause: () => void; remove: () => void } | null = null;
let modeReady = false;

export async function playApprovedClip(key: string): Promise<boolean> {
  // Meeting 005: Fariss's own recording («بصوت فارس») ranks highest and
  // replaces the bundled clip (Quran keys can never carry an override —
  // enforced in studioOverlay), so the blocked ban does not apply to it.
  await refreshStudioOverlay().catch(() => undefined);
  const overrideUri = studioTakeUri(key);
  if (!overrideUri && isBlockedClip(key)) return false;
  try {
    const [clipSource, audio] = await Promise.all([
      import('../../audio/clipSource'),
      import('expo-audio'),
    ]);
    const index = await clipSource.loadClipIndex();
    const source = overrideUri ? { uri: overrideUri } : index.clips[clipSource.resolveClipKey(key)];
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
