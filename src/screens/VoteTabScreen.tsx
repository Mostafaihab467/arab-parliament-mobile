import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { RouteProp } from '@react-navigation/native';
import { api } from '../api';
import { fetchHome, fetchSessionVotes, invalidateHomeCache, liveSessionIdFromHome } from '../homeCache';
import { useLiveRefresh } from '../live';
import { useOpenVote } from '../openVote';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { TabParamList, VoteSummary } from '../types';
import { Badge, Button, Card, ProtoIcon, Screen, SectionHeader, T, VoteTallyRing, VoteTimeLeft, voteStateLabel } from '../ui';
import { VoteScreen } from './VoteScreen';

/** Bottom tab: ballot + list of all session votes (prototype). */
export function VoteTabScreen() {
  const i18n = useI18n();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const route = useRoute<RouteProp<TabParamList, 'Vote'>>();
  const { openVoteId, refresh } = useOpenVote();
  const [votes, setVotes] = useState<VoteSummary[]>([]);
  const [pickedId, setPickedId] = useState<string | null>(route.params?.voteId ?? null);
  const loadVotes = useCallback(async (forceHome = false) => {
    try {
      const home = await fetchHome(forceHome);
      const sessionId = liveSessionIdFromHome(home);
      if (!sessionId) {
        setVotes([]);
        return;
      }
      setVotes(await fetchSessionVotes(sessionId, forceHome));
    } catch {
      setVotes([]);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
    void loadVotes();
    if (route.params?.voteId) setPickedId(route.params.voteId);
  }, [loadVotes, refresh, route.params?.voteId]));

  useLiveRefresh(i18n.token, (name) => {
    if (name === 'session.changed' || name === 'session.ended' || name === 'vote.opened' || name === 'vote.closed' || name === 'hub.reconnected' || name === 'app.active') {
      invalidateHomeCache();
      void refresh(true).then(() => loadVotes(true));
    }
  });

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
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {vote.state === 'open' ? (
                  <VoteTallyRing
                    size={88}
                    yes={vote.yesCount ?? 0}
                    no={vote.noCount ?? 0}
                    closesAt={vote.closesAt}
                    openedAt={vote.openedAt}
                    durationSeconds={vote.durationSeconds}
                  />
                ) : null}
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Badge label={voteStateLabel(vote.state, i18n.t)} tone={vote.state === 'open' ? 'green' : vote.state === 'closed' ? 'muted' : 'gold'} />
                  </View>
                  <T weight="semi">{i18n.text(vote.question)}</T>
                  {vote.state === 'open' ? (
                    <VoteTimeLeft
                      closesAt={vote.closesAt}
                      openedAt={vote.openedAt}
                      durationSeconds={vote.durationSeconds}
                      label={(time) => i18n.fill('voteCountdown', { time })}
                    />
                  ) : null}
                  {!vote.isSecret && vote.state !== 'draft' ? (
                    <T size={13} weight="semi">
                      {i18n.fill('voteTallyShort', { yes: vote.yesCount ?? 0, no: vote.noCount ?? 0, abstain: vote.abstainCount ?? 0 })}
                    </T>
                  ) : null}
                </View>
              </View>
            </Pressable>
          ))}
        </Card>
      ) : null}
      <Button label={i18n.t('openSitting')} onPress={() => navigation.navigate('Home')} />
    </Screen>
  );
}