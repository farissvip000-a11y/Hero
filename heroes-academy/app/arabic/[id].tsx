import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { content } from '../../src/content';
import { colors, radii, spacing } from '../../src/theme/colors';
import LessonRunner, { type LessonItem } from '../../src/components/LessonRunner';
import { Card, PrimaryButton } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { similarDistractors, classifyArabicError, letterDots, getSimilarLetters } from '../../src/components/contentAdapter';

export default function LetterLesson() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const letter = content.arabicLetters.find((l) => l.id === id) ?? content.arabicLetters[0];
  const scale = useTextScale();
  const speak = useSpeak();
  const raw = letter as unknown as Record<string, unknown>;
  const forms = (raw.forms as Record<string, string>) ?? { isolated: letter.letter, initial: letter.letter, medial: letter.letter, final: letter.letter };
  const harakat = (raw.harakat as Record<string, string>) ?? {};
  const similarShape = (raw.similarShape as string[] | undefined)?.length ? (raw.similarShape as string[]) : similarDistractors(letter.letter, 'shape');
  const similarSound = (raw.similarSound as string[] | undefined)?.length ? (raw.similarSound as string[]) : similarDistractors(letter.letter, 'sound');
  const shapeNote = getSimilarLetters().shapeGroups.find((g) => g.letters.includes(letter.letter))?.noteAr;

  const items = useMemo(() => {
    const others = content.arabicLetters.filter((l) => l.id !== letter.id);
    const pick = (n: number, seed: number) => others.slice(seed % 7, (seed % 7) + n);
    const mk = (seed: number, kind: 'name' | 'sound' | 'word' | 'haraka'): LessonItem => {
      if (kind === 'word') {
        const pool = pick(3, seed);
        return {
          id: `w-${seed}`, promptAr: `أي كلمة تبدأ بحرف «${letter.name}»؟`,
          options: [letter.word, ...pool.map((o) => o.word)], answer: letter.word,
          audioText: letter.word, hintExampleAr: `${letter.letter} مثل ${letter.word} ${letter.emoji}`,
          errorTypeFor: (chosen) => { const c = others.find((o) => o.word === chosen); return c ? classifyArabicError(letter.letter, c.letter) : 'letter-substitution'; },
        };
      }
      if (kind === 'haraka' && harakat.fatha) {
        const pool = pick(3, seed);
        return {
          id: `h-${seed}`, promptAr: `اختر حرف «${letter.name}» بالفتحة`,
          options: [harakat.fatha, ...pool.map((o) => ((o as unknown as Record<string, unknown>).harakat as Record<string, string> | undefined)?.fatha ?? `${o.letter}َ`)],
          answer: harakat.fatha, audioText: harakat.fatha, hintExampleAr: 'الفتحة خط صغير فوق الحرف',
          errorTypeFor: (chosen) => classifyArabicError(letter.letter, chosen.replace(/[\u064B-\u0652]/g, '').slice(0, 1)),
        };
      }
      const pool = [...similarDistractors(letter.letter), ...pick(3, seed).map((o) => o.letter)];
      return {
        id: `n-${seed}`, promptAr: kind === 'sound' ? 'اسمع الصوت واختر الحرف الصحيح' : `اختر حرف «${letter.name}»`,
        options: [...new Set([letter.letter, ...pool])].slice(0, 4), answer: letter.letter,
        audioText: kind === 'sound' ? (letter.sound ?? letter.name) : letter.name,
        hintExampleAr: `${letterDots(letter.letter)} — ${letter.letter} مثل ${letter.word}`,
        errorTypeFor: (chosen) => classifyArabicError(letter.letter, chosen),
      };
    };
    return {
      guided: [mk(1, 'name'), mk(2, 'sound')],
      semi: [mk(3, 'word'), mk(4, 'name')],
      independent: [mk(5, 'sound'), mk(6, 'haraka'), mk(7, 'word')],
      test: [mk(8, 'name'), mk(9, 'sound'), mk(10, 'word'), mk(11, 'haraka')],
    };
  }, [letter]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <LessonRunner
      skillId="ar-letter-names"
      alsoSkillId={letter.id}
      titleAr={`حرف ${letter.name}`}
      instructionAr={`اسمع حرف ${letter.name} وتدرّب عليه`}
      remedialRoute="/arabic"
      remedialTitleAr="الحروف العربية"
      concept={(
        <Card>
          <Text style={{ fontSize: 100 * scale, fontWeight: '900', color: colors.violet, textAlign: 'center' }}>{letter.letter}</Text>
          <Text style={{ fontSize: 24 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>{letter.emoji} {letter.word}</Text>
          <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>🖼️ كلمة صورة — نتعرّف عليها بالصورة، وفكّ حروفها يأتي لاحقًا</Text>
          <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center' }}>اسم الحرف: {letter.name} — صوته: {letter.sound ?? letter.letter} — النقاط: {letterDots(letter.letter, raw.dots as number | undefined)}</Text>
          <PrimaryButton label="🔊 اسمع الحرف" color={colors.sky} onPress={() => speak.speakLetter(letter.name, letter.word)} />
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>أشكال الحرف</Text>
          <View style={s.row}>
            {([['منفصل', forms.isolated], ['أول الكلمة', forms.initial], ['وسط الكلمة', forms.medial], ['آخر الكلمة', forms.final]] as const).map(([label, form]) => (
              <View key={label} style={s.formCard}><Text style={{ fontSize: 26 * scale, fontWeight: '800', color: colors.text }}>{form}</Text><Text style={{ fontSize: 12 * scale, color: colors.muted }}>{label}</Text></View>
            ))}
          </View>
          {similarShape.length > 0 && <Text style={{ fontSize: 15 * scale, color: colors.text }}>حروف تشبهه في الشكل: {similarShape.join(' ، ')} — {shapeNote ?? 'انتبه للنقاط'}</Text>}
          {similarSound.length > 0 && <Text style={{ fontSize: 15 * scale, color: colors.text }}>حروف قريبة في الصوت: {similarSound.join(' ، ')}</Text>}
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>الحركات</Text>
          <View style={s.row}>
            {Object.values(harakat).slice(0, 6).map((h) => (
              <PrimaryButton key={h} label={`${h} 🔊`} color={colors.orange} onPress={() => speak.speakArabic(h)} />
            ))}
          </View>
          <PrimaryButton label="✍️ تدرّب على الكتابة" color={colors.green} onPress={() => router.push(`/arabic/write?id=${letter.id}` as never)} />
        </Card>
      )}
      example={(
        <Card>
          <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>مثال محلول</Text>
          <Text style={{ fontSize: 20 * scale, color: colors.text, lineHeight: 30 * scale }}>
            كلمة «{letter.word}» {letter.emoji} تبدأ بحرف «{letter.name}» ({letter.letter}). صوت الحرف في أول الكلمة هو «{letter.sound ?? letter.letter}». عندما نرى هذا الشكل نعرف أن الكلمة تبدأ بصوت {letter.name}.
          </Text>
          <PrimaryButton label="🔊 اسمع المثال" color={colors.sky} onPress={() => speak.speakArabic(`${letter.name}، ${letter.word}`)} />
        </Card>
      )}
      guided={items.guided} semi={items.semi} independent={items.independent} test={items.test}
    />
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  formCard: { backgroundColor: colors.surfaceAlt, borderRadius: radii.card, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center' },
});
