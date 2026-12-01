import { View } from 'react-native';
import { cardRadius, colors } from '../theme';

export function PlaceholderBlock({ height = 14, width = '100%' }: { height?: number; width?: number | `${number}%` }) {
  return <View style={{ height, width, borderRadius: 8, backgroundColor: colors.line }} />;
}

/** Skeleton for a screen that has no stored data yet. */
export function PlaceholderScreen() {
  return (
    <View style={{ padding: 16, gap: 12 }}>
      {[0, 1, 2].map((item) => (
        <View
          key={item}
          style={{
            backgroundColor: colors.card,
            borderRadius: cardRadius,
            borderWidth: 1,
            borderColor: colors.line,
            padding: 16,
            gap: 10,
          }}
        >
          <PlaceholderBlock height={item === 0 ? 140 : 18} />
          <PlaceholderBlock height={14} width="72%" />
          <PlaceholderBlock height={12} width="46%" />
        </View>
      ))}
    </View>
  );
}
