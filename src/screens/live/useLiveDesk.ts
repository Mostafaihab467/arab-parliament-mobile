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
import { store } from '../../store';
import { deskSaved } from '../../store/catalogSlice';

export type PendingSpeech = CapturedSpeech & { arabic: string | null; engine?: string };

export function useLiveDesk(
  sessionId: string,
  i18n: ReturnType<typeof useI18n>,
  navigation: ReturnType<typeof useAppNav>,
) {
  const uploadRef = useRef<(speech: PendingSpeech) => Promise<boolean>>(async () => false);
  const kept = store.getState().catalog.desks[sessionId];
  const [session, setSession] = useState<LiveSession | null>(kept?.session ?? null);
  const [meetingEndsAt, setMeetingEndsAt] = useState<string | null>(kept?.meetingEndsAt ?? null);
  const [meetingStartsAt, setMeetingStartsAt] = useState<string | null>(kept?.meetingStartsAt ?? null);
  const [hallVenue, setHallVenue] = useState<string | null>(kept?.hallVenue ?? null);
  const [floor, setFloor] = useState<FloorState | null>(kept?.floor ?? null);
  const [seats, setSeats] = useState<Seat[]>(kept?.seats ?? []);
  const [votes, setVotes] = useState<VoteSummary[]>(kept?.votes ?? []);
  const [breaks, setBreaks] = useState<BreakRequest[]>(kept?.breaks ?? []);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ title: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Seat | null>(null);
  const [speeches, setSpeeches] = useState<SpeechTranscript[]>(kept?.speeches ?? []);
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
        const startsAt = nextSession.startsAt ?? nextSession.scheduledStartsAt ?? null;
        const endsAt = nextSession.endsAt ?? nextSession.scheduledEndsAt ?? null;
        const nextFloorState = nextFloor ? { ...nextFloor, queue: nextFloor.queue ?? [] } : null;
        const nextSeatRows = asList<Seat>(nextSeats);
        const nextVoteRows = asList<VoteSummary>(nextVotes);
        const nextSpeechRows = nextSpeeches ? asList<SpeechTranscript>(nextSpeeches) : null;
        setMeetingStartsAt(startsAt);
        setMeetingEndsAt(endsAt);
        setFloor(nextFloorState);
        setSeats(nextSeatRows);
        setVotes(nextVoteRows);
        if (nextSpeechRows) setSpeeches(nextSpeechRows);
        if (nextBreaks) setBreaks(nextBreaks);
        store.dispatch(deskSaved({
          id: sessionId,
          desk: {
            session: nextSession,
            meetingStartsAt: startsAt,
            meetingEndsAt: endsAt,
            hallVenue: store.getState().catalog.desks[sessionId]?.hallVenue ?? null,
            floor: nextFloorState,
            seats: nextSeatRows,
            votes: nextVoteRows,
            breaks: nextBreaks ?? store.getState().catalog.desks[sessionId]?.breaks ?? [],
            speeches: nextSpeechRows ?? store.getState().catalog.desks[sessionId]?.speeches ?? [],
          },
        }));
        void api<MeetingDetail>(`/meetings/${nextSession.meetingId}`)
          .then((meeting) => {
            const venue = i18nRef.current.text(meeting.venueName);
            setHallVenue(venue);
            const current = store.getState().catalog.desks[sessionId];
            if (current) store.dispatch(deskSaved({ id: sessionId, desk: { ...current, hallVenue: venue } }));
          })
          .catch(() => setHallVenue(null));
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

  const floorInFlight = useRef<Promise<void> | null>(null);
  const ownFloorIds = useRef(new Set<string>());
  const noteOwnFloorRequest = useCallback((requestId: string) => {
    ownFloorIds.current.add(requestId);
    setTimeout(() => { ownFloorIds.current.delete(requestId); }, 2500);
  }, []);
  const refreshFloor = useCallback(async () => {
    if (floorInFlight.current) return floorInFlight.current;
    const run = async () => {
      const id = sessionIdRef.current;
      try {
        const next = await api<FloorState>(`/sessions/${id}/floor`);
        const nextFloor = { ...next, queue: next.queue ?? [] };
        setFloor(nextFloor);
        const current = store.getState().catalog.desks[id];
        if (current) store.dispatch(deskSaved({ id, desk: { ...current, floor: nextFloor } }));
      } catch {
        /* the queue card keeps the last list */
      }
    };
    const task = run().finally(() => { floorInFlight.current = null; });
    floorInFlight.current = task;
    return task;
  }, []);

  useLiveRefresh(i18n.token, (name, payload) => {
    if (name === 'break.updated') {
      if (payload?.liveSessionId && payload.liveSessionId !== sessionIdRef.current) return;
      void refreshBreaks();
      return;
    }
    if (name === 'queue.updated') {
      if (payload?.liveSessionId && payload.liveSessionId !== sessionIdRef.current) return;
      if (payload?.requestId && ownFloorIds.current.has(payload.requestId)) return;
      void refreshFloor();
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
    load, refreshFloor, noteOwnFloorRequest, uploadRef, unsaved,
  };
}
