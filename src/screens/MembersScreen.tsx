import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { api } from '../api';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { Body, BureauSeat, Member, MemberDetail, StateRow } from '../types';
import { Badge, Card, Flag, Loading, Named, Screen, T, useAppNav, useContentFrame, useHeader } from '../ui';

export function MembersScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const [segment, setSegment] = useState<'roster' | 'committees' | 'bureau'>('roster');
  const [query, setQuery] = useState('');
  const [state, setState] = useState<string | null>(null);
  const [states, setStates] = useState<StateRow[]>([]);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [bodies, setBodies] = useState<Body[] | null>(null);
  const [bureau, setBureau] = useState<BureauSeat[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { frame } = useContentFrame();

  useEffect(() => {
    void api<StateRow[]>('/states').then(setStates).catch(() => undefined);
  }, []);

  const loadMembers = useCallback(async () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (state) params.set('state', state);
    const queryString = params.toString();
    const suffix = queryString ? `?${queryString}` : '';
    try {
      setMembers(await api<Member[]>(`/members${suffix}`));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, [query, state]);

  useEffect(() => {
    if (segment !== 'roster') return;
    const timer = setTimeout(() => void loadMembers(), 250);
    return () => clearTimeout(timer);
  }, [loadMembers, segment]);

  useEffect(() => {
    if (segment === 'committees' && !bodies) {
      void api<Body[]>('/bodies').then(setBodies).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
    }
    if (segment === 'bureau' && !bureau) {
      void api<BureauSeat[]>('/bureau').then(setBureau).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
    }
  }, [segment, bodies, bureau]);

  return (
    <View style={[{ flex: 1, backgroundColor: colors.canvas }, frame]}>
      <View style={{ flexDirection: 'row', padding: 16, paddingBottom: 8, gap: 8 }}>
        {(['roster', 'committees', 'bureau'] as const).map((item) => (
          <Pressable key={item} onPress={() => setSegment(item)} style={{ flex: 1, borderRadius: 12, paddingVertical: 10, backgroundColor: segment === item ? colors.green : colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center' }}>
            <T size={13} weight="semi" color={segment === item ? colors.ivory : colors.green}>{i18n.t(item)}</T>
          </Pressable>
        ))}
      </View>
      {error ? <T color={colors.danger} style={{ paddingHorizontal: 16 }}>{error}</T> : null}
      {segment === 'roster' ? (
        <FlatList
          data={members ?? []}
          keyExtractor={(item) => item.membershipId}
          contentContainerStyle={{ padding: 16 }}
          ListHeaderComponent={
            <View>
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
            <Pressable onPress={() => navigation.navigate('Member', { id: item.membershipId })}>
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Named name={i18n.text(item.fullName)} photo={item.photoUrl} iso2={item.iso2} />
                  {item.synthetic ? <Badge label={i18n.t('development')} tone="muted" /> : null}
                </View>
                <T color={colors.muted} size={14}>{item.iso2} · {i18n.text(item.stateName)} · {item.memberNumber}</T>
                {item.committees && item.committees.length > 0 ? <T size={13} color={colors.green} style={{ marginTop: 4 }}>{item.committees.join(' · ')}</T> : null}
              </Card>
            </Pressable>
          )}
        />
      ) : null}
      {segment === 'committees' ? (
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          {(bodies ?? []).filter((item) => item.kind !== 'plenary').map((item) => (
            <Card key={item.id}>
              <T weight="bold">{i18n.text(item.name)}</T>
              <T color={colors.muted} size={13}>{item.code} · {i18n.fill('membersCount', { count: item.memberCount })}</T>
              {(item.offices ?? []).map((office) => (
                <Pressable key={`${office.membershipId}-${office.office}`} onPress={() => navigation.navigate('Member', { id: office.membershipId })}>
                  <View style={{ marginTop: 8 }}><Named name={`${i18n.text(office.officeName)} · ${i18n.text(office.name)}`} photo={office.photoUrl} iso2={office.iso2} size={15} extra={office.iso2} /></View>
                </Pressable>
              ))}
            </Card>
          ))}
          {!bodies ? <Loading /> : null}
        </ScrollView>
      ) : null}
      {segment === 'bureau' ? (
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          {(bureau ?? []).map((item) => (
            <Pressable key={`${item.membershipId}-${item.officeCode}-${i18n.text(item.bodyName)}`} onPress={() => navigation.navigate('Member', { id: item.membershipId })}>
              <Card>
                <T size={13} color={colors.gold} weight="semi">{i18n.text(item.officeName)} · {i18n.text(item.bodyName)}</T>
                <View style={{ marginTop: 4 }}><Named name={i18n.text(item.fullName)} photo={item.photoUrl} iso2={item.iso2} /></View>
                <T color={colors.muted} size={14}>{item.iso2} · {i18n.text(item.stateName)}</T>
              </Card>
            </Pressable>
          ))}
          {!bureau ? <Loading /> : null}
        </ScrollView>
      ) : null}
    </View>
  );
}

function StateChip({ label, iso2, active, onPress }: { label: string; iso2?: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ marginEnd: 8, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: active ? colors.green : colors.card, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {iso2 ? <Flag iso2={iso2} height={12} /> : null}
      <T size={13} weight="semi" color={active ? colors.ivory : colors.ink}>{label}</T>
    </Pressable>
  );
}

export function MemberScreen({ route }: { route: { params: { id: string } } }) {
  const i18n = useI18n();
  const [member, setMember] = useState<MemberDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  useHeader(i18n.t('members'));

  useEffect(() => {
    void api<MemberDetail>(`/members/${route.params.id}`).then(setMember).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
  }, [route.params.id]);

  if (!member && !error) return <Loading />;
  if (!member) return <Loading error={error} />;
  return (
    <Screen>
      <Card gold>
        <Named name={i18n.text(member.fullName)} photo={member.photoUrl} iso2={member.iso2} size={24} />
        <T color={colors.muted} style={{ marginTop: 4 }}>{i18n.text(member.honorific)} · {member.iso2} · {i18n.text(member.stateName)}</T>
        <T color={colors.muted} size={14}>{member.memberNumber}</T>
        {member.synthetic ? <T color={colors.danger} size={14} style={{ marginTop: 8 }}>{i18n.t('samplePerson')}</T> : null}
      </Card>
      <Card>
        <T>{i18n.text(member.biography) || i18n.t('noBiography')}</T>
      </Card>
      {(member.offices ?? []).length > 0 ? (member.offices ?? []).map((office, index) => (
        <Card key={`${office.code}-${index}`}>
          <T weight="semi">{i18n.text(office.name)}</T>
          <T color={colors.muted}>{i18n.text(office.body)}</T>
        </Card>
      )) : null}
      {(member.committees ?? []).map((item) => (
        <Card key={item.id}>
          <T size={13} color={colors.gold} weight="semi">{item.code}</T>
          <T weight="semi">{i18n.text(item.name)}</T>
        </Card>
      ))}
    </Screen>
  );
}
