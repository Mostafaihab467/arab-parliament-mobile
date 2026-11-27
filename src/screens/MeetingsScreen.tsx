import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, openPdf } from '../api';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { Meeting, MeetingDetail } from '../types';
import { Rise } from '../motion';
import { Badge, Button, Card, LiveMark, Loading, Screen, T, useAppNav, useHeader, voteStateLabel } from '../ui';

export function MeetingsScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const [rows, setRows] = useState<Meeting[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await api<Meeting[]>('/meetings'));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useLiveRefresh(i18n.token, () => { void load(); });

  if (!rows && !error) return <Loading />;
  if (!rows && error) return <Loading error={error} onRetry={() => void load()} />;

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.ivory }}
      contentContainerStyle={{ padding: 16 }}
      data={[...(rows ?? [])].sort((a, b) => sittingRank(a) - sittingRank(b))}
      keyExtractor={(item) => item.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} tintColor={colors.green} />}
      ListEmptyComponent={<T color={colors.muted}>{i18n.t('empty')}</T>}
      renderItem={({ item, index }) => (
        <Rise delay={Math.min(index, 6) * 50}>
        <Pressable onPress={() => navigation.navigate('Meeting', { id: item.id })}>
          <Card gold={item.status === 'in_session'}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Badge label={i18n.text(item.statusName) || item.status} tone={item.liveState === 'open' ? 'green' : 'muted'} />
              {item.liveState === 'open' ? <LiveMark label={i18n.t('live')} /> : item.liveState === 'suspended' ? <Badge label={i18n.t('sittingSuspended')} tone="gold" /> : null}
            </View>
            <T weight="bold" size={18} style={{ marginTop: 8 }}>{i18n.text(item.title)}</T>
            <T color={colors.muted} size={14} style={{ marginTop: 4 }}>{i18n.text(item.body.name)}</T>
            <T color={colors.muted} size={14}>{i18n.when(item.startsAt)}{item.venueCity ? ` · ${item.venueCity}` : ''}</T>
          </Card>
        </Pressable>
        </Rise>
      )}
    />
  );
}

export function MeetingScreen({ route }: { route: { params: { id: string } } }) {
  const i18n = useI18n();
  const navigation = useAppNav();
  const [meeting, setMeeting] = useState<MeetingDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  useHeader(i18n.t('meetings'));

  const load = useCallback(async () => {
    try {
      setMeeting(await api<MeetingDetail>(`/meetings/${route.params.id}`));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, [route.params.id]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useLiveRefresh(i18n.token, () => { void load(); });
  if (!meeting && !error) return <Loading />;
  if (!meeting) return <Loading error={error} onRetry={() => void load()} />;

  const shared = meeting.agenda?.items.flatMap((item) => item.documents) ?? [];

  return (
    <Screen>
      <Rise>
      <Card gold>
        <T weight="bold" size={22}>{i18n.text(meeting.title)}</T>
        <T color={colors.muted} style={{ marginTop: 6 }}>{i18n.text(meeting.body.name)} · {i18n.text(meeting.statusName)}</T>
        <T color={colors.muted} size={14}>{i18n.when(meeting.startsAt)} – {i18n.when(meeting.endsAt)}</T>
        <T size={14} style={{ marginTop: 4 }}>{i18n.text(meeting.venueName)}{meeting.venueCity ? ` · ${meeting.venueCity}` : ''}</T>
        <T size={14} color={colors.green} style={{ marginTop: 10 }}>{i18n.t('noVideo')}</T>
        {meeting.liveState === 'open' ? <LiveMark label={i18n.t('live')} /> : null}
        <HallEntry meeting={meeting} />
      </Card>
      </Rise>

      <Rise delay={80}>
      <T weight="bold" size={18} style={{ marginBottom: 8 }}>{i18n.t('sharedDocs')}</T>
      {shared.length === 0 ? <T color={colors.muted} style={{ marginBottom: 12 }}>{i18n.t('noItems')}</T> : shared.map((doc) => (
        <Card key={doc.id}>
          <Pressable onPress={() => navigation.navigate('Document', { id: doc.id })}>
            <Badge label={doc.mimeType?.includes('pdf') ? 'PDF' : i18n.t('sharedDocs')} tone="gold" />
            <T weight="semi" style={{ marginTop: 8 }}>{i18n.text(doc.title)}</T>
            <T color={colors.muted} size={13}>{doc.referenceNo}</T>
            <T color={colors.green} size={13} style={{ marginTop: 4 }}>{i18n.t('openShared')}</T>
          </Pressable>
          {doc.hasFile ? <Button label={i18n.t('openFile')} kind="ghost" onPress={() => void openPdf(`/documents/${doc.id}/file`, doc.referenceNo || doc.id)} /> : null}
        </Card>
      ))}
      </Rise>

      <T weight="bold" size={18} style={{ marginBottom: 8 }}>{i18n.t('agenda')}</T>
      {meeting.agenda?.items.length ? meeting.agenda.items.map((item) => (
        <Card key={item.id}>
          <T weight="semi">{i18n.n(item.position)}. {i18n.text(item.title)}</T>
          {item.documents.map((doc) => (
            <Pressable key={doc.id} onPress={() => navigation.navigate('Document', { id: doc.id })}>
              <T color={colors.green} size={14} style={{ marginTop: 6 }}>{i18n.text(doc.title)}</T>
            </Pressable>
          ))}
        </Card>
      )) : <T color={colors.muted} style={{ marginBottom: 12 }}>{i18n.t('noItems')}</T>}

      <T weight="bold" size={18} style={{ marginBottom: 8 }}>{i18n.t('votesOnAgenda')}</T>
      {meeting.votes.length === 0 ? <T color={colors.muted} style={{ marginBottom: 12 }}>{i18n.t('noItems')}</T> : meeting.votes.map((vote) => (
        <Pressable key={vote.id} onPress={() => navigation.navigate('Vote', { id: vote.id })}>
          <Card>
            <Badge label={voteStateLabel(vote.state, i18n.t)} tone={vote.state === 'open' ? 'green' : 'gold'} />
            <T weight="semi" style={{ marginTop: 8 }}>{i18n.text(vote.question)}</T>
          </Card>
        </Pressable>
      ))}

      {meeting.decisions.length > 0 ? <T weight="bold" size={18} style={{ marginBottom: 8 }}>{i18n.t('decisions')}</T> : null}
      {meeting.decisions.map((item) => (
        <Card key={item.id}>
          <T weight="semi">{item.number}</T>
          <T style={{ marginTop: 4 }}>{i18n.text(item.title)}</T>
          <T color={colors.muted} size={14} style={{ marginTop: 4 }}>{i18n.text(item.bodyText)}</T>
        </Card>
      ))}
    </Screen>
  );
}

function sittingRank(item: { liveState: string | null; invited?: boolean }) {
  if (item.liveState === 'open' && item.invited) return 0;
  if (item.liveState === 'open') return 1;
  if (item.invited && item.liveState === 'suspended') return 2;
  if (item.invited) return 3;
  return 4;
}

function HallEntry({ meeting }: { meeting: MeetingDetail }) {
  const i18n = useI18n();
  const navigation = useAppNav();
  const staff = i18n.can('meetings.manage') || i18n.can('attendance.manage');
  if (meeting.liveState === 'open' && meeting.liveSessionId && (meeting.invited || staff)) {
    return <Button label={i18n.t('openSitting')} onPress={() => navigation.navigate('Live', { sessionId: meeting.liveSessionId! })} />;
  }
  if (meeting.liveState === 'suspended') return <T color={colors.muted} size={14} style={{ marginTop: 10 }}>{i18n.t('sittingRaised')}</T>;
  if (meeting.liveState === 'open') return <T color={colors.danger} size={14} style={{ marginTop: 10 }}>{i18n.t('notInvited')}</T>;
  if (meeting.liveState === 'closed') return <T color={colors.muted} size={14} style={{ marginTop: 10 }}>{i18n.t('closedSitting')}</T>;
  return <T color={colors.muted} size={14} style={{ marginTop: 10 }}>{i18n.t('notStarted')}</T>;
}
