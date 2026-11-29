import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '../api';
import { asList } from '../format';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { Decision, Flag, Instrument, Locale, PageResult } from '../types';
import { Button, Card, Named, Screen, T, useAppNav } from '../ui';

export function MoreScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void Promise.all([api<PageResult<Decision>>('/decisions'), api<PageResult<Instrument>>('/instruments'), api<Flag[]>('/flags')])
      .then(([nextDecisions, nextInstruments, nextFlags]) => {
        setDecisions(asList<Decision>(nextDecisions));
        setInstruments(asList<Instrument>(nextInstruments));
        setFlags(asList<Flag>(nextFlags));
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
  }, []);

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

  return (
    <Screen>
      <Card gold>
        <Named name={i18n.text(i18n.user?.fullName)} photo={i18n.user?.photoUrl} iso2={i18n.user?.state?.iso2} size={22} />
        <T color={colors.muted}>{i18n.user?.memberNumber || i18n.user?.roles.join(' · ')}</T>
        {i18n.user?.demoAccount ? <T size={13} color={colors.gold} style={{ marginTop: 6 }}>{i18n.t('development')}</T> : null}
      </Card>
      {error ? <T color={colors.danger} style={{ marginBottom: 8 }}>{error}</T> : null}
      <Card>
        <T weight="bold">{i18n.t('language')}</T>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {(['ar', 'en', 'fr'] as const).map((locale) => (
            <Pressable key={locale} disabled={busy} onPress={() => void save({ locale })} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: i18n.locale === locale ? colors.green : colors.ivory, borderWidth: 1, borderColor: colors.line }}>
              <T size={13} weight="semi" color={i18n.locale === locale ? colors.ivory : colors.ink}>{i18n.t(locale === 'ar' ? 'arabic' : locale === 'en' ? 'english' : 'french')}</T>
            </Pressable>
          ))}
        </View>
        <Button
          label={`${i18n.t('indicNumerals')}: ${i18n.indic ? i18n.t('on') : i18n.t('off')}`}
          kind="ghost"
          disabled={busy}
          onPress={() => void save({ arabicIndicNumerals: !i18n.indic })}
        />
      </Card>
      <Button label={i18n.t('members')} kind="ghost" onPress={() => navigation.navigate('Members')} />
      <Button label={i18n.t('documents')} kind="ghost" onPress={() => navigation.navigate('Documents')} />
      <Button label={i18n.t('notifications')} kind="ghost" onPress={() => navigation.navigate('Notifications')} />
      <T weight="bold" size={18} style={{ marginVertical: 8 }}>{i18n.t('questions')}</T>
      {instruments.length === 0 ? <T color={colors.muted}>{i18n.t('empty')}</T> : instruments.map((item) => (
        <Card key={item.id}>
          <T size={13} color={colors.gold} weight="semi">{item.referenceNo}</T>
          <T weight="semi">{i18n.text(item.title)}</T>
          <T color={colors.muted} size={14} style={{ marginTop: 4 }}>{item.bodyText}</T>
        </Card>
      ))}
      <T weight="bold" size={18} style={{ marginVertical: 8 }}>{i18n.t('decisions')}</T>
      {decisions.map((item) => (
        <Card key={item.id}>
          <T weight="semi">{item.number} · {i18n.text(item.title)}</T>
          {item.committeeText ? <T color={colors.muted} size={14}>نص اللجنة: {item.committeeText}</T> : null}
          <T color={colors.muted} size={14}>{i18n.text(item.bodyText)}</T>
          {(item.number ?? '').includes('DEMO') || i18n.text(item.title).includes('تجريب') ? <T size={12} color={colors.gold} style={{ marginTop: 4 }}>{i18n.t('sampleCopy')}</T> : null}
        </Card>
      ))}
      <T weight="bold" size={18} style={{ marginVertical: 8 }}>{i18n.t('flags')}</T>
      {flags.map((flag) => (
        <Card key={flag.code}>
          <T weight="semi">{flag.code}</T>
          <T color={flag.enabled ? colors.ok : colors.muted}>{flag.enabled ? i18n.t('on') : i18n.t('off')}</T>
          {flag.prerequisite ? <T size={12} color={colors.muted}>{flag.prerequisite}</T> : null}
        </Card>
      ))}
      <Button label={i18n.t('signOut')} kind="danger" onPress={() => void i18n.logout()} />
    </Screen>
  );
}
