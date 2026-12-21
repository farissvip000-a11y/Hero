// Hero v3 (Design Round 3, Role 11 SVG — trial until Fariss re-rates;
// design score stays 7). Five expressions: happy / thinking /
// celebrating / encouraging / proud («فخور»: hands on hips, chin up,
// glowing chest star). Locked face geometry: eye centers (111/149, 72)
// and head circle identical in every expression (v2 thinking-eye shift
// fixed). Sudanese identity: double-row embroidered collar (red +
// turquoise), gold pyramid clasp, woven belt. Extracted from
// design-round3/mockups/hero-v3.html. Gentle bob 7px/2.6s, disabled
// under reduced-motion.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

export type HeroExpression = 'happy' | 'thinking' | 'celebrating' | 'encouraging' | 'proud';

const SKIN = '#8D5524';

function Body({ id, glowStar = false }: { id: string; glowStar?: boolean }) {
  return (
    <>
      <Defs>
        <LinearGradient id={`skin-${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#A9713F" />
          <Stop offset="1" stopColor="#8D5524" />
        </LinearGradient>
        <LinearGradient id={`cape-${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#EF5350" />
          <Stop offset="1" stopColor="#C62828" />
        </LinearGradient>
        <LinearGradient id={`suit-${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#1BB6C9" />
          <Stop offset="1" stopColor="#0E7C86" />
        </LinearGradient>
      </Defs>
      <Path d="M66 116 Q18 178 34 268 Q84 244 110 268 L114 142 Z" fill={`url(#cape-${id})`} />
      <Path d="M194 116 Q242 178 226 268 Q176 244 150 268 L146 142 Z" fill="#B71C1C" />
      <Path d="M44 236 q10 6 20 0 M50 252 q10 6 20 0 M196 236 q10 6 20 0" stroke="#FFCDD2" strokeWidth="3" fill="none" opacity=".55" />
      <Rect x="86" y="188" width="32" height="62" rx="14" fill="#0E7C86" />
      <Rect x="142" y="188" width="32" height="62" rx="14" fill="#0E7C86" />
      <Rect x="86" y="236" width="32" height="9" rx="4" fill="#FFD93D" />
      <Rect x="142" y="236" width="32" height="9" rx="4" fill="#FFD93D" />
      <Path d="M78 252 q24-8 48 0 l4 14 q-28 8-56 0Z" fill="#E53935" />
      <Path d="M134 252 q24-8 48 0 l4 14 q-28 8-56 0Z" fill="#E53935" />
      <Path d="M84 258 h40 M140 258 h40" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <Path d="M72 108 Q130 88 188 108 L182 196 Q130 212 78 196 Z" fill={`url(#suit-${id})`} />
      {/* Sudanese double-row embroidered collar + gold pyramid clasp */}
      <Path d="M94 98 L130 124 L166 98 L166 118 L130 144 L94 118Z" fill="#FFF8E1" />
      <Path d="M102 107 l8 8 8-8 8 8 8-8 8 8 8-8" stroke="#C62828" strokeWidth="3.5" fill="none" strokeLinejoin="round" />
      <Path d="M106 117 l6 6 6-6 6 6 6-6 6 6 6-6" stroke="#0E7C86" strokeWidth="2.5" fill="none" strokeLinejoin="round" />
      <Polygon points="130,128 136,138 124,138" fill="#C62828" />
      <Circle cx="130" cy="134" r="2.6" fill="#FFD93D" />
      {/* Woven belt */}
      <Rect x="78" y="176" width="104" height="17" rx="8" fill="#FFC107" />
      <Path d="M84 184 l6-5 6 5 6-5 6 5 M158 184 l6-5 6 5 6-5 6 5" stroke="#92400E" strokeWidth="2.2" fill="none" strokeLinejoin="round" />
      <Rect x="118" y="178" width="24" height="13" rx="4" fill="#F59E0B" />
      <Polygon points="130,182 132.5,187 137,187 133.5,190 135,194 130,191.5 125,194 126.5,190 123,187 127.5,187" fill="#fff" />
      {glowStar ? <Circle cx="130" cy="164" r="26" fill="#FFF7AD" opacity=".55" /> : null}
      <Polygon points="130,148 138,164 156,164 142,175 147,192 130,181 113,192 118,175 104,164 122,164" fill="#FFD93D" stroke="#F59E0B" strokeWidth="2.5" strokeLinejoin="round" />
      <Circle cx="130" cy="171" r="5" fill="#FFF7AD" />
    </>
  );
}

function Head({ id, children, lift = 0 }: { id: string; children: React.ReactNode; lift?: number }) {
  return (
    <G transform={`translate(0,${lift})`}>
      <Circle cx="130" cy="66" r="47" fill={`url(#skin-${id})`} />
      <Circle cx="85" cy="68" r="9" fill={`url(#skin-${id})`} />
      <Circle cx="175" cy="68" r="9" fill={`url(#skin-${id})`} />
      <Circle cx="85" cy="68" r="4" fill="#6D3F16" />
      <Circle cx="175" cy="68" r="4" fill="#6D3F16" />
      <G fill="#16161D">
        <Circle cx="94" cy="34" r="13" /><Circle cx="112" cy="24" r="14" /><Circle cx="132" cy="21" r="14" />
        <Circle cx="152" cy="25" r="13" /><Circle cx="166" cy="36" r="12" /><Circle cx="86" cy="48" r="11" />
        <Circle cx="174" cy="50" r="11" /><Circle cx="122" cy="30" r="13" /><Circle cx="142" cy="31" r="12" />
      </G>
      <G fill="#2B2B36">
        <Circle cx="108" cy="28" r="5" /><Circle cx="136" cy="24" r="5" /><Circle cx="158" cy="31" r="5" /><Circle cx="94" cy="40" r="4" />
      </G>
      {children}
      <Path d="M130 78 q4 6 0 10" stroke="#6D3F16" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <Circle cx="96" cy="88" r="7" fill="#C97B4A" opacity=".75" />
      <Circle cx="164" cy="88" r="7" fill="#C97B4A" opacity=".75" />
    </G>
  );
}

const EyesOpen = (
  <>
    <Ellipse cx="111" cy="72" rx="6.5" ry="7.5" fill="#111827" />
    <Ellipse cx="149" cy="72" rx="6.5" ry="7.5" fill="#111827" />
    <Circle cx="113.5" cy="69" r="2.4" fill="#fff" />
    <Circle cx="151.5" cy="69" r="2.4" fill="#fff" />
  </>
);
const Smile = (
  <>
    <Path d="M108 94 Q130 112 152 94 Q130 104 108 94Z" fill="#fff" />
    <Path d="M108 94 Q130 112 152 94" stroke="#4A2A0E" strokeWidth="4" fill="none" strokeLinecap="round" />
  </>
);

const FACES: Record<HeroExpression, React.ReactNode> = {
  happy: (
    <>
      <Body id="happy" />
      <Path d="M76 118 Q40 100 34 62" stroke={SKIN} strokeWidth="20" fill="none" strokeLinecap="round" />
      <Circle cx="33" cy="56" r="13" fill={SKIN} />
      <Path d="M26 46 v-9 M33 44 v-10 M40 46 v-9" stroke={SKIN} strokeWidth="5" strokeLinecap="round" />
      <Path d="M184 118 Q214 142 208 176" stroke={SKIN} strokeWidth="20" fill="none" strokeLinecap="round" />
      <Circle cx="207" cy="181" r="12" fill={SKIN} />
      <Head id="happy">
        <Path d="M100 62 q10-6 20-1 M140 61 q10-5 20 1" stroke="#16161D" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        {EyesOpen}
        {Smile}
      </Head>
    </>
  ),
  thinking: (
    <>
      <Body id="thinking" />
      <SvgText x="196" y="44" fontSize="34" fontWeight="900" fill="#5B21B6">؟</SvgText>
      <Path d="M80 120 Q96 150 122 128" stroke={SKIN} strokeWidth="19" fill="none" strokeLinecap="round" />
      <Circle cx="126" cy="122" r="11" fill={SKIN} />
      <Path d="M184 118 Q168 150 140 140" stroke={SKIN} strokeWidth="19" fill="none" strokeLinecap="round" />
      <Head id="thinking">
        <Path d="M100 58 q10-7 20-3 M140 56 q10-4 20 3" stroke="#16161D" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        {EyesOpen}
        <Path d="M116 98 q12 6 24 1" stroke="#4A2A0E" strokeWidth="4" fill="none" strokeLinecap="round" />
      </Head>
    </>
  ),
  celebrating: (
    <>
      <Body id="celebrating" />
      <G fill="#F59E0B">
        <Polygon points="22,90 25,98 33,98 27,103 29,111 22,106 15,111 17,103 11,98 19,98" />
        <Polygon points="238,96 241,104 249,104 243,109 245,117 238,112 231,117 233,109 227,104 235,104" />
      </G>
      <Path d="M76 118 Q42 92 40 52" stroke={SKIN} strokeWidth="20" fill="none" strokeLinecap="round" />
      <Circle cx="40" cy="46" r="12" fill={SKIN} />
      <Path d="M184 118 Q218 92 220 52" stroke={SKIN} strokeWidth="20" fill="none" strokeLinecap="round" />
      <Circle cx="220" cy="46" r="12" fill={SKIN} />
      <Head id="celebrating">
        <Path d="M100 60 q10-7 20-2 M140 58 q10-5 20 2" stroke="#16161D" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <Path d="M104 72 q7-7 14 0" stroke="#111827" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <Path d="M142 72 q7-7 14 0" stroke="#111827" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <Path d="M106 92 Q130 116 154 92 Q130 102 106 92Z" fill="#7F1D1D" />
        <Path d="M112 96 Q130 108 148 96 Q130 102 112 96Z" fill="#fff" />
      </Head>
    </>
  ),
  encouraging: (
    <>
      <Body id="encouraging" />
      <Path d="M184 118 Q220 96 224 64" stroke={SKIN} strokeWidth="20" fill="none" strokeLinecap="round" />
      <Circle cx="225" cy="58" r="12" fill={SKIN} />
      <Path d="M225 48 v-13" stroke={SKIN} strokeWidth="7" strokeLinecap="round" />
      <Path d="M76 118 Q46 140 52 172" stroke={SKIN} strokeWidth="20" fill="none" strokeLinecap="round" />
      <Circle cx="53" cy="177" r="11" fill={SKIN} />
      <Head id="encouraging">
        <Path d="M100 62 q10-6 20-1 M140 61 q10-5 20 1" stroke="#16161D" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <Ellipse cx="111" cy="72" rx="6.5" ry="7.5" fill="#111827" />
        <Circle cx="113.5" cy="69" r="2.4" fill="#fff" />
        <Path d="M142 72 q7-6 14 0" stroke="#111827" strokeWidth="4" fill="none" strokeLinecap="round" />
        {Smile}
      </Head>
    </>
  ),
  proud: (
    <>
      <Body id="proud" glowStar />
      <Path d="M76 118 Q52 138 78 162" stroke={SKIN} strokeWidth="20" fill="none" strokeLinecap="round" />
      <Circle cx="82" cy="166" r="11" fill={SKIN} />
      <Path d="M184 118 Q208 138 182 162" stroke={SKIN} strokeWidth="20" fill="none" strokeLinecap="round" />
      <Circle cx="178" cy="166" r="11" fill={SKIN} />
      <Head id="proud" lift={-3}>
        <Path d="M100 60 q10-5 20-1 M140 59 q10-4 20 1" stroke="#16161D" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        {EyesOpen}
        <Path d="M110 95 Q130 108 150 95" stroke="#4A2A0E" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      </Head>
    </>
  ),
};

export function HeroMascotV2({
  expression = 'happy',
  size = 180,
  labelAr,
  bobEnabled = true,
}: {
  expression?: HeroExpression;
  size?: number;
  labelAr?: string;
  bobEnabled?: boolean;
}) {
  const bob = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (alive) setReduceMotion(v);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  useEffect(() => {
    if (reduceMotion || !bobEnabled) {
      bob.setValue(0);
      return;
    }
    // Design v3 gentle bob: 7px over 2.6s.
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: -7, duration: 1300, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1300, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob, reduceMotion, bobEnabled]);
  return (
    <View accessibilityRole="image" accessibilityLabel={labelAr ?? 'البطل'} style={{ alignItems: 'center' }}>
      <Animated.View style={{ transform: [{ translateY: bob }] }}>
        <Svg width={size} height={(size * 300) / 260} viewBox="0 0 260 300">
          {FACES[expression]}
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Design Round 3 name; same component (v3 art supersedes v2 in place). */
export const HeroMascotV3 = HeroMascotV2;
