import { useCallback, useLayoutEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { api, savePdfToDownloads } from '../api';
import { asList, meetingStatusBadgeLabel } from '../format';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { CirculatedProgramme, Meeting, MeetingDetail } from '../types';
import { Rise } from '../motion';
import { HallHeroBanner } from '../HallHeroBanner';
import { hallImageSource } from '../hallImagery';
import { ActionCell, ActionRow, Badge, Button, Card, CompactButton, DocChip, EnterLiveCta, Field, InsetPanel, Loading, MemberAppHeader, PaperGlyph, Screen, SectionHeader, T, useAppNav, useContentFrame, voteStateLabel } from '../ui';

function sittingKindLabel(t: (key: 'sittingRegular' | 'sittingProcedural' | 'sittingEmergency' | 'sittingHearing') => string, kind: string | null) {
  if (kind === 'procedural') return t('sittingProcedural');
  if (kind === 'emergency') return t('sittingEmergency');
  if (kind === 'hearing') return t('sittingHearing');
  return t('sittingRegular');
}

export function MeetingsScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const [rows, setRows] = useState<Meeting[] | null>(null);
  const [programmes, setProgrammes] = useState<CirculatedProgramme[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const { frame } = useContentFrame();

  const load = useCallback(async () => {
    try {
      const [meetings, circulated] = await Promise.all([
        api<Meeting[]>('/meetings'),
        api<CirculatedProgramme[]>('/programmes/circulated').catch(() => [] as CirculatedProgramme[]),
      ]);
      setRows(asList<Meeting>(meetings));
      setProgrammes(asList<CirculatedProgramme>(circulated));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));
  useLiveRefresh(i18n.token, (name) => {
    if (name === 'session.changed' || name === 'session.ended' || name === 'vote.opened' || name === 'vote.closed' || name === 'hub.reconnected' || name === 'app.active') {
      void load();
    }
  });

  if (!rows && !error) return <Loading />;
  if (!rows && error) return <Loading error={error} onRetry={() => void load()} />;

  const shown = [...(rows ?? [])]
    .filter((item) => !day || (item.startsAt ?? '').slice(0, 10) === day)
    .sort((a, b) => sittingRank(a) - sittingRank(b));

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={[{ padding: 16 }, frame]}
      data={shown}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={(
        <>
          <SectionHeader
            title={i18n.t('meetings')}
            trailing={(
              <T size={12} color={colors.muted} weight="semi">
                {new Date().toLocaleDateString(i18n.locale === 'ar' ? 'ar' : i18n.locale, { day: 'numeric', month: 'short', year: 'numeric' })}
              </T>
            )}
          />
          {programmes.length > 0 ? (
            <Card style={{ marginBottom: 12 }}>
              <T weight="bold">{i18n.t('meetingsProgramme')}</T>
              <T color={colors.muted} size={13} style={{ marginTop: 4 }}>{i18n.t('programmeCirculated')}</T>
              {programmes.map((prog) => (
                <View key={prog.id} style={{ marginTop: 10 }}>
                  <T weight="semi" color={colors.gold}>{i18n.fill('programmeVersion', { no: i18n.n(prog.versionNo) })} · {i18n.t('meetings')} {i18n.n(prog.sessionNumber)}</T>
                  {(prog.meetings ?? []).map((m) => (
                    <Pressable key={m.id} onPress={() => navigation.navigate('Meeting', { id: m.id })} style={{ marginTop: 6 }}>
                      <T size={14}>{i18n.text(m.bodyName)} · {i18n.text(m.title)}</T>
                      <T color={colors.muted} size={12}>{i18n.when(m.startsAt)}</T>
                    </Pressable>
                  ))}
                </View>
              ))}
            </Card>
          ) : null}
          <MeetingCalendar meetings={rows ?? []} selected={day} onSelect={setDay} />
          <T color={colors.muted} size={12} style={{ marginTop: 8, marginBottom: 8 }}>{i18n.t('ordinaryCalendar')}</T>
        </>
      )}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} tintColor={colors.green} />}
      ListEmptyComponent={<T color={colors.muted}>{i18n.t('empty')}</T>}
      renderItem={({ item, index }) => (
        <Rise delay={Math.min(index, 6) * 50}>
        <Pressable onPress={() => navigation.navigate('Meeting', { id: item.id })}>
          <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 10, marginBottom: 4 }}>
            <View style={{ width: 58, alignItems: 'flex-end', paddingTop: 16 }}>
              <T weight="bold" size={14}>{clockLabel(item.startsAt)}</T>
              <T size={12} color={colors.muted}>{clockLabel(item.endsAt)}</T>
            </View>
            <View style={{ width: 14, alignItems: 'center', paddingTop: 18 }}>
              <View style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                borderWidth: 2,
                borderColor: item.liveState === 'open' ? '#1F6B4A' : colors.green,
                backgroundColor: item.liveState === 'open' ? '#1F6B4A' : colors.card,
              }} />
              <View style={{ width: 2, flex: 1, backgroundColor: colors.line, marginTop: 4 }} />
            </View>
            <Card live={item.liveState === 'open'} style={{ flex: 1, marginBottom: 8 }}>
              <T weight="bold" size={16}>{i18n.text(item.title)}</T>
              <T color={colors.muted} size={13} style={{ marginTop: 4 }}>{i18n.text(item.body.name)} · {i18n.text(item.venueName)}</T>
              <T color={colors.muted} size={12} style={{ marginTop: 4 }}>{sittingKindLabel(i18n.t, item.sittingKind)}</T>
            </Card>
          </View>
        </Pressable>
        </Rise>
      )}
    />
  );
}

export function MeetingScreen({ route }: { route: { params: { id: string } } }) {
  const i18n = useI18n();
  const navigation = useAppNav();
  const stackNav = useNavigation();
  const [meeting, setMeeting] = useState<MeetingDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  useLayoutEffect(() => {
    stackNav.setOptions({ headerShown: false });
  }, [stackNav]);

  const load = useCallback(async () => {
    try {
      setMeeting(await api<MeetingDetail>(`/meetings/${route.params.id}`));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, [route.params.id]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));
  useLiveRefresh(i18n.token, (name) => {
    if (name === 'session.changed' || name === 'session.ended' || name === 'hub.reconnected' || name === 'app.active') {
      void load();
    }
  });
  if (!meeting && !error) return <Loading />;
  if (!meeting) return <Loading error={error} onRetry={() => void load()} />;

  const shared = meeting.agenda?.items.flatMap((item) => item.documents) ?? [];

  return (
    <Screen>
      <MemberAppHeader
        showBack
        safeTop
        bleed={false}
        badge={i18n.text(i18n.user?.state?.name) || undefined}
      />
      <Rise>
      <Card live={meeting.liveState === 'open'} style={{ overflow: 'visible' }}>
        <HallHeroBanner
          bleed
          flightId={meeting.liveSessionId ?? undefined}
          source={hallImageSource(meeting.body.code, meeting.sittingKind, i18n.text(meeting.venueName))}
          kicker={i18n.text(meeting.body.name)}
          title={i18n.text(meeting.title)}
          subtitle={i18n.text(meeting.venueName)}
          meta={[i18n.when(meeting.startsAt), meeting.venueCity].filter(Boolean).join(' · ')}
          live={meeting.liveState === 'open'}
          liveLabel={i18n.t('liveNow')}
          height={meeting.liveState === 'open' ? 184 : 160}
        />
        {meeting.liveState !== 'open' ? (
          <Badge label={meetingStatusBadgeLabel(meeting, i18n.locale, i18n.t)} tone="muted" />
        ) : null}
        <T color={colors.muted} size={12} style={{ marginTop: 8 }}>{i18n.when(meeting.startsAt)} – {i18n.when(meeting.endsAt)}</T>
        <T size={13} color={colors.green} style={{ marginTop: 8 }}>{i18n.t('noVideo')}</T>
        {meeting.invited ? <AttendanceInset meeting={meeting} onChanged={() => void load()} /> : null}
        <HallEntry meeting={meeting} />
      </Card>
      </Rise>

      <Rise delay={80}>
      <SectionHeader title={i18n.t('sharedDocs')} trailing={shared.length ? <Badge label={i18n.n(shared.length)} tone="muted" /> : undefined} />
      {downloadNote ? <T color={colors.ok} size={13} style={{ marginBottom: 8 }}>{downloadNote}</T> : null}
      {shared.length === 0 ? (
        <T color={colors.muted} style={{ marginBottom: 12 }}>{i18n.t('noItems')}</T>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          {shared.map((doc) => (
            <Pressable
              key={doc.id}
              onPress={() => navigation.navigate('Document', { id: doc.id })}
              style={{ flexBasis: '47%', flexGrow: 1 }}
            >
              <Card style={{ marginBottom: 0 }}>
                <PaperGlyph />
                <T weight="semi" size={14} style={{ marginTop: 10 }} numberOfLines={2}>{i18n.text(doc.title)}</T>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, gap: 6 }}>
                  <T size={12} color={colors.gold} weight="semi">{doc.referenceNo || (doc.mimeType?.includes('pdf') ? 'PDF' : i18n.t('sharedDocs'))}</T>
                  {doc.hasFile ? (
                    <Pressable
                      hitSlop={8}
                      disabled={downloadingId === doc.id}
                      onPress={() => {
                        setDownloadingId(doc.id);
                        setDownloadNote(null);
                        void savePdfToDownloads(`/documents/${doc.id}/file`, doc.referenceNo || doc.id)
                          .then((saved) => setDownloadNote(i18n.fill('savedToDownloads', { name: saved })))
                          .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : i18n.t('retry')))
                          .finally(() => setDownloadingId(null));
                      }}
                    >
                      <T size={12} weight="semi" color={colors.green}>{downloadingId === doc.id ? i18n.t('downloading') : i18n.t('downloadPdf')}</T>
                    </Pressable>
                  ) : null}
                </View>
              </Card>
            </Pressable>
          ))}
        </View>
      )}
      </Rise>

      <Card>
        <SectionHeader
          compact
          title={i18n.t('publishedAgenda')}
          trailing={(meeting.agenda?.items ?? []).length ? <Badge label={`${i18n.n((meeting.agenda?.items ?? []).length)}`} tone="muted" /> : undefined}
        />
        {!(meeting.agenda?.items ?? []).length ? (
          <T color={colors.muted}>{i18n.t('noItems')}</T>
        ) : (meeting.agenda?.items ?? []).map((item, index, list) => (
          <View key={item.id} style={{ flexDirection: 'row', alignItems: 'stretch', gap: 10 }}>
            <View style={{ width: 28, alignItems: 'center' }}>
              <View style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                borderWidth: 1.5,
                borderColor: colors.green,
                backgroundColor: colors.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <T size={12} weight="bold" color={colors.green}>{i18n.n(item.position || index + 1)}</T>
              </View>
              {index < list.length - 1 ? <View style={{ width: 2, flex: 1, backgroundColor: '#D5DEE8', marginVertical: 4 }} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: 12 }}>
              <T weight="semi" size={15}>{i18n.text(item.title)}</T>
              {(item.documents ?? []).map((doc) => (
                <DocChip
                  key={doc.id}
                  label={i18n.text(doc.title)}
                  onPress={() => navigation.navigate('Document', { id: doc.id })}
                />
              ))}
            </View>
          </View>
        ))}
      </Card>

      <T weight="bold" size={18} style={{ marginBottom: 8 }}>{i18n.t('votesOnAgenda')}</T>
      {(meeting.votes ?? []).length === 0 ? <T color={colors.muted} style={{ marginBottom: 12 }}>{i18n.t('noItems')}</T> : (meeting.votes ?? []).map((vote) => (
        <Pressable key={vote.id} onPress={() => navigation.navigate('Vote', { id: vote.id })}>
          <Card>
            <Badge label={voteStateLabel(vote.state, i18n.t)} tone={vote.state === 'open' ? 'green' : 'gold'} />
            <T weight="semi" style={{ marginTop: 8 }}>{i18n.text(vote.question)}</T>
          </Card>
        </Pressable>
      ))}

      {(meeting.decisions ?? []).length > 0 ? <T weight="bold" size={18} style={{ marginBottom: 8 }}>{i18n.t('decisions')}</T> : null}
      {(meeting.decisions ?? []).map((item) => (
        <Card key={item.id}>
          <T weight="semi">{item.number}</T>
          <T style={{ marginTop: 4 }}>{i18n.text(item.title)}</T>
          <T color={colors.muted} size={14} style={{ marginTop: 4 }}>{i18n.text(item.bodyText)}</T>
        </Card>
      ))}
    </Screen>
  );
}

function clockLabel(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }).format(date);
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
  const open = meeting.liveState === 'open' && Boolean(meeting.liveSessionId) && (meeting.invited || staff);
  if (meeting.liveState === 'closed' || meeting.liveState !== 'open') {
    const reason = meeting.liveState === 'suspended'
      ? i18n.t('sittingRaised')
      : meeting.liveState === 'closed'
        ? i18n.t('closedSitting')
        : meeting.liveState === 'open'
          ? i18n.t('notInvited')
          : i18n.t('notStarted');
    if (!open) return <T color={meeting.liveState === 'closed' ? colors.danger : colors.muted} size={14} style={{ marginTop: 10 }}>{reason}</T>;
  }
  if (open && meeting.liveSessionId) {
  return (
      <EnterLiveCta
        label={i18n.t('openSitting')}
        onPress={() => navigation.navigate('Live', {
          sessionId: meeting.liveSessionId!,
          bodyCode: meeting.body.code,
          sittingKind: meeting.sittingKind,
          venueName: i18n.text(meeting.venueName),
          title: i18n.text(meeting.title),
        })}
      />
    );
  }
  return <T color={colors.muted} size={14} style={{ marginTop: 10 }}>{i18n.t('notStarted')}</T>;
}

function AttendanceInset({ meeting, onChanged }: { meeting: MeetingDetail; onChanged: () => void }) {
  const i18n = useI18n();
  const [reason, setReason] = useState(meeting.myApology?.reason ?? '');
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const closed = meeting.liveState === 'closed';
  const statusLabel =
    meeting.myAttendance === 'in'
      ? i18n.t('attendanceMarked')
      : meeting.myApology
        ? i18n.t('apologySent')
        : i18n.t('absent');

  const statusTone = meeting.myAttendance === 'in' ? 'green' : meeting.myApology ? 'gold' : 'muted';

  if (closed) {
    return (
      <InsetPanel style={{ marginTop: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <T size={12} weight="bold">{i18n.t('markAttendance')}</T>
          <Badge label={statusLabel} tone={statusTone} />
        </View>
        {meeting.myApology?.reason ? (
          <T color={colors.muted} size={13} style={{ marginTop: 8 }}>{meeting.myApology.reason}</T>
        ) : null}
      </InsetPanel>
    );
  }

  return (
    <InsetPanel style={{ marginTop: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <T size={12} weight="bold">{i18n.t('markAttendance')}</T>
        <Badge label={statusLabel} tone={statusTone} />
      </View>
      <View>
        {meeting.liveState === 'open' && meeting.liveSessionId ? (
          <ActionRow tight>
            <ActionCell>
              <CompactButton
                label={i18n.t('markAttendance')}
                fill
                disabled={busy || meeting.myAttendance === 'in'}
                onPress={() => {
                  setBusy(true);
                  void api(`/sessions/${meeting.liveSessionId}/attendance`, { method: 'POST', body: { direction: 'in' } })
                    .then(() => { setNote(i18n.t('attendanceMarked')); onChanged(); })
                    .catch((caught: unknown) => setNote(caught instanceof Error ? caught.message : i18n.t('retry')))
                    .finally(() => setBusy(false));
                }}
              />
            </ActionCell>
            <ActionCell>
              <CompactButton
                label={busy ? i18n.t('loading') : i18n.t('apology')}
                kind="ghost"
                fill
                disabled={busy || !reason.trim()}
                onPress={() => {
                  if (!reason.trim()) return;
                  setBusy(true);
                  void api(`/meetings/${meeting.id}/apology`, { method: 'POST', body: { reason: reason.trim() } })
                    .then(() => { setNote(i18n.t('apologySent')); onChanged(); })
                    .catch((caught: unknown) => setNote(caught instanceof Error ? caught.message : i18n.t('retry')))
                    .finally(() => setBusy(false));
                }}
              />
            </ActionCell>
          </ActionRow>
        ) : (
          <Button
            label={busy ? i18n.t('loading') : i18n.t('apology')}
            kind="ghost"
            fill
            noMargin
            disabled={busy || !reason.trim()}
            onPress={() => {
              setBusy(true);
              void api(`/meetings/${meeting.id}/apology`, { method: 'POST', body: { reason: reason.trim() } })
                .then(() => { setNote(i18n.t('apologySent')); onChanged(); })
                .catch((caught: unknown) => setNote(caught instanceof Error ? caught.message : i18n.t('retry')))
                .finally(() => setBusy(false));
            }}
          />
        )}
        <Field label={i18n.t('apologyHint')} value={reason} onChangeText={setReason} />
        {meeting.myApology ? (
          <T color={colors.muted} size={13} style={{ marginTop: 4 }}>{meeting.myApology.reason}</T>
        ) : null}
        {note ? <T size={13} color={colors.green} style={{ marginTop: 6 }}>{note}</T> : null}
      </View>
    </InsetPanel>
  );
}

function MeetingCalendar({ meetings, selected, onSelect }: { meetings: Meeting[]; selected: string | null; onSelect: (day: string | null) => void }) {
  const i18n = useI18n();
  const anchor = meetings.find((item) => item.startsAt)?.startsAt ?? new Date().toISOString();
  const cursor = new Date(anchor);
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const marked = new Set(meetings.map((item) => (item.startsAt ?? '').slice(0, 10)));
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, index) => index + 1)];
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T weight="bold">{i18n.t('calendar')}</T>
        {selected ? <Button label={i18n.t('sittingsNow')} kind="ghost" onPress={() => onSelect(null)} /> : null}
      </View>
      <T color={colors.muted} size={13}>{cursor.toLocaleDateString(i18n.locale === 'ar' ? 'ar' : i18n.locale, { month: 'long', year: 'numeric' })}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
        {cells.map((day, index) => {
          if (!day) return <View key={`e-${index}`} style={{ width: `${100 / 7}%`, height: 36 }} />;
          const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const active = selected === key;
          const has = marked.has(key);
          return (
            <Pressable key={key} onPress={() => onSelect(active ? null : key)} style={{ width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ minWidth: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.green : 'transparent' }}>
                <T size={14} weight={has || active ? 'bold' : 'regular'} color={active ? colors.ivory : colors.ink}>{day}</T>
              </View>
              <View style={{ width: 4, height: 4, borderRadius: 2, marginTop: 2, backgroundColor: has && !active ? colors.gold : 'transparent' }} />
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}
