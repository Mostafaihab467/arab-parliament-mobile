import { useCallback, useState } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { api } from './api';
import { useI18n } from './session';
import { colors } from './theme';
import { useTheme } from './themeMode';
import type { HomePayload } from './types';
import { MemberAppHeader, T, useAppNav } from './ui';

/** Persistent prototype header on every bottom tab + themed safe-area background. */
export function TabShell({ children }: { children: React.ReactNode }) {
  useTheme();
  const i18n = useI18n();
  const navigation = useAppNav();
  const [unread, setUnread] = useState(0);
  const badge = i18n.text(i18n.user?.state?.name) || undefined;

  useFocusEffect(
    useCallback(() => {
      void api<HomePayload>('/home')
        .then((home) => setUnread(home.unread ?? 0))
        .catch(() => undefined);
    }, []),
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <MemberAppHeader
        safeTop
        bleed={false}
        badge={badge}
        trailing={(
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Pressable
              onPress={() => navigation.navigate('Settings')}
              accessibilityLabel={i18n.t('settings')}
              style={headerIcon}
            >
              <Ionicons name="settings-outline" size={18} color={colors.ivory} />
            </Pressable>
            <Pressable
              onPress={() => navigation.navigate('Notifications')}
              accessibilityLabel={i18n.t('notifications')}
              style={headerIcon}
            >
              <Ionicons name="notifications-outline" size={18} color={colors.ivory} />
              {unread > 0 ? (
                <View style={headerCount}>
                  <T size={9} weight="bold" color={colors.ivory}>{i18n.n(unread)}</T>
                </View>
              ) : null}
            </Pressable>
          </View>
        )}
      />
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>{children}</View>
    </View>
  );
}

const headerIcon: ViewStyle = {
  width: 34,
  height: 34,
  borderRadius: 17,
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: 'rgba(255,255,255,0.1)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.18)',
};

const headerCount: ViewStyle = {
  position: 'absolute',
  top: -4,
  end: -4,
  minWidth: 16,
  height: 16,
  borderRadius: 8,
  paddingHorizontal: 3,
  backgroundColor: colors.live,
  borderWidth: 1.5,
  borderColor: colors.green,
  alignItems: 'center',
  justifyContent: 'center',
};