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
