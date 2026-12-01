import { useCallback, useLayoutEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { api, savePdfToDownloads } from '../api';
import { asList, meetingStatusBadgeLabel } from '../format';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { CirculatedProgramme, Meeting, MeetingDetail, VoteSummary } from '../types';
import { Rise } from '../motion';
import { HallHeroBanner } from '../HallHeroBanner';
import { hallImageSource } from '../hallImagery';
import { ActionCell, ActionRow, Badge, Button, Card, CompactButton, DocChip, EnterLiveCta, Field, InsetPanel, Loading, MemberAppHeader, Screen, SectionHeader, T, useAppNav, useContentFrame, voteStateLabel } from '../ui';

export function sittingKindLabel(t: (key: 'sittingRegular' | 'sittingProcedural' | 'sittingEmergency' | 'sittingHearing') => string, kind: string | null) {
  if (kind === 'procedural') return t('sittingProcedural');
  if (kind === 'emergency') return t('sittingEmergency');
  if (kind === 'hearing') return t('sittingHearing');
  return t('sittingRegular');
}
export function AgendaVoteCard({ vote, onPress }: { vote: VoteSummary; onPress: () => void }) {
  const i18n = useI18n();
  const yes = vote.yesCount ?? 0;
  const no = vote.noCount ?? 0;
  const abstain = vote.abstainCount ?? 0;
  const total = yes + no + abstain;
  const showHistory = !vote.isSecret && vote.state !== 'draft';
  const open = vote.state === 'open';
  const icon = open ? 'megaphone-outline' : vote.state === 'closed' ? 'checkmark-done-outline' : 'time-outline';
  const share = (count: number) => (total > 0 ? `${(count / total) * 100}%` : '0%');
  return (
    <Pressable onPress={onPress}>
      <Card style={{ marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: open ? colors.okSoft : colors.goldSoft,
          }}>
            <Ionicons name={icon} size={22} color={open ? colors.ok : colors.green} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <T weight="semi" size={15} style={{ flex: 1 }} numberOfLines={2}>{i18n.text(vote.question)}</T>
              <Badge label={voteStateLabel(vote.state, i18n.t)} tone={open ? 'green' : vote.state === 'closed' ? 'muted' : 'gold'} />
            </View>
            {vote.openedAt ? <T size={12} color={colors.muted}>{i18n.when(vote.openedAt)}</T> : null}
          </View>
        </View>
        {showHistory ? (
          <View style={{ marginTop: 12 }}>
            <View style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.line, flexDirection: 'row' }}>
              {total > 0 ? (
                <>
                  <View style={{ width: share(yes), backgroundColor: '#1B7A4A' }} />
                  <View style={{ width: share(no), backgroundColor: '#C62828' }} />
                  <View style={{ width: share(abstain), backgroundColor: '#94A3B8' }} />
                </>
              ) : null}
            </View>
            <T size={12} weight="semi" style={{ marginTop: 8 }}>
              {i18n.fill('voteTallyShort', { yes, no, abstain })}
            </T>
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

export function clockLabel(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }).format(date);
}

export function sittingKindOf(kind: string | null | undefined) {
  if (kind === 'procedural' || kind === 'emergency' || kind === 'hearing') return kind;
  return 'regular';
}

export function sittingRank(item: { liveState: string | null; invited?: boolean }) {
  if (item.liveState === 'open' && item.invited) return 0;
  if (item.liveState === 'open') return 1;
  if (item.invited && item.liveState === 'suspended') return 2;
  if (item.invited) return 3;
  return 4;
}

export function HallEntry({ meeting }: { meeting: MeetingDetail }) {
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

export function AttendanceInset({ meeting, onChanged }: { meeting: MeetingDetail; onChanged: () => void }) {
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

export function MeetingCalendar({ meetings, selected, onSelect }: { meetings: Meeting[]; selected: string | null; onSelect: (day: string | null) => void }) {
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

