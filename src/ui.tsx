import { useLayoutEffect, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useI18n, useSession } from './session';
import { colors, face } from './theme';
import type { RootStackParamList } from './types';

export function useAppNav() {
  return useNavigation<NativeStackNavigationProp<RootStackParamList>>();
}

export function useHeader(title: string) {
  const navigation = useNavigation();
  const { fontsReady } = useSession();
  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <Text style={{ color: colors.ivory, fontSize: 18, fontFamily: face('bold', fontsReady) }}>{title}</Text>
      ),
    });
  }, [fontsReady, navigation, title]);
}

export function T({
  children,
  weight = 'regular',
  size = 16,
  color = colors.ink,
  style,
}: {
  children: ReactNode;
  weight?: 'regular' | 'semi' | 'bold';
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  const { fontsReady, locale } = useSession();
  return (
    <Text style={[{ fontFamily: face(weight, fontsReady), fontSize: size, color, writingDirection: locale === 'ar' ? 'rtl' : 'ltr' }, style]}>
      {children}
    </Text>
  );
}

export function Screen({
  children,
  scroll = true,
}: {
  children: ReactNode;
  scroll?: boolean;
}) {
  if (!scroll) return <View style={styles.screen}>{children}</View>;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, gold }: { children: ReactNode; style?: StyleProp<ViewStyle>; gold?: boolean }) {
  return <View style={[styles.card, gold && styles.goldBar, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'gold' | 'danger' | 'ghost';
  disabled?: boolean;
}) {
  const background = kind === 'gold' ? colors.gold : kind === 'danger' ? colors.danger : kind === 'ghost' ? 'transparent' : colors.green;
  const color = kind === 'ghost' ? colors.green : kind === 'gold' ? colors.greenDeep : colors.ivory;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.button, { backgroundColor: background, opacity: disabled ? 0.5 : pressed ? 0.85 : 1, borderWidth: kind === 'ghost' ? 1 : 0, borderColor: colors.green }]}
    >
      <T weight="semi" color={color}>{label}</T>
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
  const background = tone === 'green' ? colors.present : tone === 'danger' ? '#F6E4E4' : tone === 'muted' ? colors.absent : colors.goldSoft;
  const color = tone === 'green' ? colors.ok : tone === 'danger' ? colors.danger : tone === 'muted' ? colors.muted : colors.greenDeep;
  return (
    <View style={[styles.badge, { backgroundColor: background }]}>
      <T size={12} weight="semi" color={color}>{label}</T>
    </View>
  );
}

export function Loading({ error, onRetry }: { error?: string | null; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      {error ? <T color={colors.danger} style={styles.errorText}>{error}</T> : <ActivityIndicator color={colors.green} />}
      {error && onRetry ? <Button label={t('retry')} onPress={onRetry} kind="ghost" /> : null}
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    marginBottom: 12,
    overflow: 'hidden',
  },
  goldBar: { borderTopWidth: 3, borderTopColor: colors.gold },
  button: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 8 },
  field: { marginBottom: 12 },
  input: {
    marginTop: 6,
    backgroundColor: colors.ivory,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.ink,
  },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.ivory, gap: 12 },
  errorText: { textAlign: 'center' },
});
