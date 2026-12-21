// Replace-clip approval gate (AUDIO_STUDIO_DESIGN §6): a recorded clip
// sits at «re-recorded» until Fariss listens to the selected take here
// and approves it himself. Approval is impossible without listening
// (engine guard + disabled button), and nothing approves automatically.
// Local approval travels in the export package; the lesson gate opens
// after the intake merge into review-status.json.

import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { Card, PrimaryButton, ScreenHeader } from '../src/components/ui';
import { useTextScale, loadSpeak, logSpeakFailure } from '../src/components/hooks';
import ParentPinGate from '../src/components/ParentPinGate';
import {
  approvalQueue,
  approveClip,
  getClipState,
  locallyApprovedAppKeys,
  requestRedo,
  selectedTake,
  type StudioClip,
} from '../src/engine/audioStudio';
import { STUDIO_MANIFEST, clipTitleAr, formatMs, useStudioStore } from '../src/components/studio/useStudio';

export default function ParentStudioApprovals() {
  return (
    <ParentPinGate title="✅ اعتمادات الصوت" requireFreshAuth>
      <ApprovalsBody />
    </ParentPinGate>
  );
}

function ApprovalsBody() {
  const scale = useTextScale();
  const store = useStudioStore();
  const player = useAudioPlayer(null, 100);
  const playerStatus = useAudioPlayerStatus(player);
  const [listened, setListened] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  const queue = useMemo(() => approvalQueue(STUDIO_MANIFEST, store.state), [store.state]);
  const approvedKeys = useMemo(
    () => locallyApprovedAppKeys(STUDIO_MANIFEST, store.state),
    [store.state],
  );
  const approvedClips = useMemo(
    () => STUDIO_MANIFEST.clips.filter((c) => getClipState(store.state, c.key).reviewState === 'approved'),
    [store.state],
  );
  const redoClips = useMemo(
    () => STUDIO_MANIFEST.clips.filter((c) => getClipState(store.state, c.key).reviewState === 'needs-correction'),
    [store.state],
  );

  function playTake(clip: StudioClip) {
    const take = selectedTake(store.state, clip.key);
    if (!take) return;
    if (playingKey === clip.key && playerStatus.playing) {
      player.pause();
      setPlayingKey(null);
      return;
    }
    player.replace({ uri: take.uri });
    player.play();
    setPlayingKey(clip.key);
    setListened((prev) => new Set(prev).add(clip.key));
  }

  async function playCurrent(clip: StudioClip) {
    if (!clip.appKey) return;
    const speak = await loadSpeak().catch((e) => { logSpeakFailure('studio speak load failed: ' + (e instanceof Error ? e.message : String(e))); return null; });
    if (speak) await speak.playClip(clip.appKey);
  }

  function approve(clip: StudioClip) {
    const res = approveClip(store.state, clip.key, {
      listened: listened.has(clip.key),
      nowIso: new Date().toISOString(),
      note: notes[clip.key] ?? '',
    });
    if (res.ok) {
      store.update(res.state);
      setMsg(`اعتُمد «${clip.recordText}» محليًا. سيعمل في الدرس بعد دمج حزمة التصدير في مكتبة الصوت.`);
    } else {
      setMsg(res.errorAr ?? 'تعذّر الاعتماد');
    }
  }

  function redo(clip: StudioClip) {
    const res = requestRedo(store.state, clip.key, {
      nowIso: new Date().toISOString(),
      note: notes[clip.key] ?? '',
    });
    if (res.ok) {
      store.update(res.state);
      setMsg(`عُلّم «${clip.recordText}» لإعادة التسجيل — أعد تسجيله من قائمة الاستوديو.`);
    } else {
      setMsg(res.errorAr ?? 'تعذّر طلب الإعادة');
    }
  }

  if (!store.loaded) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <ScreenHeader title="✅ اعتمادات الصوت" />
        <Text style={[s.body, { fontSize: 16 * scale }]}>جارٍ التحميل…</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <ScreenHeader title="✅ اعتمادات الصوت" />
      <Text style={[s.body, { fontSize: 15 * scale }]}>
        كل مقطع مسجّل يبقى «أعيد تسجيله» ولا يعمل في درس الطفل حتى تسمعه هنا وتعتمده بنفسك. الاعتماد المحلي يسافر مع حزمة التصدير، وبعد دمجها في مكتبة الصوت يعمل المقطع في الدرس دون تغيير كود.
      </Text>
      {msg ? (
        <Text accessibilityRole="alert" style={[s.body, { fontSize: 15 * scale }]}>{msg}</Text>
      ) : null}

      <Card>
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>🎧 بانتظار سماعك واعتمادك ({queue.length})</Text>
        {queue.length === 0 && (
          <Text style={[s.body, { fontSize: 15 * scale }]}>لا مقاطع بانتظار الاعتماد — سجّل من قائمة الاستوديو أولًا.</Text>
        )}
        {queue.map((clip) => {
          const take = selectedTake(store.state, clip.key);
          const hasListened = listened.has(clip.key);
          const playing = playingKey === clip.key && playerStatus.playing;
          return (
            <View key={clip.key} style={s.clipBlock}>
              <Text style={[s.clipText, { fontSize: 26 * scale }]}>{clip.recordText}</Text>
              <Text style={[s.body, { fontSize: 14 * scale }]}>
                {clipTitleAr(clip)}
                {take ? ` · لقطة مختارة ${formatMs(take.durationMs)}` : ''}
                {clip.appKey ? ` · ${clip.appKey}` : ''}
              </Text>
              <View style={s.row}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={playing ? `إيقاف مقطع ${clip.recordText}` : `سماع تسجيلك لمقطع ${clip.recordText}`}
                  style={[s.btn, { backgroundColor: colors.sky }]}
                  onPress={() => playTake(clip)}
                >
                  <Text style={s.btnText}>{playing ? '⏸️ إيقاف' : '▶ اسمع تسجيلك'}</Text>
                </Pressable>
                {clip.appKey ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`سماع المقطع الحالي في المكتبة لمقارنة ${clip.recordText}`}
                    style={[s.btn, { backgroundColor: colors.muted }]}
                    onPress={() => void playCurrent(clip)}
                  >
                    <Text style={s.btnText}>الحالي للمقارنة</Text>
                  </Pressable>
                ) : null}
              </View>
              <TextInput
                accessibilityLabel={`ملاحظة على مقطع ${clip.recordText}`}
                style={[s.note, { fontSize: 14 * scale }]}
                value={notes[clip.key] ?? ''}
                onChangeText={(t) => setNotes((n) => ({ ...n, [clip.key]: t }))}
                placeholder="ملاحظة اختيارية (مثال: المد قصير)"
                placeholderTextColor={colors.muted}
              />
              <View style={s.row}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={hasListened ? `اعتماد مقطع ${clip.recordText}` : `اعتماد مقطع ${clip.recordText} — اسمعه أولًا`}
                  accessibilityState={{ disabled: !hasListened }}
                  style={[s.btn, { backgroundColor: hasListened ? colors.green : colors.border }]}
                  onPress={() => approve(clip)}
                >
                  <Text style={[s.btnText, !hasListened && { color: colors.muted }]}>
                    {hasListened ? '✅ اعتماد' : '✅ اعتماد (اسمع أولًا)'}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`طلب إعادة تسجيل مقطع ${clip.recordText}`}
                  style={[s.btn, { backgroundColor: colors.orange }]}
                  onPress={() => redo(clip)}
                >
                  <Text style={s.btnText}>↺ إعادة تسجيل</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </Card>

      <Card>
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>✅ معتمد محليًا ({approvedClips.length})</Text>
        <Text style={[s.body, { fontSize: 14 * scale }]}>
          مفاتيح مكتبة معتمدة بانتظار دمج التصدير: {approvedKeys.length ? approvedKeys.join('، ') : 'لا شيء بعد'}
        </Text>
        {approvedClips.map((c) => (
          <Text key={c.key} style={[s.body, { fontSize: 15 * scale }]}>
            {c.recordText} — {clipTitleAr(c)}
            {getClipState(store.state, c.key).reviewNote ? ` · ${getClipState(store.state, c.key).reviewNote}` : ''}
          </Text>
        ))}
      </Card>

      <Card>
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>↺ يحتاج تصحيحًا ({redoClips.length})</Text>
        {redoClips.length === 0 && <Text style={[s.body, { fontSize: 15 * scale }]}>لا مقاطع معلّمة للإعادة.</Text>}
        {redoClips.map((c) => (
          <Text key={c.key} style={[s.body, { fontSize: 15 * scale }]}>
            {c.recordText} — {clipTitleAr(c)}
            {getClipState(store.state, c.key).reviewNote ? ` · ${getClipState(store.state, c.key).reviewNote}` : ''}
          </Text>
        ))}
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  body: { color: colors.text, lineHeight: 23 },
  cardTitle: { color: colors.text, fontWeight: '800' },
  clipBlock: { gap: spacing.sm, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  clipText: { color: colors.text, fontWeight: '800', textAlign: 'right' },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  btn: { minHeight: 56, flexGrow: 1, borderRadius: radii.button, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  btnText: { color: '#fff', fontWeight: '800' },
  note: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.button,
    paddingHorizontal: spacing.md,
    color: colors.text,
    backgroundColor: colors.card,
    textAlign: 'right',
  },
});
