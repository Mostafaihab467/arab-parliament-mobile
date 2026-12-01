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
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { countdownDigits } from './format';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { apiBaseUrl } from './api';
import { flagSource } from './flags';
import { useI18n, useSession } from './session';
import { protoIcons, type ProtoIconKey } from './protoIcons';
import { mainTabBarInset } from './tabMetrics';
import { cardRadius, colors, face } from './theme';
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

export function personPhoto(photo?: string | null) {
  if (!photo) return null;
  return photo.startsWith('http') ? photo : `${apiBaseUrl.replace(/\/v1$/, '')}${photo}`;
}

export type FaceZoomProfile = {
  appTitle?: string;
  roleLine?: string;
  badge?: string;
  memberNumber?: string | null;
  iso2?: string | null;
  biography?: string | null;
  rolesLine?: string | null;
};

export function Face({
  name,
  photo,
  size = 40,
  zoomable = true,
  ring,
  zoomProfile,
}: {
  name: string;
  photo?: string | null;
  size?: number;
  zoomable?: boolean;
  /** Gold ring like prototype current-speaker avatar. */
  ring?: boolean;
  /** Full detail block when the photo is opened (e.g. header menu). */
  zoomProfile?: FaceZoomProfile;
}) {
  const i18n = useI18n();
  const [zoomed, setZoomed] = useState(false);
  const wrap = (node: ReactNode) => (
    ring ? (
      <View
        style={{
          width: size + 6,
          height: size + 6,
          borderRadius: (size + 6) / 2,
          borderWidth: 2,
          borderColor: colors.gold,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {node}
      </View>
    ) : node
  );

  const uri = personPhoto(photo);
  if (uri) {
    const img = (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.line }}
      />
    );
    if (!zoomable) return wrap(img);
    const { width } = Dimensions.get('window');
    const previewSize = Math.min(width - 48, 360);
    return (
      <>
        <Pressable
          onPress={(event) => {
            event.stopPropagation();
            setZoomed(true);
          }}
          hitSlop={6}
        >
          {wrap(img)}
        </Pressable>
        <Modal visible={zoomed} transparent animationType="fade" onRequestClose={() => setZoomed(false)}>
          <Pressable
            onPress={() => setZoomed(false)}
            style={{
              flex: 1,
              backgroundColor: 'rgba(8, 17, 30, 0.88)',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
            }}
          >
            <Pressable
              onPress={(event) => event.stopPropagation()}
              style={{
                backgroundColor: colors.card,
                borderRadius: 20,
                padding: 14,
                alignItems: 'center',
                borderWidth: 1.5,
                borderColor: colors.gold,
                maxWidth: width - 32,
              }}
            >
              <Image
                source={{ uri }}
                style={{ width: previewSize, height: previewSize, borderRadius: 14, backgroundColor: colors.line }}
                resizeMode="cover"
              />
              <View style={{ width: '100%', marginTop: 12, alignItems: 'center', gap: 6 }}>
                {zoomProfile?.appTitle ? (
                  <T weight="bold" size={15} color={colors.gold} style={{ textAlign: 'center' }}>
                    {zoomProfile.appTitle}
                  </T>
                ) : null}
                {name ? (
                  <T weight="bold" size={18} style={{ textAlign: 'center' }}>
                    {name}
                  </T>
                ) : null}
                {zoomProfile?.roleLine ? (
                  <T size={13} color={colors.muted} style={{ textAlign: 'center' }}>
                    {zoomProfile.roleLine}
                  </T>
                ) : null}
                {zoomProfile?.iso2 ? <Flag iso2={zoomProfile.iso2} height={20} /> : null}
                {zoomProfile?.badge ? (
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: colors.gold,
                    }}
                  >
                    <T size={12} weight="semi" color={colors.gold} style={{ textAlign: 'center' }}>
                      {zoomProfile.badge}
                    </T>
                  </View>
                ) : null}
                {zoomProfile?.memberNumber ? (
                  <T size={13} color={colors.muted} style={{ textAlign: 'center' }}>
                    {zoomProfile.memberNumber}
                  </T>
                ) : null}
                {zoomProfile?.rolesLine ? (
                  <T size={13} color={colors.muted} style={{ textAlign: 'center' }}>
                    {zoomProfile.rolesLine}
                  </T>
                ) : null}
                {zoomProfile?.biography ? (
                  <ScrollView style={{ maxHeight: 120, width: '100%', marginTop: 4 }} showsVerticalScrollIndicator={false}>
                    <T size={14} color={colors.ink} style={{ textAlign: 'center', lineHeight: 22 }}>
                      {zoomProfile.biography}
                    </T>
                  </ScrollView>
                ) : null}
              </View>
              <View style={{ width: '100%', marginTop: 8 }}>
                <Button label={i18n.t('close')} kind="ghost" onPress={() => setZoomed(false)} />
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      </>
    );
  }
  const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join(' ') || '•';
  return wrap(
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}>
      <T size={Math.max(12, Math.round(size * 0.34))} color={colors.ivory} weight="bold" numberOfLines={1} style={{ textAlign: 'center' }}>{initials}</T>
    </View>,
  );
}

export function Flag({ iso2, height = 14 }: { iso2?: string | null; height?: number }) {
  const source = flagSource(iso2);
  if (!source) return null;
  return (
    <Image
      source={source}
      style={{ width: Math.round(height * 1.5), height, borderRadius: 2 }}
      resizeMode="cover"
    />
  );
}

export function Named({
  name,
  photo,
  iso2,
  weight = 'bold',
  size = 16,
  color = colors.ink,
  extra,
}: {
  name: string;
  photo?: string | null;
  iso2?: string | null;
  weight?: 'regular' | 'semi' | 'bold';
  size?: number;
  color?: string;
  extra?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' }}>
      <Face name={name} photo={photo} size={Math.max(32, size + 16)} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Flag iso2={iso2} height={Math.max(12, Math.round(size * 0.8))} />
          <T weight={weight} size={size} color={color} style={{ flexShrink: 1 }}>{name}</T>
        </View>
        {extra ? <T size={13} color={colors.muted}>{extra}</T> : null}
      </View>
    </View>
  );
}

export function T({
  children,
  weight = 'regular',
  size = 16,
  color = colors.ink,
  style,
  numberOfLines,
  ellipsizeMode,
}: {
  children: ReactNode;
  weight?: 'regular' | 'semi' | 'bold';
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  ellipsizeMode?: 'clip' | 'head' | 'middle' | 'tail';
}) {
  const { fontsReady, locale } = useSession();
  return (
    <Text
      numberOfLines={numberOfLines}
      ellipsizeMode={ellipsizeMode}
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
export function MemberAppHeader({
  badge,
  trailing,
  showBack,
  bleed = true,
  safeTop = false,
}: {
  badge?: string;
  trailing?: ReactNode;
  showBack?: boolean;
  /** Pull edge-to-edge inside padded scroll areas (tab home/meetings). */
  bleed?: boolean;
  /** Add status-bar inset when stack header is hidden (Live, etc.). */
  safeTop?: boolean;
}) {
  const i18n = useI18n();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const honorific = i18n.text(i18n.user?.honorific);
  const name = i18n.text(i18n.user?.fullName);
  const roleLine = [honorific, name].filter(Boolean).join(' / ');
  const biography = i18n.text(i18n.user?.biography);
  const rolesLine = i18n.user?.memberNumber ? null : i18n.user?.roles.join(' · ') || null;
  const hasPhoto = Boolean(personPhoto(i18n.user?.photoUrl));
  return (
    <View
      style={[
        styles.memberHeader,
        bleed && styles.memberHeaderBleed,
        safeTop && { paddingTop: Math.max(insets.top, 10) + 8 },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        {showBack ? (
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={10}
            style={styles.headerBack}
            accessibilityLabel={i18n.t('close')}
          >
            <Ionicons name="arrow-back" size={22} color={colors.ivory} />
          </Pressable>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
          {hasPhoto ? (
            <View style={styles.headerPhotoFrame}>
              <Face
                name={name}
                photo={i18n.user?.photoUrl}
                size={42}
                ring
                zoomable
                zoomProfile={{
                  appTitle: i18n.t('appName'),
                  roleLine: roleLine || undefined,
                  badge,
                  memberNumber: i18n.user?.memberNumber,
                  iso2: i18n.user?.state?.iso2,
                  biography: biography || undefined,
                  rolesLine: rolesLine || undefined,
                }}
              />
            </View>
          ) : (
            <View style={styles.memberLogo}>
              <T weight="bold" size={17} color={colors.greenDeep}>بر</T>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <T weight="bold" size={18} color={colors.ivory}>{i18n.t('appName')}</T>
            <T size={12} color={colors.headerSubtle} style={{ marginTop: 2 }}>{roleLine || name}</T>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {badge ? (
            <View style={styles.headerBadge}>
              <T size={11} weight="semi" color={colors.gold} style={{ textAlign: 'center' }} numberOfLines={2}>{badge}</T>
            </View>
          ) : null}
          {trailing}
        </View>
      </View>
    </View>
  );
}

/** Prototype attendance / grid buttons (text-xs, shorter). */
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
  const background = kind === 'gold' ? colors.gold : kind === 'danger' ? colors.danger : kind === 'ghost' ? 'transparent' : colors.green;
  const color = kind === 'ghost' ? colors.green : kind === 'gold' ? colors.greenDeep : colors.ivory;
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
          borderColor: colors.green,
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
  const background = tone === 'green' ? colors.present : tone === 'danger' ? '#F6E4E4' : tone === 'muted' ? colors.absent : colors.goldSoft;
  const color = tone === 'green' ? colors.ok : tone === 'danger' ? colors.danger : tone === 'muted' ? colors.muted : colors.greenDeep;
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

const cardShadow = Platform.select({
  ios: { shadowColor: '#0f172a', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 16 },
  android: { elevation: 3 },
  default: {},
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingBottom: 40, gap: 4 },
  card: {
    backgroundColor: colors.card,
    borderRadius: cardRadius,
    borderWidth: 1,
    borderColor: '#E6EDF4',
    padding: 16,
    marginBottom: 12,
    overflow: 'hidden',
    ...cardShadow,
  },
  cardLive: { borderWidth: 1.5, borderColor: '#1F6B4A' },
  goldBar: { borderTopWidth: 3, borderTopColor: colors.gold },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#E7F2EC',
    maxWidth: '100%',
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ok },
  enterLive: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.green,
    width: '100%',
  },
  enterLiveEmbedded: {
    flex: 1,
    width: undefined,
    marginTop: 0,
    minHeight: 64,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  iconTile: {
    width: '100%',
    minHeight: 100,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  memberHeader: {
    backgroundColor: colors.green,
    borderRadius: 0,
    marginBottom: 0,
    paddingHorizontal: 16,
    paddingVertical: 14,
    width: '100%',
    alignSelf: 'stretch',
    ...cardShadow,
  },
  memberHeaderBleed: {
    marginHorizontal: -16,
    marginTop: -16,
  },
  headerBack: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  memberLogo: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerPhotoFrame: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  headerBadge: {
    minWidth: 56,
    maxWidth: 132,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.greenDeep,
    backgroundColor: colors.greenDeep,
  },
  compactButton: {
    minHeight: 38,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 0,
  },
  docChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    maxWidth: '100%',
  },
  voteStackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    marginTop: 10,
    ...cardShadow,
  },
  tallyTrack: {
    height: 8,
    borderRadius: 99,
    backgroundColor: colors.insetBg,
    overflow: 'hidden',
  },
  tallyFill: { height: '100%', borderRadius: 99 },
  cardVoteOpen: { borderWidth: 2, borderColor: colors.gold },
  button: { minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 8 },
  paperGlyph: {
    height: 92,
    borderRadius: 14,
    backgroundColor: '#F3F6FA',
    padding: 14,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  paperBar: { height: 5, width: '42%', borderRadius: 3, backgroundColor: colors.gold, marginBottom: 10 },
  paperLine: { height: 3, width: '78%', borderRadius: 2, backgroundColor: '#D5DEE8', marginBottom: 6 },
  paperMark: { position: 'absolute', top: 12, right: 12, width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: '#C5D0DC' },
  buttonRoomy: { minHeight: 64, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 14 },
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
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, minWidth: 44, maxWidth: '100%' },
  inset: {
    backgroundColor: colors.insetBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginTop: 4,
  },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, width: '100%' },
  actionRowTight: { gap: 6 },
  actionCell: { flexGrow: 1, flexBasis: '46%', minWidth: 136 },
  buttonFill: { width: '100%', alignSelf: 'stretch' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.ivory, gap: 12 },
  errorText: { textAlign: 'center' },
  modalBack: { flex: 1, backgroundColor: 'rgba(20, 24, 28, 0.45)', justifyContent: 'center', padding: 24 },
  modalCard: { backgroundColor: colors.card, borderRadius: 16, padding: 20, width: '100%', maxWidth: 560, alignSelf: 'center' },
});
