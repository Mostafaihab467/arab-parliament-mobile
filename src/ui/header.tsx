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
import { Face } from './face';
import { personPhoto } from './nav';
import { FitLine, T } from './text';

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
      <View style={styles.headerRow}>
        {showBack ? (
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={10}
            style={styles.headerBack}
            accessibilityLabel={i18n.t('close')}
          >
            <Ionicons name="arrow-back" size={20} color={colors.ivory} />
          </Pressable>
        ) : null}
        <View style={styles.headerIdentity}>
          {hasPhoto ? (
            <View style={styles.headerPhotoFrame}>
              <Face
                name={name}
                photo={i18n.user?.photoUrl}
                size={40}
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
              <T weight="bold" size={16} color={colors.greenDeep}>بر</T>
            </View>
          )}
          <View style={styles.headerCopy}>
            <FitLine weight="bold" size={17} color={colors.ivory} minScale={0.7}>{i18n.t('appName')}</FitLine>
            {roleLine || name ? (
              <FitLine size={12} color={colors.headerSubtle} minScale={0.75} style={{ marginTop: 1 }}>{roleLine || name}</FitLine>
            ) : null}
          </View>
        </View>
        <View style={styles.headerTools}>
          {badge ? (
            <View style={styles.headerBadge}>
              <T size={11} weight="semi" color={colors.gold} numberOfLines={1} style={{ textAlign: 'center' }}>{badge}</T>
            </View>
          ) : null}
          {trailing}
        </View>
      </View>
    </View>
  );
}

/** Prototype attendance / grid buttons (text-xs, shorter). */
