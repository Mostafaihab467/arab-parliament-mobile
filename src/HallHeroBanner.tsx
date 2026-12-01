import { useEffect, useRef } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import { useHallFlight } from './hallFlight';
import { LivePulseBadge, T } from './ui';
import { colors } from './theme';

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
  /** Same id on the card and the live screen so the photo can fly between them. */
  flightId,
  /** Live screen: this banner is the landing target. */
  landsFlight,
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
  landsFlight?: boolean;
}) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const { flight, register, reportDestination } = useHallFlight();
  const snapshot = useRef({ source, title, subtitle, kicker, meta, liveLabel });
  snapshot.current = { source, title, subtitle, kicker, meta, liveLabel };
  useEffect(() => {
    if (!flightId) return;
    return register(flightId, ref, () => snapshot.current);
  }, [flightId, register]);

  const landingHere = landsFlight ? flight?.direction === 'forward' : flight?.direction === 'back';
  const hidden = Boolean(flightId && flight?.id === flightId && !(flight.reveal && landingHere));

  useEffect(() => {
    if (!landsFlight || !flightId || flight?.id !== flightId || flight.direction !== 'forward' || flight.to) return;
    const measure = () => {
      ref.current?.measureInWindow((x, y, width, measuredHeight) => {
        reportDestination(flightId, { x, y, width, height: measuredHeight });
      });
    };
    const frame = requestAnimationFrame(measure);
    const timer = setTimeout(measure, 32);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [flight?.direction, flight?.id, flight?.to, flightId, landsFlight, reportDestination]);

  return (
    <View
      ref={ref}
      collapsable={false}
      style={[bleed ? styles.bleed : styles.wrap, { height }, hidden && styles.hidden, style]}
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
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    alignSelf: 'stretch',
    overflow: 'hidden',
    borderRadius: 16,
    backgroundColor: colors.greenDeep,
  },
  /** Cancel Card padding so the photo runs edge to edge. Do not set width: '100%' — that ignores the negative margins and leaves a side gap. */
  bleed: {
    alignSelf: 'stretch',
    marginHorizontal: -16,
    marginTop: -16,
    marginBottom: 12,
    overflow: 'hidden',
    backgroundColor: colors.greenDeep,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  hidden: {
    opacity: 0,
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