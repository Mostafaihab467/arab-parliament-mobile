import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api';
import { uuid } from '../format';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { Vote } from '../types';
import { Badge, Button, Card, Loading, Screen, T, useHeader, outcomeLabel, voteStateLabel } from '../ui';

export function VoteScreen({ route }: { route: { params: { id: string } } }) {
  const i18n = useI18n();
  const voteId = route.params.id;
  const [vote, setVote] = useState<Vote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [key, setKey] = useState(uuid);
  useHeader(i18n.t('vote'));

  const load = useCallback(async () => {
    try {
      const next = await api<Vote>(`/votes/${voteId}`);
      setVote(next);
      setChoice((current) => current ?? next.mine.optionCode);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, [voteId]);

  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [load]));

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

  const selected = vote.options.find((option) => option.code === choice);

  return (
    <Screen>
      <Card gold>
        <Badge label={voteStateLabel(vote.state, i18n.t)} tone={vote.state === 'open' ? 'green' : 'gold'} />
        <T weight="bold" size={22} style={{ marginTop: 10 }}>{i18n.text(vote.question)}</T>
        {vote.isSecret ? <T color={colors.muted} size={14} style={{ marginTop: 8 }}>{i18n.t('secretBallot')}</T> : null}
        {vote.eligibleCount != null ? <T color={colors.muted} size={14} style={{ marginTop: 6 }}>{i18n.fill('eligible', { count: vote.eligibleCount })}</T> : null}
        {vote.mine.voted && vote.mine.optionCode ? (
          <T weight="semi" style={{ marginTop: 8 }}>{i18n.fill('yourVote', { choice: i18n.text(vote.options.find((option) => option.code === vote.mine.optionCode)?.label) || vote.mine.optionCode })}</T>
        ) : null}
      </Card>

      {error ? <T color={colors.danger} style={{ marginBottom: 8 }}>{error}</T> : null}
      {receipt ? <Card><T size={13} color={colors.gold} weight="semi">{i18n.t('receipt')}</T><T style={{ marginTop: 6 }}>{receipt}</T></Card> : null}

      {vote.state === 'draft' && i18n.can('votes.setup') ? (
        <Button label={i18n.t('openTheVote')} disabled={busy} onPress={() => void run(`/votes/${voteId}/open`)} />
      ) : null}
      {vote.state === 'draft' && !i18n.can('votes.setup') ? <T color={colors.muted}>{i18n.t('notOpenYet')}</T> : null}

      {vote.state === 'open' && i18n.can('vote.cast') ? (
        <Card>
          <T weight="semi">{confirming ? i18n.t('confirm') : i18n.t('choose')}</T>
          {!confirming ? vote.options.map((option) => {
            const active = choice === option.code;
            const activeBg = option.code === 'yes' ? '#1B7A4A' : option.code === 'no' ? '#C62828' : colors.green;
            return (
              <Pressable key={option.code} onPress={() => { setChoice(option.code); setKey(uuid()); }} style={{ marginTop: 8 }}>
                <View style={{ borderRadius: 12, borderWidth: 1, borderColor: active ? activeBg : colors.line, backgroundColor: active ? activeBg : colors.ivory, padding: 14 }}>
                  <T weight="semi" color={active ? '#FFFFFF' : colors.ink}>{i18n.text(option.label)}</T>
                </View>
              </Pressable>
            );
          }) : (
            <T size={20} weight="bold" style={{ marginTop: 10 }}>{selected ? i18n.text(selected.label) : ''}</T>
          )}
          {!confirming ? (
            <Button label={i18n.t('confirm')} disabled={!choice || busy} onPress={() => setConfirming(true)} />
          ) : (
            <>
              <Button label={busy ? i18n.t('loading') : i18n.t('submitVote')} disabled={busy} onPress={() => void run(`/votes/${voteId}/cast`, { optionCode: choice, idempotencyKey: key })} />
              <Button label={i18n.t('changeChoice')} kind="ghost" disabled={busy} onPress={() => setConfirming(false)} />
            </>
          )}
        </Card>
      ) : null}

      {vote.state === 'open' && i18n.can('votes.setup') ? (
        <Button label={i18n.t('closeTheVote')} kind="danger" disabled={busy} onPress={() => void run(`/votes/${voteId}/close`)} />
      ) : null}

      {vote.result ? (
        <Card>
          <T weight="bold">{i18n.t('result')}</T>
          {vote.result.outcome ? <T size={22} weight="bold" style={{ marginTop: 6 }}>{outcomeLabel(vote.result.outcome, i18n.t)}</T> : null}
          <T style={{ marginTop: 6 }}>{i18n.fill('ballotsCast', { count: vote.result.ballotsCast })}</T>
          <T>{i18n.fill('requiredMajority', { count: vote.result.required })}</T>
          {vote.result.tally ? Object.entries(vote.result.tally).map(([code, count]) => (
            <T key={code} color={colors.muted}>{i18n.text(vote.options.find((option) => option.code === code)?.label) || code}: {i18n.n(count)}</T>
          )) : null}
        </Card>
      ) : null}
    </Screen>
  );
}
