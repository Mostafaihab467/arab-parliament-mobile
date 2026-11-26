import { useEffect, useRef, type ReactNode } from 'react';
import { Animated } from 'react-native';

export function Rise({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const shift = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 460, delay, useNativeDriver: true }),
      Animated.timing(shift, { toValue: 0, duration: 460, delay, useNativeDriver: true }),
    ]).start();
  }, [delay, opacity, shift]);

  return <Animated.View style={{ opacity, transform: [{ translateY: shift }] }}>{children}</Animated.View>;
}
