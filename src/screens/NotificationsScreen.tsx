import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { api } from '../api';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { Notice } from '../types';
import { Card, Loading, Screen, T, useHeader } from '../ui';

export function NotificationsScreen() {
  const i18n = useI18n();
  const [rows, setRows] = useState<Notice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useHeader(i18n.t('notifications'));

  async function load() {
    try {
      setRows(await api<Notice[]>('/notifications'));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }

  useEffect(() => { void load(); }, []);
  if (!rows && !error) return <Loading />;
  if (!rows) return <Loading error={error} onRetry={() => void load()} />;

  return (
    <Screen>
      {rows.length === 0 ? <T color={colors.muted}>{i18n.t('empty')}</T> : null}
      {rows.map((item) => (
        <Pressable key={item.id} onPress={() => { void api(`/notifications/${item.id}/read`, { method: 'POST' }).then(load); }}>
          <Card>
            <T weight={item.readAt ? 'regular' : 'bold'}>{i18n.text(item.title)}</T>
            <T color={colors.muted} size={13} style={{ marginTop: 4 }}>{i18n.when(item.createdAt)}</T>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
