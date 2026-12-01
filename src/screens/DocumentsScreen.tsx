import { useCallback, useEffect, useState } from 'react';
import { Pressable, SectionList, View } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';
import { api, downloadPdfToCache, savePdfToDownloads } from '../api';
import { asList } from '../format';
import { PdfViewer } from '../pdf';
import { useI18n } from '../session';
import { useAppDispatch, useAppSelector } from '../store';
import { documentsFailed, documentsSaved } from '../store/catalogSlice';
import { colors } from '../theme';
import type { DocumentDetail, DocumentRow, DocumentSessionGroup } from '../types';
import { Badge, Button, Card, Loading, PaperGlyph, PlaceholderBlock, Screen, T, useAppNav, useContentFrame, useHeader } from '../ui';

function sessionWhen(group: DocumentSessionGroup, i18n: ReturnType<typeof useI18n>): string {
  const parts: string[] = [];
  if (group.sittingNo > 0) parts.push(i18n.fill('sittingNo', { count: group.sittingNo }));
  const when = i18n.when(group.startsAt || group.openedAt || group.scheduledStartsAt || group.closedAt);
  if (when) parts.push(when);
  return parts.join(' · ');
}

export function DocumentsScreen() {
  const i18n = useI18n();
  const navigation = useAppNav();
  const dispatch = useAppDispatch();
  const groups = useAppSelector((state) => state.catalog.documents);
  const error = useAppSelector((state) => state.catalog.documentsError);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const { frame, tablet } = useContentFrame();

  const load = useCallback(async () => {
    try {
      const next = asList<DocumentSessionGroup>(await api<DocumentSessionGroup[]>('/documents/sessions'))
        .map((group) => ({ ...group, documents: group.documents ?? [] }));
      dispatch(documentsSaved(next));
    } catch {
      try {
        const flat = asList<DocumentRow>(await api<DocumentRow[]>('/documents'));
        dispatch(documentsSaved(flat.length ? [{
          liveSessionId: 'all',
          meetingId: '',
          meetingTitle: { ar: i18n.t('documents') },
          sittingNo: 0,
          sessionState: 'closed',
          openedAt: null,
          closedAt: null,
          documents: flat,
        }] : []));
      } catch (caught) {
        dispatch(documentsFailed(caught instanceof Error ? caught.message : 'Error'));
      }
    }
  }, [dispatch, i18n]);

  useEffect(() => { void load(); }, [load]);
  if (!groups) return <Loading error={error} onRetry={() => void load()} />;

  const sections = groups.map((group) => ({
    key: group.liveSessionId,
    title: i18n.text(group.meetingTitle),
    subtitle: sessionWhen(group, i18n),
    data: group.documents ?? [],
  }));

  return (
    <SectionList
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={[{ padding: 16, paddingBottom: 32 }, frame]}
      sections={sections}
      keyExtractor={(item, index) => `${item.id}-${index}`}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={downloadNote ? <T color={colors.ok} size={13} style={{ marginBottom: 8 }}>{downloadNote}</T> : undefined}
      ListEmptyComponent={<T color={colors.muted}>{i18n.t('empty')}</T>}
      renderSectionHeader={({ section }) => (
        <Card style={{ marginTop: 12, marginBottom: 8, paddingVertical: 10 }} gold>
          <T weight="bold" size={16}>{section.title}</T>
          {section.subtitle ? <T color={colors.muted} size={13} style={{ marginTop: 4 }}>{section.subtitle}</T> : null}
        </Card>
      )}
      renderItem={({ item }) => (
        <View style={{ marginBottom: 10, maxWidth: tablet ? 520 : undefined, alignSelf: tablet ? 'center' : undefined, width: '100%' }}>
          <Card>
            <Pressable onPress={() => navigation.navigate('Document', { id: item.id })}>
              <PaperGlyph />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                <Badge label={i18n.text(item.classificationName) || String(item.level)} />
                {item.hasFile ? <Badge label="PDF" tone="green" /> : null}
              </View>
              <T weight="semi" style={{ marginTop: 8 }}>{i18n.text(item.title)}</T>
              <T color={colors.muted} size={14}>{item.referenceNo} · {item.kind}</T>
            </Pressable>
            {item.hasFile ? (
              <Button
                label={downloadingId === item.id ? i18n.t('downloading') : i18n.t('downloadPdf')}
                kind="ghost"
                disabled={downloadingId === item.id}
                onPress={() => {
                  setDownloadingId(item.id);
                  setDownloadNote(null);
                  void savePdfToDownloads(`/documents/${item.id}/file`, item.referenceNo || i18n.text(item.title) || item.id)
                    .then((saved) => setDownloadNote(i18n.fill('savedToDownloads', { name: saved })))
                    .catch((caught: unknown) => setDownloadNote(caught instanceof Error ? caught.message : i18n.t('retry')))
                    .finally(() => setDownloadingId(null));
                }}
              />
            ) : null}
          </Card>
        </View>
      )}
    />
  );
}

export function DocumentScreen({ route }: { route: { params: { id: string } } }) {
  const i18n = useI18n();
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pdfUri, setPdfUri] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState<string | null>(null);
  useHeader(i18n.t('documents'));

  useEffect(() => {
    setDocument(null);
    setPdfUri(null);
    setFileError(null);
    setDownloaded(null);
    void api<DocumentDetail>(`/documents/${route.params.id}`)
      .then(setDocument)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
  }, [route.params.id]);

  useEffect(() => {
    if (!document?.hasFile) return;
    let alive = true;
    setPdfLoading(true);
    setFileError(null);
    const fileName = document.referenceNo || document.id;
    void downloadPdfToCache(`/documents/${document.id}/file`, fileName)
      .then((result) => {
        if (alive) setPdfUri(result.uri);
      })
      .catch((caught: unknown) => {
        if (alive) setFileError(caught instanceof Error ? caught.message : 'Error');
      })
      .finally(() => {
        if (alive) setPdfLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [document?.hasFile, document?.id, document?.referenceNo]);

  useEffect(() => {
    if (!document?.watermark) return;
    void ScreenCapture.preventScreenCaptureAsync().catch(() => undefined);
    return () => { void ScreenCapture.allowScreenCaptureAsync().catch(() => undefined); };
  }, [document?.watermark]);

  if (!document && !error) return <Loading />;
  if (!document) return <Loading error={error} />;

  const name = i18n.text(i18n.user?.fullName);
  const mark = [name, i18n.user?.memberNumber].filter(Boolean).join(' · ');
  const fileLabel = document.referenceNo || i18n.text(document.title) || document.id;

  const handleDownload = async () => {
    setDownloading(true);
    setFileError(null);
    setDownloaded(null);
    try {
      const savedName = await savePdfToDownloads(`/documents/${document.id}/file`, fileLabel, pdfUri);
      setDownloaded(i18n.fill('savedToDownloads', { name: savedName }));
    } catch (caught) {
      setFileError(caught instanceof Error ? caught.message : i18n.t('retry'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Screen>
      <Card>
        <Badge label={document.version?.mimeType?.includes('pdf') || document.hasFile ? 'PDF' : i18n.text(document.classificationName)} />
        <T weight="bold" size={22} style={{ marginTop: 8 }}>{i18n.text(document.title)}</T>
        <T color={colors.muted} size={14}>{document.referenceNo} · {i18n.when(document.createdAt)}</T>
        {document.watermark ? <T size={13} color={colors.danger} style={{ marginTop: 8 }}>{i18n.t('watermarkNote')}</T> : null}
        {document.hasFile ? (
          <Button
            label={downloading ? i18n.t('downloading') : i18n.t('downloadPdf')}
            disabled={downloading}
            onPress={() => void handleDownload()}
          />
        ) : null}
        {downloaded ? <T color={colors.ok} size={13} style={{ marginTop: 8 }}>{downloaded}</T> : null}
        {fileError ? <T color={colors.danger} size={13} style={{ marginTop: 8 }}>{fileError}</T> : null}
      </Card>

      {document.hasFile ? (
        <Card>
          {pdfLoading && !pdfUri ? (
            <View style={{ paddingVertical: 12, gap: 10 }}>
              <PlaceholderBlock height={280} />
              <T size={13} color={colors.muted}>{i18n.t('loadingPdf')}</T>
            </View>
          ) : pdfUri ? (
            <PdfViewer
              uri={pdfUri}
              title={i18n.text(document.title)}
              watermark={document.watermark ? mark : null}
              onDownload={() => void handleDownload()}
              downloading={downloading}
            />
          ) : (
            <T color={colors.muted}>{fileError || i18n.t('retry')}</T>
          )}
        </Card>
      ) : null}

      {!document.hasFile || document.version?.text ? (
        <View>
          <Card>
            <T style={{ lineHeight: 28 }}>{document.version?.text || i18n.t('noDocumentText')}</T>
          </Card>
          {document.watermark && !document.hasFile ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
              <T color="rgba(15,61,50,0.18)" weight="bold" size={22} style={{ transform: [{ rotate: '-24deg' }] }}>{mark}</T>
            </View>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}