import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextLayoutEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { countdownDigits } from '../format';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { apiBaseUrl } from '../api';
import { flagSource } from '../flags';
import { useI18n, useSession } from '../session';
import { protoIcons, type ProtoIconKey } from '../protoIcons';
import { mainTabBarInset } from '../tabMetrics';
import { cardRadius, colorScheme, colors, face } from '../theme';
import type { RootStackParamList } from '../types';
import { styles } from './chromeStyles';
import { T } from './text';

export function InsetPanel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.inset, style]}>{children}</View>;
}

export function ActionRow({ children, tight }: { children: ReactNode; tight?: boolean }) {
  return <View style={[styles.actionRow, tight && styles.actionRowTight]}>{children}</View>;
}

export function ActionCell({ children }: { children: ReactNode }) {
  return <View style={styles.actionCell}>{children}</View>;
}

/** Red “live now” pill like the HTML prototype. */
export function LivePulseBadge({ label }: { label: string }) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 0.25, duration: 600, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={styles.liveBadge}>
      <Animated.View style={[styles.liveDot, { opacity: pulse }]} />
      <T size={12} weight="bold" color={colors.ok}>{label}</T>
    </View>
  );
}

/** Full-width gold-on-navy CTA (prototype “enter live floor”). */
export function EnterLiveCta({ label, onPress, disabled, embedded }: { label: string; onPress: () => void; disabled?: boolean; embedded?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.enterLive,
        embedded && styles.enterLiveEmbedded,
        { opacity: disabled ? 0.5 : pressed ? 0.92 : 1 },
      ]}
    >
      <Ionicons name="headset-outline" size={embedded ? 20 : 18} color={colors.ivory} />
      <T weight="bold" size={embedded ? 16 : 15} color={colors.ivory} numberOfLines={2} style={{ textAlign: 'center', lineHeight: 24 }}>{label}</T>
    </Pressable>
  );
}

export function ProtoIcon({ name, size = 28 }: { name: ProtoIconKey; size?: number }) {
  return (
    <Image source={protoIcons[name]} style={{ width: size, height: size }} resizeMode="contain" />
  );
}

/** Tab bar / inline bitmap icon (prototype emoji assets). */
export function TabBitmapIcon({ name, size = 24 }: { name: ProtoIconKey; size?: number }) {
  return <Image source={protoIcons[name]} style={{ width: size, height: size }} resizeMode="contain" />;
}

/** Ballot tab — gold ring pulse while a vote is open (prototype). */
export function VoteTabIcon({ size = 26, glow }: { size?: number; glow?: boolean }) {
  const pulse = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!glow) {
      pulse.setValue(0);
      scale.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: false }),
          Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: false }),
        ]),
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.14, duration: 700, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1, duration: 700, useNativeDriver: true }),
        ]),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [glow, pulse, scale]);
  const borderColor = glow
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: ['#F5D77A', '#FFD54F'] })
    : colors.line;
  const shadowOpacity = glow ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) : 0;
  const outerOpacity = glow ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.2, 0.55] }) : 0;
  return (
    <Animated.View style={{ transform: [{ scale: glow ? scale : 1 }], alignItems: 'center', justifyContent: 'center' }}>
      {glow ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: size + 22,
            height: size + 22,
            borderRadius: (size + 22) / 2,
            backgroundColor: colors.gold,
            opacity: outerOpacity,
          }}
        />
      ) : null}
      <Animated.View
        style={{
          padding: 5,
          borderRadius: 16,
          borderWidth: glow ? 2.5 : 0,
          borderColor,
          shadowColor: colors.gold,
          shadowOpacity,
          shadowRadius: glow ? 16 : 0,
          shadowOffset: { width: 0, height: 0 },
          elevation: glow ? 12 : 0,
        }}
      >
        <TabBitmapIcon name="navBallot" size={size} />
      </Animated.View>
    </Animated.View>
  );
}

/** Two-column floor action tile (mic / point of order) — prototype emoji PNGs. */
export function IconTile({
  label,
  icon,
  onPress,
  disabled,
  kind = 'primary',
}: {
  label: string;
  icon: ProtoIconKey;
  onPress: () => void;
  disabled?: boolean;
  kind?: 'primary' | 'gold';
}) {
  const background = kind === 'gold' ? colors.gold : colors.green;
  const color = kind === 'gold' ? colors.greenDeep : colors.ivory;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.iconTile,
        { backgroundColor: background, opacity: disabled ? 0.45 : pressed ? 0.88 : 1 },
      ]}
    >
      <ProtoIcon name={icon} size={36} />
      <T weight="bold" size={12} color={color} style={{ textAlign: 'center', marginTop: 6 }}>{label}</T>
    </Pressable>
  );
}

/** 10.1-inch tablets report a short side of about 800dp. Phones stay under 500. */
