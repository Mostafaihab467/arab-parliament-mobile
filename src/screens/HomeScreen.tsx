import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { HomePayload, NewsItem, Sitting } from '../types';
import { Badge, Button, Card, LiveMark, Loading, Named, T, useAppNav, useContentFrame } from '../ui';

export function HomeScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const [home, setHome] = useState<HomePayload | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { frame } = useContentFrame();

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
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [load]));

  useLiveRefresh(i18n.token, (name) => {
    if (
      name === 'session.changed'
      || name === 'attendance.updated'
      || name === 'quorum.changed'
      || name === 'vote.opened'
      || name === 'vote.closed'
      || name === 'hub.reconnected'
      || name === 'app.active'
      || name === 'notification.created'
    ) void load();
  });

  if (!home && !error) return <Loading />;
  if (!home && error) return <ScrollView contentContainerStyle={{ padding: 24 }}><T color={colors.danger}>{error}</T><Button label={i18n.t('retry')} onPress={() => void load()} /></ScrollView>;

  const name = i18n.text(i18n.user?.fullName);
  const honorific = i18n.text(i18n.user?.honorific);
  const state = i18n.text(i18n.user?.state?.name);
  const actions = (home?.waiting ?? []).filter((item) => item.kind !== 'attendance' && item.kind !== 'notifications');
  const ordered = [...(home?.sittings ?? [])].sort((a, b) => sittingOrder(a) - sittingOrder(b));
  const active = ordered.filter((sitting) => sitting.state === 'open' || sitting.state === 'suspended');
  const latestClosed = ordered.find((sitting) => sitting.state === 'closed');
  const shown = active.length > 0 ? [...active, ...(latestClosed ? [latestClosed] : [])] : ordered.slice(0, 1);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.ivory }}
      contentContainerStyle={[{ padding: 16, paddingBottom: 32 }, frame]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} tintColor={colors.green} />}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
        <View style={{ flex: 1 }}>
          <T size={13} color={colors.gold} weight="semi">{i18n.t('greeting')}</T>
          <Named name={name} photo={i18n.user?.photoUrl} iso2={i18n.user?.state?.iso2} size={24} />
          <T color={colors.muted} style={{ marginTop: 4 }}>{[honorific, state, i18n.user?.memberNumber].filter(Boolean).join(' · ')}</T>
        </View>
        <Pressable
          onPress={() => navigation.navigate('Notifications')}
          accessibilityLabel={i18n.t('notifications')}
          style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="notifications-outline" size={24} color={colors.green} />
          {(home?.unread ?? 0) > 0 ? (
            <View style={{ position: 'absolute', top: -4, left: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
              <T size={11} weight="bold" color={colors.ivory}>{i18n.n(home?.unread ?? 0)}</T>
            </View>
          ) : null}
        </Pressable>
      </View>

      {shown.length > 0 ? (
        shown.map((sitting) => {
          const reason = hallReason(sitting, i18n.can('meetings.manage') || i18n.can('attendance.manage'), i18n.t);
          return (
            <Card gold={sitting.state === 'open'} key={sitting.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                {sitting.state === 'open' ? <LiveMark label={i18n.t('live')} /> : <Badge label={sitting.state === 'suspended' ? i18n.t('sittingSuspended') : sitting.state === 'closed' ? i18n.t('sittingClosed') : i18n.t('sittingPending')} tone="gold" />}
              </View>
              <T weight="bold" size={20} style={{ marginTop: 8 }}>{i18n.text(sitting.title)}</T>
              <T color={colors.muted} style={{ marginTop: 4 }}>{i18n.text(sitting.bodyName)}</T>
              <T color={colors.muted} size={14}>{i18n.text(sitting.venueName)}{sitting.venueCity ? ` · ${sitting.venueCity}` : ''}</T>
              {(() => {
                const starts = sitting.startsAt ?? sitting.scheduledStartsAt;
                const ends = sitting.endsAt ?? sitting.scheduledEndsAt;
                if (!starts || !ends || (sitting.state !== 'open' && sitting.state !== 'suspended')) return null;
                return (
                  <View style={{ marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: '#F3EFE6', borderWidth: 1, borderColor: colors.line }}>
                    <T size={12} color={colors.muted}>{i18n.t('sessionSchedule')}</T>
                    <T weight="semi" style={{ marginTop: 4 }}>{i18n.when(starts)} – {i18n.when(ends)}</T>
                    <SessionCountdown endsAt={ends} fill={i18n.fill} n={i18n.n} prominent />
                  </View>
                );
              })()}
              <T style={{ marginTop: 8 }}>
                {i18n.fill('presentOf', { present: sitting.present, base: sitting.quorumBase, required: sitting.quorumRequired })}
              </T>
              {reason ? (
                <T color={sitting.state === 'closed' ? colors.danger : colors.muted} size={14} style={{ marginTop: 10 }}>{reason}</T>
              ) : sitting.state === 'open' ? (
                <Button label={i18n.t('openSitting')} onPress={() => navigation.navigate('Live', { sessionId: sitting.id })} />
              ) : (
                <T color={colors.danger} size={14} style={{ marginTop: 10 }}>{i18n.t('closedSitting')}</T>
              )}
              <Button label={i18n.t('sessionDocs')} kind="ghost" onPress={() => navigation.navigate('Meeting', { id: sitting.meetingId })} />
            </Card>
          );
        })
      ) : <Card><T color={colors.muted}>{i18n.t('noLive')}</T></Card>}

      {actions.length > 0 ? (
        <Card>
          <T weight="bold">{i18n.t('waitingForYou')}</T>
          {actions.map((item, index) => (
            <Pressable
              key={`${item.kind}-${item.voteId ?? index}`}
              onPress={() => { if (item.voteId) navigation.navigate('Vote', { id: item.voteId }); }}
              style={{ paddingVertical: 10, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, marginTop: index === 0 ? 8 : 0 }}
            >
              <T weight="semi">{waitingLabel(item.kind, i18n.t)}</T>
              {item.question ? <T color={colors.muted} size={14}>{i18n.text(item.question)}</T> : null}
              {item.items?.map((follow) => (
                <T key={follow.id} size={14} color={colors.muted}>{i18n.text(follow.action)} · {i18n.fill('due', { date: i18n.when(follow.dueOn) })}</T>
              ))}
            </Pressable>
          ))}
        </Card>
      ) : null}

      <T color={colors.muted} size={14} style={{ marginBottom: 12 }}>
        {i18n.fill('membersCount', { count: home?.stats.members ?? 0 })} · {i18n.fill('statesCount', { count: home?.stats.states ?? 0 })}
      </T>
      {i18n.biometricReady && !i18n.biometricOn ? (
        <Card>
          <T weight="bold">{i18n.t('enableBiometric')}</T>
          <T color={colors.muted} size={14} style={{ marginTop: 4 }}>{i18n.t('biometricHint')}</T>
          <Button label={i18n.t('enableBiometric')} kind="gold" onPress={() => void i18n.enableBiometric()} />
        </Card>
      ) : null}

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

function hallReason(sitting: Sitting, staff: boolean, label: ReturnType<typeof useI18n>['t']) {
  if (sitting.state === 'closed') return label('closedSitting');
  if (sitting.state !== 'open' && sitting.state !== 'suspended') return label('notStarted');
  if (sitting.occupiedElsewhere) return label('leaveOtherHall');
  if (sitting.state === 'open' && (sitting.invited || staff)) return null;
  if (sitting.state === 'suspended') return label('sittingRaised');
  if (sitting.state === 'open') return label('notInvited');
  return label('notStarted');
}

function sittingOrder(item: { state: string; invited?: boolean }) {
  if (item.state === 'open' && item.invited) return 0;
  if (item.state === 'open') return 1;
  if (item.invited) return 2;
  return 3;
}

function SessionCountdown({ endsAt, fill, n, prominent = false }: { endsAt?: string | null; fill: ReturnType<typeof useI18n>['fill']; n: ReturnType<typeof useI18n>['n']; prominent?: boolean }) {
  const [left, setLeft] = useState<number | null>(() => (endsAt ? new Date(endsAt).getTime() - Date.now() : null));
  useEffect(() => {
    if (!endsAt) return;
    const timer = setInterval(() => setLeft(new Date(endsAt).getTime() - Date.now()), 1000);
    return () => clearInterval(timer);
  }, [endsAt]);
  if (!endsAt || left === null) return null;
  const time = n(formatDuration(Math.abs(left)));
  const tone = left <= 0 ? colors.danger : left < 15 * 60_000 ? colors.gold : colors.ok;
  return (
    <T size={prominent ? 26 : 13} weight={prominent ? 'bold' : 'regular'} color={tone} style={{ marginTop: prominent ? 8 : 4, fontVariant: ['tabular-nums'] }}>
      {left <= 0 ? fill('timeOver', { time }) : fill('timeRemaining', { time })}
    </T>
  );
}

function formatDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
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
