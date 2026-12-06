import { NativeModules, Platform } from 'react-native';
import { File, Paths, UploadType } from 'expo-file-system';
import { apiBaseUrl, ensureApiBase } from './config';
import { uuid } from './format';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export { apiBaseUrl, ensureApiBase };
/** Build channel: debug builds send 'dev'; release APK/IPA sends 'release'. */
export const appChannel = typeof __DEV__ !== 'undefined' && __DEV__ ? 'dev' : 'release';

export function hubUrl() {
  return `${apiBaseUrl.replace(/\/v1$/, '/live')}?channel=${appChannel}`;
}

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
  const started = __DEV__ ? Date.now() : 0;
  try {
    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method ?? 'GET',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-platform': Platform.OS,
          'x-app-channel': appChannel,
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
      throw new ApiError(response.status, message);
    }
    if (__DEV__) {
      const ms = Date.now() - started;
      if (ms > 200) console.warn('[api] slow', options.method ?? 'GET', path, `${ms}ms`);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  await ensureApiBase();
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

function safePdfName(name: string) {
  const safe = (name || 'document').replace(/[^\w\u0600-\u06FF.-]+/g, '_').slice(0, 60) || 'document';
  return safe.toLowerCase().endsWith('.pdf') ? safe : `${safe}.pdf`;
}

export async function downloadPdfToCache(path: string, name: string): Promise<{ file: File; uri: string; fileName: string }> {
  const fileName = safePdfName(name);
  const fetchOnce = async (token: string | null) => {
    const file = new File(Paths.cache, fileName);
    const saved = await File.downloadFileAsync(`${bridge.getBase()}${path}`, file, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'x-platform': Platform.OS,
        'x-app-channel': appChannel,
        ...(bridge.getDevice() ? { 'x-device-id': bridge.getDevice() } : {}),
      },
      idempotent: true,
    });
    if (Platform.OS === 'android' && NativeModules.PdfViewer?.inspect) {
      await NativeModules.PdfViewer.inspect(saved.uri);
    }
    return { file: saved, uri: saved.uri, fileName };
  };
  try {
    return await fetchOnce(bridge.getToken());
  } catch (error) {
    const next = await bridge.refresh();
    if (!next) throw error;
    return await fetchOnce(next);
  }
}

export async function savePdfToDownloads(path: string, name: string, cachedUri?: string | null): Promise<string> {
  const fileName = safePdfName(name);
  if (Platform.OS === 'android' && NativeModules.PdfViewer?.saveToDownloads) {
    const uri = cachedUri || (await downloadPdfToCache(path, fileName)).uri;
    return await NativeModules.PdfViewer.saveToDownloads(uri, fileName);
  }
  const { file } = await downloadPdfToCache(path, fileName);
  await file.preview();
  return fileName;
}

export async function openPdf(path: string, name: string) {
  const { file } = await downloadPdfToCache(path, name);
  await file.preview();
}

export function mediaUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${bridge.getBase().replace(/\/v1$/, '')}${path}`;
}

export async function uploadSpeechAudio<T = unknown>(
  turnId: string,
  fileUri: string,
  durationSeconds?: number,
): Promise<T> {
  const send = async (token: string | null) => {
    const file = new File(fileUri);
    const parameters: Record<string, string> = {};
    if (typeof durationSeconds === 'number' && durationSeconds > 0) {
      parameters.durationSeconds = String(Math.round(durationSeconds));
    }
    const result = await file.upload(`${bridge.getBase()}/floor-turns/${turnId}/audio`, {
      httpMethod: 'POST',
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      mimeType: 'audio/mp4',
      parameters,
      headers: {
        'x-platform': Platform.OS,
        'x-app-channel': appChannel,
        ...(bridge.getDevice() ? { 'x-device-id': bridge.getDevice() } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (result.status < 200 || result.status >= 300) {
      let msg = `HTTP ${result.status}`;
      try {
        const parsed = JSON.parse(result.body) as { message?: string };
        if (parsed?.message) msg = parsed.message;
      } catch {
        // ignore
      }
      throw new ApiError(result.status, msg);
    }
    return (result.body ? JSON.parse(result.body) : null) as T;
  };
  try {
    return await send(bridge.getToken());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      const next = await bridge.refresh();
      if (next) return await send(next);
    }
    throw error;
  }
}

export function deviceUuid(current: string | null): string {
  return current && current.length > 8 ? current : uuid();
}
