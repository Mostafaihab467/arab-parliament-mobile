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

export function T({
  children,
  weight = 'regular',
  size = 16,
  color = colors.ink,
  style,
  numberOfLines,
  ellipsizeMode,
  adjustsFontSizeToFit,
  minimumFontScale,
  onTextLayout,
}: {
  children: ReactNode;
  weight?: 'regular' | 'semi' | 'bold';
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  ellipsizeMode?: 'clip' | 'head' | 'middle' | 'tail';
  adjustsFontSizeToFit?: boolean;
  minimumFontScale?: number;
  onTextLayout?: (event: TextLayoutEvent) => void;
}) {
  const { fontsReady, locale } = useSession();
  return (
    <Text
      numberOfLines={numberOfLines}
      ellipsizeMode={ellipsizeMode}
      adjustsFontSizeToFit={adjustsFontSizeToFit}
      minimumFontScale={minimumFontScale}
      onTextLayout={onTextLayout}
      style={[
        {
          fontFamily: face(weight, fontsReady),
          fontSize: size,
          color,
          writingDirection: locale === 'ar' ? 'rtl' : 'ltr',
          flexShrink: 1,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** One line. Measures the full line, then shrinks the type until it fits. */
export function FitLine({
  children,
  size,
  minScale = 0.72,
  weight = 'regular',
  color = colors.ink,
  style,
}: {
  children: string;
  size: number;
  minScale?: number;
  weight?: 'regular' | 'semi' | 'bold';
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  const [box, setBox] = useState(0);
  const [font, setFont] = useState(size);
  const min = Math.max(10, Math.round(size * minScale));
  return (
    <View
      style={{ width: '100%', minWidth: 0, overflow: 'hidden' }}
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.width);
        if (next > 0 && next !== box) setBox(next);
      }}
    >
      {box > 0 ? (
        <T
          weight={weight}
          size={size}
          style={{ position: 'absolute', opacity: 0, width: 8000 }}
          onTextLayout={(event) => {
            const natural = event.nativeEvent.lines.reduce((sum, line) => sum + line.width, 0);
            const next = natural > box + 1 ? Math.max(min, Math.floor((size * box) / natural)) : size;
            setFont((current) => (current === next ? current : next));
          }}
        >
          {children}
        </T>
      ) : null}
      <T weight={weight} size={font} color={color} numberOfLines={1} ellipsizeMode="tail" style={style}>
        {children}
      </T>
    </View>
  );
}

/** Section title row like the HTML prototype (title + optional meta on the opposite side). */
export function SectionHeader({
  title,
  trailing,
  compact,
}: {
  title: string;
  trailing?: ReactNode;
  /** In-card section titles (prototype text-sm). */
  compact?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: compact ? 8 : 10, flexWrap: 'wrap' }}>
      <T weight="bold" size={compact ? 14 : 17} color={colors.ink} style={{ flex: 1, minWidth: 120 }}>{title}</T>
      {trailing}
    </View>
  );
}

/** Prototype app chrome: profile photo, titles, committee/state badge (HTML mockup header). */
