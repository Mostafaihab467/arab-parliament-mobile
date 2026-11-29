import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { navigationRef } from './push';
import { useOpenVote } from './openVote';
import { useI18n } from './session';
import { colors } from './theme';
import type { RootStackParamList, TabParamList } from './types';
import { TabBitmapIcon, T, VoteTabIcon } from './ui';

type TabName = keyof TabParamList;

function activeTabFromState(): TabName {
  if (!navigationRef.isReady()) return 'Vote';
  const root = navigationRef.getRootState();
  if (!root) return 'Vote';
  const route = root.routes[root.index] as { name: keyof RootStackParamList; state?: { routes: { name: string }[]; index: number } };
  if (route.name === 'Tabs' && route.state) {
    const tab = route.state.routes[route.state.index];
    if (tab?.name === 'Vote' || tab?.name === 'Home' || tab?.name === 'Meetings') return tab.name;
  }
  if (route.name === 'Live') return 'Home';
  if (route.name === 'Vote') return 'Vote';
  if (route.name === 'Meeting') return 'Meetings';
  return 'Vote';
}

/** Bottom tabs stay visible on stack screens (Live, Vote detail, Settings, …). */
export function MainTabBar() {
  const i18n = useI18n();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const tablet = Math.min(window.width, window.height) >= 600;
  const { openVoteId } = useOpenVote();
  const [active, setActive] = useState<TabName>('Vote');

  useEffect(() => {
    const sync = () => setActive(activeTabFromState());
    sync();
    if (!navigationRef.isReady()) return undefined;
    const unsub = navigationRef.addListener('state', sync);
    return unsub;
  }, []);

  function go(name: TabName) {
    if (!navigationRef.isReady()) return;
    navigationRef.navigate('Tabs', { screen: name });
  }

  const barH = tablet ? 64 : 56;
  const labels: Record<TabName, 'vote' | 'liveHall' | 'meetings'> = {
    Vote: 'vote',
    Home: 'liveHall',
    Meetings: 'meetings',
  };

  return (
    <View
      pointerEvents="box-none"
      style={{
        backgroundColor: colors.canvas,
        borderTopWidth: 1,
        borderTopColor: colors.line,
        paddingBottom: Math.max(insets.bottom, 6),
        paddingTop: 6,
        paddingHorizontal: tablet ? 28 : 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', minHeight: barH }}>
        {(Object.keys(labels) as TabName[]).map((name) => {
          const selected = active === name;
          const tint = selected ? colors.greenDeep : colors.muted;
          const voteGlow = name === 'Vote' && Boolean(openVoteId);
          return (
            <Pressable
              key={name}
              onPress={() => go(name)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 6,
                paddingHorizontal: 4,
                gap: 2,
                marginHorizontal: 2,
                borderRadius: 14,
                backgroundColor: selected ? 'rgba(22, 120, 90, 0.12)' : 'transparent',
                borderWidth: selected ? 1.5 : 0,
                borderColor: selected ? colors.green : 'transparent',
              }}
            >
              {name === 'Vote' ? (
                <VoteTabIcon size={28} glow={voteGlow || selected} />
              ) : (
                <TabBitmapIcon
                  name={name === 'Home' ? 'navMicrophone' : 'navCalendar'}
                  size={30}
                />
              )}
              <T
                size={tablet ? 13 : 11}
                weight={selected ? 'bold' : 'semi'}
                color={tint}
                style={{ textAlign: 'center', opacity: selected ? 1 : 0.85 }}
              >
                {i18n.t(labels[name])}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}