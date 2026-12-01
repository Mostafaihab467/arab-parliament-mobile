import { useCallback } from 'react';
import { Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api';
import { asList } from '../format';
import { useLiveRefresh } from '../live';
import { useI18n } from '../session';
import { useAppDispatch, useAppSelector } from '../store';
import { noticesFailed, noticesSaved } from '../store/catalogSlice';
import { colors } from '../theme';
import type { Notice, PageResult } from '../types';
import { Card, Loading, Screen, T, useAppNav, useHeader } from '../ui';

export function NotificationsScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const dispatch = useAppDispatch();
  const rows = useAppSelector((state) => state.catalog.notices);
  const error = useAppSelector((state) => state.catalog.noticesError);
  useHeader(i18n.t('notifications'));

  const load = useCallback(async () => {
    try {
      const page = await api<PageResult<Notice> | Notice[]>('/notifications');
      dispatch(noticesSaved(asList<Notice>(page)));
    } catch (caught) {
      dispatch(noticesFailed(caught instanceof Error ? caught.message : 'Error'));
    }
  }, [dispatch]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useLiveRefresh(i18n.token, (name) => {
    if (name === 'notification.created' || name === 'hub.reconnected' || name === 'app.active') {
      void load();
    }
  });
  if (!rows) return <Loading error={error} onRetry={() => void load()} />;

  return (
    <Screen>
      {rows.length === 0 ? <T color={colors.muted}>{i18n.t('empty')}</T> : null}
      {rows.map((item) => (
        <Pressable key={item.id} onPress={() => {
          void api(`/notifications/${item.id}/read`, { method: 'POST' }).then(load);
          if (item.refType === 'live_session' && item.refId) navigation.navigate('Live', { sessionId: item.refId });
        }}>
          <Card>
            <T weight={item.readAt ? 'regular' : 'bold'}>{i18n.text(item.title)}</T>
            <T color={colors.muted} size={13} style={{ marginTop: 4 }}>{i18n.when(item.createdAt)}</T>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
