import { Platform } from 'react-native';
import Constants from 'expo-constants';

/** Hosted API (release APK/AAB, store builds). */
const hostedApi = 'https://edgecome-001-site47.ktempurl.com/v1';

/** Dev machine on Wi‑Fi — `ipconfig` → IPv4 of your LAN adapter. */
const devLanHost = '192.168.1.30';

const PROBE_MS = 600;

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
  if (Platform.OS === 'ios' && Constants.isDevice === false) {
    return ['http://127.0.0.1:4000/v1'];
  }
  return [`http://${devLanHost}:4000/v1`];
}

function initialBase() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return hostedApi;
  return devCandidates()[0];
}

export let apiBaseUrl = initialBase();

/** Dev: trust configured host immediately; optional background reachability check. */
let baseResolved = typeof __DEV__ === 'undefined' || !__DEV__;

function probe(base) {
  const origin = base.replace(/\/v1\/?$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_MS);
  return fetch(`${origin}/`, { method: 'GET', signal: controller.signal })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => clearTimeout(timer));
}

function backgroundProbe() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return;
  void (async () => {
    const candidates = devCandidates();
    for (const base of candidates) {
      if (await probe(base)) {
        if (base !== apiBaseUrl && __DEV__) console.warn('[api] reachable at', base);
        apiBaseUrl = base;
        return;
      }
    }
    if (__DEV__) {
      console.warn('[api] probe: no dev API answered — still using', apiBaseUrl);
    }
  })();
}

/** Never blocks on LAN probe; returns the configured base in ~0ms after first call. */
export function ensureApiBase() {
  if (baseResolved) return Promise.resolve(apiBaseUrl);
  baseResolved = true;
  if (typeof __DEV__ !== 'undefined' && __DEV__) backgroundProbe();
  return Promise.resolve(apiBaseUrl);
}