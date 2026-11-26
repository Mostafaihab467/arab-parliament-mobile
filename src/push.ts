import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { createNavigationContainerRef } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { api } from './api';
import type { RootStackParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const CHANNEL = 'parliament';
const seen = new Set<string>();
let remotePush = false;

Notifications.setNotificationHandler({
  handleNotification: async () => {
    const foreground = AppState.currentState === 'active';
    return {
      shouldShowBanner: !foreground,
      shouldShowList: true,
      shouldPlaySound: !foreground,
      shouldSetBadge: false,
      priority: Notifications.AndroidNotificationPriority.MAX,
    };
  },
});

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'جلسات البرلمان',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

function openSession(sessionId: unknown) {
  if (typeof sessionId !== 'string' || !sessionId) return;
  const go = () => {
    if (!navigationRef.isReady()) return false;
    navigationRef.navigate('Live', { sessionId });
    return true;
  };
  if (!go()) setTimeout(go, 700);
}

async function showNow(id: string, title: string, sessionId: string) {
  if (seen.has(id)) return;
  seen.add(id);
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'البرلمان العربي',
      body: title,
      data: { sessionId, notificationId: id },
      sound: 'default',
      priority: Notifications.AndroidNotificationPriority.MAX,
    },
    trigger: { channelId: CHANNEL },
  });
}

/** Real system notification. While a remote push is registered, a backgrounded phone uses that instead, so the member is not notified twice. */
export async function presentNotice(payload: unknown) {
  if (Platform.OS === 'web') return;
  const data = payload as { id?: string; title?: string; refId?: string } | null;
  if (!data?.id || !data.title) return;
  if (remotePush && AppState.currentState !== 'active') return;
  try {
    await showNow(data.id, data.title, data.refId ?? '');
  } catch (caught) {
    if (__DEV__) console.error('[push-local]', caught);
  }
}

export async function registerPush() {
  if (Platform.OS === 'web') return;
  try {
    await ensureChannel();
    const current = await Notifications.getPermissionsAsync();
    const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
    if (!permission.granted) return;
    let token = '';
    try {
      const device = await Notifications.getDevicePushTokenAsync();
      if (typeof device.data === 'string') token = device.data;
    } catch (caught) {
      if (__DEV__) console.error('[push-token]', caught);
    }
    if (token.length < 8) return;
    await api('/devices/push-token', { method: 'PUT', body: { token } });
    remotePush = true;
  } catch (caught) {
    if (__DEV__) console.error('[push]', caught);
  }
}

export function useNotificationOpen() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const opened = (response: Notifications.NotificationResponse | null) => {
      openSession(response?.notification.request.content.data?.sessionId);
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(opened);
    void Notifications.getLastNotificationResponseAsync().then(opened).catch(() => undefined);
    return () => subscription.remove();
  }, []);
}
