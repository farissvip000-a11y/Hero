// Tap-to-mark word timing editor (AUDIO_STUDIO_DESIGN §7): play a long
// clip (nasheed/poem verse), tap a word to pin its start at the
// playhead, nudge boundaries ±50ms, replay a word with 120ms pre-roll.
// Manual edits are labeled «needs_review» until Fariss listens through
// and approves; saving refuses when the word count differs from the
// exact book text.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { Card, PrimaryButton, ScreenHeader } from '../src/components/ui';
import { useTextScale } from '../src/components/hooks';
import ParentPinGate from '../src/components/ParentPinGate';
import {
  findActiveWord,
  wordReplayPosition,
  type ClipTimings,
} from '../src/engine/wordSync';
import {
  NUDGE_MS,
  approveTimings,
  buildTimingExport,
  checkTimingSave,
  normalizePositionMs,
  nudgeBoundary,
  seedTimings,
  tapSetWordStart,
  timingEvidenceLabelAr,
} from '../src/engine/timingEditor';
import { selectedTake } from '../src/engine/audioStudio';
import { STUDIO_MANIFEST, formatMs, useStudioStore } from '../src/components/studio/useStudio';

function choiceKey(c: TimingChoice): string {
  return `${c.audioId}|${c.takeUri ? 'take' : 'lib'}`;
}

interface TimingChoice {
  audioId: string;
  labelAr: string;
  exactText: string;
  machine: ClipTimings | null;
  takeUri: string | null;
  takeDurationMs: number;
}

export default function ParentStudioTiming() {
  return (
    <ParentPinGate title="⏱️ توقيت الكلمات" requireFreshAuth>
      <TimingBody />
    </ParentPinGate>
  );
}

function TimingBody() {
  const scale = useTextScale();
  const store = useStudioStore();
  const player = useAudioPlayer(null, 50);
  const status = useAudioPlayerStatus(player);

  const [choices, setChoices] = useState<TimingChoice[]>([]);
  const [loadingChoices, setLoadingChoices] = useState(true);
  // Composite selection (audioId + source) so Fariss's nasheed take and
  // the library clip for poem_ar-u1-l1_v1 never collide.
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [timings, setTimings] = useState<ClipTimings | null>(null);
  const [selectedWord, setSelectedWord] = useState<number | null>(null);
  const [listenedThrough, setListenedThrough] = useState(false);
  const [msg, setMsg] = useState('');
  const loadedForRef = useRef<string | null>(null);

  // Load poem timings (lazy chunk) + exact book texts from the curriculum.
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [timingsMod, currMod] = await Promise.all([
          import('../src/audio/timings.json'),
          import('../src/content/curriculum-arabic.json'),
        ]);
        const all = (timingsMod as { default: Record<string, ClipTimings> }).default;
        const verseText = new Map<string, string>();
        const curr = (currMod as { default: unknown }).default as {
          units?: { lessons?: { id: string; verses?: { diacritized?: string; text?: string }[] }[] }[];
        };
        for (const u of curr.units ?? []) {
          for (const l of u.lessons ?? []) {
            (l.verses ?? []).forEach((v, i) => {
              const t = v.diacritized ?? v.text;
              if (t) verseText.set(`poem_${l.id}_v${i + 1}`, t);
            });
          }
        }
        const poemChoices: TimingChoice[] = Object.values(all)
          .filter((t) => t.audioId.startsWith('poem_'))
          .sort((a, b) => a.audioId.localeCompare(b.audioId))
          .map((t) => ({
            audioId: t.audioId,
            labelAr: t.audioId.replace('poem_', 'بيت '),
            exactText: verseText.get(t.audioId) ?? t.words.map((w) => w.text).join(' '),
            machine: t,
            takeUri: null,
            takeDurationMs: t.durationMs,
          }));
        if (!live) return;
        setChoices(poemChoices);
        if (poemChoices.length) setSelectedKey(choiceKey(poemChoices[0]));
      } catch {
        if (live) setMsg('تعذّر تحميل توقيتات الأناشيد');
      } finally {
        if (live) setLoadingChoices(false);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  // Fariss's own nasheed take becomes a timing choice once recorded.
  const nasheedTake = selectedTake(store.state, 'sample_nasheed_ibtihalat_v1');
  const allChoices = useMemo<TimingChoice[]>(() => {
    if (!nasheedTake) return choices;
    const nasheed = STUDIO_MANIFEST.clips.find((c) => c.key === 'sample_nasheed_ibtihalat_v1');
    const mine: TimingChoice = {
      audioId: 'poem_ar-u1-l1_v1',
      labelAr: 'تسجيلي للنشيد (ابتهالات)',
      exactText: nasheed?.recordText ?? '',
      machine: null,
      takeUri: nasheedTake.uri,
      takeDurationMs: nasheedTake.durationMs,
    };
    return [mine, ...choices.filter((c) => c.audioId !== 'poem_ar-u1-l1_v1' || c.takeUri)];
  }, [choices, nasheedTake]);

  const choice = useMemo(
    () => allChoices.find((c) => choiceKey(c) === selectedKey) ?? allChoices[0] ?? null,
    [allChoices, selectedKey],
  );

  const loadChoice = useCallback(
    (c: TimingChoice) => {
      const override = store.overrides[c.audioId];
      const base =
        override && override.exactText === c.exactText
          ? override.timings
          : c.machine ?? seedTimings(c.audioId, c.exactText, Math.max(c.takeDurationMs, 1000));
      setTimings({ ...base, words: base.words.map((w) => ({ ...w })) });
      setSelectedWord(null);
      setListenedThrough(false);
      setMsg('');
      loadedForRef.current = c.audioId + (c.takeUri ?? '');
    },
    [store.overrides],
  );

  useEffect(() => {
    if (choice && loadedForRef.current !== choice.audioId + (choice.takeUri ?? '')) {
      loadChoice(choice);
      // Prepare the player source lazily.
      (async () => {
        try {
          if (choice.takeUri) {
            player.replace({ uri: choice.takeUri });
          } else {
            const clipSource = await import('../src/audio/clipSource');
            const index = await clipSource.loadClipIndex();
            const asset = index.clips[clipSource.resolveClipKey(choice.audioId)];
            if (asset) player.replace(asset);
          }
        } catch {
          setMsg('تعذّر تجهيز مشغّل الصوت لهذا المقطع');
        }
      })();
    }
  }, [choice, loadChoice, player]);

  useEffect(() => {
    if (status.didJustFinish) setListenedThrough(true);
  }, [status.didJustFinish]);

  const positionMs = normalizePositionMs(status.currentTime, status.duration);
  const activeWord = timings ? findActiveWord(timings.words, positionMs) : -1;
  const saveCheck = useMemo(
    () => (timings && choice ? checkTimingSave(timings, choice.exactText) : null),
    [timings, choice],
  );

  function onWordPress(index: number) {
    if (!timings) return;
    setSelectedWord(index);
    if (status.playing) {
      const next = tapSetWordStart(timings, index, positionMs);
      if (next) {
        setTimings(next);
        setMsg(`ثُبّتت بداية «${timings.words[index].text}» عند ${formatMs(positionMs)} — الحالة: تحتاج مراجعة حتى تعتمدها بالسماع`);
      }
    } else {
      const w = timings.words[index];
      void player.seekTo(wordReplayPosition(w) / 1000).then(() => player.play());
    }
  }

  function nudge(edge: 'start' | 'end', delta: number) {
    if (!timings || selectedWord === null) return;
    const next = nudgeBoundary(timings, selectedWord, edge, delta);
    if (next) setTimings(next);
  }

  function save() {
    if (!timings || !choice) return;
    const check = checkTimingSave(timings, choice.exactText);
    if (!check.ok) {
      setMsg(`لا يمكن الحفظ: ${check.problemsAr.join('؛ ')}`);
      return;
    }
    store.updateOverrides({
      ...store.overrides,
      [choice.audioId]: {
        audioId: choice.audioId,
        exactText: choice.exactText,
        timings,
        updatedAt: new Date().toISOString(),
      },
    });
    setMsg('حُفظ التوقيت محليًا بحالة «يحتاج مراجعة». استمع للمقطع كاملًا مع التظليل ثم اعتمده، وصدّره للدمج في مكتبة التوقيتات.');
  }

  function approve() {
    if (!timings || !choice) return;
    const res = approveTimings(timings, choice.exactText, { listened: listenedThrough });
    if (!res.ok) {
      setMsg(res.errorAr ?? 'تعذّر الاعتماد');
      return;
    }
    setTimings(res.timings);
    store.updateOverrides({
      ...store.overrides,
      [choice.audioId]: {
        audioId: choice.audioId,
        exactText: choice.exactText,
        timings: res.timings,
        updatedAt: new Date().toISOString(),
      },
    });
    setMsg('اعتُمد التوقيت بسماعك. صدّره الآن ليدمج في مكتبة التوقيتات ويعمل التظليل في الدرس.');
  }

  async function exportJson() {
    if (!timings || !choice) return;
    const out = buildTimingExport({
      audioId: choice.audioId,
      exactText: choice.exactText,
      timings,
      updatedAt: new Date().toISOString(),
    });
    if (!out.ok) {
      setMsg(`لا يمكن التصدير: ${out.problemsAr.join('؛ ')}`);
      return;
    }
    if (Platform.OS === 'web') {
      try {
        const doc = (globalThis as { document?: { createElement: (t: string) => { href: string; download: string; click: () => void } } }).document;
        if (!doc) throw new Error('no document');
        const blob = new Blob([out.json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url;
        a.download = `timings-${choice.audioId}.json`;
        a.click();
        URL.revokeObjectURL(url);
        setMsg('تم تنزيل ملف التوقيت');
        return;
      } catch {
        /* fall through to share */
      }
    }
    await Share.share({ message: out.json, title: `توقيت ${choice.audioId}` });
    setMsg('تمت مشاركة ملف التوقيت');
  }

  if (!store.loaded || loadingChoices) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <ScreenHeader title="⏱️ توقيت الكلمات" />
        <Text style={[s.body, { fontSize: 16 * scale }]}>جارٍ تحميل مقاطع الأناشيد…</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <ScreenHeader title="⏱️ توقيت الكلمات" />
      <Text style={[s.body, { fontSize: 15 * scale }]}>
        شغّل المقطع واضغط الكلمة لحظة نطقها لتثبيت بدايتها. اضغط كلمة أثناء الإيقاف لسماعها وحدها. أي تعديل يدوي يبقى «يحتاج مراجعة» حتى تسمع المقطع كاملًا وتعتمده.
      </Text>

      <Card>
        <Text style={[s.cardTitle, { fontSize: 16 * scale }]}>اختر مقطعًا</Text>
        <View style={s.chips}>
          {allChoices.map((c) => {
            const active = choice !== null && choiceKey(choice) === choiceKey(c);
            return (
              <Pressable
                key={choiceKey(c)}
                accessibilityRole="button"
                accessibilityLabel={`مقطع ${c.labelAr}`}
                accessibilityState={{ selected: active }}
                style={[s.chip, active && s.chipActive]}
                onPress={() => {
                  setSelectedKey(choiceKey(c));
                  loadedForRef.current = null;
                  loadChoice(c);
                  if (c.takeUri) player.replace({ uri: c.takeUri });
                }}
              >
                <Text style={[s.chipText, active && s.chipTextActive, { fontSize: 13 * scale }]}>{c.labelAr}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {choice && timings ? (
        <Card>
          <Text style={[s.cardTitle, { fontSize: 16 * scale }]}>{choice.labelAr}</Text>
          <Text style={[s.body, { fontSize: 14 * scale }]}>{timingEvidenceLabelAr(timings)}</Text>
          <Text style={[s.body, { fontSize: 14 * scale }]}>
            الموضع: {formatMs(positionMs)} من {formatMs(timings.durationMs)}
          </Text>
          <View style={s.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={status.playing ? 'إيقاف مؤقت' : 'تشغيل المقطع'}
              style={[s.btn, { backgroundColor: colors.violet }]}
              onPress={() => (status.playing ? player.pause() : player.play())}
            >
              <Text style={s.btnText}>{status.playing ? '⏸️ إيقاف مؤقت' : '▶ تشغيل'}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="إعادة من البداية"
              style={[s.btn, { backgroundColor: colors.muted }]}
              onPress={() => void player.seekTo(0)}
            >
              <Text style={s.btnText}>↺ من البداية</Text>
            </Pressable>
          </View>

          <View style={s.words}>
            {timings.words.map((w, i) => {
              const isActive = i === activeWord;
              const isSelected = i === selectedWord;
              return (
                <Pressable
                  key={w.wordId}
                  accessibilityRole="button"
                  accessibilityLabel={`كلمة ${w.text} — تبدأ عند ${formatMs(w.startMs)}${status.playing ? ' — اضغط لتثبيت بدايتها الآن' : ' — اضغط لسماعها'}`}
                  style={[s.wordChip, isActive && s.wordActive, isSelected && s.wordSelected]}
                  onPress={() => onWordPress(i)}
                >
                  <Text style={[s.wordText, { fontSize: 20 * scale }, (isActive || isSelected) && s.wordTextActive]}>
                    {w.text}
                  </Text>
                  <Text style={[s.wordTime, { fontSize: 11 * scale }]}>{formatMs(w.startMs)}</Text>
                </Pressable>
              );
            })}
          </View>

          {selectedWord !== null && timings.words[selectedWord] && (
            <View style={s.nudgeBox}>
              <Text style={[s.body, { fontSize: 15 * scale }]}>
                الكلمة المحددة: «{timings.words[selectedWord].text}» — {formatMs(timings.words[selectedWord].startMs)} إلى {formatMs(timings.words[selectedWord].endMs)}
              </Text>
              <View style={s.row}>
                <Pressable accessibilityRole="button" accessibilityLabel="تقديم بداية الكلمة 50 مللي ثانية" style={[s.btn, { backgroundColor: colors.sky }]} onPress={() => nudge('start', -NUDGE_MS)}>
                  <Text style={s.btnText}>البداية −50ms</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="تأخير بداية الكلمة 50 مللي ثانية" style={[s.btn, { backgroundColor: colors.sky }]} onPress={() => nudge('start', NUDGE_MS)}>
                  <Text style={s.btnText}>البداية +50ms</Text>
                </Pressable>
              </View>
              <View style={s.row}>
                <Pressable accessibilityRole="button" accessibilityLabel="تقديم نهاية الكلمة 50 مللي ثانية" style={[s.btn, { backgroundColor: colors.sky }]} onPress={() => nudge('end', -NUDGE_MS)}>
                  <Text style={s.btnText}>النهاية −50ms</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="تأخير نهاية الكلمة 50 مللي ثانية" style={[s.btn, { backgroundColor: colors.sky }]} onPress={() => nudge('end', NUDGE_MS)}>
                  <Text style={s.btnText}>النهاية +50ms</Text>
                </Pressable>
              </View>
            </View>
          )}

          {saveCheck && !saveCheck.ok && (
            <Text accessibilityRole="alert" style={[s.warn, { fontSize: 14 * scale }]}>
              ⚠️ {saveCheck.problemsAr.join('؛ ')}
            </Text>
          )}

          <View style={s.row}>
            <View style={s.half}>
              <PrimaryButton label="💾 حفظ التوقيت" color={colors.green} onPress={save} />
            </View>
            <View style={s.half}>
              <PrimaryButton
                label={listenedThrough ? '✅ اعتماد بالسماع' : '✅ اعتماد (اسمع كاملًا أولًا)'}
                color={listenedThrough ? colors.green : colors.muted}
                onPress={approve}
              />
            </View>
          </View>
          <PrimaryButton label="📤 تصدير ملف التوقيت (JSON)" color={colors.orange} onPress={() => void exportJson()} />
          {msg ? (
            <Text accessibilityRole="alert" style={[s.body, { fontSize: 15 * scale }]}>{msg}</Text>
          ) : null}
        </Card>
      ) : (
        <Card>
          <Text style={[s.body, { fontSize: 15 * scale }]}>لا مقاطع متاحة للتوقيت بعد.</Text>
        </Card>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  body: { color: colors.text, lineHeight: 23 },
  warn: { color: colors.orange, fontWeight: '700', lineHeight: 22 },
  cardTitle: { color: colors.text, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    borderRadius: radii.chip,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
  },
  chipActive: { backgroundColor: colors.violet, borderColor: colors.violet },
  chipText: { color: colors.text, fontWeight: '700' },
  chipTextActive: { color: '#fff' },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  half: { flex: 1 },
  btn: { minHeight: 56, flexGrow: 1, borderRadius: radii.button, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  btnText: { color: '#fff', fontWeight: '800' },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  wordChip: {
    minHeight: 56,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  wordActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  wordSelected: { borderColor: colors.violet },
  wordText: { color: colors.text, fontWeight: '800' },
  wordTextActive: { color: colors.text },
  wordTime: { color: colors.muted },
  nudgeBox: { gap: spacing.sm },
});
