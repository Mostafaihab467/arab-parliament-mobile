import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { api, apiBaseUrl, bindAuth, deviceUuid, raw } from './api';
import { startSessionAlerts, stopSessionAlerts } from './push';
import { blocksText, fill, formatWhen, numerals, pick } from './format';
import { t, type CopyKey } from './i18n';
import { readStore, writeStore } from './storage';
import type { I18nText, Locale, User } from './types';

type SavedSession = { accessToken: string; refreshToken: string };

type AuthState = { token: string | null; refreshToken: string | null; baseUrl: string };

type SessionValue = {
  ready: boolean;
  user: User | null;
  locale: Locale;
  indic: boolean;
  baseUrl: string;
  token: string | null;
  fontsReady: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (patch: { locale?: Locale; arabicIndicNumerals?: boolean }) => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

function asLocale(value: string | undefined): Locale {
  return value === 'en' || value === 'fr' ? value : 'ar';
}

export function SessionProvider({ children, fontsReady }: { children: ReactNode; fontsReady: boolean }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const stateRef = useRef<AuthState>({ token: null, refreshToken: null, baseUrl: apiBaseUrl });
  const deviceRef = useRef('');
  const [baseUrl, setBaseUrl] = useState(apiBaseUrl);
  const [token, setToken] = useState<string | null>(null);
  const [, setTick] = useState(0);

  function remember(next: AuthState) {
    stateRef.current = next;
    setBaseUrl(next.baseUrl);
    setToken(next.token);
    setTick((value) => value + 1);
    if (next.token && next.refreshToken) void startSessionAlerts(next.baseUrl, next.token, next.refreshToken);
    else void stopSessionAlerts();
  }

  useEffect(() => {
    bindAuth({
      getToken: () => stateRef.current.token,
      getBase: () => stateRef.current.baseUrl,
      getDevice: () => deviceRef.current,
      refresh: async () => {
        const current = stateRef.current;
        if (!current.refreshToken) return null;
        try {
          const data = await raw<{ accessToken: string; refreshToken: string; user: User }>('/auth/refresh', {
            method: 'POST',
            base: current.baseUrl,
            device: deviceRef.current,
            body: { refreshToken: current.refreshToken },
          });
          remember({ token: data.accessToken, refreshToken: data.refreshToken, baseUrl: current.baseUrl });
          setUser(data.user);
          await writeStore('ap.session', JSON.stringify({ accessToken: data.accessToken, refreshToken: data.refreshToken }));
          return data.accessToken;
        } catch {
          return null;
        }
      },
    });

    void (async () => {
      const storedDevice = deviceUuid(await readStore('ap.device'));
      deviceRef.current = storedDevice;
      await writeStore('ap.device', storedDevice);
      const base = apiBaseUrl.replace(/\/$/, '');
      stateRef.current = { token: null, refreshToken: null, baseUrl: base };
      setBaseUrl(base);
      const rawSession = await readStore('ap.session');
      if (rawSession) {
        try {
          const saved = JSON.parse(rawSession) as SavedSession;
          const me = await raw<User>('/me', { token: saved.accessToken, base, device: storedDevice });
          remember({ token: saved.accessToken, refreshToken: saved.refreshToken, baseUrl: base });
          setUser(me);
        } catch (error) {
          if (__DEV__) console.error('[session] saved login failed', base, error);
          await writeStore('ap.session', null);
        }
      }
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const locale = asLocale(user?.locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [user?.locale]);

  const value = useMemo<SessionValue>(() => {
    const locale = asLocale(user?.locale);
    return {
      ready,
      user,
      locale,
      indic: user?.arabicIndicNumerals ?? locale === 'ar',
      baseUrl,
      token,
      fontsReady,
      login: async (identifier, password) => {
        const base = apiBaseUrl.replace(/\/$/, '');
        const data = await raw<{ accessToken: string; refreshToken: string; user: User }>('/auth/login', {
          method: 'POST',
          base,
          device: deviceRef.current,
          body: { identifier: identifier.trim(), password },
        });
        remember({ token: data.accessToken, refreshToken: data.refreshToken, baseUrl: base });
        setUser(data.user);
        await writeStore('ap.session', JSON.stringify({ accessToken: data.accessToken, refreshToken: data.refreshToken }));
      },
      logout: async () => {
        const current = stateRef.current;
        remember({ token: null, refreshToken: null, baseUrl: current.baseUrl });
        setUser(null);
        await writeStore('ap.session', null);
        if (current.token) {
          try {
            await raw('/auth/logout', { method: 'POST', token: current.token, base: current.baseUrl, device: deviceRef.current });
          } catch {
            // The local session is already cleared.
          }
        }
      },
      updateProfile: async (patch) => {
        const updated = await api<User>('/me', { method: 'PATCH', body: patch });
        setUser(updated);
      },
    };
  }, [ready, user, baseUrl, token, fontsReady]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionProvider is missing');
  return value;
}

export function useI18n() {
  const session = useSession();
  return {
    ...session,
    t: (key: CopyKey) => t(session.locale, key),
    text: (value: I18nText | undefined) => pick(value, session.locale),
    n: (value: string | number | null | undefined) => numerals(value, session.indic),
    when: (value: string | null | undefined) => formatWhen(value, session.locale, session.indic),
    fill: (key: CopyKey, values: Record<string, string | number | null | undefined>) => {
      const rendered: Record<string, string> = {};
      for (const [name, item] of Object.entries(values)) rendered[name] = numerals(item, session.indic);
      return fill(t(session.locale, key), rendered);
    },
    prose: (blocks: unknown) => blocksText(blocks, session.locale),
    can: (permission: string) => session.user?.permissions.includes(permission) ?? false,
  };
}
