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
import { Button } from './controls';
import { styles } from './chromeStyles';
import { personPhoto } from './nav';
import { T } from './text';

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

