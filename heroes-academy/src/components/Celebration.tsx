import { useEffect, useRef } from 'react';
import { Animated, Text, View, StyleSheet } from 'react-native';
export default function Celebration({ show }: { show: boolean }) {
  const scale = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (show) { Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }).start(); }
    else scale.setValue(0);
  }, [show, scale]);
  if (!show) return null;
  return (<View style={s.wrap}><Animated.Text style={{ fontSize: 44, transform: [{ scale }] }}>⭐🎉⭐</Animated.Text></View>);
}
const s = StyleSheet.create({ wrap: { alignItems: 'center', paddingVertical: 6 } });
