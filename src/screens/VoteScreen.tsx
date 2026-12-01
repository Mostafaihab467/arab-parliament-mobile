import { useCallback, useLayoutEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { api } from '../api';
import { uuid } from '../format';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { useAppDispatch, useAppSelector } from '../store';
import { voteSaved } from '../store/catalogSlice';
import { colors } from '../theme';
import type { Vote, VoteSummary } from '../types';
import { Badge, Button, Card, Loading, MemberAppHeader, ProtoIcon, Screen, SectionHeader, T, TallyBar, VoteStackButton, VoteTallyRing, VoteTimeLeft, outcomeLabel, voteStateLabel } from '../ui';


export function VoteScreen({
  route,
  embedded = false,
  sessionVotes,
  onPickVote,
}: {
  route: { params: { id: string } };
  embedded?: boolean;
  sessionVotes?: VoteSummary[];
  onPickVote?: (id: string) => void;
}) {
  const i18n = useI18n();
  const navigation = useNavigation();
  const voteId = route.params.id;
  const dispatch = useAppDispatch();
  const vote = useAppSelector((state) => state.catalog.voteById[voteId]);
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [key, setKey] = useState(uuid);

  useLayoutEffect(() => {
    if (!embedded) navigation.setOptions({ headerShown: false });
  }, [embedded, navigation]);

  const load = useCallback(async () => {
    try {
      const next = await api<Vote>(`/votes/${voteId}`);
      dispatch(voteSaved(next));
      setChoice((current) => current ?? next.mine.optionCode);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, [dispatch, voteId]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useLiveRefresh(i18n.token, (name) => {
    if (name === 'vote.progress' || name === 'vote.closed' || name === 'vote.opened' || name === 'hub.reconnected' || name === 'app.active') {
      void load();
    }
  });

  async function run(path: string, body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ receipt?: string }>(path, { method: 'POST', body });
      if (result?.receipt) setReceipt(result.receipt);
      setConfirming(false);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  if (!vote && !error) return <Loading />;
  if (!vote) return <Loading error={error} onRetry={() => void load()} />;

  const options = vote.options ?? [];
  const selected = options.find((option) => option.code === choice);
  const showLiveTally = vote.state === 'open' && vote.liveResults && vote.result?.tally;
  const participation =
    vote.result && vote.eligibleCount
      ? `${i18n.n(vote.result.ballotsCast)} / ${i18n.n(vote.eligibleCount)}`
      : vote.result
        ? i18n.n(vote.result.ballotsCast)
        : null;

  const body = (
    <>
    <Card live={vote.state === 'open'} voteOpen={vote.state === 'open'}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
        {vote.state === 'open' ? (
          <VoteTallyRing
            yes={vote.yesCount ?? vote.result?.tally?.yes ?? 0}
            no={vote.noCount ?? vote.result?.tally?.no ?? 0}
            closesAt={vote.closesAt}
            openedAt={vote.openedAt}
            durationSeconds={vote.durationSeconds}
          />
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Badge label={vote.state === 'open' ? i18n.t('openVoteBadge') : voteStateLabel(vote.state, i18n.t)} tone={vote.state === 'open' ? 'gold' : 'muted'} />
            {vote.state === 'open' ? <ProtoIcon name="navBallot" size={22} /> : null}
            {vote.state === 'open' ? (
              <VoteTimeLeft
                closesAt={vote.closesAt}
                openedAt={vote.openedAt}
                durationSeconds={vote.durationSeconds}
                label={(time) => i18n.fill('voteCountdown', { time })}
              />
            ) : null}
          </View>
          <T weight="bold" size={15} style={{ marginTop: 10 }}>{i18n.text(vote.question)}</T>
        </View>
      </View>
      {vote.isSecret ? <T color={colors.muted} size={14} style={{ marginTop: 8 }}>{i18n.t('secretBallot')}</T> : null}
      {vote.state === 'open' && !vote.isSecret ? (
        <T color={colors.muted} size={13} style={{ marginTop: 6 }}>
          {i18n.fill('voteTallyShort', { yes: vote.yesCount ?? 0, no: vote.noCount ?? 0, abstain: vote.abstainCount ?? 0 })}
        </T>
      ) : null}
      {vote.eligibleCount != null ? <T color={colors.muted} size={14} style={{ marginTop: 6 }}>{i18n.fill('eligible', { count: vote.eligibleCount })}</T> : null}
      {vote.mine.voted && vote.mine.optionCode ? (
        <T weight="semi" style={{ marginTop: 8 }}>{i18n.fill('yourVote', { choice: i18n.text(options.find((option) => option.code === vote.mine.optionCode)?.label) || vote.mine.optionCode })}</T>
      ) : null}
    </Card>

    {error ? <T color={colors.danger} style={{ marginBottom: 8 }}>{error}</T> : null}
    {receipt ? (
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ProtoIcon name="voteLock" size={22} />
          <T size={13} color={colors.gold} weight="semi">{i18n.t('receipt')}</T>
        </View>
        <T style={{ marginTop: 6 }}>{receipt}</T>
      </Card>
    ) : null}

    {vote.state === 'draft' && i18n.can('votes.setup') ? (
      <Button label={i18n.t('openTheVote')} disabled={busy} onPress={() => void run(`/votes/${voteId}/open`)} />
    ) : null}
    {vote.state === 'draft' && !i18n.can('votes.setup') ? <T color={colors.muted}>{i18n.t('notOpenYet')}</T> : null}

    {vote.state === 'open' && i18n.can('vote.cast') && !vote.mine.voted ? (
      <Card>
        {confirming ? (
          <>
            <T weight="semi" size={14}>{i18n.t('confirm')}</T>
            <T size={20} weight="bold" style={{ marginTop: 10 }}>{selected ? i18n.text(selected.label) : ''}</T>
            <Button label={busy ? i18n.t('loading') : i18n.t('submitVote')} disabled={busy} onPress={() => void run(`/votes/${voteId}/cast`, { optionCode: choice, idempotencyKey: key })} />
            <Button label={i18n.t('changeChoice')} kind="ghost" disabled={busy} onPress={() => setConfirming(false)} />
          </>
        ) : (
          <>
            {options.map((option) => {
              const tone = option.code === 'yes' ? 'yes' : option.code === 'no' ? 'no' : 'abstain';
              const symbol = option.code === 'yes' ? '✓' : option.code === 'no' ? '✕' : '—';
              return (
                <VoteStackButton
                  key={option.code}
                  label={i18n.text(option.label)}
                  tone={tone}
                  symbol={symbol}
                  disabled={busy}
                  onPress={() => {
                    setChoice(option.code);
                    setKey(uuid());
                    setConfirming(true);
                  }}
                />
              );
            })}
          </>
        )}
      </Card>
    ) : null}

    {vote.state === 'open' && i18n.can('vote.cast') && vote.mine.voted ? (
      <Card>
        <T weight="semi" color={colors.ok}>{i18n.t('voteAlreadyCast')}</T>
      </Card>
    ) : null}

    {vote.state === 'open' && !i18n.can('vote.cast') && !i18n.can('votes.setup') ? (
      <T color={colors.muted}>{i18n.t('voteNotEligible')}</T>
    ) : null}

    {vote.state === 'open' && i18n.can('votes.setup') ? (
      <Button label={i18n.t('closeTheVote')} kind="danger" disabled={busy} onPress={() => void run(`/votes/${voteId}/close`)} />
    ) : null}

    {showLiveTally ? (
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <SectionHeader compact title={i18n.t('result')} />
          {participation ? <T weight="bold" color={colors.green}>{participation}</T> : null}
        </View>
        {Object.entries(vote.result!.tally!).map(([code, count]) => {
          const tone = code === 'yes' ? '#1B7A4A' : code === 'no' ? '#C62828' : '#475569';
          const label = i18n.text(options.find((option) => option.code === code)?.label) || code;
          return (
            <TallyBar
              key={code}
              label={label}
              count={count}
              total={Math.max(vote.result!.ballotsCast, vote.eligibleCount ?? vote.result!.ballotsCast, 1)}
              color={tone}
            />
          );
        })}
      </Card>
    ) : null}

    {vote.result && vote.state !== 'open' ? (
      <Card>
        <SectionHeader compact title={i18n.t('result')} />
        {vote.result.outcome ? <T size={20} weight="bold" style={{ marginTop: 4 }}>{outcomeLabel(vote.result.outcome, i18n.t)}</T> : null}
        <T size={13} style={{ marginTop: 6 }}>{i18n.fill('ballotsCast', { count: vote.result.ballotsCast })}</T>
        <T size={13}>{i18n.fill('requiredMajority', { count: vote.result.required })}</T>
        {vote.result.tally ? Object.entries(vote.result.tally).map(([code, count]) => {
          const tone = code === 'yes' ? '#1B7A4A' : code === 'no' ? '#C62828' : '#475569';
          const label = i18n.text(options.find((option) => option.code === code)?.label) || code;
          return (
            <TallyBar
              key={code}
              label={label}
              count={count}
              total={vote.result!.ballotsCast}
              color={tone}
            />
          );
        }) : null}
      </Card>
    ) : null}

    {embedded && sessionVotes && sessionVotes.length > 0 ? (
      <Card>
        <SectionHeader compact title={i18n.t('allVotes')} />
        {sessionVotes.map((item) => {
          const current = item.id === voteId;
          return (
            <Pressable
              key={item.id}
              onPress={() => onPickVote?.(item.id)}
              style={{
                paddingVertical: 10,
                borderTopWidth: 1,
                borderTopColor: colors.line,
                gap: 6,
                backgroundColor: current ? colors.goldSoft : undefined,
                borderRadius: current ? 10 : 0,
                paddingHorizontal: current ? 8 : 0,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Badge label={voteStateLabel(item.state, i18n.t)} tone={item.state === 'open' ? 'green' : item.state === 'closed' ? 'muted' : 'gold'} />
                {item.state === 'open' ? (
                  <VoteTimeLeft
                    closesAt={item.closesAt}
                    openedAt={item.openedAt}
                    durationSeconds={item.durationSeconds}
                    label={(time) => i18n.fill('voteCountdown', { time })}
                  />
                ) : null}
                {!item.isSecret && item.state !== 'draft' ? (
                  <T size={13} weight="semi">
                    {i18n.fill('voteTallyShort', { yes: item.yesCount ?? 0, no: item.noCount ?? 0, abstain: item.abstainCount ?? 0 })}
                  </T>
                ) : null}
              </View>
              <T weight={current ? 'bold' : 'semi'}>{i18n.text(item.question)}</T>
            </Pressable>
          );
        })}
      </Card>
    ) : null}
    </>
  );

  if (embedded) return <Screen>{body}</Screen>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <MemberAppHeader
        safeTop
        bleed={false}
        showBack
        badge={i18n.text(i18n.user?.state?.name) || undefined}
      />
      <Screen>{body}</Screen>
    </View>
  );
}