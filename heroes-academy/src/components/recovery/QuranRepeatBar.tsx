// Quran repeat controls (meeting 005, Team 3): numbered ayah buttons,
// repeat one ayah ×1/3/5/10/∞, range from–to ×rounds, whole-surah loop,
// big stop button + counter + current-ayah highlight. Child-simple:
// big Arabic buttons only, no menus, no hidden settings.
//
// Gate discipline: every key is checked through approval.ts
// (approved or machine-verified official-reciter clip) before it can
// enter the queue. A pending ear-priority ayah renders as an honest
// «قريبًا» chip — never an enabled silent button, never TTS.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { isApprovedClip, isMachineVerifiedQuranClip } from '../../audio/approval';
import {
  BASMALA_CLIP,
  SURAH_AYAH_COUNTS,
  parseQuranKey,
  queueForAyah,
  queueForRange,
  queueForSurah,
  sharedQuranPlayer,
  type QueueItem,
  type RepeatCount,
} from '../../audio/quranQueue';
import { toEasternDigits } from '../../recovery/progress';

export function quranKeyPlayable(key: string): boolean {
  return isApprovedClip(key) || isMachineVerifiedQuranClip(key);
}

const AYAH_COUNTS: { value: RepeatCount; label: string }[] = [
  { value: 1, label: '١' },
  { value: 3, label: '٣' },
  { value: 5, label: '٥' },
  { value: 10, label: '١٠' },
  { value: 'infinite', label: '∞ دائمًا' },
];
const ROUND_COUNTS: { value: RepeatCount; label: string }[] = [
  { value: 1, label: '١' },
  { value: 3, label: '٣' },
  { value: 5, label: '٥' },
  { value: 'infinite', label: '∞ دائمًا' },
];

function countLabel(c: RepeatCount): string {
  return c === 'infinite' ? '∞' : toEasternDigits(c);
}

export function QuranRepeatBar({ audioKeys }: { audioKeys: string[] }) {
  const scale = useTextScale();
  const parsed = audioKeys.map(parseQuranKey).filter(Boolean) as { surah: number; ayah: number }[];
  const surah = parsed[0]?.surah ?? 0;
  const total = SURAH_AYAH_COUNTS[surah] ?? parsed.length;
  const stepAyahs = parsed.filter((p) => p.surah === surah);
  const firstPlayable = stepAyahs.find((p) =>
    quranKeyPlayable(`quran_${String(surah).padStart(3, '0')}_${String(p.ayah).padStart(3, '0')}`),
  );

  const [selected, setSelected] = useState<number>(firstPlayable?.ayah ?? stepAyahs[0]?.ayah ?? 1);
  const [ayahCount, setAyahCount] = useState<RepeatCount>(3);
  const [from, setFrom] = useState<number>(stepAyahs[0]?.ayah ?? 1);
  const [to, setTo] = useState<number>(stepAyahs[stepAyahs.length - 1]?.ayah ?? total);
  const [rangeRounds, setRangeRounds] = useState<RepeatCount>(1);
  const [surahLoop, setSurahLoop] = useState(false);
  const [current, setCurrent] = useState<QueueItem | null>(sharedQuranPlayer.current);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const unsub = sharedQuranPlayer.subscribe((e) => {
      if (!mounted.current) return;
      if (e.type === 'item') {
        setCurrent(e.item);
        setFailed(false);
      } else {
        setCurrent(null);
        if (e.reason === 'error') setFailed(true);
      }
    });
    return () => {
      mounted.current = false;
      unsub();
      sharedQuranPlayer.stop();
    };
  }, []);

  if (!surah || stepAyahs.length === 0) return null;
  const playing = current !== null && current.surah === surah;
  const gate = { isPlayable: quranKeyPlayable };

  const start = (queue: Iterable<QueueItem>) => {
    setFailed(false);
    void sharedQuranPlayer.play(queue);
  };

  const counter = current
    ? current.key === BASMALA_CLIP
      ? '🔊 البسملة'
      : `🔊 الآية ${toEasternDigits(current.ayah)} — مرة ${toEasternDigits(current.round)} من ${countLabel(current.rounds)}`
    : null;

  return (
    <View style={s.wrap}>
      {/* Numbered ayah buttons for this step */}
      <View style={s.row}>
        {stepAyahs.map((p) => {
          const key = `quran_${String(surah).padStart(3, '0')}_${String(p.ayah).padStart(3, '0')}`;
          const playable = quranKeyPlayable(key);
          const isCurrent = current?.key === key;
          if (!playable) {
            return (
              <View
                key={key}
                style={[s.ayahBtn, s.ayahPending]}
                accessibilityLabel={`الآية ${toEasternDigits(p.ayah)}: التلاوة بصوت القارئ قريبًا`}
              >
                <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.muted }}>
                  ﴿{toEasternDigits(p.ayah)}﴾ قريبًا
                </Text>
              </View>
            );
          }
          return (
            <Pressable
              key={key}
              focusable
              accessibilityRole="button"
              accessibilityLabel={`اسمع الآية ${toEasternDigits(p.ayah)} بصوت القارئ`}
              accessibilityState={{ selected: selected === p.ayah }}
              style={[
                s.ayahBtn,
                selected === p.ayah && s.ayahSelected,
                isCurrent && s.ayahCurrent,
              ]}
              onPress={() => {
                setSelected(p.ayah);
                start(queueForAyah(surah, p.ayah, 1, gate));
              }}
            >
              <Text style={{ fontSize: 19 * scale, fontWeight: '900', color: '#fff' }}>
                🔊 ﴿{toEasternDigits(p.ayah)}﴾
              </Text>
            </Pressable>
          );
        })}
      </View>

      {playing ? (
        <View style={s.playingBox}>
          {counter ? (
            <Text
              accessibilityLiveRegion="polite"
              style={{ fontSize: 19 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}
            >
              {counter}
            </Text>
          ) : null}
          <Pressable
            focusable
            accessibilityRole="button"
            accessibilityLabel="إيقاف التلاوة"
            style={s.stopBtn}
            onPress={() => sharedQuranPlayer.stop()}
          >
            <Text style={{ fontSize: 22 * scale, fontWeight: '900', color: '#fff' }}>⏹ إيقاف</Text>
          </Pressable>
        </View>
      ) : (
        <View style={s.controls}>
          {/* Repeat selected ayah */}
          <Text style={[s.label, { fontSize: 16 * scale }]}>
            🔁 كرر الآية {toEasternDigits(selected)}:
          </Text>
          <View style={s.row}>
            {AYAH_COUNTS.map((c) => (
              <Pressable
                key={c.label}
                focusable
                accessibilityRole="button"
                accessibilityLabel={`تكرار الآية ${c.label} مرة`}
                accessibilityState={{ selected: ayahCount === c.value }}
                style={[s.chip, ayahCount === c.value && s.chipSelected]}
                onPress={() => setAyahCount(c.value)}
              >
                <Text
                  style={{
                    fontSize: 18 * scale,
                    fontWeight: '900',
                    color: ayahCount === c.value ? '#fff' : colors.text,
                  }}
                >
                  {c.label}
                </Text>
              </Pressable>
            ))}
            <Pressable
              focusable
              accessibilityRole="button"
              accessibilityLabel={`شغّل تكرار الآية ${toEasternDigits(selected)}`}
              style={s.goBtn}
              onPress={() => start(queueForAyah(surah, selected, ayahCount, gate))}
            >
              <Text style={{ fontSize: 19 * scale, fontWeight: '900', color: '#fff' }}>
                ▶️ كرر
              </Text>
            </Pressable>
          </View>

          {/* Range from–to */}
          <Text style={[s.label, { fontSize: 16 * scale }]}>▶️ اسمع من آية إلى آية:</Text>
          <View style={s.row}>
            <Stepper
              label="من"
              value={from}
              scale={scale}
              onChange={(v) => {
                setFrom(Math.max(1, Math.min(v, to)));
              }}
            />
            <Stepper
              label="إلى"
              value={to}
              scale={scale}
              onChange={(v) => {
                setTo(Math.min(total, Math.max(v, from)));
              }}
            />
          </View>
          <View style={s.row}>
            {ROUND_COUNTS.map((c) => (
              <Pressable
                key={c.label}
                focusable
                accessibilityRole="button"
                accessibilityLabel={`تكرار المقطع ${c.label} مرة`}
                accessibilityState={{ selected: rangeRounds === c.value }}
                style={[s.chip, rangeRounds === c.value && s.chipSelected]}
                onPress={() => setRangeRounds(c.value)}
              >
                <Text
                  style={{
                    fontSize: 18 * scale,
                    fontWeight: '900',
                    color: rangeRounds === c.value ? '#fff' : colors.text,
                  }}
                >
                  {c.label}
                </Text>
              </Pressable>
            ))}
            <Pressable
              focusable
              accessibilityRole="button"
              accessibilityLabel={`شغّل من الآية ${toEasternDigits(from)} إلى الآية ${toEasternDigits(to)}`}
              style={s.goBtn}
              onPress={() => start(queueForRange(surah, from, to, rangeRounds, gate))}
            >
              <Text style={{ fontSize: 19 * scale, fontWeight: '900', color: '#fff' }}>
                ▶️ من {toEasternDigits(from)} إلى {toEasternDigits(to)}
              </Text>
            </Pressable>
          </View>

          {/* Whole surah */}
          <View style={s.row}>
            <Pressable
              focusable
              accessibilityRole="button"
              accessibilityLabel="اسمع السورة كاملة بصوت القارئ"
              style={[s.goBtn, s.surahBtn]}
              onPress={() =>
                start(queueForSurah(surah, surahLoop ? 'infinite' : 1, gate))
              }
            >
              <Text style={{ fontSize: 19 * scale, fontWeight: '900', color: '#fff' }}>
                ▶️ اسمع السورة كاملة
              </Text>
            </Pressable>
            <Pressable
              focusable
              accessibilityRole="button"
              accessibilityLabel="كرر السورة دائمًا حتى الإيقاف"
              accessibilityState={{ selected: surahLoop }}
              style={[s.chip, surahLoop && s.chipSelected]}
              onPress={() => setSurahLoop((v) => !v)}
            >
              <Text
                style={{
                  fontSize: 18 * scale,
                  fontWeight: '900',
                  color: surahLoop ? '#fff' : colors.text,
                }}
              >
                🔁 كرر السورة
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {failed && (
        <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>
          تعذّر تشغيل الصوت الآن — تابع بالصور واللمس.
        </Text>
      )}
    </View>
  );
}

function Stepper({
  label,
  value,
  scale,
  onChange,
}: {
  label: string;
  value: number;
  scale: number;
  onChange: (v: number) => void;
}) {
  return (
    <View style={s.stepper}>
      <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text }}>{label}</Text>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel={`${label}: آية أقل`}
        style={s.stepBtn}
        onPress={() => onChange(value - 1)}
      >
        <Text style={{ fontSize: 20 * scale, fontWeight: '900', color: colors.text }}>▼</Text>
      </Pressable>
      <Text
        accessibilityLabel={`${label} الآية ${toEasternDigits(value)}`}
        style={{ fontSize: 22 * scale, fontWeight: '900', color: colors.text, minWidth: 44, textAlign: 'center' }}
      >
        {toEasternDigits(value)}
      </Text>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel={`${label}: آية أكثر`}
        style={s.stepBtn}
        onPress={() => onChange(value + 1)}
      >
        <Text style={{ fontSize: 20 * scale, fontWeight: '900', color: colors.text }}>▲</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch' },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  ayahBtn: {
    minHeight: MIN_TOUCH,
    minWidth: 92,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.sky,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  ayahSelected: { backgroundColor: colors.violet },
  ayahCurrent: { backgroundColor: colors.green },
  ayahPending: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 2,
    borderColor: colors.border,
  },
  controls: { alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch' },
  label: { fontWeight: '900', color: colors.text, textAlign: 'center' },
  chip: {
    minHeight: MIN_TOUCH,
    minWidth: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.chip,
    borderWidth: 2,
    borderColor: colors.sky,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  chipSelected: { backgroundColor: colors.sky },
  goBtn: {
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.green,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  surahBtn: { backgroundColor: colors.violet },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radii.button,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  stepBtn: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceAlt,
  },
  playingBox: { alignItems: 'center', gap: spacing.sm },
  stopBtn: {
    minHeight: 64,
    minWidth: 200,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.danger,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
});
