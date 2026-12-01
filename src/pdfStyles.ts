import { StyleSheet } from 'react-native';
import { colors } from './theme';

export const styles = StyleSheet.create({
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

