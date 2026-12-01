import { Modal, Pressable, View } from 'react-native';
import { colors } from '../../theme';
import { Badge, Button, Card, Field, Named, NoticeCard, ProtoIcon, SectionHeader, T, VoteTallyRing, voteStateLabel } from '../../ui';
import type { useAppNav } from '../../ui';
import type { useI18n } from '../../session';
import type { Seat, VoteSummary } from '../../types';
import { BREAK_BG, Legend, SeatDot, VOTE_NO_BG, VOTE_YES_BG } from './widgets';

export function LiveSeatColumn(p: {
  votes: VoteSummary[];
  navigation: ReturnType<typeof useAppNav>;
  i18n: ReturnType<typeof useI18n>;
  seats: Seat[];
  seatGap: number;
  seatSize: number;
  setSelected: (seat: Seat | null) => void;
  selected: Seat | null;
  insets: { bottom: number };
  tablet: boolean;
  breakModalOpen: boolean;
  setBreakModalOpen: (open: boolean) => void;
  breakReason: string;
  setBreakReason: (value: string) => void;
  submitBreak: () => void;
  busy: boolean;
  notice: { title: string; body: string } | null;
  setNotice: (notice: { title: string; body: string } | null) => void;
}) {
  const {
    votes, navigation, i18n, seats, seatGap, seatSize, setSelected, selected, insets, tablet,
    breakModalOpen, setBreakModalOpen, breakReason, setBreakReason, submitBreak, busy, notice, setNotice,
  } = p;
  return (
    <>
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
    </>
  );
}
