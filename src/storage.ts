import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

type StoreOptions = { requireAuthentication?: boolean; authenticationPrompt?: string };

function secureOptions(options?: StoreOptions): SecureStore.SecureStoreOptions | undefined {
  if (!options?.requireAuthentication) return undefined;
  return {
    requireAuthentication: true,
    authenticationPrompt: options.authenticationPrompt ?? 'ضع إصبعك لفتح البرلمان العربي',
    ...(Platform.OS === 'ios' ? { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY } : {}),
  };
}

export async function promptFingerprint(prompt: string): Promise<'ok' | 'cancel'> {
  if (Platform.OS === 'web') return 'cancel';
  const options: SecureStore.SecureStoreOptions = {
    requireAuthentication: true,
    authenticationPrompt: prompt,
  };
  try {
    const existing = await SecureStore.getItemAsync('ap.bio.gate', options);
    if (existing === '1') return 'ok';
    await SecureStore.setItemAsync('ap.bio.gate', '1', options);
    return 'ok';
  } catch {
    return 'cancel';
  }
}

export async function readStore(key: string, options?: StoreOptions): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return await AsyncStorage.getItem(key);
    return await SecureStore.getItemAsync(key, secureOptions(options));
  } catch (error) {
    if (options?.requireAuthentication) throw error;
    return null;
  }
}

export async function writeStore(key: string, value: string | null, options?: StoreOptions): Promise<void> {
  if (Platform.OS === 'web') {
    if (value == null) await AsyncStorage.removeItem(key);
    else await AsyncStorage.setItem(key, value);
    return;
  }
  if (value == null) await SecureStore.deleteItemAsync(key);
  else await SecureStore.setItemAsync(key, value, secureOptions(options));
}

export async function biometricAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return await SecureStore.canUseBiometricAuthentication();
  } catch {
    return false;
  }
}
