export const colors = {
  green: '#0F3D32',
  greenDeep: '#0A2A23',
  gold: '#C6A15B',
  goldSoft: '#F3E8D2',
  ivory: '#F6F3EC',
  card: '#FFFFFF',
  ink: '#1C1915',
  muted: '#6B645B',
  line: '#E4DDD0',
  danger: '#8C2F2F',
  ok: '#1F6B4A',
  present: '#E7F2EC',
  absent: '#EFEBE4',
};

export function face(weight: 'regular' | 'semi' | 'bold', ready: boolean) {
  if (!ready) return undefined;
  if (weight === 'bold') return 'Cairo_700Bold';
  if (weight === 'semi') return 'Cairo_600SemiBold';
  return 'Cairo_400Regular';
}
