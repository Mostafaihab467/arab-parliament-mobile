import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { api } from './api';
import { useI18n } from './session';
import { colors } from './theme';
import type { HomePayload } from './types';
import { MemberAppHeader, T, useAppNav } from './ui';

/** Persistent prototype header on every bottom tab + themed safe-area background. */
export function TabShell({ children }: { children: React.ReactNode }) {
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable
            onPress={() => navigation.navigate('Settings')}
            accessibilityLabel={i18n.t('settings')}
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: 'rgba(0,0,0,0.2)',
              borderWidth: 1,
              borderColor: colors.greenDeep,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="settings-outline" size={20} color={colors.ivory} />
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('Notifications')}
            accessibilityLabel={i18n.t('notifications')}
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: 'rgba(0,0,0,0.2)',
              borderWidth: 1,
              borderColor: colors.greenDeep,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="notifications-outline" size={20} color={colors.ivory} />
            {unread > 0 ? (
              <View
                style={{
                  position: 'absolute',
                  top: -4,
                  left: -4,
                  minWidth: 18,
                  height: 18,
                  borderRadius: 9,
                  backgroundColor: colors.live,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 4,
                }}
              >
                <T size={10} weight="bold" color={colors.ivory}>{i18n.n(unread)}</T>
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