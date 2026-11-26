import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, apiBaseUrl } from '../api';
import { useI18n } from '../session';
import { colors } from '../theme';
import { Rise } from '../motion';
import { Button, Card, Field, Screen, T } from '../ui';

const DEMOS = [
  { key: 'memberDemo' as const, identifier: 'AP4-AE-03' },
  { key: 'presidentDemo' as const, identifier: 'saad.otaibi@demo.arabparliament.local' },
  { key: 'secretariatDemo' as const, identifier: 'secretariat@demo.arabparliament.local' },
  { key: 'operatorDemo' as const, identifier: 'operator@demo.arabparliament.local' },
];

export function LoginScreen() {
  const { t, login } = useI18n();
  const [identifier, setIdentifier] = useState('AP4-AE-03');
  const [password, setPassword] = useState('Parliament#2026');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.greenDeep }}>
      <Screen>
        <View style={{ backgroundColor: colors.green, borderRadius: 20, padding: 20, marginBottom: 16 }}>
          <View style={{ width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderColor: colors.gold, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <T weight="bold" size={22} color={colors.gold}>ع</T>
          </View>
          <T weight="bold" size={28} color={colors.ivory}>{t('appName')}</T>
          <T color={colors.gold} style={{ marginTop: 4 }}>{t('development')}</T>
        </View>
        <Rise delay={80}>
        <Card>
          <T color={colors.muted} size={14}>{t('demoNote')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            {DEMOS.map((demo) => {
              const selected = identifier === demo.identifier;
              return (
                <Pressable
                  key={demo.identifier}
                  onPress={() => setIdentifier(demo.identifier)}
                  style={{
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: selected ? colors.green : colors.line,
                    backgroundColor: selected ? colors.green : colors.ivory,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                  }}
                >
                  <T size={13} weight="semi" color={selected ? colors.ivory : colors.green}>{t(demo.key)}</T>
                </Pressable>
              );
            })}
          </View>
          <View style={{ height: 14 }} />
          <Field label={t('identifier')} value={identifier} onChangeText={setIdentifier} />
          <Field label={t('password')} value={password} onChangeText={setPassword} secure />
          {__DEV__ ? <T color={colors.muted} size={12} style={{ marginBottom: 8 }}>{apiBaseUrl}</T> : null}
          {error ? <T color={colors.danger} size={14}>{error}</T> : null}
          <Button label={busy ? t('loading') : t('signIn')} onPress={() => void submit()} disabled={busy || !identifier || !password} />
        </Card>
        </Rise>
      </Screen>
    </SafeAreaView>
  );
}
