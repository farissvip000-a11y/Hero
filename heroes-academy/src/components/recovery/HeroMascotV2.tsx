// Hero v2 (Design Round 2, Role 11 SVG — trial until Fariss re-rates;
// design score stays 5). Four expressions: happy / thinking /
// celebrating / encouraging. Gentle bob motion, disabled under
// reduced-motion. Extracted from design-round2/mockups/hero-expressions.html.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';

export type HeroExpression = 'happy' | 'thinking' | 'celebrating' | 'encouraging';

const FACES: Record<HeroExpression, React.ReactNode> = {
  happy: (<>
        <Path d="M66 116 Q18 178 34 268 Q84 244 110 268 L114 142 Z" fill="#C62828"/><Path d="M194 116 Q242 178 226 268 Q176 244 150 268 L146 142 Z" fill="#B71C1C"/>
        <Rect x="86" y="188" width="32" height="62" rx="14" fill="#0E7C86"/><Rect x="142" y="188" width="32" height="62" rx="14" fill="#0E7C86"/>
        <Path d="M78 252 q24-8 48 0 l4 14 q-28 8-56 0Z" fill="#E53935"/><Path d="M134 252 q24-8 48 0 l4 14 q-28 8-56 0Z" fill="#E53935"/>
        <Path d="M72 108 Q130 88 188 108 L182 196 Q130 212 78 196 Z" fill="#12A5B4"/><Rect x="78" y="176" width="104" height="17" rx="8" fill="#FFC107"/>
        <Polygon points="130,140 138,158 157,158 142,170 147,188 130,177 113,188 118,170 103,158 122,158" fill="#FFD93D" stroke="#F59E0B" strokeWidth="2.5"/>
        <Path d="M76 118 Q40 100 34 62" stroke="#8D5524" strokeWidth="20" fill="none" strokeLinecap="round"/><Circle cx="33" cy="56" r="13" fill="#8D5524"/>
        <Path d="M184 118 Q214 142 208 176" stroke="#8D5524" strokeWidth="20" fill="none" strokeLinecap="round"/><Circle cx="207" cy="181" r="12" fill="#8D5524"/>
        <Circle cx="130" cy="66" r="47" fill="#8D5524"/>
        <G fill="#16161D"><Circle cx="94" cy="34" r="13"/><Circle cx="112" cy="24" r="14"/><Circle cx="132" cy="21" r="14"/><Circle cx="152" cy="25" r="13"/><Circle cx="166" cy="36" r="12"/><Circle cx="86" cy="48" r="11"/><Circle cx="174" cy="50" r="11"/></G>
        <Path d="M100 62 q10-6 20-1 M140 61 q10-5 20 1" stroke="#16161D" strokeWidth="4.5" fill="none" strokeLinecap="round"/>
        <Ellipse cx="111" cy="72" rx="6.5" ry="7.5" fill="#111827"/><Ellipse cx="149" cy="72" rx="6.5" ry="7.5" fill="#111827"/>
        <Circle cx="113.5" cy="69" r="2.4" fill="#fff"/><Circle cx="151.5" cy="69" r="2.4" fill="#fff"/>
        <Path d="M108 94 Q130 112 152 94 Q130 104 108 94Z" fill="#fff"/><Path d="M108 94 Q130 112 152 94" stroke="#4A2A0E" strokeWidth="4" fill="none" strokeLinecap="round"/>
        <Circle cx="96" cy="88" r="7" fill="#C97B4A" opacity=".75"/><Circle cx="164" cy="88" r="7" fill="#C97B4A" opacity=".75"/>
      </>),
  thinking: (<>
        <Path d="M66 116 Q18 178 34 268 Q84 244 110 268 L114 142 Z" fill="#C62828"/><Path d="M194 116 Q242 178 226 268 Q176 244 150 268 L146 142 Z" fill="#B71C1C"/>
        <Rect x="86" y="188" width="32" height="62" rx="14" fill="#0E7C86"/><Rect x="142" y="188" width="32" height="62" rx="14" fill="#0E7C86"/>
        <Path d="M78 252 q24-8 48 0 l4 14 q-28 8-56 0Z" fill="#E53935"/><Path d="M134 252 q24-8 48 0 l4 14 q-28 8-56 0Z" fill="#E53935"/>
        <Path d="M72 108 Q130 88 188 108 L182 196 Q130 212 78 196 Z" fill="#12A5B4"/><Rect x="78" y="176" width="104" height="17" rx="8" fill="#FFC107"/>
        <Polygon points="130,140 138,158 157,158 142,170 147,188 130,177 113,188 118,170 103,158 122,158" fill="#FFD93D" stroke="#F59E0B" strokeWidth="2.5"/>
        <Path d="M80 120 Q96 150 122 128" stroke="#8D5524" strokeWidth="19" fill="none" strokeLinecap="round"/>
        <Circle cx="126" cy="122" r="11" fill="#8D5524"/>
        <Path d="M184 118 Q168 150 140 140" stroke="#8D5524" strokeWidth="19" fill="none" strokeLinecap="round"/>
        <Circle cx="130" cy="66" r="47" fill="#8D5524"/>
        <G fill="#16161D"><Circle cx="94" cy="34" r="13"/><Circle cx="112" cy="24" r="14"/><Circle cx="132" cy="21" r="14"/><Circle cx="152" cy="25" r="13"/><Circle cx="166" cy="36" r="12"/><Circle cx="86" cy="48" r="11"/><Circle cx="174" cy="50" r="11"/></G>
        <Path d="M100 58 q10-7 20-3 M140 56 q10-4 20 3" stroke="#16161D" strokeWidth="4.5" fill="none" strokeLinecap="round"/>
        <Ellipse cx="113" cy="68" rx="6" ry="7" fill="#111827"/><Ellipse cx="151" cy="68" rx="6" ry="7" fill="#111827"/>
        <Circle cx="115.5" cy="65" r="2.2" fill="#fff"/><Circle cx="153.5" cy="65" r="2.2" fill="#fff"/>
        <Path d="M116 98 q12 6 24 1" stroke="#4A2A0E" strokeWidth="4" fill="none" strokeLinecap="round"/>
        <Circle cx="96" cy="88" r="7" fill="#C97B4A" opacity=".75"/><Circle cx="164" cy="88" r="7" fill="#C97B4A" opacity=".75"/>
        <text x="196" y="44" font-size="34" font-weight="900" fill="#5B21B6" font-family="inherit">؟</text>
      </>),
  celebrating: (<>
        <Path d="M66 116 Q18 178 34 268 Q84 244 110 268 L114 142 Z" fill="#C62828"/><Path d="M194 116 Q242 178 226 268 Q176 244 150 268 L146 142 Z" fill="#B71C1C"/>
        <Rect x="86" y="188" width="32" height="56" rx="14" fill="#0E7C86" transform="rotate(8 102 216)"/><Rect x="142" y="188" width="32" height="56" rx="14" fill="#0E7C86" transform="rotate(-8 158 216)"/>
        <Path d="M74 248 q24-8 48 0 l4 14 q-28 8-56 0Z" fill="#E53935" transform="rotate(8 102 255)"/><Path d="M138 248 q24-8 48 0 l4 14 q-28 8-56 0Z" fill="#E53935" transform="rotate(-8 162 255)"/>
        <Path d="M72 108 Q130 88 188 108 L182 196 Q130 212 78 196 Z" fill="#12A5B4"/><Rect x="78" y="176" width="104" height="17" rx="8" fill="#FFC107"/>
        <Polygon points="130,140 138,158 157,158 142,170 147,188 130,177 113,188 118,170 103,158 122,158" fill="#FFD93D" stroke="#F59E0B" strokeWidth="2.5"/>
        <Path d="M76 118 Q42 92 40 52" stroke="#8D5524" strokeWidth="20" fill="none" strokeLinecap="round"/><Circle cx="40" cy="46" r="12" fill="#8D5524"/>
        <Path d="M184 118 Q218 92 220 52" stroke="#8D5524" strokeWidth="20" fill="none" strokeLinecap="round"/><Circle cx="220" cy="46" r="12" fill="#8D5524"/>
        <Circle cx="130" cy="66" r="47" fill="#8D5524"/>
        <G fill="#16161D"><Circle cx="94" cy="34" r="13"/><Circle cx="112" cy="24" r="14"/><Circle cx="132" cy="21" r="14"/><Circle cx="152" cy="25" r="13"/><Circle cx="166" cy="36" r="12"/><Circle cx="86" cy="48" r="11"/><Circle cx="174" cy="50" r="11"/></G>
        <Path d="M100 60 q10-7 20-2 M140 58 q10-5 20 2" stroke="#16161D" strokeWidth="4.5" fill="none" strokeLinecap="round"/>
        <Ellipse cx="111" cy="72" rx="6.5" ry="7.5" fill="#111827"/><Ellipse cx="149" cy="72" rx="6.5" ry="7.5" fill="#111827"/>
        <Path d="M106 92 Q130 116 154 92 Q130 102 106 92Z" fill="#7F1D1D"/><Path d="M112 96 Q130 108 148 96 Q130 102 112 96Z" fill="#fff"/>
        <Circle cx="96" cy="88" r="7" fill="#C97B4A" opacity=".75"/><Circle cx="164" cy="88" r="7" fill="#C97B4A" opacity=".75"/>
        <G fill="#F59E0B"><Polygon points="22,90 25,98 33,98 27,103 29,111 22,106 15,111 17,103 11,98 19,98"/><Polygon points="238,96 241,104 249,104 243,109 245,117 238,112 231,117 233,109 227,104 235,104"/></G>
      </>),
  encouraging: (<>
        <Path d="M66 116 Q18 178 34 268 Q84 244 110 268 L114 142 Z" fill="#C62828"/><Path d="M194 116 Q242 178 226 268 Q176 244 150 268 L146 142 Z" fill="#B71C1C"/>
        <Rect x="86" y="188" width="32" height="62" rx="14" fill="#0E7C86"/><Rect x="142" y="188" width="32" height="62" rx="14" fill="#0E7C86"/>
        <Path d="M78 252 q24-8 48 0 l4 14 q-28 8-56 0Z" fill="#E53935"/><Path d="M134 252 q24-8 48 0 l4 14 q-28 8-56 0Z" fill="#E53935"/>
        <Path d="M72 108 Q130 88 188 108 L182 196 Q130 212 78 196 Z" fill="#12A5B4"/><Rect x="78" y="176" width="104" height="17" rx="8" fill="#FFC107"/>
        <Polygon points="130,140 138,158 157,158 142,170 147,188 130,177 113,188 118,170 103,158 122,158" fill="#FFD93D" stroke="#F59E0B" strokeWidth="2.5"/>
        <Path d="M184 118 Q220 96 224 64" stroke="#8D5524" strokeWidth="20" fill="none" strokeLinecap="round"/>
        <Circle cx="225" cy="58" r="12" fill="#8D5524"/><Path d="M225 48 v-13" stroke="#8D5524" strokeWidth="7" strokeLinecap="round"/>
        <Path d="M76 118 Q46 140 52 172" stroke="#8D5524" strokeWidth="20" fill="none" strokeLinecap="round"/><Circle cx="53" cy="177" r="11" fill="#8D5524"/>
        <Circle cx="130" cy="66" r="47" fill="#8D5524"/>
        <G fill="#16161D"><Circle cx="94" cy="34" r="13"/><Circle cx="112" cy="24" r="14"/><Circle cx="132" cy="21" r="14"/><Circle cx="152" cy="25" r="13"/><Circle cx="166" cy="36" r="12"/><Circle cx="86" cy="48" r="11"/><Circle cx="174" cy="50" r="11"/></G>
        <Path d="M100 62 q10-6 20-1 M140 61 q10-5 20 1" stroke="#16161D" strokeWidth="4.5" fill="none" strokeLinecap="round"/>
        <Ellipse cx="111" cy="72" rx="6.5" ry="7.5" fill="#111827"/><Circle cx="113.5" cy="69" r="2.4" fill="#fff"/>
        <Path d="M142 72 q7-6 14 0" stroke="#111827" strokeWidth="4" fill="none" strokeLinecap="round"/>
        <Path d="M108 94 Q130 112 152 94 Q130 104 108 94Z" fill="#fff"/><Path d="M108 94 Q130 112 152 94" stroke="#4A2A0E" strokeWidth="4" fill="none" strokeLinecap="round"/>
        <Circle cx="96" cy="88" r="7" fill="#C97B4A" opacity=".75"/><Circle cx="164" cy="88" r="7" fill="#C97B4A" opacity=".75"/>
      </>),
};

export function HeroMascotV2({
  expression = 'happy',
  size = 180,
  labelAr,
}: {
  expression?: HeroExpression;
  size?: number;
  labelAr?: string;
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
    if (reduceMotion) {
      bob.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: -6, duration: 900, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob, reduceMotion]);
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={labelAr ?? 'البطل'}
      style={{ alignItems: 'center' }}
    >
      <Animated.View style={{ transform: [{ translateY: bob }] }}>
        <Svg width={size} height={(size * 300) / 260} viewBox="0 0 260 300">
          {FACES[expression]}
        </Svg>
      </Animated.View>
    </View>
  );
}
