import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { api, apiBaseUrl, bindAuth, deviceUuid, ensureApiBase, raw } from './api';
import { stopLiveHub, warmLiveHub } from './live';
import { startSessionAlerts, stopSessionAlerts } from './push';
import { invalidateHomeCache } from './homeCache';
import { blocksText, fill, formatWhen, numerals, pick } from './format';
import { t, type CopyKey } from './i18n';
import { biometricAvailable, promptFingerprint, readStore, writeStore } from './storage';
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
  locked: boolean;
  biometricOn: boolean;
  biometricReady: boolean;
  unlock: () => Promise<'opened' | 'needs-password' | 'cancelled'>;
  enableBiometric: () => Promise<boolean>;
  updateProfile: (patch: { locale?: Locale; arabicIndicNumerals?: boolean }) => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

function asLocale(value: string | undefined): Locale {
  return value === 'en' || value === 'fr' ? value : 'ar';
}

export function SessionProvider({ children, fontsReady }: { children: ReactNode; fontsReady: boolean }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [locked, setLocked] = useState(false);
  const [biometricOn, setBiometricOn] = useState(false);
  const [biometricReady, setBiometricReady] = useState(false);
  const biometricRef = useRef(false);
  const devBase = () => apiBaseUrl.replace(/\/$/, '');
  const stateRef = useRef<AuthState>({ token: null, refreshToken: null, baseUrl: devBase() });
  const deviceRef = useRef('');
  const [baseUrl, setBaseUrl] = useState(() => devBase());
  const [token, setToken] = useState<string | null>(null);
  const [, setTick] = useState(0);

  function remember(next: Omit<AuthState, 'baseUrl'> & { baseUrl?: string }) {
    const base = devBase();
    stateRef.current = { token: next.token, refreshToken: next.refreshToken, baseUrl: base };
    setBaseUrl(base);
    setToken(next.token);
    setTick((value) => value + 1);
    if (next.token && next.refreshToken) {
      void warmLiveHub(next.token);
      void startSessionAlerts(base, next.token, next.refreshToken);
    } else {
      void stopLiveHub();
      void stopSessionAlerts();
    }
  }

  async function persistSession(saved: SavedSession) {
    try {
      await writeStore('ap.session', null);
    } catch {
      // A missing key is already clear.
    }
    await writeStore('ap.session', JSON.stringify(saved));
  }

  useEffect(() => {
    bindAuth({
      getToken: () => stateRef.current.token,
      getBase: () => devBase(),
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
          await persistSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
          return data.accessToken;
        } catch {
          return null;
        }
      },
    });

    void (async () => {
      await ensureApiBase();
      const storedDevice = deviceUuid(await readStore('ap.device'));
      deviceRef.current = storedDevice;
      await writeStore('ap.device', storedDevice);
      const base = devBase();
      stateRef.current = { token: null, refreshToken: null, baseUrl: base };
      setBaseUrl(base);
      const canBiometric = await biometricAvailable();
      setBiometricReady(canBiometric);
      const bio = await readStore('ap.biometric');
      biometricRef.current = bio === '1' && canBiometric;
      setBiometricOn(biometricRef.current);
      if (biometricRef.current) {
        setLocked(true);
        setReady(true);
        return;
      }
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
      indic: user?.arabicIndicNumerals ?? false,
      baseUrl,
      token,
      fontsReady,
      locked,
      biometricOn,
      biometricReady,
      login: async (identifier, password) => {
        await ensureApiBase();
        const base = devBase();
        const data = await raw<{ accessToken: string; refreshToken: string; user: User }>('/auth/login', {
          method: 'POST',
          base,
          device: deviceRef.current,
          body: { identifier: identifier.trim(), password },
        });
        remember({ token: data.accessToken, refreshToken: data.refreshToken, baseUrl: base });
        setUser(data.user);
        setLocked(false);
        const saved = { accessToken: data.accessToken, refreshToken: data.refreshToken };
        await persistSession(saved);
        if (biometricRef.current) {
          await writeStore('ap.biometric', '1');
          setBiometricOn(true);
        } else if (await biometricAvailable()) {
          const finger = await promptFingerprint('ضع إصبعك لتفعيل الدخول بالبصمة');
          if (finger === 'ok') {
            biometricRef.current = true;
            await writeStore('ap.biometric', '1');
            setBiometricOn(true);
          }
        }
      },
      unlock: async () => {
        const finger = await promptFingerprint('ضع إصبعك لفتح البرلمان العربي');
        if (finger !== 'ok') return 'cancelled';
        biometricRef.current = true;
        const rawSession = await readStore('ap.session');
        if (!rawSession) return 'needs-password';
        try {
          const saved = JSON.parse(rawSession) as SavedSession;
          await ensureApiBase();
          const base = devBase();
          const me = await raw<User>('/me', { token: saved.accessToken, base, device: deviceRef.current });
          remember({ token: saved.accessToken, refreshToken: saved.refreshToken, baseUrl: base });
          setUser(me);
          setLocked(false);
          biometricRef.current = true;
          await writeStore('ap.biometric', '1');
          setBiometricOn(true);
          return 'opened';
        } catch {
          return 'needs-password';
        }
      },
      enableBiometric: async () => {
        const current = stateRef.current;
        if (!current.token || !current.refreshToken) return false;
        if (!await biometricAvailable()) return false;
        const finger = await promptFingerprint('ضع إصبعك لتفعيل الدخول بالبصمة');
        if (finger !== 'ok') return false;
        biometricRef.current = true;
        await writeStore('ap.biometric', '1');
        setBiometricOn(true);
        return true;
      },
      logout: async () => {
        invalidateHomeCache();
        const current = stateRef.current;
        remember({ token: null, refreshToken: null, baseUrl: current.baseUrl });
        setUser(null);
        setLocked(false);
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
  }, [ready, user, baseUrl, token, fontsReady, locked, biometricOn, biometricReady]);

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
