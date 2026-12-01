import { useEffect } from 'react';
import { AppState, NativeModules, Platform } from 'react-native';
import { createNavigationContainerRef } from '@react-navigation/native';
import { File, Paths } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import { api } from './api';
import type { RootStackParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const CHANNEL = 'parliament';
const seen = new Set<string>();
let remotePush = false;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    priority: Notifications.AndroidNotificationPriority.MAX,
  }),
});

export async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'جلسات البرلمان',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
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
  if (Platform.OS === 'ios') {
    const current = await Notifications.getPermissionsAsync();
    if (!current.granted) {
      const next = await Notifications.requestPermissionsAsync();
      if (!next.granted) return;
    }
  }
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'البرلمان العربي',
      body: title,
      data: { sessionId, notificationId: id },
      sound: true,
      priority: Notifications.AndroidNotificationPriority.MAX,
    },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
  });
}

function alertsFile() {
  return new File(Paths.document, 'session-alerts.json');
}

function beatFile() {
  return new File(Paths.document, 'session-alerts-beat');
}

function listenerConfigured() {
  return Platform.OS === 'android' && alertsFile().exists;
}

/** The closed-app listener owns the system notification while the app is away, so the member is not notified twice. */
export async function presentNotice(payload: unknown) {
  if (Platform.OS === 'web') return;
  const data = payload as { id?: string; title?: string; refId?: string } | null;
  if (!data?.id || !data.title) return;
  if (listenerConfigured() && AppState.currentState !== 'active') return;
  if (remotePush && AppState.currentState !== 'active') return;
  try {
    await showNow(data.id, data.title, data.refId ?? '');
  } catch (caught) {
    if (__DEV__) console.error('[push-local]', caught);
  }
}

/** Hands the signed-in session to the Android listener that keeps alerting after the app is closed. */
export async function startSessionAlerts(baseUrl: string, access: string, refresh: string) {
  if (Platform.OS !== 'android') return;
  // Dev: SignalR + markForeground beat; skip foreground service (was polling /notifications every 5s).
  if (__DEV__) return;
  try {
    await ensureChannel();
    const current = await Notifications.getPermissionsAsync();
    const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
    if (!permission.granted) return;
    const file = alertsFile();
    if (!file.exists) file.create();
    await file.write(JSON.stringify({ base: baseUrl.replace(/\/$/, ''), access, refresh }));
    NativeModules.SessionAlerts?.start?.();
    if (AppState.currentState === 'active') await markAlertsOpen();
  } catch (caught) {
    if (__DEV__) console.error('[push-listener]', caught);
  }
}

export async function stopSessionAlerts() {
  if (Platform.OS !== 'android') return;
  try {
    const file = alertsFile();
    if (file.exists) file.delete();
    await markAlertsClosed();
    NativeModules.SessionAlerts?.stop?.();
  } catch (caught) {
    if (__DEV__) console.error('[push-listener]', caught);
  }
}

type SessionAlertsNative = { markForeground?: (active: boolean) => void };

export async function markAlertsOpen() {
  if (Platform.OS !== 'android') return;
  const native = NativeModules.SessionAlerts as SessionAlertsNative | undefined;
  if (native?.markForeground) {
    native.markForeground(true);
    return;
  }
  const beat = beatFile();
  if (!beat.exists) beat.create();
  await beat.write(String(Date.now()));
}

export async function markAlertsClosed() {
  if (Platform.OS !== 'android') return;
  const native = NativeModules.SessionAlerts as SessionAlertsNative | undefined;
  if (native?.markForeground) {
    native.markForeground(false);
    return;
  }
  const beat = beatFile();
  if (beat.exists) beat.delete();
}

function tokenOf(value: { data?: unknown } | null | undefined) {
  return typeof value?.data === 'string' ? value.data : '';
}

function firebaseMissing(caught: unknown) {
  const message = caught instanceof Error ? caught.message : String(caught);
  return message.includes('FirebaseApp') || message.includes('googleServicesFile');
}

/** Uploads the native FCM token. The API uses it to wake the phone after the process is killed. */
export async function registerPush() {
  if (Platform.OS === 'web') return;
  try {
    await ensureChannel();
    const current = await Notifications.getPermissionsAsync();
    const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
    if (!permission.granted) return;
    const device = await Notifications.getDevicePushTokenAsync();
    const token = tokenOf(device);
    if (token.length < 8) return;
    await api('/devices/push-token', { method: 'PUT', body: { token } });
    remotePush = true;
  } catch (caught) {
    if (__DEV__ && !firebaseMissing(caught)) console.error('[push]', caught);
  }
}

void ensureChannel();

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
