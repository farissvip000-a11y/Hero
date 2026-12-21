// Original SVG scene headers, one distinct scene per learning world.
// Pure react-native-svg primitives; renders identically on web and native.
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { starPoints } from './HeroMascot';

export const WORLD_ART_KEYS = ['arabic', 'math', 'english', 'games', 'stories'] as const;
export type WorldArtKey = (typeof WORLD_ART_KEYS)[number];

const GOLD = '#FACC15';
const GOLD_DARK = '#B45309';

function Crescent({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  const circle = (cx: number, cr: number) =>
    `M ${cx - cr} ${y} A ${cr} ${cr} 0 1 0 ${cx + cr} ${y} A ${cr} ${cr} 0 1 0 ${cx - cr} ${y} Z`;
  return <Path d={`${circle(x, r)} ${circle(x + r * 0.48, r * 0.82)}`} fill={fill} fillRule="evenodd" />;
}

function ArabicScene() {
  const violet = '#7C3AED';
  return (
    <G>
      <Rect x={0} y={0} width={320} height={120} fill="#EDE9FE" />
      <Ellipse cx={160} cy={128} rx={190} ry={26} fill="#DDD6FE" />
      <Path d="M108 118 L108 60 Q108 24 160 24 Q212 24 212 60 L212 118 Z" fill="#FFFFFF" stroke={violet} strokeWidth={4} />
      <Path d="M122 118 L122 64 Q122 37 160 37 Q198 37 198 64 L198 118 Z" fill="#EDE9FE" />
      <Crescent x={160} y={56} r={13} fill={GOLD} />
      <Polygon points={starPoints(176, 48, 6, 2.5)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={0.8} />
      <G>
        <Path d="M128 88 Q144 80 160 88 L160 98 Q144 91 128 98 Z" fill="#FFFFFF" stroke={violet} strokeWidth={2.5} />
        <Path d="M192 88 Q176 80 160 88 L160 98 Q176 91 192 98 Z" fill="#FFFFFF" stroke={violet} strokeWidth={2.5} />
        <Path d="M134 90 Q145 85 154 89" stroke="#C4B5FD" strokeWidth={2.5} strokeLinecap="round" fill="none" />
        <Path d="M186 90 Q175 85 166 89" stroke="#C4B5FD" strokeWidth={2.5} strokeLinecap="round" fill="none" />
      </G>
      <G stroke={violet} strokeWidth={4} strokeLinecap="round" fill="none">
        <Path d="M38 78 Q52 66 66 78 Q52 86 38 78" />
        <Path d="M254 78 Q268 66 282 78 Q268 86 254 78" />
        <Path d="M58 44 Q58 30 70 26" />
        <Path d="M250 26 Q262 30 262 44" />
      </G>
      <Circle cx={52} cy={88} r={4} fill={violet} />
      <Circle cx={268} cy={88} r={4} fill={violet} />
      <Circle cx={70} cy={40} r={3.4} fill={GOLD_DARK} />
      <Circle cx={250} cy={40} r={3.4} fill={GOLD_DARK} />
      <Rect x={26} y={84} width={34} height={9} rx={3} fill="#8B5CF6" />
      <Rect x={30} y={75} width={28} height={9} rx={3} fill="#F59E0B" />
      <Rect x={260} y={84} width={34} height={9} rx={3} fill="#8B5CF6" />
      <Rect x={264} y={75} width={28} height={9} rx={3} fill="#22C55E" />
      <Polygon points={starPoints(94, 28, 6, 2.5)} fill={GOLD} />
      <Polygon points={starPoints(228, 26, 5, 2)} fill={GOLD} />
    </G>
  );
}

function Gear({ cx, cy, r, fill }: { cx: number; cy: number; r: number; fill: string }) {
  const teeth = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <G>
      {teeth.map((a) => (
        <Rect key={a} x={cx - r * 0.16} y={cy - r * 1.22} width={r * 0.32} height={r * 0.5} rx={2} fill={fill} transform={`rotate(${a} ${cx} ${cy})`} />
      ))}
      <Circle cx={cx} cy={cy} r={r} fill={fill} />
      <Circle cx={cx} cy={cy} r={r * 0.42} fill="#FFFFFF" />
    </G>
  );
}

function MathScene() {
  const blue = '#0284C7';
  return (
    <G>
      <Rect x={0} y={0} width={320} height={120} fill="#E0F2FE" />
      <Ellipse cx={160} cy={128} rx={190} ry={26} fill="#BAE6FD" />
      <Gear cx={58} cy={48} r={20} fill={blue} />
      <Gear cx={264} cy={40} r={14} fill="#F59E0B" />
      <Gear cx={282} cy={78} r={10} fill="#38BDF8" />
      <G>
        <Circle cx={128} cy={42} r={17} fill="#FFFFFF" stroke={blue} strokeWidth={3} />
        <SvgText x={128} y={49} fontSize={19} fontWeight="bold" fill={blue} textAnchor="middle">1</SvgText>
        <Circle cx={166} cy={34} r={15} fill="#FFFFFF" stroke="#DB2777" strokeWidth={3} />
        <SvgText x={166} y={40} fontSize={17} fontWeight="bold" fill="#DB2777" textAnchor="middle">2</SvgText>
        <Circle cx={202} cy={46} r={17} fill="#FFFFFF" stroke="#16A34A" strokeWidth={3} />
        <SvgText x={202} y={53} fontSize={19} fontWeight="bold" fill="#16A34A" textAnchor="middle">3</SvgText>
      </G>
      <G stroke={blue} strokeWidth={4} strokeLinecap="round">
        <Path d="M146 66 L146 78 M140 72 L152 72" />
        <Path d="M180 70 L190 80 M190 70 L180 80" stroke="#DB2777" />
      </G>
      <G transform="rotate(-4 160 89)">
        <Rect x={86} y={81} width={148} height={15} rx={4} fill="#FDE68A" stroke={GOLD_DARK} strokeWidth={2} />
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <Path key={i} d={`M ${100 + i * 15} 81 L ${100 + i * 15} ${i % 2 === 0 ? 90 : 86}`} stroke={GOLD_DARK} strokeWidth={2} />
        ))}
      </G>
      <G>
        <Circle cx={44} cy={87} r={11} fill="#EF4444" />
        <Path d="M44 77 Q48 71 54 73 Q50 79 44 79" fill="#22C55E" />
        <Path d="M44 78 Q44 73 47 71" stroke="#92400E" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      </G>
      <Polygon points={starPoints(230, 88, 7, 3)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={0.8} />
    </G>
  );
}

function EnglishScene() {
  const green = '#059669';
  return (
    <G>
      <Rect x={0} y={0} width={320} height={120} fill="#D1FAE5" />
      <Ellipse cx={160} cy={128} rx={190} ry={26} fill="#A7F3D0" />
      <G transform="rotate(-2 160 59)">
        <Rect x={86} y={20} width={148} height={78} rx={10} fill="#FEF3C7" stroke={GOLD_DARK} strokeWidth={3} />
        <Path d="M102 86 Q128 54 156 66 Q184 78 204 40" stroke="#DC2626" strokeWidth={3.5} strokeDasharray="7 6" fill="none" strokeLinecap="round" />
        <Path d="M196 32 L212 48 M212 32 L196 48" stroke="#DC2626" strokeWidth={4} strokeLinecap="round" />
        <Circle cx={102} cy={86} r={5} fill={green} />
        <Path d="M112 38 Q128 30 140 38" stroke="#38BDF8" strokeWidth={3} fill="none" strokeLinecap="round" />
        <Path d="M176 86 Q192 78 204 86" stroke="#38BDF8" strokeWidth={3} fill="none" strokeLinecap="round" />
      </G>
      <G>
        <Circle cx={52} cy={52} r={24} fill="#FFFFFF" stroke={green} strokeWidth={3.5} />
        <Polygon points="52,32 58,52 52,72 46,52" fill="#DC2626" />
        <Polygon points="32,52 52,46 72,52 52,58" fill={green} />
        <Circle cx={52} cy={52} r={4.5} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1} />
      </G>
      <G>
        <Ellipse cx={272} cy={42} rx={17} ry={19} fill="#F472B6" />
        <Path d="M272 23 Q264 42 272 61 M272 23 Q280 42 272 61" stroke="#DB2777" strokeWidth={2} fill="none" />
        <Path d="M264 59 L268 68 M280 59 L276 68" stroke="#92400E" strokeWidth={2} />
        <Rect x={266} y={68} width={12} height={9} rx={2} fill="#B45309" />
      </G>
      <Polygon points={starPoints(70, 92, 6, 2.5)} fill={GOLD} />
      <Polygon points={starPoints(258, 92, 6, 2.5)} fill={GOLD} />
    </G>
  );
}

function GamesScene() {
  const pink = '#DB2777';
  return (
    <G>
      <Rect x={0} y={0} width={320} height={120} fill="#FCE7F3" />
      <Ellipse cx={160} cy={128} rx={190} ry={26} fill="#FBCFE8" />
      <Path d="M116 118 L116 62 Q116 22 160 22 Q204 22 204 62 L204 118 Z" fill="#FDF2F8" stroke={pink} strokeWidth={4} />
      <Path d="M130 118 L130 66 Q130 36 160 36 Q190 36 190 66 L190 118 Z" fill="#F9A8D4" opacity={0.55} />
      <Polygon points={starPoints(160, 64, 15, 6.4)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1.4} />
      <G>
        <Rect x={40} y={70} width={58} height={28} rx={14} fill="#334155" />
        <Path d="M56 78 L56 90 M50 84 L62 84" stroke="#FFFFFF" strokeWidth={3.4} strokeLinecap="round" />
        <Circle cx={80} cy={80} r={3.4} fill="#EF4444" />
        <Circle cx={88} cy={87} r={3.4} fill={GOLD} />
        <Circle cx={80} cy={94} r={3.4} fill="#22C55E" />
        <Path d="M66 70 Q70 58 82 56" stroke="#334155" strokeWidth={3} fill="none" strokeLinecap="round" />
      </G>
      <G>
        <Path d="M246 52 L278 52 L274 72 Q262 80 250 72 Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth={2} />
        <Path d="M246 56 Q234 56 238 66 Q241 73 250 70 M278 56 Q290 56 286 66 Q283 73 274 70" stroke={GOLD_DARK} strokeWidth={3} fill="none" />
        <Rect x={257} y={76} width={10} height={8} fill={GOLD_DARK} />
        <Rect x={248} y={84} width={28} height={6} rx={2} fill={GOLD_DARK} />
      </G>
      <Polygon points={starPoints(66, 34, 7, 3)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={0.8} />
      <Polygon points={starPoints(262, 28, 6, 2.5)} fill={GOLD} />
      <Circle cx={100} cy={32} r={4} fill="#38BDF8" />
      <Circle cx={226} cy={94} r={4} fill="#8B5CF6" />
      <Circle cx={96} cy={94} r={4} fill="#22C55E" />
    </G>
  );
}

function StoriesScene() {
  return (
    <G>
      <Rect x={0} y={0} width={320} height={120} fill="#312E81" />
      <Ellipse cx={160} cy={130} rx={190} ry={26} fill="#1E1B4B" />
      <Crescent x={52} y={37} r={14} fill="#FDE68A" />
      <Polygon points={starPoints(96, 28, 5, 2)} fill="#FFFFFF" />
      <Polygon points={starPoints(240, 27, 6, 2.5)} fill="#FDE68A" />
      <Polygon points={starPoints(286, 46, 5, 2)} fill="#FFFFFF" />
      <Circle cx={150} cy={26} r={2.4} fill="#FFFFFF" />
      <Circle cx={200} cy={36} r={2} fill="#FDE68A" />
      <Circle cx={30} cy={66} r={2} fill="#FFFFFF" />
      <G>
        <Path d="M104 82 Q132 70 160 82 L160 98 Q132 87 104 98 Z" fill="#FEF3C7" stroke="#D97706" strokeWidth={3} />
        <Path d="M216 82 Q188 70 160 82 L160 98 Q188 87 216 98 Z" fill="#FEF3C7" stroke="#D97706" strokeWidth={3} />
        <Path d="M114 84 Q132 77 150 83" stroke="#F59E0B" strokeWidth={2.6} strokeLinecap="round" fill="none" />
        <Path d="M206 84 Q188 77 170 83" stroke="#F59E0B" strokeWidth={2.6} strokeLinecap="round" fill="none" />
        <Polygon points={starPoints(160, 62, 9, 3.8)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1} />
      </G>
      <G>
        <Path d="M44 96 L76 96" stroke="#92400E" strokeWidth={5} strokeLinecap="round" />
        <Ellipse cx={60} cy={78} rx={15} ry={18} fill="#B45309" />
        <Polygon points="48,66 53,56 58,65" fill="#92400E" />
        <Polygon points="62,65 67,56 72,66" fill="#92400E" />
        <Circle cx={54} cy={74} r={5.4} fill="#FFFFFF" />
        <Circle cx={66} cy={74} r={5.4} fill="#FFFFFF" />
        <Circle cx={54} cy={74} r={2.6} fill="#1F2937" />
        <Circle cx={66} cy={74} r={2.6} fill="#1F2937" />
        <Polygon points="57,80 63,80 60,84" fill={GOLD} />
        <Ellipse cx={60} cy={89} rx={8} ry={6} fill="#FDE68A" />
      </G>
      <G>
        <Rect x={268} y={84} width={9} height={28} rx={3} fill="#451A03" />
        <Circle cx={272} cy={66} r={22} fill="#065F46" />
        <Circle cx={254} cy={78} r={14} fill="#047857" />
        <Circle cx={290} cy={78} r={14} fill="#047857" />
        <Circle cx={266} cy={62} r={2.6} fill="#EF4444" />
        <Circle cx={280} cy={72} r={2.6} fill="#EF4444" />
      </G>
    </G>
  );
}

const SCENES: Record<string, () => JSX.Element> = {
  arabic: ArabicScene,
  math: MathScene,
  english: EnglishScene,
  games: GamesScene,
  stories: StoriesScene,
};

export default function WorldArt({ world, height = 110 }: { world: string; height?: number }) {
  const Scene = SCENES[world] ?? ArabicScene;
  // Fixed 320/120 aspect (button audit P3): 'slice' at a fixed height
  // cropped the scene top/bottom on wide tablet cards. The wrapper
  // keeps the scene's own aspect; height caps the banner on tablets.
  return (
    <View style={{ width: '100%', aspectRatio: 320 / 120, maxHeight: height * 1.8, alignSelf: 'center' }}>
      <Svg width="100%" height="100%" viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice">
        <Scene />
      </Svg>
    </View>
  );
}
