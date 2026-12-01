import { useCallback, useEffect, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api';
import { MemberProfileSheet } from '../MemberProfileSheet';
import { useI18n, useSession } from '../session';
import { useAppDispatch, useAppSelector } from '../store';
import { rosterKey, rosterSaved, statesSaved } from '../store/catalogSlice';
import { mainTabBarInset } from '../tabMetrics';
import { colors } from '../theme';
import type { Member, MemberDetail, StateRow } from '../types';
import { Badge, Card, Flag, Loading, T, personPhoto, useContentFrame } from '../ui';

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

function rosterTitle(item: Member, text: (value: Member['honorific'] | undefined) => string) {
  const honor = text(item.honorific).trim();
  if (honor) return honor;
  for (const office of item.offices ?? []) {
    const name = text(office.name).trim();
    if (name) return name;
  }
  return (item.committees ?? []).join(' · ');
}

/** Bottom-tab roster: searchable member cards with detail sheet. */
export function MembersTabScreen() {
  const i18n = useI18n();
  const insets = useSafeAreaInsets();
  const { frame, tablet } = useContentFrame();
  const { user } = useSession();
  const listBottom = Math.max(24, insets.bottom + 16) + (user ? mainTabBarInset(tablet, insets.bottom) : 0);
  const dispatch = useAppDispatch();
  const [query, setQuery] = useState('');
  const [state, setState] = useState<string | null>(null);
  const states = useAppSelector((item) => item.catalog.states);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<MemberDetail | null>(null);
  const key = rosterKey(state, query);
  const members = useAppSelector((item) => item.catalog.rosters[key]);

  const loadMembers = useCallback(async (nextKey: string, q: string, stateIso: string | null) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (stateIso) params.set('state', stateIso);
    const queryString = params.toString();
    const suffix = queryString ? `?${queryString}` : '';
    try {
      const rows = await api<Member[]>(`/members${suffix}`);
      dispatch(rosterSaved({ key: nextKey, rows }));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, [dispatch]);

  useFocusEffect(useCallback(() => {
    if (states.length > 0) return;
    void api<StateRow[]>('/states').then((rows) => dispatch(statesSaved(rows))).catch(() => undefined);
  }, [dispatch, states.length]));

  useEffect(() => {
    const delay = query.trim() ? 200 : 0;
    const timer = setTimeout(() => void loadMembers(key, query, state), delay);
    return () => clearTimeout(timer);
  }, [key, loadMembers, query, state]);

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
        renderItem={({ item }) => {
          const name = i18n.text(item.fullName);
          const photo = personPhoto(item.photoUrl);
          const title = rosterTitle(item, i18n.text);
          const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join(' ');
          return (
            <Pressable onPress={() => openMember(item)}>
              <Card style={{ padding: 0, flexDirection: 'row', alignItems: 'stretch', minHeight: 112 }}>
                <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 14, paddingVertical: 12, justifyContent: 'center', gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <T weight="bold" size={16} style={{ flexShrink: 1 }}>{name}</T>
                    {item.synthetic ? <Badge label={i18n.t('development')} tone="muted" /> : null}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Flag iso2={item.iso2} height={14} />
                    <T size={13} color={colors.muted} style={{ flexShrink: 1 }}>{i18n.text(item.stateName)}</T>
                  </View>
                  {title ? <T size={13} weight="semi" color={colors.green}>{title}</T> : null}
                </View>
                {photo ? (
                  <Image source={{ uri: photo }} style={{ width: 104, alignSelf: 'stretch' }} resizeMode="cover" />
                ) : (
                  <View style={{ width: 104, alignSelf: 'stretch', backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }}>
                    <T weight="bold" color={colors.ivory}>{initials}</T>
                  </View>
                )}
              </Card>
            </Pressable>
          );
        }}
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