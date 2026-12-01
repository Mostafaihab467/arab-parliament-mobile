import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../session';
import { colors } from '../theme';
import { useTheme } from '../themeMode';
import type { Locale } from '../types';
import { Button, Card, MemberAppHeader, Screen, T } from '../ui';

export function MoreScreen() {
  const i18n = useI18n();
  const { scheme, setScheme } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(patch: { locale?: Locale; arabicIndicNumerals?: boolean }) {
    setBusy(true);
    setError(null);
    try {
      await i18n.updateProfile(patch);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function toggleBiometric() {
    setBusy(true);
    setError(null);
    try {
      if (i18n.biometricOn) await i18n.disableBiometric();
      else await i18n.enableBiometric();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <MemberAppHeader
        showBack
        safeTop
        bleed={false}
        badge={i18n.text(i18n.user?.state?.name) || undefined}
      />
      <Screen>
        {error ? <T color={colors.danger} style={{ marginBottom: 8 }}>{error}</T> : null}
        <Card>
          <T weight="bold">{i18n.t('language')}</T>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {(['ar', 'en', 'fr'] as const).map((locale) => {
              const selected = i18n.locale === locale;
              return (
                <Pressable
                  key={locale}
                  disabled={busy}
                  onPress={() => void save({ locale })}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    paddingVertical: 12,
                    borderRadius: 12,
                    backgroundColor: selected ? colors.green : colors.insetBg,
                    borderWidth: 1,
                    borderColor: selected ? colors.green : colors.line,
                  }}
                >
                  <T size={13} weight="semi" color={selected ? colors.ivory : colors.ink}>
                    {i18n.t(locale === 'ar' ? 'arabic' : locale === 'en' ? 'english' : 'french')}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </Card>
        <Card>
          <T weight="bold">{i18n.t('appearance')}</T>
          <SettingRow
            icon={scheme === 'dark' ? 'moon' : 'moon-outline'}
            label={i18n.t('darkTheme')}
            value={scheme === 'dark' ? i18n.t('on') : i18n.t('off')}
            onPress={() => setScheme(scheme === 'dark' ? 'light' : 'dark')}
          />
          <SettingRow
            icon="keypad-outline"
            label={i18n.t('indicNumerals')}
            value={i18n.indic ? i18n.t('on') : i18n.t('off')}
            disabled={busy}
            last
            onPress={() => void save({ arabicIndicNumerals: !i18n.indic })}
          />
        </Card>
        {i18n.biometricReady ? (
          <Card>
            <SettingRow
              icon="finger-print-outline"
              label={i18n.t('biometric')}
              value={i18n.biometricOn ? i18n.t('on') : i18n.t('off')}
              disabled={busy}
              last
              onPress={() => void toggleBiometric()}
            />
          </Card>
        ) : null}
        <Button label={i18n.t('signOut')} kind="danger" onPress={() => void i18n.logout()} />
      </Screen>
    </View>
  );
}

function SettingRow({
  icon,
  label,
  value,
  onPress,
  disabled,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  onPress: () => void;
  disabled?: boolean;
  last?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.line,
      }}
    >
      <View style={{
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.insetBg,
      }}>
        <Ionicons name={icon} size={22} color={colors.gold} />
      </View>
      <T weight="semi" size={15} style={{ flex: 1 }}>{label}</T>
      <T size={13} weight="semi" color={colors.muted}>{value}</T>
    </Pressable>
  );
}
