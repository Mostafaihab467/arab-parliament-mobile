import { Platform } from 'react-native';
import Constants from 'expo-constants';

/** Hosted API (release APK/AAB, store builds). */
const hostedApi = 'https://edgecome-001-site47.ktempurl.com/v1';

/** PC Wi-Fi IPv4 (ipconfig → Wireless LAN adapter Wi-Fi). */
const devLanHost = '192.168.1.7';

const PROBE_MS = 1500;

function normalizeV1Base(origin) {
  const trimmed = String(origin).trim().replace(/\/+$/, '');
  return trimmed.endsWith('/v1') ? trimmed : `${trimmed}/v1`;
}

function devCandidates() {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return [normalizeV1Base(fromEnv)];
  if (Platform.OS === 'android' && Constants.isDevice === false) {
    return ['http://10.0.2.2:4000/v1'];
  }
  const lan = `http://${devLanHost}:4000/v1`;
  const loopback = 'http://127.0.0.1:4000/v1';
  // Same SSID can still return NoRouteToHost when the router isolates Wi-Fi clients.
  // `adb reverse tcp:4000 tcp:4000` (see npm prestart / android:usb) exposes the PC API on loopback.
  if (Platform.OS === 'android') return [loopback, lan];
  return [lan, loopback];
}

function initialBase() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return hostedApi;
  return devCandidates()[0];
}

export let apiBaseUrl = initialBase();

let resolving = null;

function probe(base) {
  const origin = base.replace(/\/v1\/?$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_MS);
  return fetch(`${origin}/`, { method: 'GET', signal: controller.signal })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => clearTimeout(timer));
}

/** Pick the first dev API the phone can actually open. Cached after the first call. */
export function ensureApiBase() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return Promise.resolve(apiBaseUrl);
  if (!resolving) {
    resolving = (async () => {
      let reached = false;
      try {
        const candidates = devCandidates();
        for (const base of candidates) {
          if (await probe(base)) {
            reached = true;
            if (base !== apiBaseUrl && __DEV__) console.warn('[api] using', base);
            apiBaseUrl = base;
            return apiBaseUrl;
          }
        }
        apiBaseUrl = candidates[0];
        if (__DEV__) {
          console.warn('[api] no dev API reachable', candidates.join(' | '));
          if (Platform.OS === 'android') {
            console.warn('[api] USB: run "adb reverse tcp:4000 tcp:4000" or npm start (prestart sets reverse)');
          }
        }
        return apiBaseUrl;
      } finally {
        if (!reached) resolving = null;
      }
    })();
  }
  return resolving;
}
