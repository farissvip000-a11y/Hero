// Original SVG sticker badges for achievements.
// One distinct motif per achievement id from ACHIEVEMENTS_V2 in
// src/engine/rewards.ts, plus aliases for the sticker-album ids used
// by app/rewards.tsx. Locked badges render as a grey silhouette with
// a question mark. Pure react-native-svg primitives, no assets.
import Svg, { Circle, Ellipse, G, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { starPoints } from './HeroMascot';

export const STICKER_ART_KEYS = [
  'letters-set', 'all-letters', 'unseen-words', 'story-understood', 'five-stories',
  'addition-mastered', 'times-table', 'three-tables', 'spaced-reviews',
  'weak-improved', 'stable-mastery', 'stable-five',
] as const;

type Motif = 'star' | 'book' | 'train' | 'falcon' | 'palm' | 'moon' | 'trophy' | 'rocket' | 'heart' | 'crown' | 'gem' | 'shield';

export const STICKER_MOTIFS: Record<string, Motif> = {
  'letters-set': 'book',
  'all-letters': 'star',
  'unseen-words': 'rocket',
  'story-understood': 'moon',
  'five-stories': 'palm',
  'addition-mastered': 'gem',
  'times-table': 'train',
  'three-tables': 'trophy',
  'spaced-reviews': 'heart',
  'weak-improved': 'falcon',
  'stable-mastery': 'shield',
  'stable-five': 'crown',
  // Sticker-album aliases (app/rewards.tsx STICKERS ids)
  'first-letter': 'book',
  'first-story': 'moon',
  'first-game': 'rocket',
  'math-star': 'star',
  'english-explorer': 'falcon',
  'reader-owl': 'palm',
  'fluency-star': 'star',
  'deep-thinker': 'gem',
  'comeback-hero': 'heart',
  'return-7': 'train',
  'streak-3': 'trophy',
  'golden-hero': 'crown',
};

const RING: Record<Motif, string> = {
  star: '#F59E0B', book: '#7C3AED', train: '#0284C7', falcon: '#B45309',
  palm: '#16A34A', moon: '#4F46E5', trophy: '#D97706', rocket: '#DC2626',
  heart: '#DB2777', crown: '#B45309', gem: '#0891B2', shield: '#0F766E',
};
const SOFT: Record<Motif, string> = {
  star: '#FEF3C7', book: '#EDE9FE', train: '#E0F2FE', falcon: '#FEF3C7',
  palm: '#DCFCE7', moon: '#E0E7FF', trophy: '#FEF3C7', rocket: '#FEE2E2',
  heart: '#FCE7F3', crown: '#FEF3C7', gem: '#CFFAFE', shield: '#CCFBF1',
};

const GOLD = '#FACC15';
const GOLD_DARK = '#B45309';
const GREY = '#94A3B8';
const GREY_DARK = '#64748B';

function MotifArt({ motif, locked }: { motif: Motif; locked: boolean }) {
  const c = (color: string) => (locked ? GREY_DARK : color);
  const cl = (color: string) => (locked ? GREY : color);
  switch (motif) {
    case 'star':
      return <Polygon points={starPoints(50, 48, 22, 9.4)} fill={c(GOLD)} stroke={c(GOLD_DARK)} strokeWidth={2.4} />;
    case 'book':
      return (
        <G>
          <Path d="M28 38 Q39 31 50 38 L50 66 Q39 60 28 66 Z" fill={cl('#FFFFFF')} stroke={c('#7C3AED')} strokeWidth={3} />
          <Path d="M72 38 Q61 31 50 38 L50 66 Q61 60 72 66 Z" fill={cl('#FFFFFF')} stroke={c('#7C3AED')} strokeWidth={3} />
          <Path d="M33 44 Q40 40 46 44 M33 52 Q40 48 46 52 M67 44 Q60 40 54 44 M67 52 Q60 48 54 52" stroke={c('#C4B5FD')} strokeWidth={2.6} strokeLinecap="round" fill="none" />
        </G>
      );
    case 'train':
      return (
        <G>
          <Rect x={28} y={46} width={30} height={18} rx={4} fill={c('#0284C7')} />
          <Rect x={54} y={36} width={16} height={28} rx={4} fill={c('#0369A1')} />
          <Rect x={58} y={40} width={8} height={8} rx={2} fill={cl('#E0F2FE')} />
          <Rect x={33} y={38} width={8} height={10} rx={2} fill={c('#334155')} />
          <Rect x={26} y={62} width={46} height={5} rx={2.5} fill={c('#DC2626')} />
          <Circle cx={36} cy={70} r={5.4} fill={c('#1F2937')} />
          <Circle cx={54} cy={70} r={5.4} fill={c('#1F2937')} />
          <Circle cx={66} cy={70} r={5.4} fill={c('#1F2937')} />
          <Circle cx={36} cy={30} r={4} fill={cl('#E2E8F0')} />
          <Circle cx={43} cy={25} r={3} fill={cl('#E2E8F0')} />
        </G>
      );
    case 'falcon':
      return (
        <G>
          <Path d="M30 58 Q50 34 74 30 Q64 48 52 54 Q70 52 76 60 Q58 66 46 62 Q34 66 30 58 Z" fill={c('#92400E')} />
          <Circle cx={68} cy={34} r={8} fill={cl('#FDE68A')} stroke={c('#92400E')} strokeWidth={2.4} />
          <Polygon points="74,36 82,40 74,43" fill={c(GOLD_DARK)} />
          <Circle cx={70} cy={33} r={2} fill={c('#1F2937')} />
          <Path d="M38 62 Q44 72 54 72" stroke={c('#92400E')} strokeWidth={3.4} strokeLinecap="round" fill="none" />
        </G>
      );
    case 'palm':
      return (
        <G>
          <Path d="M50 74 Q47 56 50 42" stroke={c('#92400E')} strokeWidth={5} strokeLinecap="round" fill="none" />
          <Path d="M50 42 Q36 30 26 36 M50 42 Q42 26 32 26 M50 42 Q52 26 62 24 M50 42 Q64 30 74 36" stroke={c('#16A34A')} strokeWidth={4.4} strokeLinecap="round" fill="none" />
          <Circle cx={45} cy={46} r={3.6} fill={c(GOLD_DARK)} />
          <Circle cx={55} cy={46} r={3.6} fill={c(GOLD_DARK)} />
          <Path d="M32 76 Q50 70 68 76" stroke={c('#16A34A')} strokeWidth={3.4} strokeLinecap="round" fill="none" />
        </G>
      );
    case 'moon':
      return (
        <G>
          <Path d="M26 50 A24 24 0 1 0 74 50 A24 24 0 1 0 26 50 Z M41.5 50 A19.7 19.7 0 1 0 80.9 50 A19.7 19.7 0 1 0 41.5 50 Z" fill={c('#FDE68A')} fillRule="evenodd" />
          <Polygon points={starPoints(66, 38, 7, 3)} fill={c(GOLD)} stroke={c(GOLD_DARK)} strokeWidth={1} />
          <Polygon points={starPoints(72, 58, 5, 2.1)} fill={c(GOLD)} />
        </G>
      );
    case 'trophy':
      return (
        <G>
          <Path d="M34 30 L66 30 L62 50 Q50 58 38 50 Z" fill={c(GOLD)} stroke={c(GOLD_DARK)} strokeWidth={2.4} />
          <Path d="M34 34 Q24 34 27 43 Q29 50 37 48 M66 34 Q76 34 73 43 Q71 50 63 48" stroke={c(GOLD_DARK)} strokeWidth={3.2} fill="none" />
          <Rect x={46} y={54} width={8} height={9} fill={c(GOLD_DARK)} />
          <Rect x={38} y={63} width={24} height={6} rx={2} fill={c(GOLD_DARK)} />
          <Polygon points={starPoints(50, 41, 6, 2.6)} fill={cl('#FFFFFF')} />
        </G>
      );
    case 'rocket':
      return (
        <G>
          <Path d="M50 20 Q62 34 62 52 L38 52 Q38 34 50 20 Z" fill={cl('#FFFFFF')} stroke={c('#DC2626')} strokeWidth={3} />
          <Circle cx={50} cy={40} r={6} fill={c('#38BDF8')} stroke={c('#0284C7')} strokeWidth={2.2} />
          <Path d="M38 50 Q28 58 28 68 L38 62 Z" fill={c('#DC2626')} />
          <Path d="M62 50 Q72 58 72 68 L62 62 Z" fill={c('#DC2626')} />
          <Path d="M44 62 Q50 76 56 62 Q50 66 44 62 Z" fill={c('#F59E0B')} />
          <Path d="M47 62 Q50 70 53 62" fill={c('#EF4444')} />
        </G>
      );
    case 'heart':
      return (
        <G>
          <Path d="M50 72 Q26 54 28 38 Q30 26 41 26 Q48 26 50 34 Q52 26 59 26 Q70 26 72 38 Q74 54 50 72 Z" fill={c('#EC4899')} stroke={c('#DB2777')} strokeWidth={2.4} />
          <Ellipse cx={39} cy={38} rx={4} ry={6} fill={cl('#FFFFFF')} opacity={0.55} transform="rotate(-18 39 38)" />
        </G>
      );
    case 'crown':
      return (
        <G>
          <Polygon points="28,64 24,36 40,48 50,28 60,48 76,36 72,64" fill={c(GOLD)} stroke={c(GOLD_DARK)} strokeWidth={2.4} strokeLinejoin="round" />
          <Rect x={28} y={64} width={44} height={7} rx={3} fill={c(GOLD_DARK)} />
          <Circle cx={38} cy={57} r={3.4} fill={c('#EF4444')} />
          <Circle cx={50} cy={55} r={3.8} fill={c('#38BDF8')} />
          <Circle cx={62} cy={57} r={3.4} fill={c('#22C55E')} />
          <Circle cx={50} cy={26} r={3.4} fill={c(GOLD)} stroke={c(GOLD_DARK)} strokeWidth={1.4} />
        </G>
      );
    case 'gem':
      return (
        <G>
          <Polygon points="32,34 68,34 76,46 50,72 24,46" fill={c('#22D3EE')} stroke={c('#0891B2')} strokeWidth={2.4} strokeLinejoin="round" />
          <Path d="M24 46 L76 46 M32 34 L42 46 L50 72 M68 34 L58 46 L50 72 M42 46 L58 46" stroke={cl('#FFFFFF')} strokeWidth={2} fill="none" opacity={0.85} />
          <Polygon points={starPoints(70, 26, 5, 2.1)} fill={c(GOLD)} />
        </G>
      );
    case 'shield':
      return (
        <G>
          <Path d="M50 24 L72 32 L72 50 Q72 66 50 76 Q28 66 28 50 L28 32 Z" fill={c('#0F766E')} stroke={c(GOLD_DARK)} strokeWidth={2.6} />
          <Path d="M50 30 L66 36 L66 50 Q66 62 50 70 Q34 62 34 50 L34 36 Z" fill={cl('#115E59')} />
          <Polygon points={starPoints(50, 50, 11, 4.7)} fill={c(GOLD)} stroke={c(GOLD_DARK)} strokeWidth={1.2} />
        </G>
      );
    default:
      return <Polygon points={starPoints(50, 48, 22, 9.4)} fill={c(GOLD)} stroke={c(GOLD_DARK)} strokeWidth={2.4} />;
  }
}

export default function StickerArt({
  id,
  unlocked = true,
  size = 64,
}: {
  id: string;
  unlocked?: boolean;
  size?: number;
}) {
  const motif = STICKER_MOTIFS[id] ?? 'star';
  const locked = !unlocked;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Polygon points="38,84 46,74 50,86 42,92" fill={locked ? GREY : '#DC2626'} />
      <Polygon points="62,84 54,74 50,86 58,92" fill={locked ? GREY_DARK : '#B91C1C'} />
      <Circle cx={50} cy={48} r={42} fill={locked ? '#E2E8F0' : RING[motif]} />
      <Circle cx={50} cy={48} r={36} fill={locked ? '#F1F5F9' : SOFT[motif]} />
      <Circle cx={50} cy={48} r={42} fill="none" stroke={locked ? GREY : GOLD_DARK} strokeWidth={2.4} strokeDasharray="5 4" />
      <MotifArt motif={motif} locked={locked} />
      {locked && (
        <G>
          <Circle cx={74} cy={74} r={11} fill={GREY_DARK} stroke="#FFFFFF" strokeWidth={2.4} />
          <SvgText x={74} y={80} fontSize={15} fontWeight="bold" fill="#FFFFFF" textAnchor="middle">?</SvgText>
        </G>
      )}
    </Svg>
  );
}
