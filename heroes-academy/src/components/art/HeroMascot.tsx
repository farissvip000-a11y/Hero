// Original SVG hero mascot for Heroes Academy.
// Drawn entirely with react-native-svg primitives: no external assets,
// no copied characters. Palette is Sudanese-inspired: deep green cape,
// teal tunic, gold star emblem, warm skin tone.
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { useSettings } from '../hooks';

export type HeroArtState = 'idle' | 'happy' | 'encourage' | 'celebrate' | 'rest';
export const HERO_ART_STATES: HeroArtState[] = ['idle', 'happy', 'encourage', 'celebrate', 'rest'];

const SKIN = '#A9714B';
const SKIN_DARK = '#7C4A2D';
const HAIR = '#1F2937';
const CAPE = '#065F46';
const TUNIC = '#0F766E';
const TUNIC_DARK = '#115E59';
const GOLD = '#FACC15';
const GOLD_DARK = '#B45309';
const PANTS = '#1E3A8A';
const SHOE = '#DC2626';
const INK = '#1F2937';
const MOUTH_DARK = '#7C2D12';
const TONGUE = '#F472B6';
const CHEEK = '#FB923C';

export function starPoints(cx: number, cy: number, rOuter: number, rInner: number, points = 5): string {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = (Math.PI / points) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

interface ArmPose { d: string; handX: number; handY: number; fist?: boolean }
const ARMS: Record<HeroArtState, { left: ArmPose; right: ArmPose }> = {
  idle: {
    left: { d: 'M64 100 Q46 112 42 130', handX: 42, handY: 133 },
    right: { d: 'M136 100 Q154 112 158 130', handX: 158, handY: 133 },
  },
  happy: {
    left: { d: 'M64 100 Q44 100 36 86', handX: 35, handY: 84 },
    right: { d: 'M136 100 Q156 100 164 86', handX: 165, handY: 84 },
  },
  encourage: {
    left: { d: 'M64 100 Q46 112 42 130', handX: 42, handY: 133 },
    right: { d: 'M136 100 Q156 96 158 76', handX: 158, handY: 71, fist: true },
  },
  celebrate: {
    left: { d: 'M64 98 Q46 84 40 62', handX: 39, handY: 57 },
    right: { d: 'M136 98 Q154 84 160 62', handX: 161, handY: 57 },
  },
  rest: {
    left: { d: 'M64 102 Q50 118 48 134', handX: 48, handY: 137 },
    right: { d: 'M136 102 Q150 118 152 134', handX: 152, handY: 137 },
  },
};

function Brows({ state }: { state: HeroArtState }) {
  const common = { stroke: HAIR, strokeWidth: 3.5, strokeLinecap: 'round' as const, fill: 'none' };
  if (state === 'encourage') {
    return (<G><Path d="M80 45 L94 50" {...common} /><Path d="M120 45 L106 50" {...common} /></G>);
  }
  if (state === 'happy' || state === 'celebrate') {
    return (<G><Path d="M80 46 Q87 42 94 46" {...common} /><Path d="M106 46 Q113 42 120 46" {...common} /></G>);
  }
  if (state === 'rest') {
    return (<G><Path d="M80 50 Q87 48 94 50" {...common} /><Path d="M106 50 Q113 48 120 50" {...common} /></G>);
  }
  return (<G><Path d="M80 48 Q87 45 94 48" {...common} /><Path d="M106 48 Q113 45 120 48" {...common} /></G>);
}

function Eyes({ state, blink }: { state: HeroArtState; blink: boolean }) {
  const closedStroke = { stroke: INK, strokeWidth: 3.5, strokeLinecap: 'round' as const, fill: 'none' };
  if (state === 'rest' || blink) {
    return (<G><Path d="M80 58 Q87 62 94 58" {...closedStroke} /><Path d="M106 58 Q113 62 120 58" {...closedStroke} /></G>);
  }
  if (state === 'happy' || state === 'celebrate') {
    return (<G><Path d="M80 61 Q87 52 94 61" {...closedStroke} /><Path d="M106 61 Q113 52 120 61" {...closedStroke} /></G>);
  }
  const ry = state === 'encourage' ? 5 : 6.5;
  return (
    <G>
      <Ellipse cx={87} cy={58} rx={4.5} ry={ry} fill={INK} />
      <Ellipse cx={113} cy={58} rx={4.5} ry={ry} fill={INK} />
      <Circle cx={88.5} cy={55.5} r={1.6} fill="#FFFFFF" />
      <Circle cx={114.5} cy={55.5} r={1.6} fill="#FFFFFF" />
    </G>
  );
}

function Mouth({ state }: { state: HeroArtState }) {
  if (state === 'happy') {
    return (
      <G>
        <Path d="M86 74 Q100 93 114 74 Q100 81 86 74 Z" fill={MOUTH_DARK} />
        <Path d="M93 84 Q100 89 107 84 Q100 86 93 84 Z" fill={TONGUE} />
      </G>
    );
  }
  if (state === 'celebrate') {
    return (
      <G>
        <Path d="M84 73 Q100 97 116 73 Q100 82 84 73 Z" fill={MOUTH_DARK} />
        <Path d="M92 86 Q100 92 108 86 Q100 88 92 86 Z" fill={TONGUE} />
      </G>
    );
  }
  if (state === 'encourage') {
    return (
      <G>
        <Path d="M87 76 Q100 89 113 76 Q100 83 87 76 Z" fill="#FFFFFF" stroke={INK} strokeWidth={2} />
        <Path d="M92 80 L108 80" stroke={INK} strokeWidth={1.4} />
      </G>
    );
  }
  if (state === 'rest') {
    return <Path d="M92 78 Q100 83 108 78" stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />;
  }
  return <Path d="M88 76 Q100 86 112 76" stroke={INK} strokeWidth={3.5} strokeLinecap="round" fill="none" />;
}

function CelebrateStars() {
  return (
    <G>
      <Polygon points={starPoints(28, 40, 9, 4)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1.2} />
      <Polygon points={starPoints(172, 32, 11, 4.8)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1.2} />
      <Polygon points={starPoints(179, 86, 7, 3)} fill="#FDE68A" stroke={GOLD_DARK} strokeWidth={1} />
      <Polygon points={starPoints(21, 94, 7, 3)} fill="#FDE68A" stroke={GOLD_DARK} strokeWidth={1} />
      <Polygon points={starPoints(100, 9, 8, 3.4)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1.2} />
      <Rect x={44} y={14} width={7} height={4} rx={1.5} fill="#38BDF8" transform="rotate(24 47 16)" />
      <Rect x={150} y={12} width={7} height={4} rx={1.5} fill="#F472B6" transform="rotate(-20 153 14)" />
      <Rect x={12} y={62} width={7} height={4} rx={1.5} fill="#22C55E" transform="rotate(40 15 64)" />
      <Rect x={182} y={58} width={7} height={4} rx={1.5} fill="#8B5CF6" transform="rotate(-35 185 60)" />
    </G>
  );
}

export default function HeroMascot({
  state = 'idle',
  size = 96,
  reduceMotion,
  onPress,
  accessibilityLabel,
}: {
  state?: HeroArtState;
  size?: number;
  reduceMotion?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const settings = useSettings();
  const still = reduceMotion ?? settings.reduceMotion;
  const [blink, setBlink] = useState(false);
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (still || state === 'rest' || state === 'happy' || state === 'celebrate') return;
    let inner: ReturnType<typeof setTimeout> | undefined;
    const id = setInterval(() => {
      setBlink(true);
      inner = setTimeout(() => setBlink(false), 160);
    }, 2800);
    return () => { clearInterval(id); if (inner) clearTimeout(inner); };
  }, [still, state]);

  useEffect(() => {
    if (still) { bob.setValue(0); return; }
    const seq = (amp: number, dur: number, pause: number) =>
      Animated.loop(Animated.sequence([
        Animated.timing(bob, { toValue: amp, duration: dur, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: dur, useNativeDriver: true }),
        Animated.delay(pause),
      ]));
    let anim: Animated.CompositeAnimation;
    if (state === 'happy') anim = seq(-9, 240, 350);
    else if (state === 'celebrate') anim = seq(-13, 220, 180);
    else if (state === 'encourage') anim = seq(-4, 380, 500);
    else if (state === 'rest') anim = seq(-2, 1500, 0);
    else anim = seq(-5, 850, 0);
    anim.start();
    return () => anim.stop();
  }, [still, state, bob]);

  const arms = ARMS[state];
  const art = (
    <Svg width={size} height={size} viewBox="0 0 200 200" accessibilityLabel={accessibilityLabel}>
      <Ellipse cx={100} cy={185} rx={46} ry={7} fill="#000000" opacity={0.12} />
      {state === 'celebrate' && <CelebrateStars />}
      {state === 'encourage' && (
        <Polygon points={starPoints(172, 56, 8, 3.4)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1.2} />
      )}
      <Path d="M64 84 Q30 110 36 176 L164 176 Q170 110 136 84 Q118 72 100 72 Q82 72 64 84 Z" fill={CAPE} stroke={GOLD} strokeWidth={3} />
      <Rect x={78} y={148} width={16} height={28} rx={6} fill={PANTS} />
      <Rect x={106} y={148} width={16} height={28} rx={6} fill={PANTS} />
      <Ellipse cx={84} cy={180} rx={13} ry={6} fill={SHOE} />
      <Ellipse cx={116} cy={180} rx={13} ry={6} fill={SHOE} />
      <Path d="M64 96 Q64 84 78 82 L122 82 Q136 84 136 96 L140 148 Q140 160 128 160 L72 160 Q60 160 60 148 Z" fill={TUNIC} />
      <Path d="M84 82 L100 99 L116 82 L116 91 L100 108 L84 91 Z" fill={GOLD} />
      <Rect x={62} y={139} width={76} height={11} rx={5} fill={GOLD_DARK} />
      <Rect x={93} y={140.5} width={14} height={8} rx={2} fill={GOLD} />
      <Circle cx={100} cy={121} r={16} fill={TUNIC_DARK} stroke={GOLD} strokeWidth={2.5} />
      <Polygon points={starPoints(100, 121, 11, 4.6)} fill={GOLD} stroke={GOLD_DARK} strokeWidth={1.2} />
      <Path d={arms.left.d} stroke={TUNIC} strokeWidth={13} strokeLinecap="round" fill="none" />
      <Path d={arms.right.d} stroke={TUNIC} strokeWidth={13} strokeLinecap="round" fill="none" />
      <Circle cx={arms.left.handX} cy={arms.left.handY} r={7} fill={SKIN} />
      <Circle cx={arms.right.handX} cy={arms.right.handY} r={arms.right.fist ? 8.5 : 7} fill={SKIN} />
      <Circle cx={67} cy={58} r={6} fill={SKIN} />
      <Circle cx={133} cy={58} r={6} fill={SKIN} />
      <Circle cx={100} cy={56} r={33} fill={SKIN} />
      <Path d="M67 54 Q66 24 100 23 Q134 24 133 54 Q124 36 100 36 Q76 36 67 54 Z" fill={HAIR} />
      <Path d="M96 24 Q104 14 114 20 Q106 26 100 28 Z" fill={HAIR} />
      <Brows state={state} />
      <Eyes state={state} blink={blink} />
      <Path d="M100 62 Q103 68 100 71" stroke={SKIN_DARK} strokeWidth={2.5} strokeLinecap="round" fill="none" />
      {(state === 'happy' || state === 'celebrate') && (
        <G>
          <Ellipse cx={76} cy={70} rx={6} ry={4} fill={CHEEK} opacity={0.55} />
          <Ellipse cx={124} cy={70} rx={6} ry={4} fill={CHEEK} opacity={0.55} />
        </G>
      )}
      <Mouth state={state} />
      {state === 'rest' && (
        <G>
          <SvgText x={138} y={52} fontSize={17} fontWeight="bold" fill="#64748B">Z</SvgText>
          <SvgText x={151} y={39} fontSize={13} fontWeight="bold" fill="#64748B">Z</SvgText>
          <SvgText x={161} y={29} fontSize={10} fontWeight="bold" fill="#94A3B8">Z</SvgText>
        </G>
      )}
    </Svg>
  );

  const wrapped = still ? (
    <View>{art}</View>
  ) : (
    <Animated.View style={{ transform: [{ translateY: bob }] }}>{art}</Animated.View>
  );

  if (!onPress) return wrapped;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? 'البطل'}>
      {wrapped}
    </Pressable>
  );
}
