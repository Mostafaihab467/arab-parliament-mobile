import { View } from 'react-native';
import { colors } from '../../theme';
import { Badge, Button, Card, InsetPanel, SectionHeader, T } from '../../ui';
import type { BreakRequest, LiveSession } from '../../types';
import type { useI18n } from '../../session';
import { BREAK_BG, LiveSessionCountdown } from './widgets';

export function LiveStatusCard(p: {
  session: LiveSession;
  i18n: ReturnType<typeof useI18n>;
  meetingStartsAt: string | null;
  meetingEndsAt: string | null;
  load: () => Promise<void>;
  mustRegisterAttendance: boolean;
  sessionId: string;
  act: (path: string, body?: unknown) => Promise<void>;
  busy: boolean;
  isMember: boolean;
  isPresent: boolean;
  myActiveBreak: BreakRequest | null;
  setBreakModalOpen: (open: boolean) => void;
}) {
  const {
    session, i18n, meetingStartsAt, meetingEndsAt, load, mustRegisterAttendance, sessionId,
    act, busy, isMember, isPresent, myActiveBreak, setBreakModalOpen,
  } = p;
  return (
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
            <View style={{ backgroundColor: colors.goldSoft, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: BREAK_BG }}>
              <T weight="semi" color={colors.ink}>{i18n.t('breakApproved')}</T>
              {myActiveBreak.reason ? <T size={13} color={colors.muted} style={{ marginTop: 2 }}>{myActiveBreak.reason}</T> : null}
              {myActiveBreak.maxMinutes ? <T size={13} color={colors.ink} style={{ marginTop: 2 }}>{i18n.fill('breakMax', { minutes: myActiveBreak.maxMinutes })}</T> : null}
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
}
