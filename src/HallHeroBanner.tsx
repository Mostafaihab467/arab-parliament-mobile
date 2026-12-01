import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { SharedTransition } from 'react-native-reanimated';
import { hallFlightTag } from './hallImagery';
import { LivePulseBadge, T } from './ui';
import { cardRadius, colors } from './theme';

const hallTransition = SharedTransition.duration(500).fadeContent();

export function HallHeroBanner({
  source,
  kicker,
  title,
  subtitle,
  meta,
  live,
  liveLabel,
  height = 168,
  bleed,
  style,
  /** Same id on the card and the live screen. Reanimated moves this view between them. */
  flightId,
}: {
  source: ImageSourcePropType;
  kicker?: string;
  title: string;
  subtitle?: string;
  meta?: string;
  live?: boolean;
  liveLabel?: string;
  height?: number;
  /** Stretch to the card edges (cancels Card padding). */
  bleed?: boolean;
  style?: StyleProp<ViewStyle>;
  flightId?: string;
}) {
  return (
    <Animated.View
      collapsable={false}
      sharedTransitionTag={flightId ? hallFlightTag(flightId) : undefined}
      sharedTransitionStyle={flightId ? hallTransition : undefined}
      style={[bleed ? styles.bleed : styles.wrap, { height, borderRadius: cardRadius }, style]}
    >
      <Image source={source} style={styles.photo} resizeMode="cover" />
      <View pointerEvents="none" style={styles.scrim} />
      <View pointerEvents="none" style={styles.copy}>
        <View style={styles.topRow}>
          {kicker ? (
            <View style={styles.kickerPill}>
              <T size={11} weight="semi" color={colors.ivory}>{kicker}</T>
            </View>
          ) : <View />}
          {live && liveLabel ? <LivePulseBadge label={liveLabel} /> : null}
        </View>
        <View style={styles.textBlock}>
          <T weight="bold" size={18} color={colors.ivory} numberOfLines={2}>{title}</T>
          {subtitle ? <T size={13} color={colors.gold} numberOfLines={1}>{subtitle}</T> : null}
          {meta ? <T size={12} color={colors.ivory} numberOfLines={2}>{meta}</T> : null}
        </View>
      </View>
    </Animated.View>
  );
}

function createHallStyles() {
  return StyleSheet.create({
  wrap: {
    width: '100%',
    alignSelf: 'stretch',
    overflow: 'hidden',
    borderRadius: cardRadius,
    backgroundColor: colors.greenDeep,
  },
  /** Cancel Card padding so the photo runs edge to edge. Do not set width: '100%' — that ignores the negative margins and leaves a side gap. */
  bleed: {
    alignSelf: 'stretch',
    marginHorizontal: -16,
    marginTop: -16,
    marginBottom: 12,
    overflow: 'hidden',
    borderRadius: cardRadius,
    backgroundColor: colors.greenDeep,
  },
  photo: {
    width: '100%',
    height: '100%',
    borderRadius: cardRadius,
  },
  scrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 92,
    backgroundColor: 'rgba(0, 16, 36, 0.55)',
  },
  copy: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  kickerPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 20, 40, 0.55)',
  },
  textBlock: {
    gap: 3,
  },
  });
}

let styles = createHallStyles();

export function refreshHallStyles() {
  styles = createHallStyles();
}