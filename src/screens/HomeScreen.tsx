import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api';
import { fetchHome, invalidateHomeCache } from '../homeCache';
import { asList } from '../format';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { useAppDispatch, useAppSelector } from '../store';
import { homeFailed, newsSaved } from '../store/catalogSlice';
import { colors } from '../theme';
import type { HomePayload, NewsItem, PageResult, Sitting } from '../types';
import { HallHeroBanner } from '../HallHeroBanner';
import { hallImageSource } from '../hallImagery';
import { Badge, Button, Card, EnterLiveCta, Loading, SectionHeader, T, useAppNav, useContentFrame } from '../ui';

export function HomeScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const dispatch = useAppDispatch();
  const home = useAppSelector((state) => state.catalog.home);
  const news = useAppSelector((state) => state.catalog.news);
  const error = useAppSelector((state) => state.catalog.homeError);
  const [refreshing, setRefreshing] = useState(false);
  const { frame } = useContentFrame();

  const load = useCallback(async () => {
    try {
      const [, nextNews] = await Promise.all([
        fetchHome(),
        api<PageResult<NewsItem> | NewsItem[]>('/news'),
      ]);
      dispatch(newsSaved(asList<NewsItem>(nextNews)));
    } catch (caught) {
      dispatch(homeFailed(caught instanceof Error ? caught.message : 'Error'));
    }
  }, [dispatch]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useLiveRefresh(i18n.token, (name) => {
    if (
      name === 'session.changed'
      || name === 'session.opened'
      || name === 'session.ended'
      || name === 'attendance.updated'
      || name === 'quorum.changed'
      || name === 'vote.opened'
      || name === 'vote.closed'
      || name === 'hub.reconnected'
      || name === 'app.active'
      || name === 'notification.created'
    ) {
      invalidateHomeCache();
      void load();
    }
  }, 0);

  if (!home) return <Loading error={error} onRetry={() => void load()} />;

  const today = new Date().toLocaleDateString(i18n.locale === 'ar' ? 'ar' : i18n.locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const actions = (home?.waiting ?? []).filter((item) => item.kind !== 'attendance' && item.kind !== 'notifications');
  const ordered = [...(home?.sittings ?? [])].sort((a, b) => sittingOrder(a) - sittingOrder(b));
  const active = ordered.filter((sitting) => sitting.state === 'open' || sitting.state === 'suspended');
  const latestClosed = ordered.find((sitting) => sitting.state === 'closed');
  const shown = active.length > 0
    ? [...active, ...(latestClosed ? [latestClosed] : [])]
    : ordered.length > 0
      ? ordered.slice(0, Math.min(3, ordered.length))
      : [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={[{ padding: 16, paddingBottom: 32 }, frame]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} tintColor={colors.green} />}
    >
      <SectionHeader
        title={i18n.t('liveHall')}
        trailing={(
          <Pressable onPress={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} hitSlop={8}>
            <T size={12} color={colors.green} weight="semi">{refreshing ? i18n.t('loading') : i18n.t('retry')}</T>
          </Pressable>
        )}
      />
      <T color={colors.muted} size={12} style={{ marginBottom: 10 }}>{i18n.t('pullRefreshSittings')} · {today}</T>

      {shown.length > 0 ? (
        shown.map((sitting) => {
          const reason = hallReason(sitting, i18n.can('meetings.manage') || i18n.can('attendance.manage'), i18n.t);
          return (
            <Card live={sitting.state === 'open'} key={sitting.id} style={{ overflow: 'visible' }}>
              <HallHeroBanner
                bleed
                flightId={sitting.id}
                source={hallImageSource(sitting.bodyCode, null, i18n.text(sitting.venueName))}
                kicker={i18n.text(sitting.bodyName)}
                title={i18n.text(sitting.title)}
                subtitle={i18n.text(sitting.venueName)}
                meta={sitting.venueCity ?? undefined}
                live={sitting.state === 'open'}
                liveLabel={i18n.t('liveNow')}
                height={sitting.state === 'open' ? 232 : 188}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                {(() => {
                  const starts = sitting.startsAt ?? sitting.scheduledStartsAt;
                  const ends = sitting.endsAt ?? sitting.scheduledEndsAt;
                  const span = starts && ends ? `${i18n.when(starts)} – ${i18n.when(ends)}` : '';
                  return <T weight="semi" size={13} color={colors.ink} style={{ flex: 1 }}>{span}</T>;
                })()}
                {sitting.state !== 'open' ? (
                  <Badge
                    label={sitting.state === 'suspended' ? i18n.t('sittingSuspended') : sitting.state === 'closed' ? i18n.t('sittingClosed') : i18n.t('sittingPending')}
                    tone="gold"
                  />
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                <Ionicons name="location-outline" size={16} color={colors.muted} />
                <T color={colors.muted} size={13} style={{ flex: 1 }}>{i18n.text(sitting.venueName)}</T>
              </View>
              <T color={colors.muted} size={12} style={{ marginTop: 6 }}>
                {sitting.present >= sitting.quorumRequired ? i18n.t('quorumMet') : i18n.t('quorumShort')} ({i18n.n(sitting.present)}/{i18n.n(sitting.quorumBase)})
              </T>
              {(() => {
                const ends = sitting.endsAt ?? sitting.scheduledEndsAt;
                if (!ends || sitting.state !== 'open') return null;
                return <SessionCountdown endsAt={ends} fill={i18n.fill} n={i18n.n} prominent />;
              })()}
              {reason ? (
                <T color={sitting.state === 'closed' ? colors.danger : colors.muted} size={14} style={{ marginTop: 10 }}>{reason}</T>
              ) : sitting.state !== 'open' ? (
                <T color={colors.danger} size={14} style={{ marginTop: 10 }}>{i18n.t('closedSitting')}</T>
              ) : null}
              {sitting.state === 'open' && !reason ? (
                <EnterLiveCta
                  label={i18n.t('openSitting')}
                  onPress={() => navigation.navigate('Live', {
                    sessionId: sitting.id,
                    bodyCode: sitting.bodyCode,
                    venueName: i18n.text(sitting.venueName),
                    title: i18n.text(sitting.title),
                  })}
                />
              ) : null}
              <Button
                label={i18n.t('sessionDocs')}
                kind="ghost"
                fill
                noMargin
                icon={<Ionicons name="document-text-outline" size={18} color={colors.green} />}
                onPress={() => navigation.navigate('Meeting', { id: sitting.meetingId })}
              />
            </Card>
          );
        })
      ) : (
        <Card>
          <T color={colors.muted}>{i18n.t('noLive')}</T>
          <T color={colors.muted} size={13} style={{ marginTop: 8 }}>{i18n.t('pullRefreshSittings')}</T>
          <Button label={i18n.t('retry')} kind="ghost" noMargin onPress={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} />
        </Card>
      )}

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

      {(home?.decisions ?? []).length > 0 ? (
        <Card>
          <T weight="bold">{i18n.t('latestDecisions')}</T>
          {(home?.decisions ?? []).map((item) => (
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
