import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { api, apiBaseUrl, deviceUuid, ensureApiBase, raw } from '../api';
import { invalidateHomeCache } from '../homeCache';
import { emitCatalogClear } from './catalogBridge';
import { stopLiveHub, warmLiveHub } from '../live';
import { startSessionAlerts, stopSessionAlerts } from '../push';
import { biometricAvailable, promptFingerprint, readStore, writeStore } from '../storage';
import type { Locale, User } from '../types';

type SavedSession = { accessToken: string; refreshToken: string };

export const sessionBridge = {
  token: null as string | null,
  refreshToken: null as string | null,
  baseUrl: apiBaseUrl.replace(/\/$/, ''),
  device: '',
  biometric: false,
};

function host() {
  return apiBaseUrl.replace(/\/$/, '');
}

type AuthTokens = { accessToken: string; refreshToken: string; user: User };

/** Login and refresh return `{ data: { accessToken, ... } }`. */
function authTokens(body: AuthTokens | { data?: AuthTokens | null }): AuthTokens {
  if (body && typeof body === 'object' && 'data' in body && body.data?.accessToken) return body.data;
  return body as AuthTokens;
}

function publish(next: { token: string | null; refreshToken: string | null }) {
  const base = host();
  sessionBridge.token = next.token;
  sessionBridge.refreshToken = next.refreshToken;
  sessionBridge.baseUrl = base;
  if (next.token && next.refreshToken) {
    void warmLiveHub(next.token);
    void startSessionAlerts(base, next.token, next.refreshToken);
  } else {
    void stopLiveHub();
    void stopSessionAlerts();
  }
  return base;
}

async function persistSession(saved: SavedSession) {
  try {
    await writeStore('ap.session', null);
  } catch {
    // A missing key is already clear.
  }
  await writeStore('ap.session', JSON.stringify(saved));
}

type Restored = {
  ready: true;
  locked: boolean;
  biometricOn: boolean;
  biometricReady: boolean;
  baseUrl: string;
  deviceId: string;
  user: User | null;
  token: string | null;
  refreshToken: string | null;
};

export const restoreSession = createAsyncThunk('session/restore', async (): Promise<Restored> => {
  await ensureApiBase();
  const storedDevice = deviceUuid(await readStore('ap.device'));
  sessionBridge.device = storedDevice;
  await writeStore('ap.device', storedDevice);
  const base = host();
  sessionBridge.baseUrl = base;
  sessionBridge.token = null;
  sessionBridge.refreshToken = null;
  const canBiometric = await biometricAvailable();
  const bio = await readStore('ap.biometric');
  const biometricOn = bio === '1' && canBiometric;
  sessionBridge.biometric = biometricOn;
  const blank = { ready: true as const, biometricOn, biometricReady: canBiometric, baseUrl: base, deviceId: storedDevice, user: null, token: null, refreshToken: null };
  if (biometricOn) return { ...blank, locked: true };
  const rawSession = await readStore('ap.session');
  if (rawSession) {
    try {
      const saved = JSON.parse(rawSession) as SavedSession;
      const me = await raw<User>('/me', { token: saved.accessToken, base, device: storedDevice });
      publish({ token: saved.accessToken, refreshToken: saved.refreshToken });
      return { ...blank, locked: false, user: me, token: saved.accessToken, refreshToken: saved.refreshToken };
    } catch (error) {
      if (__DEV__) console.error('[session] saved login failed', base, error);
      await writeStore('ap.session', null);
    }
  }
  return { ...blank, locked: false };
});

export const login = createAsyncThunk(
  'session/login',
  async (input: { identifier: string; password: string }) => {
    await ensureApiBase();
    const base = host();
    const data = authTokens(await raw<AuthTokens | { data?: AuthTokens | null }>('/auth/login', {
      method: 'POST',
      base,
      device: sessionBridge.device,
      body: { email: input.identifier.trim(), password: input.password },
    }));
    publish({ token: data.accessToken, refreshToken: data.refreshToken });
    await persistSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    let biometricOn = sessionBridge.biometric;
    if (sessionBridge.biometric) {
      await writeStore('ap.biometric', '1');
      biometricOn = true;
    } else if (await biometricAvailable()) {
      const finger = await promptFingerprint('ضع إصبعك لتفعيل الدخول بالبصمة');
      if (finger === 'ok') {
        sessionBridge.biometric = true;
        await writeStore('ap.biometric', '1');
        biometricOn = true;
      }
    }
    return { user: data.user, token: data.accessToken, refreshToken: data.refreshToken, baseUrl: base, biometricOn };
  },
);

export const unlock = createAsyncThunk('session/unlock', async () => {
  const finger = await promptFingerprint('ضع إصبعك لفتح البرلمان العربي');
  if (finger !== 'ok') return { result: 'cancelled' as const };
  sessionBridge.biometric = true;
  const rawSession = await readStore('ap.session');
  if (!rawSession) return { result: 'needs-password' as const };
  try {
    const saved = JSON.parse(rawSession) as SavedSession;
    await ensureApiBase();
    const base = host();
    const me = await raw<User>('/me', { token: saved.accessToken, base, device: sessionBridge.device });
    publish({ token: saved.accessToken, refreshToken: saved.refreshToken });
    await writeStore('ap.biometric', '1');
    return { result: 'opened' as const, user: me, token: saved.accessToken, refreshToken: saved.refreshToken, baseUrl: base };
  } catch {
    return { result: 'needs-password' as const };
  }
});

export const enableBiometric = createAsyncThunk('session/enableBiometric', async () => {
  if (!sessionBridge.token || !sessionBridge.refreshToken) return false;
  if (!await biometricAvailable()) return false;
  const finger = await promptFingerprint('ضع إصبعك لتفعيل الدخول بالبصمة');
  if (finger !== 'ok') return false;
  sessionBridge.biometric = true;
  await writeStore('ap.biometric', '1');
  return true;
});

export const disableBiometric = createAsyncThunk('session/disableBiometric', async () => {
  sessionBridge.biometric = false;
  await writeStore('ap.biometric', null);
});

export const logout = createAsyncThunk('session/logout', async () => {
  invalidateHomeCache();
  emitCatalogClear();
  const current = { token: sessionBridge.token, baseUrl: sessionBridge.baseUrl };
  publish({ token: null, refreshToken: null });
  await writeStore('ap.session', null);
  if (current.token) {
    try {
      await raw('/auth/logout', { method: 'POST', token: current.token, base: current.baseUrl, device: sessionBridge.device });
    } catch {
      // The local session is already cleared.
    }
  }
});

export const updateProfile = createAsyncThunk(
  'session/updateProfile',
  async (patch: { locale?: Locale; arabicIndicNumerals?: boolean }) => api<User>('/me', { method: 'PATCH', body: patch }),
);

export const refreshTokens = createAsyncThunk('session/refresh', async () => {
  if (!sessionBridge.refreshToken) return null;
  try {
    const data = authTokens(await raw<AuthTokens | { data?: AuthTokens | null }>('/auth/refresh', {
      method: 'POST',
      base: sessionBridge.baseUrl,
      device: sessionBridge.device,
      body: { refreshToken: sessionBridge.refreshToken },
    }));
    publish({ token: data.accessToken, refreshToken: data.refreshToken });
    await persistSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    return { user: data.user, token: data.accessToken, refreshToken: data.refreshToken, baseUrl: host() };
  } catch {
    return null;
  }
});

type SessionState = {
  ready: boolean;
  user: User | null;
  baseUrl: string;
  token: string | null;
  refreshToken: string | null;
  fontsReady: boolean;
  locked: boolean;
  biometricOn: boolean;
  biometricReady: boolean;
  deviceId: string;
};

const initialState: SessionState = {
  ready: false,
  user: null,
  baseUrl: host(),
  token: null,
  refreshToken: null,
  fontsReady: false,
  locked: false,
  biometricOn: false,
  biometricReady: false,
  deviceId: '',
};

const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {
    fontsReadySet(state, action: PayloadAction<boolean>) {
      state.fontsReady = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(restoreSession.fulfilled, (state, action) => {
        Object.assign(state, action.payload);
      })
      .addCase(login.fulfilled, (state, action) => {
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.refreshToken = action.payload.refreshToken;
        state.baseUrl = action.payload.baseUrl;
        state.biometricOn = action.payload.biometricOn;
        state.locked = false;
      })
      .addCase(unlock.fulfilled, (state, action) => {
        if (action.payload.result !== 'opened') return;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.refreshToken = action.payload.refreshToken;
        state.baseUrl = action.payload.baseUrl;
        state.locked = false;
        state.biometricOn = true;
      })
      .addCase(enableBiometric.fulfilled, (state, action) => {
        if (action.payload) state.biometricOn = true;
      })
      .addCase(disableBiometric.fulfilled, (state) => {
        state.biometricOn = false;
      })
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.refreshToken = null;
        state.locked = false;
      })
      .addCase(updateProfile.fulfilled, (state, action) => {
        state.user = action.payload;
      })
      .addCase(refreshTokens.fulfilled, (state, action) => {
        if (!action.payload) return;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.refreshToken = action.payload.refreshToken;
        state.baseUrl = action.payload.baseUrl;
      });
  },
});

export const { fontsReadySet } = sessionSlice.actions;
export const sessionReducer = sessionSlice.reducer;
