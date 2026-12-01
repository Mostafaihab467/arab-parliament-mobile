import { useCallback, useLayoutEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { api, savePdfToDownloads } from '../api';
import { asList, meetingStatusBadgeLabel } from '../format';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { CirculatedProgramme, Meeting, MeetingDetail, VoteSummary } from '../types';
import { Rise } from '../motion';
import { HallHeroBanner } from '../HallHeroBanner';
import { hallImageSource } from '../hallImagery';
import { ActionCell, ActionRow, Badge, Button, Card, CompactButton, DocChip, EnterLiveCta, Field, InsetPanel, Loading, MemberAppHeader, Screen, SectionHeader, T, useAppNav, useContentFrame, voteStateLabel } from '../ui';
import { clockLabel, MeetingCalendar, sittingKindLabel, sittingRank } from './meetingParts';

export function MeetingsScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const [rows, setRows] = useState<Meeting[] | null>(null);
  const [programmes, setProgrammes] = useState<CirculatedProgramme[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const { frame } = useContentFrame();

  const load = useCallback(async () => {
    try {
      const [meetings, circulated] = await Promise.all([
        api<Meeting[]>('/meetings'),
        api<CirculatedProgramme[]>('/programmes/circulated').catch(() => [] as CirculatedProgramme[]),
      ]);
      setRows(asList<Meeting>(meetings));
      setProgrammes(asList<CirculatedProgramme>(circulated));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));
  useLiveRefresh(i18n.token, (name) => {
    if (name === 'session.changed' || name === 'session.ended' || name === 'vote.opened' || name === 'vote.closed' || name === 'hub.reconnected' || name === 'app.active') {
      void load();
    }
  });

  if (!rows && !error) return <Loading />;
  if (!rows && error) return <Loading error={error} onRetry={() => void load()} />;

  const shown = [...(rows ?? [])]
    .filter((item) => !day || (item.startsAt ?? '').slice(0, 10) === day)
    .sort((a, b) => sittingRank(a) - sittingRank(b));

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={[{ padding: 16 }, frame]}
      data={shown}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={(
        <>
          <SectionHeader
            title={i18n.t('meetings')}
            trailing={(
              <T size={12} color={colors.muted} weight="semi">
                {new Date().toLocaleDateString(i18n.locale === 'ar' ? 'ar' : i18n.locale, { day: 'numeric', month: 'short', year: 'numeric' })}
              </T>
            )}
          />
          {programmes.length > 0 ? (
            <Card style={{ marginBottom: 12 }}>
              <T weight="bold">{i18n.t('meetingsProgramme')}</T>
              <T color={colors.muted} size={13} style={{ marginTop: 4 }}>{i18n.t('programmeCirculated')}</T>
              {programmes.map((prog) => (
                <View key={prog.id} style={{ marginTop: 10 }}>
                  <T weight="semi" color={colors.gold}>{i18n.fill('programmeVersion', { no: i18n.n(prog.versionNo) })} · {i18n.t('meetings')} {i18n.n(prog.sessionNumber)}</T>
                  {(prog.meetings ?? []).map((m) => (
                    <Pressable key={m.id} onPress={() => navigation.navigate('Meeting', { id: m.id })} style={{ marginTop: 6 }}>
                      <T size={14}>{i18n.text(m.bodyName)} · {i18n.text(m.title)}</T>
                      <T color={colors.muted} size={12}>{i18n.when(m.startsAt)}</T>
                    </Pressable>
                  ))}
                </View>
              ))}
            </Card>
          ) : null}
          <MeetingCalendar meetings={rows ?? []} selected={day} onSelect={setDay} />
          <T color={colors.muted} size={12} style={{ marginTop: 8, marginBottom: 8 }}>{i18n.t('ordinaryCalendar')}</T>
        </>
      )}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} tintColor={colors.green} />}
      ListEmptyComponent={<T color={colors.muted}>{i18n.t('empty')}</T>}
      renderItem={({ item, index }) => (
        <Rise delay={Math.min(index, 6) * 50}>
        <Pressable onPress={() => navigation.navigate('Meeting', { id: item.id })}>
          <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 10, marginBottom: 4 }}>
            <View style={{ width: 58, alignItems: 'flex-end', paddingTop: 16 }}>
              <T weight="bold" size={14}>{clockLabel(item.startsAt)}</T>
              <T size={12} color={colors.muted}>{clockLabel(item.endsAt)}</T>
            </View>
            <View style={{ width: 14, alignItems: 'center', paddingTop: 18 }}>
              <View style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                borderWidth: 2,
                borderColor: item.liveState === 'open' ? '#1F6B4A' : colors.green,
                backgroundColor: item.liveState === 'open' ? '#1F6B4A' : colors.card,
              }} />
              <View style={{ width: 2, flex: 1, backgroundColor: colors.line, marginTop: 4 }} />
            </View>
            <Card live={item.liveState === 'open'} style={{ flex: 1, marginBottom: 8 }}>
              <T weight="bold" size={16}>{i18n.text(item.title)}</T>
              <T color={colors.muted} size={13} style={{ marginTop: 4 }}>{i18n.text(item.body.name)} · {i18n.text(item.venueName)}</T>
              <T color={colors.muted} size={12} style={{ marginTop: 4 }}>{sittingKindLabel(i18n.t, item.sittingKind)}</T>
            </Card>
          </View>
        </Pressable>
        </Rise>
      )}
    />
  );
}
