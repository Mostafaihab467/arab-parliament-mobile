import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api';
import { MemberProfileSheet } from '../MemberProfileSheet';
import { useI18n, useSession } from '../session';
import { mainTabBarInset } from '../tabMetrics';
import { colors } from '../theme';
import type { Member, MemberDetail, StateRow } from '../types';
import { Badge, Card, Flag, Loading, Named, T, useContentFrame } from '../ui';

function StateChip({ label, iso2, active, onPress }: { label: string; iso2?: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ marginEnd: 8, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: active ? colors.green : colors.card, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {iso2 ? <Flag iso2={iso2} height={12} /> : null}
      <T size={13} weight="semi" color={active ? colors.ivory : colors.ink}>{label}</T>
    </Pressable>
  );
}

/** Roster row already includes biography, offices, and committee codes — no extra round-trip. */
function memberFromRoster(item: Member): MemberDetail {
  return {
    membershipId: item.membershipId,
    memberNumber: item.memberNumber,
    fullName: item.fullName,
    photoUrl: item.photoUrl,
    honorific: item.honorific,
    gender: item.gender,
    biography: item.biography,
    iso2: item.iso2,
    stateName: item.stateName,
    synthetic: item.synthetic,
    offices: item.offices ?? [],
    committees: (item.committees ?? []).map((code, index) => ({
      id: `roster-${item.membershipId}-${index}`,
      code,
      kind: '',
      name: { ar: code, en: code, fr: code },
    })),
  };
}

/** Bottom-tab roster: searchable member cards with detail sheet. */
export function MembersTabScreen() {
  const i18n = useI18n();
  const insets = useSafeAreaInsets();
  const { frame, tablet } = useContentFrame();
  const { user } = useSession();
  const listBottom = Math.max(24, insets.bottom + 16) + (user ? mainTabBarInset(tablet, insets.bottom) : 0);
  const [query, setQuery] = useState('');
  const [state, setState] = useState<string | null>(null);
  const [states, setStates] = useState<StateRow[]>([]);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<MemberDetail | null>(null);
  const membersCache = useRef<{ key: string; rows: Member[] } | null>(null);
  const statesLoaded = useRef(false);

  const rosterKey = `${state ?? ''}|${query.trim()}`;

  const loadMembers = useCallback(async (key: string, q: string, stateIso: string | null) => {
    const hit = membersCache.current;
    if (hit?.key === key) {
      setMembers(hit.rows);
      return;
    }
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (stateIso) params.set('state', stateIso);
    const queryString = params.toString();
    const suffix = queryString ? `?${queryString}` : '';
    try {
      const rows = await api<Member[]>(`/members${suffix}`);
      membersCache.current = { key, rows };
      setMembers(rows);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    if (!statesLoaded.current) {
      statesLoaded.current = true;
      void api<StateRow[]>('/states').then(setStates).catch(() => undefined);
    }
  }, []));

  useEffect(() => {
    const delay = query.trim() ? 200 : 0;
    const timer = setTimeout(() => void loadMembers(rosterKey, query, state), delay);
    return () => clearTimeout(timer);
  }, [loadMembers, query, rosterKey, state]);

  const openMember = useCallback((item: Member) => {
    setDetail(memberFromRoster(item));
  }, []);

  const closeMember = useCallback(() => {
    setDetail(null);
  }, []);

  return (
    <View style={[{ flex: 1, backgroundColor: colors.canvas }, frame]}>
      <FlatList
        data={members ?? []}
        keyExtractor={(item) => item.membershipId}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: 8,
          paddingBottom: listBottom,
          paddingLeft: Math.max(16, insets.left + 16),
          paddingRight: Math.max(16, insets.right + 16),
        }}
        ListHeaderComponent={
          <View>
            {error ? <T color={colors.danger} style={{ marginBottom: 8 }}>{error}</T> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 14, marginBottom: 12, minHeight: 48, borderWidth: 1, borderColor: '#E6EDF4' }}>
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={i18n.t('search')}
                placeholderTextColor={colors.muted}
                style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 10, textAlign: i18n.locale === 'ar' ? 'right' : 'left', color: colors.ink, fontSize: 15 }}
              />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              <StateChip label={i18n.t('allStates')} active={!state} onPress={() => setState(null)} />
              {states.map((item) => <StateChip key={item.iso2} label={item.iso2} iso2={item.iso2} active={state === item.iso2} onPress={() => setState(item.iso2)} />)}
            </ScrollView>
            <T size={13} color={colors.muted} style={{ marginBottom: 8 }}>{i18n.t('rosterNote')}</T>
          </View>
        }
        ListEmptyComponent={members ? <T color={colors.muted}>{i18n.t('empty')}</T> : <Loading />}
        renderItem={({ item }) => (
          <Pressable onPress={() => openMember(item)}>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Named name={i18n.text(item.fullName)} photo={item.photoUrl} iso2={item.iso2} />
                </View>
                {item.synthetic ? <Badge label={i18n.t('development')} tone="muted" /> : null}
              </View>
              <T color={colors.muted} size={14} style={{ marginTop: 6 }}>{item.iso2} · {i18n.text(item.stateName)} · {item.memberNumber}</T>
              {item.committees && item.committees.length > 0 ? (
                <T size={13} color={colors.green} style={{ marginTop: 4 }}>{item.committees.join(' · ')}</T>
              ) : null}
            </Card>
          </Pressable>
        )}
      />
      {detail ? (
        <MemberProfileSheet
          member={detail}
          mine={user?.membershipId === detail.membershipId}
          onClose={closeMember}
          maxWidth={tablet ? 640 : undefined}
        />
      ) : null}
    </View>
  );
}