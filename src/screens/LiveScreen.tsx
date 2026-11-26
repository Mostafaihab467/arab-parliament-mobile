import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { FloorState, LiveSession, Seat, VoteSummary } from '../types';
import { Badge, Button, Card, Loading, Screen, T, useAppNav, useHeader, voteStateLabel } from '../ui';

export function LiveScreen({ route }: { route: { params: { sessionId: string } } }) {
  const i18n = useI18n();
  const navigation = useAppNav();
  const sessionId = route.params.sessionId;
  const [session, setSession] = useState<LiveSession | null>(null);
  const [floor, setFloor] = useState<FloorState | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [votes, setVotes] = useState<VoteSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useHeader(i18n.t('chamber'));

  const load = useCallback(async () => {
    try {
      const [nextSession, nextFloor, nextSeats, nextVotes] = await Promise.all([
        api<LiveSession>(`/sessions/${sessionId}`),
        api<FloorState>(`/sessions/${sessionId}/floor`),
        api<Seat[]>(`/sessions/${sessionId}/chamber`),
        api<VoteSummary[]>(`/sessions/${sessionId}/votes`),
      ]);
      setSession(nextSession);
      setFloor(nextFloor);
      setSeats(nextSeats);
      setVotes(nextVotes);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, [sessionId]);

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
            <T weight="semi" style={{ marginTop: 8 }}>{i18n.text(floor.floor.fullName)}</T>
            <T color={colors.muted} size={14}>{i18n.n(floor.floor.allottedSeconds)}s · {i18n.when(floor.floor.startedAt)}</T>
            {i18n.can('speaking.manage') ? <Button label={i18n.t('endTurn')} kind="danger" disabled={busy} onPress={() => void act(`/floor-turns/${floor.floor!.id}/end`)} /> : null}
          </>
        ) : <T color={colors.muted} style={{ marginTop: 6 }}>{i18n.t('nobodySpeaking')}</T>}
        {i18n.can('speaking.request') ? <Button label={i18n.t('requestFloor')} kind="gold" disabled={busy} onPress={() => void act(`/sessions/${sessionId}/speaking-requests`, { kind: 'speech' })} /> : null}
      </Card>

      <T weight="bold" style={{ marginBottom: 8 }}>{i18n.t('queue')}</T>
      {floor && floor.queue.length === 0 ? <T color={colors.muted} style={{ marginBottom: 12 }}>{i18n.t('emptyQueue')}</T> : null}
      {floor?.queue.map((item) => (
        <Card key={item.id}>
          <T weight="semi">{i18n.n(item.rank)}. {i18n.text(item.fullName)}</T>
          <T color={colors.muted} size={13}>{item.iso2} · {item.status}</T>
          {i18n.can('speaking.manage') && item.status === 'queued' && !floor.floor ? (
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
          <View key={seat.label} style={{ width: `${100 / 11}%`, padding: 2 }}>
            <View style={{
              aspectRatio: 1,
              borderRadius: 6,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: seat.speaking ? colors.gold : seat.present ? colors.present : colors.absent,
              borderWidth: seat.mine ? 2 : 0,
              borderColor: colors.green,
            }}>
              <T size={8} weight="semi" color={seat.speaking ? colors.greenDeep : colors.ink}>{seat.iso2 || seat.label}</T>
            </View>
          </View>
        ))}
      </View>
    </Screen>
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
