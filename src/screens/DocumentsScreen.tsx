import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';
import { api, openPdf } from '../api';
import { useI18n } from '../session';
import { colors } from '../theme';
import type { DocumentDetail, DocumentRow } from '../types';
import { Badge, Button, Card, Loading, Screen, T, useAppNav, useHeader } from '../ui';

export function DocumentsScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const [rows, setRows] = useState<DocumentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await api<DocumentRow[]>('/documents'));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Error');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  if (!rows && !error) return <Loading />;
  if (!rows) return <Loading error={error} onRetry={() => void load()} />;

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.ivory }}
      contentContainerStyle={{ padding: 16 }}
      data={rows}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={<T color={colors.muted}>{i18n.t('empty')}</T>}
      renderItem={({ item }) => (
        <Pressable onPress={() => navigation.navigate('Document', { id: item.id })}>
          <Card>
            <Badge label={i18n.text(item.classificationName) || String(item.level)} />
            <T weight="bold" style={{ marginTop: 8 }}>{i18n.text(item.title)}</T>
            <T color={colors.muted} size={14}>{item.referenceNo} · {item.kind}</T>
          </Card>
        </Pressable>
      )}
    />
  );
}

export function DocumentScreen({ route }: { route: { params: { id: string } } }) {
  const i18n = useI18n();
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  useHeader(i18n.t('documents'));

  useEffect(() => {
    void api<DocumentDetail>(`/documents/${route.params.id}`).then(setDocument).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
  }, [route.params.id]);

  useEffect(() => {
    if (!document?.watermark) return;
    void ScreenCapture.preventScreenCaptureAsync().catch(() => undefined);
    return () => { void ScreenCapture.allowScreenCaptureAsync().catch(() => undefined); };
  }, [document?.watermark]);

  if (!document && !error) return <Loading />;
  if (!document) return <Loading error={error} />;
  const name = i18n.text(i18n.user?.fullName);
  const mark = [name, i18n.user?.memberNumber].filter(Boolean).join(' · ');

  return (
    <Screen>
      <Card>
        <Badge label={document.version?.mimeType?.includes('pdf') ? 'PDF' : i18n.text(document.classificationName)} />
        <T weight="bold" size={22} style={{ marginTop: 8 }}>{i18n.text(document.title)}</T>
        <T color={colors.muted} size={14}>{document.referenceNo} · {i18n.when(document.createdAt)}</T>
        {document.watermark ? <T size={13} color={colors.danger} style={{ marginTop: 8 }}>{i18n.t('watermarkNote')}</T> : null}
        {document.hasFile ? (
          <Button
            label={i18n.t('openFile')}
            onPress={() => {
              setFileError(null);
              void openPdf(`/documents/${document.id}/file`, document.referenceNo || document.id).catch((caught: unknown) => {
                setFileError(caught instanceof Error ? caught.message : i18n.t('retry'));
              });
            }}
          />
        ) : null}
        {fileError ? <T color={colors.danger} size={13}>{fileError}</T> : null}
      </Card>
      <View>
        <Card>
          <T style={{ lineHeight: 28 }}>{document.version?.text || i18n.t('noDocumentText')}</T>
        </Card>
        {document.watermark ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
            <T color="rgba(15,61,50,0.18)" weight="bold" size={22} style={{ transform: [{ rotate: '-24deg' }] }}>{mark}</T>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
