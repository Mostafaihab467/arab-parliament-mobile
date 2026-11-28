/** Hosted API (release APK/AAB, store builds). */
const hostedApi = 'https://edgecome-001-site47.ktempurl.com/v1';

/**
 * Dev only (Expo Go / Metro `__DEV__`).
 * Physical phone: your PC LAN IP. Android emulator: http://10.0.2.2:4000/v1
 */
const devLocalApi = 'http://192.168.1.30:4000/v1';

export const apiBaseUrl = typeof __DEV__ !== 'undefined' && __DEV__ ? devLocalApi : hostedApi;