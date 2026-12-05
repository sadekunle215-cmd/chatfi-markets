import React, { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';

// A soft pulsing wrapper: put plain <Bone/> blocks inside it while data loads.
export function Pulse({ children }: { children: React.ReactNode }) {
  const a = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 750, useNativeDriver: true }),
      Animated.timing(a, { toValue: 0.45, duration: 750, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return <Animated.View style={{ opacity: a }}>{children}</Animated.View>;
}

export function Bone({ w, h, r = 8, style }: { w?: number | string; h: number; r?: number; style?: any }) {
  return <View style={[{ width: w ?? '100%', height: h, borderRadius: r, backgroundColor: '#1c1c1c' }, style]} />;
}
