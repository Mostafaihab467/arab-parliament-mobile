/** Session cards and the hall photo use the same corner radius. */
export const cardRadius = 22;

export type ColorScheme = 'light' | 'dark';

const light = {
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
  okSoft: '#E7F2EC',
  present: '#E7EEF6',
  absent: '#EEF1F5',
};

const dark: typeof light = {
  green: '#002D5B',
  greenDeep: '#001428',
  gold: '#D4B56A',
  goldSoft: '#2C2618',
  ivory: '#F4F7FB',
  canvas: '#0E141C',
  insetBg: '#151C26',
  headerSubtle: 'rgba(244, 247, 251, 0.72)',
  card: '#1A2330',
  ink: '#F4F7FB',
  muted: '#A8B4C2',
  line: '#2C3848',
  danger: '#E07A7A',
  live: '#F05252',
  liveSoft: '#3A1C1C',
  ok: '#3DDC97',
  okSoft: '#1A3328',
  present: '#1C2A3A',
  absent: '#151C26',
};

/** Shared palette. `applyPalette` mutates this object so existing `colors.x` reads pick up the scheme on the next render. */
export const colors: typeof light = { ...light };

/** Current scheme. Read during render after `applyPalette`; do not import the theme provider from style modules. */
export let colorScheme: ColorScheme = 'light';

export function applyPalette(scheme: ColorScheme) {
  colorScheme = scheme;
  Object.assign(colors, scheme === 'dark' ? dark : light);
}

export function face(weight: 'regular' | 'semi' | 'bold', ready: boolean) {
  if (!ready) return undefined;
  if (weight === 'bold') return 'Cairo_700Bold';
  if (weight === 'semi') return 'Cairo_600SemiBold';
  return 'Cairo_400Regular';
}
