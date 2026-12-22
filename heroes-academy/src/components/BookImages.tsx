// Textbook illustrations inside a lesson (meeting 005, Team 4).
//
// Images come from the children's own textbooks (extracted by
// scripts/extract-book-images.py, source book+page documented in
// lesson-images.json). WebP <=480px, 10-40KB per lesson total,
// lazy: the asset file is fetched only when this component renders
// in the lesson, then the service worker runtime-caches it (same
// mechanism as audio) for offline replays. First load impact ~0:
// this module rides in the lazy lesson-route chunks only.
//
// A lesson with no suitable book image renders nothing — honest
// empty, never stock substitution.

import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { colors, radii, spacing } from '../theme/colors';
import { useTextScale } from './hooks';
import lessonImagesData from '../content/book/lesson-images.json';
import { BOOK_IMAGE_ASSETS } from '../content/book/lessonImageAssets';
import { farissOverrideMetas, refreshStudioOverlay } from '../audio/studioOverlay';
import { FARISS_VOICE_LABEL_AR } from '../engine/lessonRecording';

interface BookImageEntry {
  file: string;
  book: string;
  page: number;
  printedPage: number;
  kind: 'embedded' | 'crop';
  w: number;
  h: number;
  bytes: number;
}
interface LessonImages {
  subject: string;
  titleAr: string;
  aliases: string[];
  book: string;
  images: BookImageEntry[];
}

const LESSONS = (lessonImagesData as unknown as { lessons: Record<string, LessonImages> }).lessons;

// Route ids (ar-u1-l1, m1-1) and book ids (ar-1-1, ma-1-1) both resolve.
const BY_ANY_ID = new Map<string, { id: string; data: LessonImages }>();
for (const [id, data] of Object.entries(LESSONS)) {
  BY_ANY_ID.set(id, { id, data });
  for (const alias of data.aliases ?? []) BY_ANY_ID.set(alias, { id, data });
}

export function bookImagesForLesson(lessonId: string): BookImageEntry[] {
  return BY_ANY_ID.get(lessonId)?.data.images ?? [];
}

/**
 * «من كتابك» strip: the lesson's own textbook illustrations with the
 * source page. Renders nothing when the book has no suitable image.
 */
export default function BookImages({ lessonId }: { lessonId: string }) {
  const scale = useTextScale();
  const { width } = useWindowDimensions();
  const found = BY_ANY_ID.get(lessonId);
  const images = found?.data.images ?? [];
  if (!images.length) return null;

  const cardWidth = Math.min(width - spacing.md * 2, 560);
  return (
    <View style={s.wrap} accessibilityLabel="صور من كتاب الدرس">
      <Text style={[s.title, { fontSize: 16 * scale }]}>📖 من كتابك</Text>
      <View style={s.row}>
        {images.map((img) => {
          const source = BOOK_IMAGE_ASSETS[img.file];
          if (!source) return null;
          // Fixed aspect from the mapping: no layout shift while loading.
          const displayW = images.length === 1
            ? Math.min(cardWidth, Math.max(img.w, 240))
            : Math.floor((cardWidth - spacing.sm) / 2);
          const displayH = Math.round(displayW * (img.h / Math.max(1, img.w)));
          return (
            <View key={img.file} style={[s.card, { width: displayW }]}>
              <Image
                source={source}
                style={{ width: displayW, height: Math.min(displayH, 420), borderRadius: radii.card }}
                resizeMode="contain"
                accessibilityLabel={`صورة من الكتاب صفحة ${img.printedPage}`}
              />
              <Text style={[s.caption, { fontSize: 12.5 * scale }]}>
                من الكتاب — صفحة {img.printedPage}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * «🎙️ بصوت فارس» badge shown in a lesson when Fariss has recorded any
 * element of it (his voice ranks highest in playback). Lesson ids in
 * the recording index are route ids; book aliases resolve too.
 */
export function FarissVoiceBadge({ lessonId }: { lessonId: string }) {
  const scale = useTextScale();
  const [count, setCount] = useState(0);
  useEffect(() => {
    let live = true;
    void refreshStudioOverlay().then(() => {
      if (!live) return;
      const bookId = BY_ANY_ID.get(lessonId)?.id;
      const n = farissOverrideMetas().filter(
        (m) => m.lessonId === lessonId || (bookId !== undefined && m.lessonId === bookId),
      ).length;
      setCount(n);
    });
    return () => { live = false; };
  }, [lessonId]);
  if (!count) return null;
  return (
    <View style={s.badge} accessibilityLabel={`في هذا الدرس ${count} عنصر ${FARISS_VOICE_LABEL_AR}`}>
      <Text style={[s.badgeText, { fontSize: 14 * scale }]}>
        🎙️ {FARISS_VOICE_LABEL_AR} ({count})
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.sm },
  title: { color: colors.text, fontWeight: '800' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: {
    backgroundColor: colors.card, borderRadius: radii.card,
    padding: spacing.xs, alignItems: 'center', gap: 2,
  },
  caption: { color: colors.muted },
  badge: {
    alignSelf: 'flex-start', marginHorizontal: spacing.md, marginTop: spacing.sm,
    backgroundColor: colors.correctBg, borderRadius: radii.chip,
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
  },
  badgeText: { color: colors.text, fontWeight: '800' },
});
