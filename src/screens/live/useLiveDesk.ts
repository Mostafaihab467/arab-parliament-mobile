import { useCallback, useRef, useState, type MutableRefObject } from 'react';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import { ApiError, api } from '../../api';
import { isChamberStaff, memberShouldLeave } from '../../business/chamber';
import { asList } from '../../format';
import { useLiveRefresh } from '../../live';
import type { useAppNav } from '../../ui';
import type { useI18n } from '../../session';
import type { BreakRequest, FloorState, LiveSession, MeetingDetail, Seat, SpeechTranscript, VoteSummary } from '../../types';
import type { CapturedSpeech } from '../../speech';

export type PendingSpeech = CapturedSpeech & { arabic: string | null; engine?: string };

export function useLiveDesk(
  sessionId: string,
  i18n: ReturnType<typeof useI18n>,
  navigation: ReturnType<typeof useAppNav>,
) {
  const uploadRef = useRef<(speech: PendingSpeech) => Promise<boolean>>(async () => false);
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
  const unsaved = useRef(new Map<string, CapturedSpeech & { arabic: string | null }>());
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
        const staff = isChamberStaff(copy.can);
        if (memberShouldLeave(staff, nextSession.state)) {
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
        for (const pending of [...unsaved.current.values()]) void uploadRef.current(pending);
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
      const staff = isChamberStaff(i18n.can);
      const mine = payload?.liveSessionId === sessionIdRef.current;
      if (!staff && mine) {
        leaveHall(i18n.t('sessionEnded'));
        return;
      }
    }
    if (payload?.liveSessionId && payload.liveSessionId !== sessionIdRef.current) return;
    void load();
  }, 600);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  return {
    session, setSession, meetingEndsAt, meetingStartsAt, hallVenue,
    floor, seats, votes, breaks, setBreaks, error, setError,
    notice, setNotice, busy, setBusy, selected, setSelected,
    speeches, setSpeeches, speechNotice, setSpeechNotice,
    talkOpen, setTalkOpen, breakModalOpen, setBreakModalOpen, breakReason, setBreakReason,
    load, uploadRef, unsaved,
  };
}
