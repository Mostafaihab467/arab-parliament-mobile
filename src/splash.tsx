import { useEffect, useRef } from 'react';
import { Animated, Dimensions, Easing, Image, StatusBar, StyleSheet, View } from 'react-native';
import { useSession } from './session';
import { colors, face } from './theme';

const HOLD_MS = 3000;

export function SplashOverlay({ onDone }: { onDone: () => void }) {
  const { ready, fontsReady } = useSession();
  const enter = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const opened = useRef(Date.now());
  const finished = useRef(false);
  const { width, height } = Dimensions.get('screen');
  const logoSize = Math.round(Math.min(width * 0.52, height * 0.36, 280));

  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [enter, pulse]);

  useEffect(() => {
    if (!ready || finished.current) return;
    const wait = Math.max(0, HOLD_MS - (Date.now() - opened.current));
    const timer = setTimeout(() => {
      if (finished.current) return;
      finished.current = true;
      onDone();
    }, wait);
    return () => clearTimeout(timer);
  }, [onDone, ready]);

  const rise = enter.interpolate({ inputRange: [0, 1], outputRange: [22, 0] });
  const logoIn = enter.interpolate({ inputRange: [0, 1], outputRange: [0.76, 1] });
  const breathe = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] });
  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.14] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0.12] });

  return (
    <View style={[styles.root, { width, height }]}>
      <StatusBar translucent backgroundColor={colors.greenDeep} barStyle="light-content" />
      <Animated.View
        style={[
          styles.ring,
          {
            width: logoSize + 36,
            height: logoSize + 36,
            borderRadius: (logoSize + 36) / 2,
            opacity: ringOpacity,
            transform: [{ scale: ringScale }],
          },
        ]}
      />
      <Animated.View style={{ opacity: enter, transform: [{ scale: logoIn }] }}>
        <Animated.View style={{ transform: [{ scale: breathe }] }}>
          <Image source={require('../assets/parliament-seal.png')} style={{ width: logoSize, height: logoSize }} resizeMode="contain" />
        </Animated.View>
      </Animated.View>
      <Animated.Text style={[styles.name, { fontFamily: face('bold', fontsReady), opacity: enter, transform: [{ translateY: rise }] }]}>
        البرلمان العربي
      </Animated.Text>
      <Animated.View style={[styles.rule, { opacity: enter, transform: [{ scaleX: enter }] }]} />
      <Animated.Text style={[styles.sub, { fontFamily: face('semi', fontsReady), opacity: enter, transform: [{ translateY: rise }] }]}>
        بوابة الأعضاء
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.greenDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: colors.gold,
  },
  name: {
    marginTop: 26,
    color: colors.ivory,
    fontSize: 34,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  rule: {
    width: 76,
    height: 2,
    marginTop: 12,
    backgroundColor: colors.gold,
  },
  sub: {
    marginTop: 10,
    color: colors.gold,
    fontSize: 16,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});
