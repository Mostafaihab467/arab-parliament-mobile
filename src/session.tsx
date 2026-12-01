import { useCallback, useEffect, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { bindAuth } from './api';
import { blocksText, fill, formatWhen, numerals, pick } from './format';
import { t, type CopyKey } from './i18n';
import { fontsReadySet, login, logout, refreshTokens, restoreSession, sessionBridge, unlock, enableBiometric, disableBiometric, updateProfile } from './store/sessionSlice';
import { useAppDispatch, useAppSelector } from './store';
import type { I18nText, Locale } from './types';

function asLocale(value: string | undefined): Locale {
  return value === 'en' || value === 'fr' ? value : 'ar';
}

export function SessionProvider({ children, fontsReady }: { children: ReactNode; fontsReady: boolean }) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.session.user);

  useEffect(() => {
    dispatch(fontsReadySet(fontsReady));
  }, [dispatch, fontsReady]);

  useEffect(() => {
    bindAuth({
      getToken: () => sessionBridge.token,
      getBase: () => sessionBridge.baseUrl,
      getDevice: () => sessionBridge.device,
      refresh: async () => {
        const data = await dispatch(refreshTokens()).unwrap();
        return data?.token ?? null;
      },
    });
    void dispatch(restoreSession());
  }, [dispatch]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const locale = asLocale(user?.locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [user?.locale]);

  return children;
}

export function useSession() {
  const session = useAppSelector((state) => state.session);
  const dispatch = useAppDispatch();
  const signIn = useCallback(
    (identifier: string, password: string) => dispatch(login({ identifier, password })).unwrap(),
    [dispatch],
  );
  const signOut = useCallback(() => dispatch(logout()).unwrap(), [dispatch]);
  const openLock = useCallback(() => dispatch(unlock()).then((action) => {
    if (unlock.fulfilled.match(action)) return action.payload.result;
    return 'needs-password' as const;
  }), [dispatch]);
  const turnOnBiometric = useCallback(() => dispatch(enableBiometric()).unwrap(), [dispatch]);
  const turnOffBiometric = useCallback(() => dispatch(disableBiometric()).unwrap(), [dispatch]);
  const saveProfile = useCallback(
    (patch: { locale?: Locale; arabicIndicNumerals?: boolean }) => dispatch(updateProfile(patch)).unwrap(),
    [dispatch],
  );
  return {
    ready: session.ready,
    user: session.user,
    locale: asLocale(session.user?.locale),
    indic: session.user?.arabicIndicNumerals ?? false,
    baseUrl: session.baseUrl,
    token: session.token,
    fontsReady: session.fontsReady,
    locked: session.locked,
    biometricOn: session.biometricOn,
    biometricReady: session.biometricReady,
    login: signIn,
    logout: signOut,
    unlock: openLock,
    enableBiometric: turnOnBiometric,
    disableBiometric: turnOffBiometric,
    updateProfile: saveProfile,
  };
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
