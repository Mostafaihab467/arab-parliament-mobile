export const colors = {
  green: '#002D5B',
  greenDeep: '#001A36',
  gold: '#C4A35A',
  goldSoft: '#F4EFE4',
  ivory: '#F4F7FB',
  card: '#FFFFFF',
  ink: '#191D34',
  muted: '#5C6B7A',
  line: '#E3E8EF',
  danger: '#8C2F2F',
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
