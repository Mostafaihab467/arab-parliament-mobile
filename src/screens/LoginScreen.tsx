import { useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, apiBaseUrl } from '../api';
import { useI18n } from '../session';
import { colors } from '../theme';
import { Rise } from '../motion';
import { Button, Card, Field, Screen, T } from '../ui';

export function LoginScreen() {
  const { t, login, unlock, biometricReady, biometricOn } = useI18n();
  const [identifier, setIdentifier] = useState('ap.jo.01@ap.local');
  const [password, setPassword] = useState('ChangeMe!123');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const askedFinger = useRef(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await login(identifier, password);
    } catch (caught) {
      const message = caught instanceof ApiError ? caught.message : caught instanceof Error ? caught.message : t('retry');
      if (__DEV__) console.error('[login]', apiBaseUrl, caught);
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function openWithBiometric() {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const opened = await unlock();
      if (opened === 'opened') return;
      if (opened === 'cancelled') {
        setNote(t('biometricCancelled'));
        return;
      }
      if (!identifier || !password) {
        setNote(t('biometricNeedsPassword'));
        return;
      }
      await login(identifier, password);
    } catch (caught) {
      const message = caught instanceof ApiError ? caught.message : caught instanceof Error ? caught.message : t('retry');
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!biometricOn || askedFinger.current) return;
    askedFinger.current = true;
    void openWithBiometric();
  }, [biometricOn]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.greenDeep }}>
      <Screen>
        <View style={{ backgroundColor: colors.green, borderRadius: 20, padding: 20, marginBottom: 16, alignItems: 'center' }}>
          <Image source={require('../../assets/parliament-logo.png')} style={{ width: 92, height: 92, borderRadius: 46, backgroundColor: '#fff', marginBottom: 12 }} />
          <T weight="bold" size={28} color={colors.ivory}>{t('appName')}</T>
          <T color={colors.gold} style={{ marginTop: 4, textAlign: 'center' }}>القاهرة — شارع القصر العيني — مبنى رقم 110</T>
        </View>
        <Rise delay={80}>
          <Card>
            <Field label={t('identifier')} value={identifier} onChangeText={setIdentifier} />
            <Field label={t('password')} value={password} onChangeText={setPassword} secure />
            {__DEV__ ? <T color={colors.muted} size={12} style={{ marginBottom: 8 }}>{apiBaseUrl}</T> : null}
            {note ? <T color={colors.muted} size={14}>{note}</T> : null}
            {error ? <T color={colors.danger} size={14}>{error}</T> : null}
            <Button label={busy ? t('loading') : t('signIn')} onPress={() => void submit()} disabled={busy || !identifier || !password} />
            {biometricReady ? (
              <Button
                label={t('unlockWithBiometric')}
                kind="ghost"
                onPress={() => void openWithBiometric()}
                disabled={busy}
                icon={<Ionicons name="finger-print" size={22} color={colors.green} />}
              />
            ) : null}
          </Card>
        </Rise>
      </Screen>
    </SafeAreaView>
  );
}
