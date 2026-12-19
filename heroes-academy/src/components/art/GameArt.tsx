// Original SVG emblems, one distinct scene per game.
// Pure react-native-svg primitives; renders identically on web and native.
import Svg, { Circle, Ellipse, G, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { starPoints } from './HeroMascot';

export const GAME_ART_KEYS = ['letter-hunter', 'word-builder', 'memory', 'number-train', 'shop', 'maze', 'daily'] as const;
export type GameArtKey = (typeof GAME_ART_KEYS)[number];

const GOLD = '#FACC15';
const GOLD_DARK = '#B45309';

function Backdrop({ fill }: { fill: string }) {
  return <Circle cx={60} cy={60} r={56} fill={fill} />;
}

function LetterHunter() {
  const violet = '#7C3AED';
  return (
    <G>
      <Backdrop fill="#EDE9FE" />
      <Rect x={16} y={66} width={7} height={30} rx={3} fill="#92400E" />
      <Circle cx={20} cy={52} r={17} fill="#16A34A" />
      <Circle cx={10} cy={62} r={10} fill="#22C55E" />
      <Rect x={96} y={70} width={7} height={26} rx={3} fill="#92400E" />
      <Circle cx={100} cy={58} r={14} fill="#16A34A" />
      <Ellipse cx={60} cy={104} rx={38} ry={7} fill="#DDD6FE" />
      <Circle cx={60} cy={58} r={30} fill="#FFFFFF" stroke={violet} strokeWidth={4} />
      <Circle cx={60} cy={58} r={20} fill="none" stroke="#F59E0B" strokeWidth={3.5} />
      <Circle cx={60} cy={58} r={10} fill="none" stroke="#EF4444" strokeWidth={3.5} />
      <Path d="M48 58 Q60 48 72 58 Q60 66 48 58" stroke={violet} strokeWidth={4} strokeLinecap="round" fill="none" />
      <Circle cx={60} cy={70} r={3.6} fill={violet} />
      <Polygon points={starPoints(92, 26, 6, 2.5)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={0.8} />
    </G>
  );
}

function WordBuilder() {
  return (
    <G>
      <Backdrop fill="#D1FAE5" />
      <Ellipse cx={60} cy={104} rx={38} ry={7} fill="#A7F3D0" />
      <G transform="rotate(-5 38 82)">
        <Rect x={20} y={66} width={34} height={30} rx={6} fill="#F59E0B" stroke={GOLD_DARK} strokeWidth={2.5} />
        <Path d="M28 84 Q37 76 46 84 Q37 89 28 84" stroke="#FFFFFF" strokeWidth={3.4} strokeLinecap="round" fill="none" />
        <Circle cx={37} cy={91} r={2.8} fill="#FFFFFF" />
      </G>
      <G transform="rotate(4 82 82)">
        <Rect x={64} y={66} width={34} height={30} rx={6} fill="#38BDF8" stroke="#0284C7" strokeWidth={2.5} />
        <Path d="M74 88 L81 74 L88 88 M76.5 83 L85.5 83" stroke="#FFFFFF" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </G>
      <G transform="rotate(-2 60 50)">
        <Rect x={42} y={34} width={34} height={30} rx={6} fill="#F472B6" stroke="#DB2777" strokeWidth={2.5} />
        <Path d="M59 42 L59 56 M51 49 L67 49" stroke="#FFFFFF" strokeWidth={3.6} strokeLinecap="round" />
      </G>
      <G transform="rotate(28 94 40)">
        <Rect x={91} y={34} width={7} height={26} rx={3} fill="#92400E" />
        <Rect x={83} y={26} width={22} height={11} rx={3} fill="#64748B" />
      </G>
      <Polygon points={starPoints(26, 28, 6, 2.5)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={0.8} />
    </G>
  );
}

function Memory() {
  const pink = '#DB2777';
  return (
    <G>
      <Backdrop fill="#FCE7F3" />
      <G transform="rotate(-8 40 58)">
        <Rect x={24} y={34} width={32} height={46} rx={7} fill="#FFFFFF" stroke={pink} strokeWidth={3} />
        <Polygon points={starPoints(40, 57, 10, 4.2)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1} />
      </G>
      <G transform="rotate(8 82 58)">
        <Rect x={66} y={34} width={32} height={46} rx={7} fill="#8B5CF6" stroke="#7C3AED" strokeWidth={3} />
        <SvgText x={82} y={67} fontSize={24} fontWeight="bold" fill="#FFFFFF" textAnchor="middle">?</SvgText>
      </G>
      <G>
        <Path d="M54 78 L66 78 L72 98 Q73 104 67 104 L53 104 Q47 104 48 98 Z" fill="#E0F2FE" stroke="#0284C7" strokeWidth={2.6} />
        <Path d="M51 92 L69 92 L72 98 Q73 104 67 104 L53 104 Q47 104 48 98 Z" fill="#38BDF8" />
        <Circle cx={57} cy={96} r={2.4} fill="#FFFFFF" />
        <Circle cx={64} cy={99} r={1.8} fill="#FFFFFF" />
        <Circle cx={60} cy={88} r={2} fill="#FFFFFF" opacity={0.8} />
      </G>
      <Polygon points={starPoints(60, 20, 6, 2.5)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={0.8} />
      <Circle cx={22} cy={92} r={3.4} fill="#38BDF8" />
      <Circle cx={100} cy={92} r={3.4} fill="#22C55E" />
    </G>
  );
}

function NumberTrain() {
  const blue = '#0284C7';
  return (
    <G>
      <Backdrop fill="#E0F2FE" />
      <Path d="M8 100 L112 100 M8 108 L112 108" stroke="#92400E" strokeWidth={3.4} strokeLinecap="round" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Path key={i} d={`M ${16 + i * 18} 100 L ${16 + i * 18} 108`} stroke="#B45309" strokeWidth={3} />
      ))}
      <Rect x={22} y={58} width={52} height={30} rx={7} fill={blue} />
      <Rect x={66} y={42} width={26} height={46} rx={6} fill="#0369A1" />
      <Rect x={72} y={49} width={14} height={13} rx={3} fill="#E0F2FE" />
      <Rect x={30} y={44} width={12} height={16} rx={3} fill="#334155" />
      <Rect x={27} y={40} width={18} height={7} rx={3} fill="#1F2937" />
      <Circle cx={30} cy={32} r={6} fill="#FFFFFF" opacity={0.9} />
      <Circle cx={40} cy={24} r={4.4} fill="#FFFFFF" opacity={0.75} />
      <Rect x={18} y={82} width={78} height={8} rx={4} fill="#DC2626" />
      <Circle cx={36} cy={94} r={9} fill="#1F2937" />
      <Circle cx={36} cy={94} r={3.6} fill="#E2E8F0" />
      <Circle cx={62} cy={94} r={9} fill="#1F2937" />
      <Circle cx={62} cy={94} r={3.6} fill="#E2E8F0" />
      <Circle cx={86} cy={94} r={9} fill="#1F2937" />
      <Circle cx={86} cy={94} r={3.6} fill="#E2E8F0" />
      <Circle cx={48} cy={72} r={11} fill="#FFFFFF" stroke={GOLD_DARK} strokeWidth={2.4} />
      <SvgText x={48} y={78} fontSize={14} fontWeight="bold" fill={blue} textAnchor="middle">3</SvgText>
      <Polygon points={starPoints(100, 28, 6, 2.5)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={0.8} />
    </G>
  );
}

function Shop() {
  return (
    <G>
      <Backdrop fill="#FEF3C7" />
      <Ellipse cx={60} cy={106} rx={38} ry={6} fill="#FDE68A" />
      <Path d="M22 44 L98 44 L92 30 L28 30 Z" fill="#DC2626" />
      <Path d="M38 30 L42 44 M54 30 L55 44 M70 30 L69 44 M84 30 L81 44" stroke="#FFFFFF" strokeWidth={4} />
      <Path d="M22 44 Q29 52 36 44 Q43 52 50 44 Q57 52 64 44 Q71 52 78 44 Q85 52 92 44 Q95 50 98 44" fill="#DC2626" />
      <Rect x={28} y={44} width={6} height={44} fill="#92400E" />
      <Rect x={86} y={44} width={6} height={44} fill="#92400E" />
      <Rect x={24} y={76} width={72} height={12} rx={4} fill="#B45309" />
      <Rect x={24} y={86} width={72} height={16} rx={4} fill="#92400E" />
      <Circle cx={40} cy={70} r={8} fill="#EF4444" />
      <Circle cx={56} cy={72} r={8} fill="#F59E0B" />
      <Circle cx={71} cy={70} r={8} fill="#22C55E" />
      <Path d="M40 63 Q43 58 48 59" stroke="#16A34A" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <G>
        <Path d="M84 52 L84 66 M76 58 L92 58" stroke="#64748B" strokeWidth={2.6} strokeLinecap="round" />
        <Path d="M76 58 L72 66 L80 66 Z" fill="#94A3B8" />
        <Path d="M92 58 L88 66 L96 66 Z" fill="#94A3B8" />
      </G>
      <Circle cx={60} cy={95} r={5.4} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1.4} />
      <Polygon points={starPoints(60, 95, 3, 1.3)} fill={GOLD_DARK} />
    </G>
  );
}

function Maze() {
  const green = '#16A34A';
  return (
    <G>
      <Backdrop fill="#DCFCE7" />
      <Rect x={18} y={18} width={84} height={84} rx={10} fill="#FFFFFF" stroke={green} strokeWidth={4} />
      <Path d="M18 42 L66 42 L66 66 L42 66 L42 84 L78 84" stroke={green} strokeWidth={5} fill="none" strokeLinecap="round" />
      <Path d="M102 42 L84 42 L84 24" stroke={green} strokeWidth={5} fill="none" strokeLinecap="round" />
      <Path d="M30 102 L30 56 L54 56" stroke={green} strokeWidth={5} fill="none" strokeLinecap="round" />
      <Path d="M28 92 Q44 92 48 76 Q52 60 70 58 Q88 56 90 38" stroke="#F59E0B" strokeWidth={3.4} strokeDasharray="6 5" fill="none" strokeLinecap="round" />
      <Circle cx={28} cy={92} r={5} fill="#38BDF8" stroke="#0284C7" strokeWidth={2} />
      <Polygon points={starPoints(90, 32, 8, 3.4)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1} />
      <Path d="M90 40 L90 48" stroke={GOLD_DARK} strokeWidth={2.4} />
    </G>
  );
}

function Daily() {
  const orange = '#EA580C';
  const rays = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  return (
    <G>
      <Backdrop fill="#FFEDD5" />
      {rays.map((a) => (
        <Rect key={a} x={57.5} y={12} width={5} height={12} rx={2.5} fill="#F59E0B" transform={`rotate(${a} 60 44)`} />
      ))}
      <Circle cx={60} cy={44} r={17} fill={GOLD} stroke={GOLD_DARK} strokeWidth={2.4} />
      <Circle cx={54} cy={42} r={2.2} fill="#92400E" />
      <Circle cx={66} cy={42} r={2.2} fill="#92400E" />
      <Path d="M53 49 Q60 54 67 49" stroke="#92400E" strokeWidth={2.4} strokeLinecap="round" fill="none" />
      <Path d="M26 106 L26 74 Q26 62 38 62 L82 62 Q94 62 94 74 L94 106 Z" fill="#FFFFFF" stroke={orange} strokeWidth={3.6} />
      <Path d="M38 106 L38 80 Q38 72 46 72 L74 72 Q82 72 82 80 L82 106 Z" fill="#FFEDD5" />
      <Rect x={50} y={82} width={20} height={18} rx={3} fill="#FFFFFF" stroke={orange} strokeWidth={2.4} />
      <Path d="M50 88 L70 88" stroke={orange} strokeWidth={2.4} />
      <Path d="M55 95 L59 99 L66 91" stroke="#16A34A" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Polygon points={starPoints(60, 60, 7, 3)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1} />
    </G>
  );
}

const SCENES: Record<string, () => JSX.Element> = {
  'letter-hunter': LetterHunter,
  'word-builder': WordBuilder,
  memory: Memory,
  'number-train': NumberTrain,
  shop: Shop,
  maze: Maze,
  daily: Daily,
};

export default function GameArt({ game, size = 72 }: { game: string; size?: number }) {
  const Scene = SCENES[game] ?? LetterHunter;
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Scene />
    </Svg>
  );
}
