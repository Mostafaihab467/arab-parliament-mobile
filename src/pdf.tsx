import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from './session';
import { colors } from './theme';
import { Button, T } from './ui';

type PageMeta = { index: number; width: number; height: number };
type InspectResult = { pageCount: number; pages: PageMeta[] };

type PdfNative = {
  inspect: (uri: string) => Promise<InspectResult>;
  renderPage: (uri: string, pageIndex: number, targetWidth: number) => Promise<string>;
  saveToDownloads: (uri: string, fileName: string) => Promise<string>;
};

const pdfNative: PdfNative | undefined = Platform.OS === 'android' ? NativeModules.PdfViewer : undefined;

const ZOOMS = [1, 1.4, 1.85];

function PdfPage({
  uri,
  page,
  displayWidth,
  renderWidth,
  watermark,
  total,
}: {
  uri: string;
  page: PageMeta;
  displayWidth: number;
  renderWidth: number;
  watermark?: string | null;
  total: number;
}) {
  const i18n = useI18n();
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ratio = page.height / Math.max(1, page.width);
  const displayHeight = Math.max(160, Math.round(displayWidth * ratio));

  useEffect(() => {
    let alive = true;
    setError(null);
    if (!pdfNative) return;
    void pdfNative
      .renderPage(uri, page.index, renderWidth)
      .then((next) => {
        if (alive) setImageUri(next);
      })
      .catch((caught: unknown) => {
        if (alive) setError(caught instanceof Error ? caught.message : 'Error');
      });
    return () => {
      alive = false;
    };
  }, [page.index, renderWidth, uri]);

  return (
    <View style={styles.pageWrap}>
      <View style={[styles.paper, { width: displayWidth, height: displayHeight }]}>
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={{ width: displayWidth, height: displayHeight }} resizeMode="contain" />
        ) : error ? (
          <View style={styles.pageCenter}>
            <T color={colors.danger} size={13}>{error}</T>
          </View>
        ) : (
          <View style={styles.pageCenter}>
            <ActivityIndicator color={colors.green} />
          </View>
        )}
        {watermark ? (
          <View pointerEvents="none" style={styles.watermark}>
            <T color="rgba(15,61,50,0.16)" weight="bold" size={20} style={{ transform: [{ rotate: '-24deg' }] }}>
              {watermark}
            </T>
          </View>
        ) : null}
      </View>
      <T size={12} color={colors.muted} style={styles.pageFoot}>
        {i18n.fill('pageOf', { current: page.index + 1, total })}
      </T>
    </View>
  );
}

export function PdfViewer({
  uri,
  title,
  watermark,
  onDownload,
  downloading,
}: {
  uri: string;
  title: string;
  watermark?: string | null;
  onDownload: () => void;
  downloading?: boolean;
}) {
  const i18n = useI18n();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [meta, setMeta] = useState<InspectResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [fullScreen, setFullScreen] = useState(false);

  useEffect(() => {
    let alive = true;
    setMeta(null);
    setError(null);
    if (!pdfNative) return;
    void pdfNative
      .inspect(uri)
      .then((info) => {
        if (alive) setMeta(info);
      })
      .catch((caught: unknown) => {
        if (alive) setError(caught instanceof Error ? caught.message : 'Error');
      });
    return () => {
      alive = false;
    };
  }, [uri]);

  if (!pdfNative) {
    return (
      <View style={styles.fallback}>
        <Button label={downloading ? i18n.t('downloading') : i18n.t('downloadPdf')} disabled={downloading} onPress={onDownload} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.fallback}>
        <T color={colors.danger}>{error}</T>
      </View>
    );
  }

  if (!meta) {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator color={colors.green} />
        <T size={13} color={colors.muted}>{i18n.t('loadingPdf')}</T>
      </View>
    );
  }

  const zoom = ZOOMS[zoomIndex] ?? 1;
  const inlineBaseWidth = Math.min(880, Math.max(240, width - 64));
  const inlinePageWidth = Math.round(inlineBaseWidth * zoom);
  const inlineRenderWidth = Math.min(2000, Math.round(inlinePageWidth * 2));

  const modalBaseWidth = Math.max(260, width - 24);
  const modalPageWidth = Math.round(modalBaseWidth * zoom);
  const modalRenderWidth = Math.min(2000, Math.round(modalPageWidth * 2));

  const toolbar = (inModal: boolean) => (
    <View style={[styles.toolbar, inModal ? [styles.toolbarModal, { paddingTop: Math.max(12, insets.top + 8) }] : styles.toolbarInline]}>
      <View style={styles.toolbarGroup}>
        {inModal ? (
          <Pressable onPress={() => setFullScreen(false)} style={styles.toolBtn} accessibilityLabel={i18n.t('close')}>
            <Ionicons name="close" size={20} color={colors.ivory} />
          </Pressable>
        ) : null}
        <T size={13} weight="semi" color={inModal ? colors.ivory : colors.green}>
          {i18n.fill('pagesCount', { count: meta.pageCount })}
        </T>
      </View>
      <View style={styles.toolbarGroup}>
        <Pressable
          onPress={() => setZoomIndex((value) => Math.max(0, value - 1))}
          disabled={zoomIndex === 0}
          style={[styles.toolBtn, !inModal && styles.toolBtnLight, zoomIndex === 0 && styles.toolDisabled]}
        >
          <Ionicons name="remove" size={18} color={inModal ? colors.ivory : colors.green} />
        </Pressable>
        <T size={12} weight="semi" color={inModal ? colors.ivory : colors.ink}>{i18n.n(Math.round(zoom * 100))}%</T>
        <Pressable
          onPress={() => setZoomIndex((value) => Math.min(ZOOMS.length - 1, value + 1))}
          disabled={zoomIndex === ZOOMS.length - 1}
          style={[styles.toolBtn, !inModal && styles.toolBtnLight, zoomIndex === ZOOMS.length - 1 && styles.toolDisabled]}
        >
          <Ionicons name="add" size={18} color={inModal ? colors.ivory : colors.green} />
        </Pressable>
        {!inModal ? (
          <>
            <Pressable onPress={onDownload} disabled={downloading} style={[styles.toolBtn, styles.toolBtnLight]} accessibilityLabel={i18n.t('downloadPdf')}>
              <Ionicons name="download-outline" size={18} color={colors.green} />
            </Pressable>
            <Pressable onPress={() => setFullScreen(true)} style={[styles.toolBtn, styles.toolBtnLight]} accessibilityLabel={i18n.t('fullScreen')}>
              <Ionicons name="expand-outline" size={18} color={colors.green} />
            </Pressable>
          </>
        ) : (
          <Pressable onPress={onDownload} disabled={downloading} style={styles.toolBtn} accessibilityLabel={i18n.t('downloadPdf')}>
            <Ionicons name="download-outline" size={19} color={colors.ivory} />
          </Pressable>
        )}
      </View>
    </View>
  );

  const inlinePages = (
    <View style={{ width: inlinePageWidth }}>
      {meta.pages.map((page) => (
        <PdfPage
          key={page.index}
          uri={uri}
          page={page}
          displayWidth={inlinePageWidth}
          renderWidth={inlineRenderWidth}
          watermark={watermark}
          total={meta.pageCount}
        />
      ))}
    </View>
  );

  return (
    <View>
      {toolbar(false)}
      {zoom > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ paddingBottom: 4 }}>
          {inlinePages}
        </ScrollView>
      ) : (
        inlinePages
      )}

      <Modal visible={fullScreen} animationType="slide" onRequestClose={() => setFullScreen(false)}>
        <View style={styles.modalScreen}>
          {toolbar(true)}
          <View style={styles.modalTitleBar}>
            <T size={14} weight="semi" color={colors.ivory}>{title}</T>
          </View>
          <FlatList
            data={meta.pages}
            keyExtractor={(item) => String(item.index)}
            contentContainerStyle={{ padding: 12, paddingBottom: Math.max(24, insets.bottom + 16), alignItems: 'center' }}
            renderItem={({ item }) =>
              zoom > 1 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator style={{ maxWidth: width - 12 }}>
                  <PdfPage
                    uri={uri}
                    page={item}
                    displayWidth={modalPageWidth}
                    renderWidth={modalRenderWidth}
                    watermark={watermark}
                    total={meta.pageCount}
                  />
                </ScrollView>
              ) : (
                <PdfPage
                  uri={uri}
                  page={item}
                  displayWidth={modalPageWidth}
                  renderWidth={modalRenderWidth}
                  watermark={watermark}
                  total={meta.pageCount}
                />
              )
            }
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 32, gap: 10 },
  fallback: { paddingVertical: 12 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  toolbarInline: {
    backgroundColor: colors.ivory,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 12,
  },
  toolbarModal: {
    backgroundColor: colors.green,
    paddingBottom: 10,
  },
  toolbarGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toolBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  toolBtnLight: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  toolDisabled: { opacity: 0.4 },
  pageWrap: { marginBottom: 14, alignItems: 'center' },
  paper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  pageCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  pageFoot: { marginTop: 6 },
  watermark: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScreen: { flex: 1, backgroundColor: '#1E252B' },
  modalTitleBar: { backgroundColor: colors.greenDeep, paddingHorizontal: 14, paddingBottom: 10 },
});
