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
import { ProtoIcon } from './tiles';
import { T } from './text';

export function CompactButton({
  label,
  onPress,
  kind = 'primary',
  disabled,
  fill,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost';
  disabled?: boolean;
  fill?: boolean;
}) {
  const background = kind === 'ghost' ? colors.card : colors.green;
  const color = kind === 'ghost' ? colors.ink : colors.ivory;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.compactButton,
        fill && styles.buttonFill,
        {
          backgroundColor: background,
          borderWidth: kind === 'ghost' ? 1 : 0,
          borderColor: '#CBD5E1',
          opacity: disabled ? 0.5 : pressed ? 0.9 : 1,
        },
      ]}
    >
      <T weight="bold" size={12} color={color} style={{ textAlign: 'center' }}>{label}</T>
    </Pressable>
  );
}

/** Flat document sketch used on document tiles. */
export function PaperGlyph() {
  return (
    <View style={styles.paperGlyph}>
      <View style={styles.paperBar} />
      <View style={styles.paperLine} />
      <View style={[styles.paperLine, { width: '68%' }]} />
      <View style={styles.paperMark} />
    </View>
  );
}

/** Amber document pill (prototype PDF chip). */
export function DocChip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.docChip}>
      <ProtoIcon name="docPage" size={16} />
      <T weight="bold" size={11} color="#92400E" style={{ flex: 1 }}>{label}</T>
    </Pressable>
  );
}

/** Full-width stacked vote option (prototype TAB 3). */
