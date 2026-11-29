import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** Hosted API (release APK/AAB, store builds). */
const hostedApi = 'https://edgecome-001-site47.ktempurl.com/v1';

/** PC LAN IP on Wi‑Fi — update if your adapter address changes. */
const devLanHost = '192.168.1.7';

function normalizeV1Base(origin) {
  const trimmed = String(origin).trim().replace(/\/+$/, '');
  return trimmed.endsWith('/v1') ? trimmed : `${trimmed}/v1`;
}

function devApiBase() {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return normalizeV1Base(fromEnv);
  if (Platform.OS === 'android' && Constants.isDevice === false) {
    return 'http://10.0.2.2:4000/v1';
  }
  return `http://${devLanHost}:4000/v1`;
}

export const apiBaseUrl = typeof __DEV__ !== 'undefined' && __DEV__ ? devApiBase() : hostedApi;