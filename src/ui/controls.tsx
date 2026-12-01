import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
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
import { PlaceholderScreen } from './placeholder';
import type { RootStackParamList } from '../types';
import { styles } from './chromeStyles';
import { T } from './text';

export function useContentFrame() {
  const window = useWindowDimensions();
  const tablet = Math.min(window.width, window.height) >= 600;
  return {
    tablet,
    width: window.width,
    height: window.height,
    frame: tablet ? { width: '100%' as const, maxWidth: 960, alignSelf: 'center' as const } : undefined,
  };
}

export function Screen({
  children,
  scroll = true,
}: {
  children: ReactNode;
  scroll?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { frame, tablet } = useContentFrame();
  const { user } = useSession();
  const tabInset = user ? mainTabBarInset(tablet, insets.bottom) : 0;
  const bottom = Math.max(24, insets.bottom + 16) + tabInset;
  if (!scroll) return <View style={[styles.screen, frame, { paddingBottom: insets.bottom }]}>{children}</View>;
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, frame, { paddingBottom: bottom, paddingLeft: Math.max(16, insets.left + 16), paddingRight: Math.max(16, insets.right + 16) }]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Card({
  children,
  style,
  gold,
  live,
  voteOpen,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  gold?: boolean;
  /** Strong accent border for an active sitting (prototype live session card). */
  live?: boolean;
  /** Open vote card (prototype border-amber-500). */
  voteOpen?: boolean;
}) {
  return (
    <View style={[styles.card, gold && styles.goldBar, live && styles.cardLive, voteOpen && styles.cardVoteOpen, style]}>{children}</View>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  icon,
  fill,
  noMargin,
  roomy,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'gold' | 'danger' | 'ghost';
  disabled?: boolean;
  icon?: ReactNode;
  /** Stretch in a grid cell. */
  fill?: boolean;
  noMargin?: boolean;
  /** Taller button with larger label, for paired actions. */
  roomy?: boolean;
}) {
  const dark = colorScheme === 'dark';
  const background = kind === 'gold' ? colors.gold : kind === 'danger' ? colors.danger : kind === 'ghost' ? 'transparent' : colors.green;
  const color = kind === 'ghost' ? (dark ? colors.ink : colors.green) : kind === 'gold' ? colors.greenDeep : colors.ivory;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        fill && styles.buttonFill,
        roomy && styles.buttonRoomy,
        noMargin && { marginTop: 0 },
        {
          backgroundColor: background,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          borderWidth: kind === 'ghost' ? 1 : 0,
          borderColor: kind === 'ghost' && dark ? colors.line : colors.green,
          flexDirection: 'row',
          gap: 8,
        },
      ]}
    >
      {icon}
      <T weight="semi" color={color} size={roomy ? 16 : 14} numberOfLines={roomy ? 2 : undefined} style={{ flex: 1, textAlign: 'center', lineHeight: roomy ? 24 : 22 }}>{label}</T>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  secure,
  autoCapitalize = 'none',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  secure?: boolean;
  autoCapitalize?: 'none' | 'sentences';
}) {
  const { locale } = useSession();
  return (
    <View style={styles.field}>
      <T size={13} color={colors.muted} weight="semi">{label}</T>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secure}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        style={[styles.input, { textAlign: locale === 'ar' ? 'right' : 'left' }]}
      />
    </View>
  );
}

export function Badge({ label, tone = 'gold' }: { label: string; tone?: 'gold' | 'green' | 'muted' | 'danger' }) {
  const background = tone === 'green' ? colors.present : tone === 'danger' ? colors.liveSoft : tone === 'muted' ? colors.absent : colors.goldSoft;
  const color = tone === 'green' ? colors.ok : tone === 'danger' ? colors.danger : tone === 'muted' ? colors.muted : (colorScheme === 'dark' ? colors.gold : colors.greenDeep);
  return (
    <View style={[styles.badge, { backgroundColor: background }]}>
      <T size={12} weight="semi" color={color} style={{ textAlign: 'center' }} numberOfLines={1} ellipsizeMode="clip">
        {label}
      </T>
    </View>
  );
}

export function Loading({ error, onRetry }: { error?: string | null; onRetry?: () => void }) {
  const { t } = useI18n();
  if (!error) return <PlaceholderScreen />;
  return (
    <View style={styles.center}>
      <T color={colors.danger} style={styles.errorText}>{error}</T>
      {onRetry ? <Button label={t('retry')} onPress={onRetry} kind="ghost" /> : null}
    </View>
  );
}

export function voteStateLabel(state: string, label: (key: 'stateDraft' | 'stateOpen' | 'stateClosed') => string) {
  if (state === 'draft') return label('stateDraft');
  if (state === 'open') return label('stateOpen');
  if (state === 'closed') return label('stateClosed');
  return state;
}

export function outcomeLabel(outcome: string | null | undefined, label: (key: 'outcomeAdopted' | 'outcomeRejected') => string) {
  if (!outcome) return '';
  if (outcome === 'rejected') return label('outcomeRejected');
  if (outcome === 'carried' || outcome === 'adopted' || outcome === 'passed') return label('outcomeAdopted');
  return outcome;
}

export function NoticeCard({ title, body, closeLabel, onClose }: { title: string; body: string; closeLabel: string; onClose: () => void }) {
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={styles.modalBack}>
        <Pressable onPress={(event) => event.stopPropagation()} style={styles.modalCard}>
          <T weight="bold" size={20}>{title}</T>
          <T style={{ marginTop: 10, lineHeight: 26 }}>{body}</T>
          <Button label={closeLabel} onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function LiveMark({ label }: { label: string }) {
  const glow = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0.3, duration: 700, useNativeDriver: true }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [glow]);
  return (
    <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, opacity: glow }}>
      <Ionicons name="radio" size={16} color={colors.gold} />
      <T size={12} weight="semi" color={colors.gold}>{label}</T>
    </Animated.View>
  );
}
