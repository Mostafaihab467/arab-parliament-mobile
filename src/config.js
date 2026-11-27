/** Debug and local runs stay on the LAN backend. Release APKs call the hosted API. */
const hostedApi = 'https://edgecome-001-site47.ktempurl.com/v1';
const localApi = 'http://192.168.1.30:4000/v1';

export const apiBaseUrl = __DEV__ ? localApi : hostedApi;
