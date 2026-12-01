import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DraggableBottomSheet } from './DraggableBottomSheet';
import { api } from './api';
import { useI18n } from './session';
import { colors } from './theme';
import type { MemberDetail } from './types';
import { Card, Face, Flag, T } from './ui';

function immunityLabel(t: (key: 'immunityReceived' | 'immunityReview' | 'immunityGranted' | 'immunityRefused') => string, status: string) {
  if (status === 'granted') return t('immunityGranted');
  if (status === 'refused') return t('immunityRefused');
  if (status === 'under_review') return t('immunityReview');
  return t('immunityReceived');
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailCopy}>
        <T size={12} weight="semi" color={colors.muted} style={styles.detailLabel}>{label}</T>
        <T size={15} style={styles.detailValue}>{value}</T>
      </View>
      <View style={styles.detailIcon}>
        <Ionicons name={icon} size={20} color="#1F6B4A" />
      </View>
    </View>
  );
}

export function MemberProfileSheet({
  member,
  mine,
  onClose,
  maxWidth,
}: {
  member: MemberDetail;
  mine: boolean;
  onClose: () => void;
  maxWidth?: number;
}) {
  const i18n = useI18n();
  const [immunity, setImmunity] = useState<{ id: string; status: string; subject: string; requestingParty: string }[] | null>(null);
  const name = i18n.text(member.fullName);
  const honorific = i18n.text(member.honorific);
  const stateName = i18n.text(member.stateName);
  const bio = i18n.text(member.biography) || i18n.t('noBiography');
  const primaryOffice = (member.offices ?? [])[0];
  const roleLine = primaryOffice
    ? (primaryOffice.name ? i18n.text(primaryOffice.name) : primaryOffice.code)
    : honorific;
  const committees = (member.committees ?? []).map((item) => i18n.text(item.name)).filter(Boolean);
  const committeeLine = committees.length > 0 ? committees.join(' · ') : i18n.t('empty');

  useEffect(() => {
    if (!mine) return;
    let live = true;
    void api<{ id: string; status: string; subject: string; requestingParty: string }[]>(`/members/${member.membershipId}/immunity`)
      .then((rows) => { if (live) setImmunity(rows); })
      .catch(() => { if (live) setImmunity([]); });
    return () => { live = false; };
  }, [mine, member.membershipId]);

  return (
    <DraggableBottomSheet onClose={onClose} maxWidth={maxWidth} chrome="profile" sheetStyle={styles.sheet}>
      <Pressable onPress={onClose} style={styles.close} hitSlop={12} accessibilityRole="button" accessibilityLabel={i18n.t('close')}>
        <Ionicons name="close" size={20} color={colors.ivory} />
      </Pressable>
      <View style={styles.heroBand} />
      <View style={styles.avatarWrap}>
        <Face name={name} photo={member.photoUrl} size={104} ring zoomable={false} />
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} nestedScrollEnabled bounces={false}>
        <View style={styles.identity}>
          <T weight="bold" size={20} style={styles.centered}>{name}</T>
          {roleLine ? (
            <T size={14} weight="semi" color={colors.gold} style={[styles.centered, { marginTop: 6 }]}>{roleLine}</T>
          ) : null}
          <View style={styles.countryRow}>
            <Flag iso2={member.iso2} height={16} />
            <T size={14} color={colors.muted}>{stateName}</T>
          </View>
          <T size={12} color={colors.muted} style={[styles.centered, { marginTop: 4 }]}>{member.memberNumber}</T>
          {member.synthetic ? (
            <T color={colors.danger} size={13} style={[styles.centered, { marginTop: 8 }]}>{i18n.t('samplePerson')}</T>
          ) : null}
        </View>

        <View style={styles.divider} />

        <DetailRow icon="people-outline" label={i18n.t('memberCommittee')} value={committeeLine} />
        <DetailRow icon="document-text-outline" label={i18n.t('memberBio')} value={bio} />

        {mine ? (
          <Card style={{ marginTop: 14 }}>
            <T weight="semi">{i18n.t('immunity')}</T>
            {immunity === null ? null : immunity.length === 0 ? (
              <T color={colors.muted}>{i18n.t('immunityNone')}</T>
            ) : immunity.map((item) => (
              <T key={item.id} style={{ marginTop: 6 }}>{immunityLabel(i18n.t, item.status)} · {item.requestingParty} · {item.subject}</T>
            ))}
          </Card>
        ) : null}

        {(member.offices ?? []).slice(primaryOffice ? 1 : 0).map((office, index) => (
          <Card key={`${office.code ?? index}-${index}`} style={{ marginTop: 10 }}>
            <T weight="semi">{office.name ? i18n.text(office.name) : office.code}</T>
            {office.body ? <T color={colors.muted}>{i18n.text(office.body)}</T> : null}
          </Card>
        ))}
      </ScrollView>
    </DraggableBottomSheet>
  );
}

function createProfileStyles() {
  return StyleSheet.create({
  sheet: {
    paddingHorizontal: 0,
    overflow: 'hidden',
  },
  heroBand: {
    height: 72,
    backgroundColor: colors.green,
    marginTop: -2,
  },
  close: {
    position: 'absolute',
    top: 36,
    left: 16,
    zIndex: 5,
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  avatarWrap: {
    marginTop: -52,
    alignItems: 'center',
    marginBottom: 10,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  identity: {
    alignItems: 'center',
    paddingBottom: 4,
  },
  centered: {
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    justifyContent: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: colors.line,
    marginVertical: 18,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'flex-end',
    gap: 14,
    marginBottom: 20,
  },
  detailLabel: {
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  detailValue: {
    marginTop: 4,
    lineHeight: 24,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  detailIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.okSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  detailCopy: {
    flex: 1,
    minWidth: 0,
  },
  });
}

let styles = createProfileStyles();

export function refreshProfileStyles() {
  styles = createProfileStyles();
}