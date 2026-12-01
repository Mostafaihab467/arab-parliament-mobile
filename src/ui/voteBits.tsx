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

export function VoteStackButton({
  label,
  onPress,
  disabled,
  tone,
  symbol,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone: 'yes' | 'no' | 'abstain';
  symbol: string;
}) {
  const background = tone === 'yes' ? '#1B7A4A' : tone === 'no' ? '#C62828' : '#475569';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.voteStackBtn,
        { backgroundColor: background, opacity: disabled ? 0.45 : pressed ? 0.92 : 1 },
      ]}
    >
      <T weight="bold" size={14} color={colors.ivory}>{label}</T>
      <T weight="bold" size={18} color={colors.ivory}>{symbol}</T>
    </Pressable>
  );
}

/** Remaining time for an open vote, from closesAt or openedAt plus the duration. */
export function VoteTimeLeft({
  closesAt,
  openedAt,
  durationSeconds,
  label,
}: {
  closesAt?: string | null;
  openedAt?: string | null;
  durationSeconds?: number | null;
  label: (time: string) => string;
}) {
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    const tick = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const endMs = closesAt
    ? new Date(closesAt).getTime()
    : openedAt && durationSeconds
      ? new Date(openedAt).getTime() + durationSeconds * 1000
      : NaN;
  const time = Number.isFinite(endMs) ? countdownDigits(new Date(endMs).toISOString(), clock) : null;
  if (!time) return null;
  return <T weight="bold" size={16} color={colors.live}>{label(time)}</T>;
}

/** Circular vote widget: countdown in the center, yes/no on the ring (admin-style). */
export function VoteTallyRing({
  yes,
  no,
  closesAt,
  openedAt,
  durationSeconds,
  size = 112,
}: {
  yes: number;
  no: number;
  closesAt?: string | null;
  openedAt?: string | null;
  durationSeconds?: number | null;
  size?: number;
}) {
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    const tick = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const endMs = (() => {
    if (closesAt) return new Date(closesAt).getTime();
    if (openedAt && durationSeconds) {
      return new Date(openedAt).getTime() + durationSeconds * 1000;
    }
    return null;
  })();
  const countdown = endMs ? countdownDigits(new Date(endMs).toISOString(), clock) : null;
  const total = yes + no;
  const stroke = 9;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const yesLen = total > 0 ? (yes / total) * circumference : 0;
  const noLen = total > 0 ? (no / total) * circumference : 0;
  const trackColor = colors.line;
  const centerLabel = countdown ?? (total > 0 ? String(total) : '—');
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={trackColor} strokeWidth={stroke} fill="none" />
        {yesLen > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke="#1B7A4A"
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${yesLen} ${circumference - yesLen}`}
            strokeLinecap="round"
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        ) : null}
        {noLen > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke="#C62828"
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${noLen} ${circumference - noLen}`}
            strokeLinecap="round"
            rotation={-90 + (yesLen / circumference) * 360}
            origin={`${size / 2}, ${size / 2}`}
          />
        ) : null}
      </Svg>
      <View
        style={{
          width: size * 0.62,
          height: size * 0.62,
          borderRadius: size,
          backgroundColor: colors.card,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T size={10} color={colors.muted} weight="semi">{countdown ? 'متبقي' : 'أصوات'}</T>
        <T size={20} weight="bold" color={colors.live} style={{ fontVariant: ['tabular-nums'] }}>{centerLabel}</T>
        {total > 0 ? (
          <T size={10} color={colors.muted}>{yes} · {no}</T>
        ) : null}
      </View>
    </View>
  );
}

export function TallyBar({ label, count, total, color }: { label: string; count: number; total: number; color: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((count / total) * 100)) : 0;
  return (
    <View style={{ marginTop: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
        <T size={12}>{label}</T>
        <T size={12} weight="bold" style={{ color }}>{count}</T>
      </View>
      <View style={styles.tallyTrack}>
        <View style={[styles.tallyFill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** Inner panel (prototype’s rounded slate inset). */
