import { useEffect, useState } from 'react';
import {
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
import { PdfPage } from './pdfPage';
import { styles } from './pdfStyles';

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
        <View style={{ height: 220, borderRadius: 12, backgroundColor: colors.line, alignSelf: 'stretch' }} />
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

