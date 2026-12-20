// Approved-only audio for Recovery (PRODUCT_SPEC_01 §2.1, A7):
//  - The speaker button exists ONLY for gate-approved clips; otherwise
//    it is absent entirely (no disabled button to confuse the child).
//    One lesson-start notice covers the pending state.
//  - Quran steps (Fariss 19:27): play ONLY an approved official-reciter
//    clip with attribution; otherwise a text-only state
//    «التلاوة بصوت القارئ قريبًا» — never TTS, never a substitute voice.
//  - playClip has no TTS fallback path; Recovery code never calls TTS.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { canUseInLesson } from '../../audio/approval';
import {
  AUDIO_PENDING_LESSON_AR,
  QURAN_PENDING_NOTICE_AR,
  recoveryAudioAllowed,
} from '../../recovery/progress';

export interface AudioGateInput {
  audioKeys: string[];
  audioSource?: string;
  contentCategory?: 'general' | 'quran';
  reciter?: { reciterAr: string; sourceUrl: string; terms: string };
  quranText?: string;
  quranRef?: string;
}

export function isQuranStep(input: AudioGateInput): boolean {
  return input.contentCategory === 'quran' || input.audioSource === 'quran-reciter';
}

/** Keys in this step that may actually play right now. */
export function playableKeys(input: AudioGateInput): string[] {
  return input.audioKeys.filter((key) =>
    recoveryAudioAllowed({
      contentCategory: input.contentCategory,
      audioSource: input.audioSource as 'human' | 'tts' | 'quran-reciter' | undefined,
      hasReciterMeta: !!input.reciter,
      clipApproved: canUseInLesson(key, 'approved-only'),
    }),
  );
}

export function AudioGateButton({ input }: { input: AudioGateInput }) {
  const scale = useTextScale();
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const quran = isQuranStep(input);
  const keys = playableKeys(input);

  if (input.audioKeys.length === 0 && !quran) return null;

  if (keys.length === 0) {
    if (quran) {
      return (
        <View style={s.quranBox} accessibilityLabel={QURAN_PENDING_NOTICE_AR}>
          {input.quranText ? (
            <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center', lineHeight: 34 * scale }}>
              {input.quranText}
            </Text>
          ) : null}
          {input.quranRef ? (
            <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>{input.quranRef}</Text>
          ) : null}
          <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.muted, textAlign: 'center' }}>
            📖 {QURAN_PENDING_NOTICE_AR}
          </Text>
        </View>
      );
    }
    // Non-Quran pending audio: no button at all — the lesson-start
    // notice explains it once (PRODUCT_SPEC_01 §2.1).
    return null;
  }

  return (
    <View style={{ alignItems: 'center', gap: spacing.xs }}>
      {input.quranText && quran ? (
        <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center', lineHeight: 34 * scale }}>
          {input.quranText}
        </Text>
      ) : null}
      <View style={s.row}>
        {keys.map((key) => (
          <Pressable
            key={key}
            focusable
            accessibilityRole="button"
            accessibilityLabel={quran ? 'اسمع التلاوة بصوت القارئ' : 'اسمع الصوت المعتمد'}
            style={[s.playBtn, playingKey === key && s.playBtnActive]}
            onPress={async () => {
              setPlayingKey(key);
              setFailed(false);
              const { playApprovedClip } = await import('./playApprovedClip');
              const ok = await playApprovedClip(key);
              setPlayingKey(null);
              if (!ok) setFailed(true);
            }}
          >
            <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: '#fff' }}>
              {playingKey === key ? '🔊…' : '🔊 اسمع'}
            </Text>
          </Pressable>
        ))}
      </View>
      {quran && input.reciter ? (
        <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>
          بصوت القارئ: {input.reciter.reciterAr}
        </Text>
      ) : null}
      {failed && (
        <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>
          تعذّر تشغيل الصوت الآن — تابع بالصور واللمس.
        </Text>
      )}
    </View>
  );
}

/** Shown once at lesson start when any step audio is still pending. */
export function LessonAudioNotice({ anyPending }: { anyPending: boolean }) {
  const scale = useTextScale();
  if (!anyPending) return null;
  return (
    <View style={s.notice} accessibilityLabel={AUDIO_PENDING_LESSON_AR}>
      <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>
        🔇 {AUDIO_PENDING_LESSON_AR}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', flexWrap: 'wrap' },
  notice: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.gold,
    padding: spacing.md,
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
  },
  quranBox: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  playBtn: {
    minHeight: MIN_TOUCH,
    minWidth: 140,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.sky,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  playBtnActive: { backgroundColor: colors.green },
});
