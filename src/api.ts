import { Platform } from 'react-native';
import { apiBaseUrl } from './config';
import { uuid } from './format';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export { apiBaseUrl };
export const hubUrl = apiBaseUrl.replace(/\/v1$/, '/live');

const REQUEST_TIMEOUT_MS = 12000;

type RequestOptions = {
  method?: string;
  body?: unknown;
  token?: string | null;
  base: string;
  device?: string;
};

type Bridge = {
  getToken: () => string | null;
  getBase: () => string;
  getDevice: () => string;
  refresh: () => Promise<string | null>;
};

let bridge: Bridge = {
  getToken: () => null,
  getBase: () => apiBaseUrl,
  getDevice: () => '',
  refresh: async () => null,
};

export function bindAuth(next: Bridge) {
  bridge = next;
}

export async function raw<T>(path: string, options: RequestOptions): Promise<T> {
  const url = `${options.base}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method ?? 'GET',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-platform': Platform.OS,
          ...(options.device ? { 'x-device-id': options.device } : {}),
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'AbortError';
      const message = timedOut
        ? `انتهت مهلة الاتصال بعد ${REQUEST_TIMEOUT_MS / 1000} ثوانٍ`
        : 'تعذر الاتصال بالخادم';
      if (__DEV__) console.error('[api]', options.method ?? 'GET', url, error);
      throw new ApiError(0, __DEV__ ? `${message}\n${url}\n${error instanceof Error ? error.message : String(error)}` : `${message}\n${url}`);
    }

    const text = await response.text();
    let data: { message?: string } | null = null;
    if (text) {
      try {
        data = JSON.parse(text) as { message?: string };
      } catch (error) {
        if (__DEV__) console.error('[api] invalid JSON', url, text.slice(0, 300), error);
        throw new ApiError(response.status, __DEV__ ? `استجابة غير صالحة من ${url}\n${text.slice(0, 180)}` : 'استجابة غير صالحة من الخادم');
      }
    }
    if (!response.ok) {
      const message = data?.message || `HTTP ${response.status}`;
      if (__DEV__) console.error('[api]', response.status, url, message);
      throw new ApiError(response.status, __DEV__ ? `${message}\n${url}` : message);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const attempt = (token: string | null) => raw<T>(path, {
    ...options,
    token,
    base: bridge.getBase(),
    device: bridge.getDevice(),
  });
  try {
    return await attempt(bridge.getToken());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      const next = await bridge.refresh();
      if (next) return attempt(next);
    }
    throw error;
  }
}

export function deviceUuid(current: string | null): string {
  return current && current.length > 8 ? current : uuid();
}
