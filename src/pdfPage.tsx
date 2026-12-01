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
import { styles } from './pdfStyles';

export function PdfPage({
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
            <View style={{ width: '70%', height: 12, borderRadius: 6, backgroundColor: colors.line }} />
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
