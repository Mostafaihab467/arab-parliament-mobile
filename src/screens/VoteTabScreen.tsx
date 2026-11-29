import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { RouteProp } from '@react-navigation/native';
import { api } from '../api';
import { useOpenVote } from '../openVote';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { HomePayload, TabParamList, VoteSummary } from '../types';
import { Badge, Button, Card, ProtoIcon, Screen, SectionHeader, T, voteStateLabel } from '../ui';
import { VoteScreen } from './VoteScreen';

/** Bottom tab: ballot + list of all session votes (prototype). */
export function VoteTabScreen() {
  const i18n = useI18n();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const route = useRoute<RouteProp<TabParamList, 'Vote'>>();
  const { openVoteId, refresh } = useOpenVote();
  const [votes, setVotes] = useState<VoteSummary[]>([]);
  const [pickedId, setPickedId] = useState<string | null>(route.params?.voteId ?? null);

  const loadVotes = useCallback(async () => {
    try {
      const home = await api<HomePayload>('/home');
      const sessionId = home.live?.liveSessionId;
      if (!sessionId) {
        setVotes([]);
        return;
      }
      const rows = await api<VoteSummary[]>(`/sessions/${sessionId}/votes`);
      setVotes(rows);
    } catch {
      setVotes([]);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
    void loadVotes();
    if (route.params?.voteId) setPickedId(route.params.voteId);
  }, [loadVotes, refresh, route.params?.voteId]));

  const activeId = pickedId ?? openVoteId;

  if (activeId) {
    return (
      <VoteScreen
        route={{ params: { id: activeId } }}
        embedded
        sessionVotes={votes}
        onPickVote={setPickedId}
      />
    );
  }

  return (
    <Screen>
      <Card>
        <View style={{ alignItems: 'center', paddingVertical: 12 }}>
          <ProtoIcon name="navBallot" size={40} />
          <T weight="bold" size={16} style={{ marginTop: 12 }}>{i18n.t('noOpenVote')}</T>
          <T color={colors.muted} size={14} style={{ marginTop: 8, textAlign: 'center' }}>{i18n.t('noOpenVoteHint')}</T>
        </View>
      </Card>
      {votes.length > 0 ? (
        <Card>
          <SectionHeader compact title={i18n.t('allVotes')} />
          {votes.map((vote) => (
            <Pressable
              key={vote.id}
              onPress={() => setPickedId(vote.id)}
              style={{
                paddingVertical: 10,
                borderTopWidth: 1,
                borderTopColor: colors.line,
                gap: 6,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Badge label={voteStateLabel(vote.state, i18n.t)} tone={vote.state === 'open' ? 'green' : vote.state === 'closed' ? 'muted' : 'gold'} />
                {vote.state === 'open' && !vote.isSecret && vote.yesCount != null ? (
                  <T size={12} color={colors.muted}>
                    {i18n.fill('voteTallyShort', { yes: vote.yesCount, no: vote.noCount ?? 0 })}
                  </T>
                ) : null}
              </View>
              <T weight="semi">{i18n.text(vote.question)}</T>
            </Pressable>
          ))}
        </Card>
      ) : null}
      <Button label={i18n.t('openSitting')} onPress={() => navigation.navigate('Home')} />
      <Pressable onPress={() => { void refresh(); void loadVotes(); }} style={{ marginTop: 12, alignItems: 'center' }}>
        <T color={colors.green} weight="semi">{i18n.t('retry')}</T>
      </Pressable>
    </Screen>
  );
}