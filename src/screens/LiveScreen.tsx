import { useLayoutEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api';
import { canManageBreaks, canManageFloor, findMyActiveBreak, findMyQueuedRequest, listStaffBreaks, mustRegisterAttendance } from '../business/chamber';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { BreakRequest, RootStackParamList } from '../types';
import { HallHeroBanner } from '../HallHeroBanner';
import { hallImageSource } from '../hallImagery';
import { Loading, MemberAppHeader, PlaceholderScreen, Screen, useAppNav, useContentFrame } from '../ui';
import { LiveSeatColumn } from './live/LiveSeatColumn';
import { LiveStatusCard } from './live/LiveStatusCard';
import { LiveTalkColumn } from './live/LiveTalkColumn';
import { useLiveDesk } from './live/useLiveDesk';
import { useLiveSpeech } from './live/useLiveSpeech';

export function LiveScreen({ route }: { route: { params: RootStackParamList['Live'] } }) {
  const i18n = useI18n();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { tablet } = useContentFrame();
  const seatGap = tablet ? 8 : 10;
  const seatCols = tablet ? 8 : 5;
  const gridPad = 16 * 2 + 18 * 2;
  const gridInner = window.width - insets.left - insets.right - gridPad;
  const seatSize = Math.max(44, Math.floor((gridInner - seatGap * (seatCols - 1)) / seatCols));
  const manageFloor = canManageFloor(i18n.can);
  const manageBreaks = canManageBreaks(i18n.can);
  const navigation = useAppNav();
  const stackNav = useNavigation();
  const sessionId = route.params.sessionId;
  const hallBodyCode = route.params.bodyCode;
  const hallSittingKind = route.params.sittingKind;
  const hallVenueName = route.params.venueName;
  const headerBadge = i18n.text(i18n.user?.state?.name) || undefined;

  useLayoutEffect(() => {
    stackNav.setOptions({ headerShown: false });
  }, [stackNav]);

  const desk = useLiveDesk(sessionId, i18n, navigation);
  const speech = useLiveSpeech(i18n, desk);
  const {
    session, meetingEndsAt, meetingStartsAt, hallVenue, floor, seats, votes, breaks, setBreaks,
    error, setError, notice, setNotice, busy, setBusy, selected, setSelected, speeches,
    speechNotice, talkOpen, setTalkOpen, breakModalOpen, setBreakModalOpen, breakReason, setBreakReason,
    load, refreshFloor, noteOwnFloorRequest,
  } = desk;

  async function act(path: string, body?: unknown) {
    setBusy(true);
    setError(null);
    const queueWrite = path.endsWith('/speaking-requests') || path.endsWith('/withdraw');
    try {
      const created = await api<{ id?: string }>(path, { method: 'POST', body });
      if (queueWrite) {
        const parts = path.split('/').filter(Boolean);
        const marker = parts.indexOf('speaking-requests');
        const requestId = created?.id ?? (marker >= 0 ? parts[marker + 1] : undefined);
        if (requestId) noteOwnFloorRequest(requestId);
        await refreshFloor();
      } else {
        await load();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function submitBreak() {
    setBreakModalOpen(false);
    const reason = breakReason.trim();
    setBreakReason('');
    setBusy(true);
    setError(null);
    try {
      const created = await api<BreakRequest>(`/sessions/${sessionId}/breaks`, {
        method: 'POST',
        body: { reason: reason || null },
      });
      setBreaks((rows) => [created, ...rows.filter((item) => item.id !== created.id)]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  // The shared move starts in the commit that focuses this screen. The photo has
  // to be in that commit. Waiting for live-desk leaves the tag unmatched, so the
  // push shows no flight; the pop still flies because the photo is already mounted.
  const hallHero = (
    <HallHeroBanner
      bleed
      flightId={sessionId}
      height={232}
      source={hallImageSource(hallBodyCode, hallSittingKind, hallVenueName ?? hallVenue)}
      kicker={hallVenue ?? hallVenueName ?? i18n.t('liveHall')}
      title={session ? i18n.text(session.meetingTitle) : (route.params.title ?? i18n.t('liveHall'))}
      meta={[
        meetingStartsAt ? i18n.when(meetingStartsAt) : null,
        meetingEndsAt ? i18n.when(meetingEndsAt) : null,
      ].filter(Boolean).join(' – ') || undefined}
      live
      liveLabel={i18n.t('liveNow')}
    />
  );

  const isMember = Boolean(i18n.user?.membershipId);
  const isPresent = session?.myAttendance === 'in';
  const needsAttendance = session ? mustRegisterAttendance(i18n.user, session.myAttendance) : false;

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <MemberAppHeader showBack safeTop bleed={false} badge={headerBadge} />
      <Screen>
        {hallHero}
        {session ? (
        <>
        <LiveTalkColumn
          hallHero={null}
          error={error}
          floor={floor}
          i18n={i18n}
          capture={speech.capture}
          listening={speech.listening}
          endMyTurn={speech.endMyTurn}
          canManageFloor={manageFloor}
          act={act}
          busy={busy}
          speechNotice={speechNotice}
          myQueuedRequest={findMyQueuedRequest(floor)}
          mustRegisterAttendance={needsAttendance}
          setNotice={setNotice}
          sessionId={sessionId}
          speeches={speeches}
          talkOpen={talkOpen}
          setTalkOpen={setTalkOpen}
          insets={insets}
          canManageBreaks={manageBreaks}
          staffBreaks={listStaffBreaks(breaks)}
        />
        <LiveStatusCard
          session={session}
          i18n={i18n}
          meetingStartsAt={meetingStartsAt}
          meetingEndsAt={meetingEndsAt}
          load={load}
          mustRegisterAttendance={needsAttendance}
          sessionId={sessionId}
          act={act}
          busy={busy}
          isMember={isMember}
          isPresent={isPresent}
          myActiveBreak={findMyActiveBreak(breaks ?? [])}
          setBreakModalOpen={setBreakModalOpen}
        />
        <LiveSeatColumn
          votes={votes}
          navigation={navigation}
          i18n={i18n}
          seats={seats}
          seatGap={seatGap}
          seatSize={seatSize}
          setSelected={setSelected}
          selected={selected}
          insets={insets}
          tablet={tablet}
          breakModalOpen={breakModalOpen}
          setBreakModalOpen={setBreakModalOpen}
          breakReason={breakReason}
          setBreakReason={setBreakReason}
          submitBreak={() => void submitBreak()}
          busy={busy}
          notice={notice}
          setNotice={setNotice}
        />
        </>
        ) : error ? <Loading error={error} onRetry={() => void load()} /> : <PlaceholderScreen />}
      </Screen>
    </View>
  );
}
