/** Session cards and the hall photo use the same corner radius. */
export const cardRadius = 22;

export const colors = {
  green: '#002D5B',
  greenDeep: '#001A36',
  gold: '#C4A35A',
  goldSoft: '#F4EFE4',
  ivory: '#F4F7FB',
  /** Prototype main scroll background (slate-50). */
  canvas: '#F8FAFC',
  /** Inset panels inside cards (slate-50 / prototype bg-slate-50). */
  insetBg: '#F1F5F9',
  headerSubtle: 'rgba(244, 247, 251, 0.75)',
  card: '#FFFFFF',
  ink: '#191D34',
  muted: '#5C6B7A',
  line: '#E3E8EF',
  danger: '#8C2F2F',
  live: '#DC2626',
  liveSoft: '#FEE2E2',
  ok: '#1F6B4A',
  present: '#E7EEF6',
  absent: '#EEF1F5',
};

export function face(weight: 'regular' | 'semi' | 'bold', ready: boolean) {
  if (!ready) return undefined;
  if (weight === 'bold') return 'Cairo_700Bold';
  if (weight === 'semi') return 'Cairo_600SemiBold';
  return 'Cairo_400Regular';
}
