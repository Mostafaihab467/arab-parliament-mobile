import { useCallback, useLayoutEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { api, savePdfToDownloads } from '../api';
import { asList, meetingStatusBadgeLabel } from '../format';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { useAppDispatch, useAppSelector } from '../store';
import { meetingsSaved } from '../store/catalogSlice';
import { colors } from '../theme';
import type { CirculatedProgramme, Meeting, MeetingDetail, VoteSummary } from '../types';
import { Rise } from '../motion';
import { HallHeroBanner } from '../HallHeroBanner';
import { hallImageSource } from '../hallImagery';
import { ActionCell, ActionRow, Badge, Button, Card, CompactButton, DocChip, EnterLiveCta, Field, InsetPanel, Loading, MemberAppHeader, Screen, T, useAppNav, useContentFrame, voteStateLabel } from '../ui';
import { clockLabel, MeetingCalendar, sittingKindLabel, sittingKindOf, sittingRank } from './meetingParts';

export function MeetingsScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const dispatch = useAppDispatch();
  const rows = useAppSelector((state) => state.catalog.meetings);
  const programmes = useAppSelector((state) => state.catalog.programmes);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [kind, setKind] = useState<string | null>(null);
  const { frame } = useContentFrame();

  const load = useCallback(async () => {
    try {
      const [meetings, circulated] = await Promise.all([
        api<Meeting[]>('/meetings'),
        api<CirculatedProgramme[]>('/programmes/circulated').catch(() => [] as CirculatedProgramme[]),
      ]);
      dispatch(meetingsSaved({
        rows: asList<Meeting>(meetings),
        programmes: asList<CirculatedProgramme>(circulated),
      }));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, [dispatch]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));
  useLiveRefresh(i18n.token, (name) => {
    if (name === 'session.changed' || name === 'session.ended' || name === 'vote.opened' || name === 'vote.closed' || name === 'hub.reconnected' || name === 'app.active') {
      void load();
    }
  });

  if (!rows) return <Loading error={error} onRetry={() => void load()} />;

  const filters: { id: string | null; label: string }[] = [
    { id: null, label: i18n.t('allStates') },
    { id: 'regular', label: i18n.t('sittingRegular') },
    { id: 'procedural', label: i18n.t('sittingProcedural') },
    { id: 'emergency', label: i18n.t('sittingEmergency') },
    { id: 'hearing', label: i18n.t('sittingHearing') },
  ];
  const shown = [...(rows ?? [])]
    .filter((item) => !day || (item.startsAt ?? '').slice(0, 10) === day)
    .filter((item) => !kind || sittingKindOf(item.sittingKind) === kind)
    .sort((a, b) => sittingRank(a) - sittingRank(b));

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={[{ padding: 16 }, frame]}
      data={shown}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={(
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Pressable
              onPress={() => setCalendarOpen((open) => !open)}
              accessibilityLabel={i18n.t('calendar')}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: calendarOpen || day ? colors.green : colors.card,
                borderWidth: 1,
                borderColor: colors.line,
              }}
            >
              <Ionicons name={calendarOpen ? 'calendar' : 'calendar-outline'} size={20} color={calendarOpen || day ? colors.ivory : colors.ink} />
            </Pressable>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center' }}>
              {filters.map((item) => {
                const active = kind === item.id;
                return (
                  <Pressable
                    key={item.id ?? 'all'}
                    onPress={() => setKind(item.id)}
                    style={{ marginEnd: 8, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: active ? colors.green : colors.card, borderWidth: 1, borderColor: colors.line }}
                  >
                    <T size={13} weight="semi" color={active ? colors.ivory : colors.ink}>{item.label}</T>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
          {calendarOpen ? <MeetingCalendar meetings={rows ?? []} selected={day} onSelect={setDay} /> : null}
          <T color={colors.muted} size={12} style={{ marginBottom: 8 }}>{i18n.t('ordinaryCalendar')}</T>
        </>
      )}
      ListFooterComponent={programmes.length > 0 ? (
        <Card style={{ marginTop: 8 }}>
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
      ) : undefined}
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
