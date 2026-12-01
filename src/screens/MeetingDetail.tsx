import { useCallback, useLayoutEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { api, savePdfToDownloads } from '../api';
import { asList, meetingStatusBadgeLabel } from '../format';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { useAppDispatch, useAppSelector } from '../store';
import { meetingDetailSaved } from '../store/catalogSlice';
import { colors } from '../theme';
import type { CirculatedProgramme, Meeting, MeetingDetail, VoteSummary } from '../types';
import { Rise } from '../motion';
import { HallHeroBanner } from '../HallHeroBanner';
import { hallImageSource } from '../hallImagery';
import { ActionCell, ActionRow, Badge, Button, Card, CompactButton, DocChip, EnterLiveCta, Field, InsetPanel, Loading, MemberAppHeader, Screen, SectionHeader, T, useAppNav, useContentFrame, voteStateLabel } from '../ui';
import { AgendaVoteCard, AttendanceInset, HallEntry, sittingKindLabel } from './meetingParts';

export function MeetingScreen({ route }: { route: { params: { id: string } } }) {
  const i18n = useI18n();
  const navigation = useAppNav();
  const stackNav = useNavigation();
  const dispatch = useAppDispatch();
  const meeting = useAppSelector((state) => state.catalog.meetingById[route.params.id]);
  const [error, setError] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  useLayoutEffect(() => {
    stackNav.setOptions({ headerShown: false });
  }, [stackNav]);

  const load = useCallback(async () => {
    try {
      dispatch(meetingDetailSaved(await api<MeetingDetail>(`/meetings/${route.params.id}`)));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, [dispatch, route.params.id]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));
  useLiveRefresh(i18n.token, (name) => {
    if (name === 'session.changed' || name === 'session.ended' || name === 'hub.reconnected' || name === 'app.active') {
      void load();
    }
  });
  if (!meeting) return <Loading error={error} onRetry={() => void load()} />;

  const shared = meeting.agenda?.items.flatMap((item) => item.documents) ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
    <MemberAppHeader
      showBack
      safeTop
      bleed={false}
      badge={i18n.text(i18n.user?.state?.name) || undefined}
    />
    <Screen>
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
          height={meeting.liveState === 'open' ? 232 : 188}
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
      <SectionHeader title={i18n.t('sessionDocs')} trailing={shared.length ? <Badge label={i18n.n(shared.length)} tone="muted" /> : undefined} />
      {downloadNote ? <T color={colors.ok} size={13} style={{ marginBottom: 8 }}>{downloadNote}</T> : null}
      {shared.length === 0 ? (
        <T color={colors.muted} style={{ marginBottom: 12 }}>{i18n.t('noItems')}</T>
      ) : (
        <Card style={{ padding: 0, marginBottom: 12 }}>
          {shared.map((doc, index) => {
            const kind = doc.referenceNo || (doc.mimeType?.includes('pdf') ? 'PDF' : i18n.t('sharedDocs'));
            return (
              <Pressable
                key={doc.id}
                onPress={() => navigation.navigate('Document', { id: doc.id })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 14,
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: colors.line,
                }}
              >
                <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="document-text" size={22} color={colors.green} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T weight="semi" size={15} numberOfLines={2}>{i18n.text(doc.title)}</T>
                  <T size={12} color={colors.muted} style={{ marginTop: 3 }} numberOfLines={1}>{kind}</T>
                </View>
                {doc.hasFile ? (
                  <Pressable
                    hitSlop={8}
                    accessibilityLabel={i18n.t('downloadPdf')}
                    disabled={downloadingId === doc.id}
                    onPress={() => {
                      setDownloadingId(doc.id);
                      setDownloadNote(null);
                      void savePdfToDownloads(`/documents/${doc.id}/file`, doc.referenceNo || doc.id)
                        .then((saved) => setDownloadNote(i18n.fill('savedToDownloads', { name: saved })))
                        .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : i18n.t('retry')))
                        .finally(() => setDownloadingId(null));
                    }}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.present,
                      opacity: downloadingId === doc.id ? 0.5 : 1,
                    }}
                  >
                    <Ionicons name={downloadingId === doc.id ? 'hourglass-outline' : 'download-outline'} size={18} color={colors.green} />
                  </Pressable>
                ) : (
                  <Ionicons name={i18n.locale === 'ar' ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.muted} />
                )}
              </Pressable>
            );
          })}
        </Card>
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
              {index < list.length - 1 ? <View style={{ width: 2, flex: 1, backgroundColor: colors.line, marginVertical: 4 }} /> : null}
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
        <AgendaVoteCard key={vote.id} vote={vote} onPress={() => navigation.navigate('Vote', { id: vote.id })} />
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
    </View>
  );
}
