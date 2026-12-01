import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, NativeModules, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api, mediaUrl, uploadSpeechAudio } from '../api';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { speakingKindKey } from '../i18n';
import { asList } from '../format';
import { remainingSeconds, SpeechClock, toArabic, useSpeechCapture, writePrivatePdf, type CapturedSpeech } from '../speech';
import { transcribeOnDevice } from '../whisper';
import { colors } from '../theme';
import type { BreakRequest, FloorState, LiveSession, MeetingDetail, RootStackParamList, Seat, SpeechTranscript, VoteSummary } from '../types';
import { HallHeroBanner } from '../HallHeroBanner';
import { hallImageSource } from '../hallImagery';
import { ActionCell, ActionRow, Badge, Button, Card, Face, Field, Flag, IconTile, InsetPanel, Loading, MemberAppHeader, Named, NoticeCard, ProtoIcon, Screen, SectionHeader, T, useAppNav, useContentFrame, VoteTallyRing, voteStateLabel } from '../ui';

const VOTE_YES_BG = '#1B7A4A';
const VOTE_NO_BG = '#C62828';
const BREAK_BG = '#D97706';

type SpeechAudioNative = {
  compressToM4a: (uris: string[], outName: string) => Promise<{ uri: string; bytes: number; durationSeconds: number; mime: string }>;
  play: (uriOrUrl: string, token: string | null) => Promise<{ durationMs: number }>;
  pause: () => Promise<boolean>;
  resume: () => Promise<boolean>;
  stop: () => Promise<boolean>;
  seekTo: (positionMs: number) => Promise<boolean>;
  status: () => Promise<{ playing: boolean; positionMs: number; durationMs: number; uri: string | null }>;
};

const speechAudio: SpeechAudioNative | undefined = NativeModules.SpeechAudio;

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
  const canManageFloor = i18n.can('speaking.manage') || i18n.can('meetings.manage');
  const canManageBreaks = canManageFloor || i18n.can('attendance.manage');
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
  const [session, setSession] = useState<LiveSession | null>(null);
  const [meetingEndsAt, setMeetingEndsAt] = useState<string | null>(null);
  const [meetingStartsAt, setMeetingStartsAt] = useState<string | null>(null);
  const [hallVenue, setHallVenue] = useState<string | null>(null);
  const [floor, setFloor] = useState<FloorState | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [votes, setVotes] = useState<VoteSummary[]>([]);
  const [breaks, setBreaks] = useState<BreakRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ title: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Seat | null>(null);
  const [speeches, setSpeeches] = useState<SpeechTranscript[]>([]);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [talkOpen, setTalkOpen] = useState(false);
  const [breakModalOpen, setBreakModalOpen] = useState(false);
  const [breakReason, setBreakReason] = useState('');
  const capture = useSpeechCapture();
  const speaker = useRef('');
  const unsaved = useRef(new Map<string, CapturedSpeech & { arabic: string | null }>());
  const retried = useRef(new Set<string>());
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;
  const i18nRef = useRef(i18n);
  i18nRef.current = i18n;
  const navigationRef = useRef(navigation);
  navigationRef.current = navigation;

  const leaveHall = useCallback((message?: string) => {
    const copy = i18nRef.current;
    const nav = navigationRef.current;
    setNotice(message ? { title: copy.t('sessionEnded'), body: message } : { title: copy.t('sessionEnded'), body: copy.t('leftHallAuto') });
    if (nav.canGoBack()) nav.goBack();
    else nav.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Tabs' }] }));
  }, []);

  type LiveDeskPayload = {
    session: LiveSession;
    floor: FloorState;
    chamber: Seat[];
    votes: VoteSummary[];
    transcripts: SpeechTranscript[];
    breaks: BreakRequest[];
  };

  const loadInFlight = useRef<Promise<void> | null>(null);
  const loadAgain = useRef(false);
  const load = useCallback(async () => {
    if (loadInFlight.current) {
      loadAgain.current = true;
      return loadInFlight.current;
    }
    const run = async () => {
      const copy = i18nRef.current;
      try {
        let nextSession: LiveSession;
        let nextFloor: FloorState | null;
        let nextSeats: Seat[];
        let nextVotes: VoteSummary[];
        let nextSpeeches: SpeechTranscript[] | null;
        let nextBreaks: BreakRequest[] | null;

        try {
          const desk = await api<LiveDeskPayload>(`/sessions/${sessionId}/live-desk`);
          nextSession = desk.session;
          nextFloor = desk.floor;
          nextSeats = asList<Seat>(desk.chamber);
          nextVotes = asList<VoteSummary>(desk.votes);
          nextSpeeches = asList<SpeechTranscript>(desk.transcripts);
          nextBreaks = desk.breaks;
        } catch {
          nextSession = await api<LiveSession>(`/sessions/${sessionId}`);
          const [floor, seats, voteRows, speeches, breaks] = await Promise.all([
            api<FloorState>(`/sessions/${sessionId}/floor`),
            api<Seat[]>(`/sessions/${sessionId}/chamber`),
            api<VoteSummary[]>(`/sessions/${sessionId}/votes`),
            api<SpeechTranscript[]>(`/sessions/${sessionId}/transcripts`).catch(() => null),
            api<BreakRequest[]>(`/sessions/${sessionId}/breaks`).catch(() => null),
          ]);
          nextFloor = floor;
          nextSeats = asList<Seat>(seats);
          nextVotes = asList<VoteSummary>(voteRows);
          nextSpeeches = speeches ? asList<SpeechTranscript>(speeches) : null;
          nextBreaks = breaks;
        }

        setSession(nextSession);
        const staff = copy.can('meetings.manage') || copy.can('attendance.manage');
        if (!staff && nextSession.state !== 'open') {
          leaveHall(nextSession.state === 'closed' ? copy.t('closedSitting') : copy.t('leftHallAuto'));
          return;
        }
        setMeetingStartsAt(nextSession.startsAt ?? nextSession.scheduledStartsAt ?? null);
        setMeetingEndsAt(nextSession.endsAt ?? nextSession.scheduledEndsAt ?? null);
        void api<MeetingDetail>(`/meetings/${nextSession.meetingId}`)
          .then((meeting) => setHallVenue(i18nRef.current.text(meeting.venueName)))
          .catch(() => setHallVenue(null));
        setFloor(nextFloor ? { ...nextFloor, queue: nextFloor.queue ?? [] } : null);
        setSeats(asList<Seat>(nextSeats));
        setVotes(asList<VoteSummary>(nextVotes));
        if (nextSpeeches) setSpeeches(asList<SpeechTranscript>(nextSpeeches));
        if (nextBreaks) setBreaks(nextBreaks);
        setError(null);
        for (const pending of [...unsaved.current.values()]) void upload(pending);
      } catch (caught) {
        if (caught instanceof ApiError && (caught.status === 403 || caught.status === 404)) {
          leaveHall(caught.message || copy.t('leftHallAuto'));
          return;
        }
        setError(caught instanceof Error ? caught.message : 'Error');
      }
    };
    const task = run().finally(() => {
      loadInFlight.current = null;
      if (loadAgain.current) {
        loadAgain.current = false;
        void load();
      }
    });
    loadInFlight.current = task;
    return task;
  }, [sessionId, leaveHall]);

  const refreshBreaks = useCallback(async () => {
    try {
      const rows = await api<BreakRequest[]>(`/sessions/${sessionIdRef.current}/breaks`);
      setBreaks(rows);
      const away = rows.some((item) => item.mine && item.status === 'approved');
      setSeats((list) => list.map((seat) => (seat.mine ? { ...seat, onBreak: away } : seat)));
    } catch {
      /* the card keeps the last list */
    }
  }, []);

  useLiveRefresh(i18n.token, (name, payload) => {
    if (name === 'break.updated') {
      if (payload?.liveSessionId && payload.liveSessionId !== sessionIdRef.current) return;
      void refreshBreaks();
      return;
    }
    if (name === 'hub.reconnected' || name === 'app.active') {
      void load();
      return;
    }
    const ended =
      (name === 'session.ended')
      || (name === 'session.changed' && payload?.state === 'closed');
    if (ended) {
      const staff = i18n.can('meetings.manage') || i18n.can('attendance.manage');
      const mine = payload?.liveSessionId === sessionIdRef.current;
      if (!staff && mine) {
        leaveHall(i18n.t('sessionEnded'));
        return;
      }
    }
    if (payload?.liveSessionId && payload.liveSessionId !== sessionIdRef.current) return;
    void load();
  }, 600);

  async function upload(speech: CapturedSpeech & { arabic: string | null; engine?: string }) {
    unsaved.current.set(speech.turnId, speech);
    try {
      const saved = await api<SpeechTranscript>(`/floor-turns/${speech.turnId}/transcript`, {
        method: 'POST',
        body: {
          text: speech.text,
          language: speech.language,
          arabicText: speech.arabic,
          engine: speech.engine,
        },
      });
      unsaved.current.delete(speech.turnId);
      setSpeeches((list) => [saved, ...list.filter((item) => item.floorTurnId !== saved.floorTurnId)]);
      return true;
    } catch (caught) {
      if (__DEV__) console.error('[speech-save]', caught);
      return false;
    }
  }

  async function compressAndUploadAudio(turnId: string, audioUris: string[]): Promise<boolean> {
    if (Platform.OS !== 'android' || !speechAudio || audioUris.length === 0) return false;
    try {
      const compressed = await speechAudio.compressToM4a(audioUris, `turn-${turnId}`);
      const saved = await uploadSpeechAudio<SpeechTranscript>(turnId, compressed.uri, compressed.durationSeconds);
      if (saved?.floorTurnId) {
        setSpeeches((list) => [saved, ...list.filter((item) => item.floorTurnId !== saved.floorTurnId)]);
      }
      return true;
    } catch (caught) {
      if (__DEV__) console.error('[speech-audio-upload]', caught);
      return false;
    }
  }

  async function persist(captured: CapturedSpeech | null) {
    if (!captured) return;
    const audioTask = compressAndUploadAudio(captured.turnId, captured.audioUris);
    const liveText = captured.text.trim();
    let text = liveText;
    let language = captured.language;
    let arabic: string | null = null;
    let engine: string | undefined;
    // The phone's speech recognizer already wrote the words while the member was talking.
    // Whisper small on CPU is slower than the speech itself, so it runs only when that recognizer heard nothing.
    let heard: { text: string; language: string }[] | null = null;
    if (!liveText && captured.audioUris.length > 0) {
      setSpeechNotice(i18n.t('speechInterpreting'));
      heard = await transcribeOnDevice(captured.audioUris);
    }
    if (heard && heard.length > 0) {
      text = heard.map((part) => part.text).join('\n');
      language = [...heard].sort((a, b) => b.text.length - a.text.length)[0].language;
      const lines = [];
      let missing = false;
      for (const part of heard) {
        if (part.language === 'ar') {
          lines.push(part.text);
          continue;
        }
        const line = await toArabic(part.text, part.language);
        if (!line) {
          missing = true;
          break;
        }
        lines.push(line);
      }
      arabic = missing ? null : lines.join('\n');
      engine = heard.every((part) => part.language === 'ar') ? 'whisper' : arabic ? 'whisper+mlkit' : 'whisper';
    }
    const audioSaved = await audioTask;
    if (!text.trim()) {
      setSpeechNotice(audioSaved ? i18n.t('speechSaved') : i18n.t('speechEmpty'));
      return;
    }
    setSpeechNotice(i18n.t('speechSaving'));
    if (!arabic) arabic = await toArabic(text, language);
    if (!engine && arabic && language !== 'ar') engine = 'mlkit';
    const saved = await upload({ ...captured, text, language, arabic, engine });
    setSpeechNotice(saved || audioSaved ? i18n.t('speechSaved') : i18n.t('speechRetry'));
    try {
      await writePrivatePdf({ arabic, original: text, language }, speaker.current);
    } catch (caught) {
      if (__DEV__) console.error('[speech-pdf]', caught);
    }
  }

  const saveSpeech = useRef<(turnId: string) => Promise<void>>(async () => {});
  saveSpeech.current = async (turnId) => {
    await persist(await capture.finish(turnId));
  };

  const closeTurn = useRef<(turnId: string) => Promise<void>>(async () => {});
  closeTurn.current = async (turnId) => {
    try {
      await api(`/floor-turns/${turnId}/end`, { method: 'POST' });
      await load();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Error';
      if (!message.includes('لا توجد كلمة مفتوحة')) setError(message);
    }
    await saveSpeech.current(turnId);
  };

  async function endMyTurn(turnId: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/floor-turns/${turnId}/end`, { method: 'POST' });
      await load();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Error';
      if (!message.includes('لا توجد كلمة مفتوحة')) setError(message);
    } finally {
      setBusy(false);
    }
    void saveSpeech.current(turnId);
  }

  const myTurn = floor?.floor?.mine ? floor.floor : null;
  useEffect(() => {
    if (!myTurn) return;
    const left = remainingSeconds(myTurn.startedAt, myTurn.allottedSeconds);
    if (left <= 0) {
      void closeTurn.current(myTurn.id);
      return;
    }
    speaker.current = i18n.text(myTurn.fullName);
    setSpeechNotice(null);
    capture.start(myTurn.id);
    const timer = setTimeout(() => void closeTurn.current(myTurn.id), left * 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn?.id, myTurn?.startedAt, myTurn?.allottedSeconds]);

  const lastDraft = useRef('');
  const draftTurn = useRef<string | null>(null);
  const listening = capture.listeningTurn;
  useEffect(() => {
    if (draftTurn.current !== listening) {
      draftTurn.current = listening;
      lastDraft.current = '';
    }
    const turnId = listening;
    const source = (capture.original || capture.preview).trim();
    if (!turnId || source.length < 2 || source === lastDraft.current) return;
    const arabic = capture.original.trim()
      ? capture.preview.trim() || null
      : /[\u0600-\u06FF]/.test(source) ? source : null;
    const timer = setTimeout(() => {
      lastDraft.current = source;
      void upload({ turnId, text: source, language: arabic && !capture.original.trim() ? 'ar' : 'auto', audioUris: [], arabic });
    }, 1500);
    return () => clearTimeout(timer);
    // upload is stable enough for a draft push; it only posts the current words.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening, capture.preview, capture.original]);
  const listeningRef = useRef(listening);
  listeningRef.current = listening;
  useEffect(() => {
    if (listening && floor && floor.floor?.id !== listening) void saveSpeech.current(listening);
  }, [floor, listening]);
  useEffect(() => () => {
    if (listeningRef.current) void saveSpeech.current(listeningRef.current);
    void speechAudio?.stop().catch(() => {});
  }, []);

  useEffect(() => {
    for (const item of speeches) {
      if (!item.mine || item.arabicText || !item.endedAt || retried.current.has(item.id)) continue;
      retried.current.add(item.id);
      void (async () => {
        const arabic = await toArabic(item.sourceText, item.sourceLanguage);
        if (arabic) await upload({ turnId: item.floorTurnId, text: item.sourceText, language: item.sourceLanguage, audioUris: [], arabic, engine: 'mlkit' });
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speeches]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  async function act(path: string, body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      await api(path, { method: 'POST', body });
      await load();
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
      height={168}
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

  if (!session) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <MemberAppHeader showBack safeTop bleed={false} badge={headerBadge} />
        <Screen>
          {hallHero}
          {error ? (
            <Loading error={error} onRetry={() => void load()} />
          ) : (
            <ActivityIndicator color={colors.green} style={{ marginTop: 24 }} />
          )}
        </Screen>
      </View>
    );
  }

  const isMember = Boolean(i18n.user?.membershipId);
  const isPresent = session.myAttendance === 'in';
  const mustRegisterAttendance = isMember && !isPresent;
  const breakRows = breaks ?? [];
  const myActiveBreak = breakRows.find((b) => b.mine && (b.status === 'requested' || b.status === 'approved')) ?? null;
  const staffBreaks = breakRows.filter((b) => b.status === 'requested' || b.status === 'approved');
  const myQueuedRequest = (floor?.queue ?? []).find((q) => q.mine && q.status === 'queued') ?? null;

  const sessionStatusCard = (
    <Card>
      <SectionHeader title={i18n.text(session.meetingTitle)} trailing={<Badge label={i18n.fill('sittingNo', { count: session.sittingNo })} tone="muted" />} />
      {meetingStartsAt && meetingEndsAt ? (
        <InsetPanel>
          <T size={12} color={colors.muted}>{i18n.t('sessionSchedule')}</T>
          <T weight="semi" size={14} style={{ marginTop: 4 }}>{i18n.when(meetingStartsAt)} – {i18n.when(meetingEndsAt)}</T>
          <LiveSessionCountdown endsAt={meetingEndsAt} fill={i18n.fill} n={i18n.n} prominent onExpired={() => void load()} />
        </InsetPanel>
      ) : null}
      <T weight="semi" color={session.hasQuorum ? colors.ok : colors.danger} style={{ marginTop: 8 }}>
        {session.hasQuorum ? i18n.t('quorumMet') : i18n.t('quorumShort')}
      </T>
      <T size={14}>{i18n.fill('presentOf', { present: session.present, base: session.quorumBase, required: session.quorumRequired })}</T>
      {session.rule && !session.rule.verified ? <T size={12} color={colors.muted} style={{ marginTop: 6 }}>{i18n.t('quorumUnverified')}</T> : null}
      {mustRegisterAttendance ? (
        <Button label={i18n.t('markAttendance')} onPress={() => void act(`/sessions/${sessionId}/attendance`, { direction: 'in' })} disabled={busy} />
      ) : null}
      {isMember && isPresent ? (
        <View style={{ marginTop: 10 }}>
          {myActiveBreak?.status === 'approved' ? (
            <View style={{ backgroundColor: '#FEF3C7', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: BREAK_BG }}>
              <T weight="semi" color="#92400E">{i18n.t('breakApproved')}</T>
              {myActiveBreak.reason ? <T size={13} color={colors.muted} style={{ marginTop: 2 }}>{myActiveBreak.reason}</T> : null}
              {myActiveBreak.maxMinutes ? <T size={13} color="#92400E" style={{ marginTop: 2 }}>{i18n.fill('breakMax', { minutes: myActiveBreak.maxMinutes })}</T> : null}
              <Button label={i18n.t('returnFromBreak')} onPress={() => void act(`/breaks/${myActiveBreak.id}/return`)} disabled={busy} />
            </View>
          ) : myActiveBreak?.status === 'requested' ? (
            <View style={{ backgroundColor: colors.goldSoft, borderRadius: 12, padding: 12 }}>
              <T weight="semi" color={colors.greenDeep}>{i18n.t('breakPending')}</T>
              {myActiveBreak.reason ? <T size={13} color={colors.muted} style={{ marginTop: 2 }}>{myActiveBreak.reason}</T> : null}
              <Button label={i18n.t('cancelBreak')} kind="ghost" onPress={() => void act(`/breaks/${myActiveBreak.id}/cancel`)} disabled={busy} />
            </View>
          ) : (
            <Button label={i18n.t('requestBreak')} kind="ghost" onPress={() => setBreakModalOpen(true)} disabled={busy} />
          )}
        </View>
      ) : null}
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
    <MemberAppHeader
      showBack
      safeTop
      bleed={false}
      badge={headerBadge}
    />
    <Screen>
      {hallHero}
      {error ? <T color={colors.danger} style={{ marginBottom: 8 }}>{error}</T> : null}

      {floor?.floor ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Face
              name={i18n.text(floor.floor.fullName)}
              photo={floor.floor.photoUrl}
              size={52}
              ring
              zoomable={false}
            />
            <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E7F2EC', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                <T size={12} weight="semi" color={colors.ok}>{i18n.t('speaking')}</T>
                <Ionicons name="mic-outline" size={14} color={colors.ok} />
              </View>
              <T weight="bold" size={16} style={{ marginTop: 6, textAlign: 'right' }}>
                {i18n.text(floor.floor.fullName)}{floor.floor.mine ? ` · ${i18n.t('you')}` : ''}
              </T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                <T size={12} color={colors.muted}>{floor.floor.iso2 ?? ''}{floor.floor.mine ? ` · ${i18n.t('yourTurn')}` : ''}</T>
                <Flag iso2={floor.floor.iso2} height={12} />
              </View>
            </View>
            <SpeechClock
              startedAt={floor.floor.startedAt}
              allottedSeconds={floor.floor.allottedSeconds}
              caption=""
              compact
              ring
            />
          </View>
          {floor.floor.mine && listening === floor.floor.id ? (
            <InsetPanel style={{ marginTop: 12 }}>
              <T size={13} color={colors.muted}>{i18n.t('speechListening')}</T>
              {capture.preparing ? <T size={12} color={colors.muted} style={{ marginTop: 6 }}>{i18n.t('speechModel')}</T> : null}
              <T size={17} style={{ marginTop: 6, lineHeight: 28, writingDirection: 'rtl', textAlign: 'right' }}>
                {capture.preview || '…'}
              </T>
              {capture.original && capture.original !== capture.preview ? (
                <T size={12} color={colors.muted} style={{ marginTop: 4 }}>{capture.original}</T>
              ) : null}
            </InsetPanel>
          ) : null}
          <ActionRow>
            {floor.floor.mine ? (
              <ActionCell>
                <Button label={i18n.t('endMyTurn')} kind="danger" fill noMargin disabled={busy} onPress={() => void endMyTurn(floor.floor!.id)} />
              </ActionCell>
            ) : canManageFloor ? (
              <ActionCell>
                <Button label={i18n.t('endTurn')} kind="danger" fill noMargin disabled={busy} onPress={() => void act(`/floor-turns/${floor.floor!.id}/end`)} />
              </ActionCell>
            ) : null}
          </ActionRow>
        </Card>
      ) : (
        <Card>
          <T size={11} weight="bold" color={colors.muted}>{i18n.t('currentSpeaker')}</T>
          <T color={colors.muted} style={{ marginTop: 6 }}>{i18n.t('nobodySpeaking')}</T>
        </Card>
      )}

      <Card>
        <SectionHeader compact title={i18n.t('floorControls')} />
        {capture.error ? <T size={13} color={colors.danger} style={{ marginBottom: 6 }}>{capture.error}</T> : null}
        {speechNotice ? <T size={14} color={colors.ok} style={{ marginBottom: 6 }}>{speechNotice}</T> : null}
        {myQueuedRequest ? (
          <View style={{ marginBottom: 10, padding: 12, borderRadius: 14, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: colors.gold, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <View style={{ flex: 1, minWidth: 120 }}>
              <T weight="bold" size={13}>{i18n.t('requestFloor')}</T>
              <T size={12} color={colors.muted} style={{ marginTop: 2 }}>{i18n.fill('queueRank', { rank: i18n.n(myQueuedRequest.rank) })}</T>
            </View>
            <Pressable disabled={busy} onPress={() => void act(`/speaking-requests/${myQueuedRequest.id}/withdraw`)}>
              <T size={13} weight="bold" color={colors.danger}>{i18n.t('cancelFloorRequest')}</T>
            </Pressable>
          </View>
        ) : null}
        {i18n.can('speaking.request') && !floor?.floor?.mine ? (
          <>
            {mustRegisterAttendance ? (
              <T size={13} color={colors.danger} style={{ marginBottom: 8 }}>{i18n.t('attendanceRequiredForSpeech')}</T>
            ) : null}
            <ActionRow tight>
              <ActionCell>
                <IconTile
                  label={i18n.t('requestFloor')}
                  icon="floorMicrophone"
                  disabled={busy}
                  onPress={() => {
                    if (mustRegisterAttendance) {
                      setNotice({ title: i18n.t('requestFloor'), body: i18n.t('attendanceRequiredForSpeech') });
                      return;
                    }
                    void act(`/sessions/${sessionId}/speaking-requests`, { kind: 'speech' });
                  }}
                />
              </ActionCell>
              <ActionCell>
                <IconTile
                  label={i18n.t('pointOfOrder')}
                  icon="floorScales"
                  kind="gold"
                  disabled={busy}
                  onPress={() => {
                    if (mustRegisterAttendance) {
                      setNotice({ title: i18n.t('pointOfOrder'), body: i18n.t('attendanceRequiredForSpeech') });
                      return;
                    }
                    void act(`/sessions/${sessionId}/speaking-requests`, { kind: 'point_of_order' });
                  }}
                />
              </ActionCell>
            </ActionRow>
          </>
        ) : null}
      </Card>

      {speeches[0] ? (
        <Pressable onPress={() => setTalkOpen(true)}>
          <Card gold>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Named name={i18n.text(speeches[0].fullName)} photo={speeches[0].photoUrl} iso2={speeches[0].iso2} />
              {speeches[0].audioUrl ? <Badge label={i18n.t('speechAudio')} tone="green" /> : null}
            </View>
            <T style={{ marginTop: 6, lineHeight: 24, writingDirection: 'rtl', textAlign: 'right' }}>
              {(speeches[0].arabicText || speeches[0].sourceText).replace(/\s+/g, ' ').trim().slice(0, 90)}
            </T>
            <T size={12} color={colors.green} style={{ marginTop: 6 }}>{i18n.t('fullTalk')}</T>
          </Card>
        </Pressable>
      ) : null}
      <Modal visible={talkOpen} transparent animationType="fade" onRequestClose={() => setTalkOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,42,35,0.45)', justifyContent: 'flex-end' }} onPress={() => setTalkOpen(false)}>
          <Pressable onPress={(event) => event.stopPropagation()} style={{ backgroundColor: colors.ivory, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '82%', paddingTop: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 }}>
              <T weight="bold">{i18n.t('fullTalk')}</T>
              <Button label={i18n.t('close')} kind="ghost" onPress={() => setTalkOpen(false)} />
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 + Math.max(insets.bottom, 12) }}>
              {speeches.map((item) => <SpeechCard key={item.id} item={item} />)}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {canManageBreaks && staffBreaks.length > 0 ? (
        <>
          <T weight="bold" style={{ marginBottom: 8 }}>{i18n.t('breakRequests')} ({staffBreaks.length})</T>
          {staffBreaks.map((item) => (
            <Card key={item.id}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Named name={i18n.text(item.fullName)} photo={item.photoUrl} iso2={item.iso2} weight="semi" extra={item.iso2 ?? undefined} />
                <Badge
                  label={item.status === 'approved' ? i18n.t('onBreak') : i18n.t('breakPending')}
                  tone={item.status === 'approved' ? 'gold' : 'muted'}
                />
              </View>
              {item.reason ? <T size={14} color={colors.muted} style={{ marginTop: 6 }}>{item.reason}</T> : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                {item.status === 'requested' ? (
                  <>
                    <Button label={i18n.t('approveBreak')} disabled={busy} onPress={() => void act(`/breaks/${item.id}/approve`)} />
                    <Button label={i18n.t('declineBreak')} kind="danger" disabled={busy} onPress={() => void act(`/breaks/${item.id}/decline`)} />
                  </>
                ) : (
                  <Button label={i18n.t('markReturned')} kind="ghost" disabled={busy} onPress={() => void act(`/breaks/${item.id}/return`)} />
                )}
              </View>
            </Card>
          ))}
        </>
      ) : null}

      <Card>
        <SectionHeader
          compact
          title={i18n.t('wordQueue')}
          trailing={(floor?.queue ?? []).length ? <Badge label={i18n.n((floor?.queue ?? []).length)} tone="muted" /> : undefined}
        />
        {floor && floor.queue.length === 0 ? <T color={colors.muted} size={13}>{i18n.t('emptyQueue')}</T> : null}
        {(floor?.queue ?? []).map((item) => (
          <InsetPanel
            key={item.id}
            style={{
              marginTop: 6,
              paddingVertical: 10,
              ...(item.mine ? { backgroundColor: '#E7EEF6', borderColor: colors.green } : {}),
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: item.mine ? colors.green : '#D5DEE8', backgroundColor: item.mine ? colors.green : colors.card, alignItems: 'center', justifyContent: 'center' }}>
                <T size={12} weight="bold" color={item.mine ? colors.ivory : colors.green}>{i18n.n(item.rank)}</T>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Named
                  name={i18n.text(item.fullName)}
                  photo={item.photoUrl}
                  iso2={item.iso2}
                  weight="bold"
                  size={14}
                  extra={item.iso2 ?? undefined}
                />
              </View>
              <Badge label={i18n.t(speakingKindKey(item.kind))} tone={item.kind === 'point_of_order' ? 'gold' : 'muted'} />
            </View>
            {item.status === 'queued' && (canManageFloor || item.mine) ? (
              <ActionRow>
                {canManageFloor && !floor?.floor ? (
                  <ActionCell>
                    <Button label={i18n.t('grantFloor')} fill noMargin disabled={busy} onPress={() => void act(`/speaking-requests/${item.id}/grant`)} />
                  </ActionCell>
                ) : null}
                {canManageFloor ? (
                  <ActionCell>
                    <Button label={i18n.t('declineFloor')} kind="danger" fill noMargin disabled={busy} onPress={() => void act(`/speaking-requests/${item.id}/decline`)} />
                  </ActionCell>
                ) : null}
                {item.mine ? (
                  <ActionCell>
                    <Button label={i18n.t('cancelFloorRequest')} kind="ghost" fill noMargin disabled={busy} onPress={() => void act(`/speaking-requests/${item.id}/withdraw`)} />
                  </ActionCell>
                ) : null}
              </ActionRow>
            ) : null}
          </InsetPanel>
        ))}
      </Card>

      {sessionStatusCard}

      {votes.map((vote) => (
        <Pressable
          key={vote.id}
          onPress={() => navigation.navigate('Tabs', { screen: 'Vote', params: { voteId: vote.id } })}
        >
          <Card voteOpen={vote.state === 'open'}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {vote.state === 'open' ? (
                <VoteTallyRing
                  size={80}
                  yes={vote.yesCount ?? 0}
                  no={vote.noCount ?? 0}
                  closesAt={vote.closesAt}
                  openedAt={vote.openedAt}
                  durationSeconds={vote.durationSeconds}
                />
              ) : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {vote.state === 'open' ? <ProtoIcon name="navBallot" size={22} /> : null}
                  <Badge label={voteStateLabel(vote.state, i18n.t)} tone={vote.state === 'open' ? 'green' : 'gold'} />
                </View>
                <T weight="semi" style={{ marginTop: 8 }}>{i18n.text(vote.question)}</T>
                {!vote.isSecret && vote.state !== 'draft' ? (
                  <T size={13} weight="semi" style={{ marginTop: 4 }}>
                    {i18n.fill('voteTallyShort', { yes: vote.yesCount ?? 0, no: vote.noCount ?? 0, abstain: vote.abstainCount ?? 0 })}
                  </T>
                ) : null}
              </View>
            </View>
          </Card>
        </Pressable>
      ))}

      <Card>
        <SectionHeader compact title={i18n.t('chamber')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
        <Legend color={VOTE_YES_BG} label={i18n.t('voteYes')} />
        <Legend color={VOTE_NO_BG} label={i18n.t('voteNo')} />
        <Legend color={colors.present} label={i18n.t('present')} />
        <Legend color={colors.absent} label={i18n.t('absent')} />
        <Legend color={colors.gold} label={i18n.t('speaking')} />
        <Legend color={BREAK_BG} label={i18n.t('onBreak')} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', direction: 'ltr', gap: seatGap }}>
        {seats.map((seat) => (
          <SeatDot key={seat.label} seat={seat} size={seatSize} onPress={() => setSelected(seat)} />
        ))}
      </View>
      </Card>

      <Modal visible={selected !== null} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,42,35,0.45)', justifyContent: 'flex-end' }} onPress={() => setSelected(null)}>
          <Pressable onPress={(event) => event.stopPropagation()} style={{ backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 4, borderTopColor: colors.gold, padding: 22, paddingBottom: 22 + Math.max(insets.bottom, 12), width: '100%', maxWidth: tablet ? 640 : undefined, alignSelf: 'center' }}>
            <T size={12} color={colors.gold} weight="semi" style={{ textAlign: 'right', writingDirection: 'rtl' }}>{i18n.t('seatInfo')} · {selected?.label}</T>
            <View style={{ marginTop: 14, width: '100%' }}>
              <Named
                name={selected?.fullName ? i18n.text(selected.fullName) : i18n.t('seatEmpty')}
                photo={selected?.photoUrl}
                iso2={selected?.iso2}
                size={20}
                extra={[selected?.iso2, selected?.label, selected?.mine ? i18n.t('you') : ''].filter(Boolean).join(' · ')}
              />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
              <Badge label={selected?.present ? i18n.t('present') : i18n.t('absent')} tone={selected?.present ? 'green' : 'gold'} />
              {selected?.speaking ? <Badge label={i18n.t('speaking')} tone="green" /> : null}
              {selected?.onBreak ? <Badge label={i18n.t('onBreak')} tone="gold" /> : null}
              {selected?.voteChoice === 'yes' ? <Badge label={i18n.t('voteYes')} tone="green" /> : null}
              {selected?.voteChoice === 'no' ? <Badge label={i18n.t('voteNo')} tone="danger" /> : null}
              {selected?.voteChoice === 'abstain' ? <Badge label={i18n.t('voteAbstain')} tone="muted" /> : null}
            </View>
            <Button label={i18n.t('close')} kind="ghost" onPress={() => setSelected(null)} />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={breakModalOpen} transparent animationType="fade" onRequestClose={() => setBreakModalOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,42,35,0.45)', justifyContent: 'center', padding: 20 }} onPress={() => setBreakModalOpen(false)}>
          <Pressable onPress={(event) => event.stopPropagation()} style={{ backgroundColor: colors.card, borderRadius: 20, padding: 20 }}>
            <T weight="bold" size={18} style={{ marginBottom: 12 }}>{i18n.t('requestBreak')}</T>
            <Field label={i18n.t('breakReason')} value={breakReason} onChangeText={setBreakReason} autoCapitalize="sentences" />
            <Button label={i18n.t('breakConfirm')} onPress={() => void submitBreak()} disabled={busy} />
            <Button label={i18n.t('close')} kind="ghost" onPress={() => setBreakModalOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>

      {notice ? (
        <NoticeCard
          title={notice.title}
          body={notice.body}
          closeLabel={i18n.t('close')}
          onClose={() => setNotice(null)}
        />
      ) : null}
    </Screen>
    </View>
  );
}

function SeatDot({ seat, size, onPress }: { seat: Seat; size: number; onPress: () => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!seat.speaking) {
      scale.setValue(1);
      return;
    }
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(scale, { toValue: 1.08, duration: 700, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [scale, seat.speaking]);

  const votedYes = seat.voteChoice === 'yes';
  const votedNo = seat.voteChoice === 'no';
  const backgroundColor = votedYes
    ? VOTE_YES_BG
    : votedNo
      ? VOTE_NO_BG
      : seat.speaking
        ? colors.gold
        : seat.onBreak
          ? BREAK_BG
          : seat.present
            ? colors.present
            : colors.absent;
  const textColor = votedYes || votedNo || seat.onBreak
    ? '#FFFFFF'
    : seat.speaking
      ? colors.greenDeep
      : colors.ink;

  const flagH = Math.max(11, Math.round(size * 0.28));
  const labelSize = size < 50 ? 8 : 9;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => Animated.spring(scale, { toValue: 0.9, useNativeDriver: true, speed: 40 }).start()}
      onPressOut={() => Animated.spring(scale, { toValue: seat.speaking ? 1.04 : 1, useNativeDriver: true, speed: 40 }).start()}
      style={{ width: size, height: size }}
    >
      <Animated.View style={{
        width: size,
        height: size,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        transform: [{ scale }],
        backgroundColor,
        borderWidth: seat.mine ? 2 : 0,
        borderColor: colors.greenDeep,
      }}>
        {seat.iso2 ? <Flag iso2={seat.iso2} height={flagH} /> : null}
        <T size={labelSize} weight="semi" color={textColor}>{seat.iso2 || seat.label}</T>
      </Animated.View>
    </Pressable>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginEnd: 12, marginBottom: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color, marginEnd: 6 }} />
      <T size={12} color={colors.muted}>{label}</T>
    </View>
  );
}

function LiveSessionCountdown({
  endsAt,
  fill,
  n,
  prominent = false,
  onExpired,
}: {
  endsAt?: string | null;
  fill: ReturnType<typeof useI18n>['fill'];
  n: ReturnType<typeof useI18n>['n'];
  prominent?: boolean;
  onExpired?: () => void;
}) {
  const [left, setLeft] = useState<number | null>(() => (endsAt ? new Date(endsAt).getTime() - Date.now() : null));
  const expiredRef = useRef(false);
  useEffect(() => {
    expiredRef.current = false;
  }, [endsAt]);
  useEffect(() => {
    if (!endsAt) return;
    const timer = setInterval(() => {
      const next = new Date(endsAt).getTime() - Date.now();
      setLeft(next);
      if (next <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpired?.();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt, onExpired]);
  if (!endsAt || left === null) return null;
  const time = n(formatSessionDuration(Math.abs(left)));
  const tone = left <= 0 ? colors.danger : left < 15 * 60_000 ? colors.gold : colors.ok;
  return (
    <T size={prominent ? 26 : 13} weight={prominent ? 'bold' : 'regular'} color={tone} style={{ marginTop: prominent ? 8 : 4, fontVariant: ['tabular-nums'] }}>
      {left <= 0 ? fill('timeOver', { time }) : fill('timeRemaining', { time })}
    </T>
  );
}

function formatSessionDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatClockMs(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function SpeechAudioBar({ item }: { item: SpeechTranscript }) {
  const i18n = useI18n();
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState((item.audioSeconds ?? 0) * 1000);
  const [err, setErr] = useState<string | null>(null);
  const fullUrl = item.audioUrl ? mediaUrl(item.audioUrl) : null;

  useEffect(() => {
    if (!playing || !speechAudio || !fullUrl) return;
    const timer = setInterval(() => {
      void speechAudio.status().then((st) => {
        if (st.uri !== fullUrl) {
          setPlaying(false);
          return;
        }
        setPlaying(st.playing);
        setPositionMs(st.positionMs);
        if (st.durationMs > 0) setDurationMs(st.durationMs);
      }).catch(() => {});
    }, 250);
    return () => clearInterval(timer);
  }, [playing, fullUrl]);

  if (!fullUrl || Platform.OS !== 'android' || !speechAudio) return null;

  async function toggle() {
    if (!speechAudio || !fullUrl) return;
    setErr(null);
    try {
      const st = await speechAudio.status();
      if (st.uri === fullUrl && st.playing) {
        await speechAudio.pause();
        setPlaying(false);
        return;
      }
      if (st.uri === fullUrl && !st.playing && st.durationMs > 0 && st.positionMs < st.durationMs - 200) {
        await speechAudio.resume();
        setPlaying(true);
        return;
      }
      setLoading(true);
      const started = await speechAudio.play(fullUrl, i18n.token);
      if (started.durationMs > 0) setDurationMs(started.durationMs);
      setPositionMs(0);
      setPlaying(true);
    } catch (caught) {
      setErr(caught instanceof Error ? caught.message : 'تعذر تشغيل الصوت');
      setPlaying(false);
    } finally {
      setLoading(false);
    }
  }

  const ratio = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;
  const kb = item.audioBytes ? `${Math.max(1, Math.round(item.audioBytes / 1024))} ك.ب` : '';

  return (
    <View style={{
      marginTop: 10,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.ivory,
      borderWidth: 1,
      borderColor: colors.line,
    }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable
          onPress={() => void toggle()}
          disabled={loading}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: colors.green,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={playing ? 'pause' : 'play'} size={20} color={colors.ivory} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T size={12} weight="semi" color={colors.greenDeep}>{i18n.t('speechAudio')}</T>
            <T size={11} color={colors.muted}>
              {formatClockMs(positionMs)}{durationMs > 0 ? ` / ${formatClockMs(durationMs)}` : ''}{kb ? ` · ${kb}` : ''}
            </T>
          </View>
          <View style={{ height: 5, borderRadius: 99, backgroundColor: colors.line, marginTop: 6, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(ratio * 100)}%`, height: '100%', backgroundColor: colors.gold }} />
          </View>
        </View>
      </View>
      {err ? <T size={12} color={colors.danger} style={{ marginTop: 6 }}>{err}</T> : null}
    </View>
  );
}

function SpeechCard({ item }: { item: SpeechTranscript }) {
  const i18n = useI18n();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 420, useNativeDriver: true }).start();
  }, [fade]);
  const foreign = item.sourceLanguage !== 'ar';
  const known = item.sourceLanguage === 'ar' || item.sourceLanguage === 'en' || item.sourceLanguage === 'fr' ? item.sourceLanguage : null;
  const languageLabel = known ? i18n.t(`lang_${known}`) : item.sourceLanguage.toUpperCase();
  return (
    <Animated.View style={{ opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Named name={i18n.text(item.fullName)} photo={item.photoUrl} iso2={item.iso2} weight="semi" />
          <Badge label={languageLabel} tone={foreign ? 'gold' : 'green'} />
        </View>
        <T size={12} color={colors.muted}>{i18n.when(item.savedAt)}</T>
        <SpeechAudioBar item={item} />
        {item.arabicText ? (
          <T size={16} style={{ marginTop: 10, lineHeight: 28, writingDirection: 'rtl', textAlign: 'right' }}>{item.arabicText}</T>
        ) : (
          <T size={13} color={colors.muted} style={{ marginTop: 10 }}>{i18n.t('arabicPending')}</T>
        )}
        {foreign ? (
          <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
            <T size={12} color={colors.muted}>{i18n.t('originalText')} · {languageLabel}</T>
            <T size={14} color={colors.muted} style={{ marginTop: 4, writingDirection: 'ltr', textAlign: 'left' }}>{item.sourceText}</T>
          </View>
        ) : null}
      </Card>
    </Animated.View>
  );
}
