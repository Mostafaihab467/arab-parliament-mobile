import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { HomePayload, NewsItem } from '../types';
import { Badge, Button, Card, LiveMark, Loading, Named, T, useAppNav } from '../ui';

export function HomeScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const [home, setHome] = useState<HomePayload | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [nextHome, nextNews] = await Promise.all([api<HomePayload>('/home'), api<NewsItem[]>('/news')]);
      setHome(nextHome);
      setNews(nextNews);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => void load(), 8000);
    return () => clearInterval(timer);
  }, [load]));

  useLiveRefresh(i18n.token, (name) => {
    void load();
    if (name === 'notification.created') setBanner(i18n.t('newNotice'));
  });

  if (!home && !error) return <Loading />;
  if (!home && error) return <ScrollView contentContainerStyle={{ padding: 24 }}><T color={colors.danger}>{error}</T><Button label={i18n.t('retry')} onPress={() => void load()} /></ScrollView>;

  const name = i18n.text(i18n.user?.fullName);
  const honorific = i18n.text(i18n.user?.honorific);
  const state = i18n.text(i18n.user?.state?.name);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.ivory }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} tintColor={colors.green} />}
    >
      <T size={13} color={colors.gold} weight="semi">{i18n.t('greeting')}</T>
      <Named name={name} photo={i18n.user?.photoUrl} size={26} />
      <T color={colors.muted} style={{ marginBottom: 14 }}>{[honorific, state, i18n.user?.memberNumber].filter(Boolean).join(' · ')}</T>

      {banner ? (
        <Pressable onPress={() => { setBanner(null); navigation.navigate('Notifications'); }}>
          <Card gold>
            <T weight="semi" color={colors.green}>{banner}</T>
          </Card>
        </Pressable>
      ) : null}

      {(home?.sittings?.length ?? 0) > 0 ? (
        <>
          <T weight="bold" size={18} style={{ marginBottom: 8 }}>{i18n.t('sittingsNow')}</T>
          {[...(home?.sittings ?? [])].sort((a, b) => sittingOrder(a) - sittingOrder(b)).map((sitting) => {
            const staff = i18n.can('meetings.manage') || i18n.can('attendance.manage');
            const enter = sitting.state === 'open' && (sitting.invited || staff);
            return (
            <Card gold={sitting.state === 'open'} key={sitting.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                {sitting.state === 'open' ? <LiveMark label={i18n.t('live')} /> : <Badge label={sitting.state === 'suspended' ? i18n.t('sittingSuspended') : i18n.t('sittingClosed')} tone="gold" />}
              </View>
              <T weight="bold" size={20} style={{ marginTop: 8 }}>{i18n.text(sitting.title)}</T>
              <T color={colors.muted} style={{ marginTop: 4 }}>{i18n.text(sitting.bodyName)} · {sitting.bodyCode}</T>
              <T color={colors.muted} size={14}>{i18n.text(sitting.venueName)}{sitting.venueCity ? ` · ${sitting.venueCity}` : ''}</T>
              <T weight="semi" color={sitting.hasQuorum ? colors.ok : colors.danger} style={{ marginTop: 10 }}>
                {sitting.hasQuorum ? i18n.t('quorumMet') : i18n.t('quorumShort')}
              </T>
              <T style={{ marginTop: 4 }}>
                {i18n.fill('presentOf', { present: sitting.present, base: sitting.quorumBase, required: sitting.quorumRequired })}
              </T>
              {enter ? <Button label={i18n.t('openSitting')} onPress={() => navigation.navigate('Live', { sessionId: sitting.id })} /> : null}
              {sitting.state === 'suspended' ? <T color={colors.muted} size={14} style={{ marginTop: 10 }}>{i18n.t('sittingRaised')}</T> : null}
              {sitting.state === 'open' && !enter ? <T color={colors.danger} size={14} style={{ marginTop: 10 }}>{i18n.t('notInvited')}</T> : null}
              {sitting.state === 'closed' ? (
                <Button label={i18n.t('sessionDocs')} kind="ghost" onPress={() => navigation.navigate('Meeting', { id: sitting.meetingId })} />
              ) : null}
            </Card>
            );
          })}
        </>
      ) : <Card><T color={colors.muted}>{i18n.t('noLive')}</T></Card>}

      {error ? <T color={colors.danger} size={13} style={{ marginBottom: 8 }}>{error}</T> : null}

      {home && home.waiting.length > 0 ? (
        <Card>
          <T weight="bold">{i18n.t('waitingForYou')}</T>
          {home.waiting.map((item, index) => (
            <Pressable
              key={`${item.kind}-${index}`}
              onPress={() => {
                if (item.kind === 'notifications') navigation.navigate('Notifications');
                else if (item.voteId) navigation.navigate('Vote', { id: item.voteId });
                else if (item.sessionId) navigation.navigate('Live', { sessionId: item.sessionId });
              }}
              style={{ paddingVertical: 10, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, marginTop: index === 0 ? 8 : 0 }}
            >
              <T weight="semi">{waitingLabel(item.kind, i18n.t)}</T>
              {item.question ? <T color={colors.muted} size={14}>{i18n.text(item.question)}</T> : null}
              {item.count ? <T color={colors.muted} size={14}>{i18n.fill('unreadCount', { count: item.count })}</T> : null}
              {item.items?.map((follow) => (
                <T key={follow.id} size={14} color={colors.muted}>{i18n.text(follow.action)} · {i18n.fill('due', { date: i18n.when(follow.dueOn) })}</T>
              ))}
            </Pressable>
          ))}
        </Card>
      ) : null}

      <ViewRow label={i18n.fill('membersCount', { count: home?.stats.members ?? 0 })} extra={i18n.fill('statesCount', { count: home?.stats.states ?? 0 })} />

      {home?.next ? (
        <Pressable onPress={() => navigation.navigate('Meeting', { id: home.next!.id })}>
          <Card>
            <T size={13} color={colors.gold} weight="semi">{i18n.t('next')}</T>
            <T weight="bold" style={{ marginTop: 4 }}>{i18n.text(home.next.title)}</T>
            <T color={colors.muted} size={14}>{i18n.when(home.next.startsAt)} · {i18n.text(home.next.body.name)}</T>
          </Card>
        </Pressable>
      ) : null}

      {home && home.decisions.length > 0 ? (
        <Card>
          <T weight="bold">{i18n.t('latestDecisions')}</T>
          {home.decisions.map((item) => (
            <T key={item.id} style={{ marginTop: 8 }}>{item.number} · {i18n.text(item.title)}</T>
          ))}
        </Card>
      ) : null}

      {news.map((item) => (
        <Card key={item.id}>
          <T size={13} color={colors.gold} weight="semi">{i18n.t('news')}</T>
          <T weight="bold" style={{ marginTop: 4 }}>{i18n.text(item.title)}</T>
          <T color={colors.muted} size={14} style={{ marginTop: 6 }}>{i18n.prose(item.blocks)}</T>
        </Card>
      ))}
    </ScrollView>
  );
}

function sittingOrder(item: { state: string; invited?: boolean }) {
  if (item.state === 'open' && item.invited) return 0;
  if (item.state === 'open') return 1;
  if (item.invited) return 2;
  return 3;
}

function waitingLabel(kind: string, label: ReturnType<typeof useI18n>['t']) {
  if (kind === 'attendance') return label('markAttendance');
  if (kind === 'openVote') return label('openTheVote');
  if (kind === 'closeVote') return label('closeTheVote');
  if (kind === 'castVote') return label('castYourVote');
  if (kind === 'notifications') return label('notifications');
  if (kind === 'followUp') return label('followUps');
  return kind;
}

function ViewRow({ label, extra }: { label: string; extra: string }) {
  return (
    <Card>
      <T weight="semi">{label}</T>
      <T color={colors.muted}>{extra}</T>
    </Card>
  );
}
