import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { remainingSeconds, SpeechClock, toArabic, useSpeechCapture, writePrivatePdf, type CapturedSpeech } from '../speech';
import { transcribeOnDevice } from '../whisper';
import { colors } from '../theme';
import type { FloorState, LiveSession, Seat, SpeechTranscript, VoteSummary } from '../types';
import { Badge, Button, Card, Loading, Screen, T, useAppNav, useHeader, voteStateLabel } from '../ui';

export function LiveScreen({ route }: { route: { params: { sessionId: string } } }) {
  const i18n = useI18n();
  const canManageFloor = i18n.can('speaking.manage') || i18n.can('meetings.manage');
  const navigation = useAppNav();
  const sessionId = route.params.sessionId;
  const [session, setSession] = useState<LiveSession | null>(null);
  const [floor, setFloor] = useState<FloorState | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [votes, setVotes] = useState<VoteSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Seat | null>(null);
  const [speeches, setSpeeches] = useState<SpeechTranscript[]>([]);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const capture = useSpeechCapture();
  const speaker = useRef('');
  const unsaved = useRef(new Map<string, CapturedSpeech & { arabic: string | null }>());
  const retried = useRef(new Set<string>());
  useHeader(i18n.t('chamber'));

  const load = useCallback(async () => {
    try {
      const [nextSession, nextFloor, nextSeats, nextVotes, nextSpeeches] = await Promise.all([
        api<LiveSession>(`/sessions/${sessionId}`),
        api<FloorState>(`/sessions/${sessionId}/floor`),
        api<Seat[]>(`/sessions/${sessionId}/chamber`),
        api<VoteSummary[]>(`/sessions/${sessionId}/votes`),
        api<SpeechTranscript[]>(`/sessions/${sessionId}/transcripts`).catch(() => null),
      ]);
      setSession(nextSession);
      setFloor(nextFloor);
      setSeats(nextSeats);
      setVotes(nextVotes);
      if (nextSpeeches) setSpeeches(nextSpeeches);
      setError(null);
      for (const pending of [...unsaved.current.values()]) void upload(pending);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, [sessionId]);

  useLiveRefresh(i18n.token, load);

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

  async function persist(captured: CapturedSpeech | null) {
    if (!captured) return;
    setSpeechNotice(i18n.t('speechInterpreting'));
    const heard = captured.audioUris.length > 0 ? await transcribeOnDevice(captured.audioUris) : null;
    let text = captured.text;
    let language = captured.language;
    let arabic: string | null = null;
    let engine: string | undefined;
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
    if (!text.trim()) {
      setSpeechNotice(i18n.t('speechEmpty'));
      return;
    }
    setSpeechNotice(i18n.t('speechSaving'));
    if (!arabic) arabic = await toArabic(text, language);
    if (!engine && arabic && language !== 'ar') engine = 'mlkit';
    const saved = await upload({ ...captured, text, language, arabic, engine });
    setSpeechNotice(saved ? i18n.t('speechSaved') : i18n.t('speechRetry'));
    try {
      await writePrivatePdf({ arabic, original: text, language }, speaker.current);
    } catch (caught) {
      if (__DEV__) console.error('[speech-pdf]', caught);
    }
  }

  const finishSpeech = useRef<(turnId: string) => Promise<void>>(async () => {});
  finishSpeech.current = async (turnId) => persist(await capture.finish(turnId));

  async function endMyTurn(turnId: string) {
    setBusy(true);
    setError(null);
    try {
      const captured = await capture.finish(turnId);
      await api(`/floor-turns/${turnId}/end`, { method: 'POST' });
      await load();
      await persist(captured);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  const myTurn = floor?.floor?.mine ? floor.floor : null;
  useEffect(() => {
    if (!myTurn) return;
    const left = remainingSeconds(myTurn.startedAt, myTurn.allottedSeconds);
    if (left <= 0) {
      void finishSpeech.current(myTurn.id);
      return;
    }
    speaker.current = i18n.text(myTurn.fullName);
    setSpeechNotice(null);
    capture.start(myTurn.id);
    const timer = setTimeout(() => void finishSpeech.current(myTurn.id), left * 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn?.id, myTurn?.startedAt, myTurn?.allottedSeconds]);

  const listening = capture.listeningTurn;
  const listeningRef = useRef(listening);
  listeningRef.current = listening;
  useEffect(() => {
    if (listening && floor && floor.floor?.id !== listening) void finishSpeech.current(listening);
  }, [floor, listening]);
  useEffect(() => () => {
    if (listeningRef.current) void finishSpeech.current(listeningRef.current);
  }, []);

  useEffect(() => {
    for (const item of speeches) {
      if (!item.mine || item.arabicText || retried.current.has(item.id)) continue;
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
    const timer = setInterval(() => void load(), 4000);
    return () => clearInterval(timer);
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

  if (!session && !error) return <Loading />;
  if (!session) return <Loading error={error} onRetry={() => void load()} />;

  return (
    <Screen>
      <Card gold>
        <T weight="bold" size={20}>{i18n.text(session.meetingTitle)}</T>
        <T color={colors.muted} size={14}>{i18n.fill('sittingNo', { count: session.sittingNo })}</T>
        <T weight="semi" color={session.hasQuorum ? colors.ok : colors.danger} style={{ marginTop: 8 }}>
          {session.hasQuorum ? i18n.t('quorumMet') : i18n.t('quorumShort')}
        </T>
        <T>{i18n.fill('presentOf', { present: session.present, base: session.quorumBase, required: session.quorumRequired })}</T>
        {session.rule && !session.rule.verified ? <T size={12} color={colors.muted} style={{ marginTop: 6 }}>{i18n.t('quorumUnverified')}</T> : null}
        {i18n.user?.membershipId && session.myAttendance !== 'in' ? (
          <Button label={i18n.t('markAttendance')} onPress={() => void act(`/sessions/${sessionId}/attendance`, { direction: 'in' })} disabled={busy} />
        ) : null}
      </Card>

      {error ? <T color={colors.danger} style={{ marginBottom: 8 }}>{error}</T> : null}

      <Card>
        <T weight="bold">{i18n.t('floor')}</T>
        {floor?.floor ? (
          <>
            <T weight="semi" style={{ marginTop: 8 }}>{i18n.text(floor.floor.fullName)}{floor.floor.mine ? ` · ${i18n.t('you')}` : ''}</T>
            <SpeechClock
              startedAt={floor.floor.startedAt}
              allottedSeconds={floor.floor.allottedSeconds}
              caption={floor.floor.mine ? i18n.t('yourTurn') : i18n.t('speaking')}
            />
            {floor.floor.mine && listening === floor.floor.id ? (
              <View style={{ marginTop: 10 }}>
                <T size={13} color={colors.muted}>{i18n.t('speechListening')}</T>
                <T size={13} color={colors.green}>{i18n.t('speechPrivate')}</T>
                {capture.preparing ? <T size={12} color={colors.muted} style={{ marginTop: 6 }}>{i18n.t('speechModel')}</T> : null}
                {capture.preview ? <T size={16} style={{ marginTop: 6, lineHeight: 26, writingDirection: 'rtl', textAlign: 'right' }}>{capture.preview}</T> : null}
                {capture.original && capture.original !== capture.preview ? <T size={12} color={colors.muted} style={{ marginTop: 4 }}>{capture.original}</T> : null}
              </View>
            ) : null}
            {floor.floor.mine ? (
              <Button label={i18n.t('endMyTurn')} kind="danger" disabled={busy} onPress={() => void endMyTurn(floor.floor!.id)} />
            ) : canManageFloor ? (
              <Button label={i18n.t('endTurn')} kind="danger" disabled={busy} onPress={() => void act(`/floor-turns/${floor.floor!.id}/end`)} />
            ) : null}
          </>
        ) : <T color={colors.muted} style={{ marginTop: 6 }}>{i18n.t('nobodySpeaking')}</T>}
        {capture.error ? <T size={13} color={colors.danger} style={{ marginTop: 6 }}>{capture.error}</T> : null}
        {speechNotice ? <T size={14} color={colors.ok} style={{ marginTop: 8 }}>{speechNotice}</T> : null}
        {i18n.can('speaking.request') ? <Button label={i18n.t('requestFloor')} kind="gold" disabled={busy} onPress={() => void act(`/sessions/${sessionId}/speaking-requests`, { kind: 'speech' })} /> : null}
      </Card>

      {speeches.length > 0 ? (
        <>
          <T weight="bold" style={{ marginBottom: 8 }}>{canManageFloor ? i18n.t('sessionSpeeches') : i18n.t('mySpeeches')}</T>
          {speeches.map((item) => <SpeechCard key={item.id} item={item} />)}
        </>
      ) : null}

      <T weight="bold" style={{ marginBottom: 8 }}>{i18n.t('queue')}</T>
      {floor && floor.queue.length === 0 ? <T color={colors.muted} style={{ marginBottom: 12 }}>{i18n.t('emptyQueue')}</T> : null}
      {floor?.queue.map((item) => (
        <Card key={item.id}>
          <T weight="semi">{i18n.n(item.rank)}. {i18n.text(item.fullName)}</T>
          <T color={colors.muted} size={13}>{item.iso2} · {item.status}</T>
          {canManageFloor && item.status === 'queued' && !floor.floor ? (
            <Button label={i18n.t('grantFloor')} disabled={busy} onPress={() => void act(`/speaking-requests/${item.id}/grant`)} />
          ) : null}
        </Card>
      ))}

      {votes.map((vote) => (
        <Pressable key={vote.id} onPress={() => navigation.navigate('Vote', { id: vote.id })}>
          <Card>
            <Badge label={voteStateLabel(vote.state, i18n.t)} tone={vote.state === 'open' ? 'green' : 'gold'} />
            <T weight="semi" style={{ marginTop: 8 }}>{i18n.text(vote.question)}</T>
          </Card>
        </Pressable>
      ))}

      <T weight="bold" style={{ marginBottom: 8 }}>{i18n.t('chamber')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
        <Legend color={colors.present} label={i18n.t('present')} />
        <Legend color={colors.absent} label={i18n.t('absent')} />
        <Legend color={colors.gold} label={i18n.t('speaking')} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', direction: 'ltr' }}>
        {seats.map((seat) => (
          <SeatDot key={seat.label} seat={seat} onPress={() => setSelected(seat)} />
        ))}
      </View>
      <Modal visible={selected !== null} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,42,35,0.45)', justifyContent: 'flex-end' }} onPress={() => setSelected(null)}>
          <Pressable onPress={(event) => event.stopPropagation()} style={{ backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22 }}>
            <T size={12} color={colors.gold} weight="semi">{i18n.t('seatInfo')} · {selected?.label}</T>
            <T weight="bold" size={22} style={{ marginTop: 6 }}>{selected?.fullName ? i18n.text(selected.fullName) : i18n.t('seatEmpty')}</T>
            {selected?.iso2 ? <T color={colors.muted}>{selected.iso2}{selected.mine ? ` · ${i18n.t('you')}` : ''}</T> : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <Badge label={selected?.present ? i18n.t('present') : i18n.t('absent')} tone={selected?.present ? 'green' : 'gold'} />
              {selected?.speaking ? <Badge label={i18n.t('speaking')} tone="green" /> : null}
            </View>
            <Button label={i18n.t('close')} kind="ghost" onPress={() => setSelected(null)} />
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function SeatDot({ seat, onPress }: { seat: Seat; onPress: () => void }) {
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

  return (
    <View style={{ width: `${100 / 11}%`, padding: 2 }}>
      <Pressable
        onPress={onPress}
        onPressIn={() => Animated.spring(scale, { toValue: 0.9, useNativeDriver: true, speed: 40 }).start()}
        onPressOut={() => Animated.spring(scale, { toValue: seat.speaking ? 1.04 : 1, useNativeDriver: true, speed: 40 }).start()}
      >
        <Animated.View style={{
          aspectRatio: 1,
          borderRadius: 8,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale }],
          backgroundColor: seat.speaking ? colors.gold : seat.present ? colors.present : colors.absent,
          borderWidth: seat.mine ? 2 : 0,
          borderColor: colors.green,
        }}>
          <T size={8} weight="semi" color={seat.speaking ? colors.greenDeep : colors.ink}>{seat.iso2 || seat.label}</T>
        </Animated.View>
      </Pressable>
    </View>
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
          <T weight="semi">{i18n.text(item.fullName)}{item.iso2 ? ` · ${item.iso2}` : ''}</T>
          <Badge label={languageLabel} tone={foreign ? 'gold' : 'green'} />
        </View>
        <T size={12} color={colors.muted}>{i18n.when(item.savedAt)}</T>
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
