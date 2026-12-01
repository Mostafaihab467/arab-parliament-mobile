import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useI18n } from '../../session';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme';
import { ActionCell, ActionRow, Badge, Button, Card, Face, Flag, IconTile, InsetPanel, Named, Screen, SectionHeader, T } from '../../ui';
import { SpeechClock } from '../../speech';
import { speakingKindKey } from '../../i18n';
import { SpeechCard } from './widgets';

export function LiveTalkColumn(p: {
  hallHero: ReactNode;
  error: string | null;
  floor: import('../../types').FloorState | null;
  i18n: ReturnType<typeof useI18n>;
  capture: { preparing: boolean; preview: string; original: string; error: string | null };
  listening: string | null;
  endMyTurn: (turnId: string) => Promise<void>;
  canManageFloor: boolean;
  act: (path: string, body?: unknown) => Promise<void>;
  busy: boolean;
  speechNotice: string | null;
  myQueuedRequest: { id: string; rank: number } | null;
  mustRegisterAttendance: boolean;
  setNotice: (notice: { title: string; body: string } | null) => void;
  sessionId: string;
  speeches: import('../../types').SpeechTranscript[];
  talkOpen: boolean;
  setTalkOpen: (open: boolean) => void;
  insets: { bottom: number };
  canManageBreaks: boolean;
  staffBreaks: import('../../types').BreakRequest[];
}) {
  const {
    hallHero, error, floor, i18n, capture, listening, endMyTurn, canManageFloor, act, busy,
    speechNotice, myQueuedRequest, mustRegisterAttendance, setNotice, sessionId, speeches,
    talkOpen, setTalkOpen, insets, canManageBreaks, staffBreaks,
  } = p;
  return (
    <>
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
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.okSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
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
              ...(item.mine ? { backgroundColor: colors.present, borderColor: colors.green } : {}),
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
    </>
  );
}
