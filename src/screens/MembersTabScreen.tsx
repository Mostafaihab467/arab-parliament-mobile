import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DraggableBottomSheet } from '../DraggableBottomSheet';
import { api } from '../api';
import { useI18n, useSession } from '../session';
import { mainTabBarInset } from '../tabMetrics';
import { colors } from '../theme';
import type { Member, MemberDetail, StateRow } from '../types';
import { Badge, Button, Card, Flag, Loading, Named, T, useContentFrame } from '../ui';

function immunityLabel(t: (key: 'immunityReceived' | 'immunityReview' | 'immunityGranted' | 'immunityRefused') => string, status: string) {
  if (status === 'granted') return t('immunityGranted');
  if (status === 'refused') return t('immunityRefused');
  if (status === 'under_review') return t('immunityReview');
  return t('immunityReceived');
}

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

function MemberDetailSheet({ member, mine, onClose }: { member: MemberDetail; mine: boolean; onClose: () => void }) {
  const i18n = useI18n();
  const { tablet } = useContentFrame();
  const [immunity, setImmunity] = useState<{ id: string; status: string; subject: string; requestingParty: string }[] | null>(null);

  useEffect(() => {
    if (!mine) return;
    let live = true;
    void api<{ id: string; status: string; subject: string; requestingParty: string }[]>(`/members/${member.membershipId}/immunity`)
      .then((rows) => { if (live) setImmunity(rows); })
      .catch(() => { if (live) setImmunity([]); });
    return () => { live = false; };
  }, [mine, member.membershipId]);

  return (
    <DraggableBottomSheet onClose={onClose} maxWidth={tablet ? 640 : undefined}>
      <T size={12} color={colors.gold} weight="semi" style={{ textAlign: 'right', writingDirection: 'rtl' }}>{i18n.t('members')}</T>
      <ScrollView style={{ marginTop: 8, flexGrow: 0 }} showsVerticalScrollIndicator={false} nestedScrollEnabled>
        <Named name={i18n.text(member.fullName)} photo={member.photoUrl} iso2={member.iso2} size={22} />
        <T color={colors.muted} style={{ marginTop: 8 }}>{i18n.text(member.honorific)} · {member.iso2} · {i18n.text(member.stateName)}</T>
        <T color={colors.muted} size={14} style={{ marginTop: 4 }}>{member.memberNumber}</T>
        {member.synthetic ? <T color={colors.danger} size={14} style={{ marginTop: 8 }}>{i18n.t('samplePerson')}</T> : null}
        <T style={{ marginTop: 16 }}>{i18n.text(member.biography) || i18n.t('noBiography')}</T>
        {mine ? (
          <Card style={{ marginTop: 12 }}>
            <T weight="semi">{i18n.t('immunity')}</T>
            {immunity === null ? null : immunity.length === 0 ? <T color={colors.muted}>{i18n.t('immunityNone')}</T> : immunity.map((item) => (
              <T key={item.id} style={{ marginTop: 6 }}>{immunityLabel(i18n.t, item.status)} · {item.requestingParty} · {item.subject}</T>
            ))}
          </Card>
        ) : null}
        {(member.offices ?? []).map((office, index) => (
          <Card key={`${office.code ?? index}-${index}`} style={{ marginTop: 10 }}>
            <T weight="semi">{office.name ? i18n.text(office.name) : office.code}</T>
            {office.body ? <T color={colors.muted}>{i18n.text(office.body)}</T> : null}
          </Card>
        ))}
        {(member.committees ?? []).map((item) => (
          <Card key={item.id} style={{ marginTop: 10 }}>
            <T size={13} color={colors.gold} weight="semi">{item.code}</T>
            <T weight="semi">{i18n.text(item.name)}</T>
          </Card>
        ))}
      </ScrollView>
      <Button label={i18n.t('close')} kind="ghost" onPress={onClose} />
    </DraggableBottomSheet>
  );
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
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={i18n.t('search')}
              placeholderTextColor={colors.muted}
              style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 10, textAlign: i18n.locale === 'ar' ? 'right' : 'left', color: colors.ink }}
            />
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
      {detail ? <MemberDetailSheet member={detail} mine={user?.membershipId === detail.membershipId} onClose={closeMember} /> : null}
    </View>
  );
}