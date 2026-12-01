import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { Animated, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { LivePulseBadge, T } from './ui';
import { colors } from './theme';

export type HallAnchor = React.ComponentRef<typeof View>;

type Rect = { x: number; y: number; width: number; height: number };

export type HallCopy = {
  source: ImageSourcePropType;
  title: string;
  subtitle?: string;
  kicker?: string;
  meta?: string;
  liveLabel?: string;
};

type Flight = {
  id: string;
  copy: HallCopy;
  from: Rect;
  to: Rect | null;
  direction: 'forward' | 'back';
  reveal: boolean;
};

type Anchor = {
  ref: RefObject<HallAnchor | null>;
  read: () => HallCopy;
};

type HallFlightContextValue = {
  flight: Flight | null;
  launch: (id: string, go: () => void) => void;
  depart: (id: string, go: () => void) => void;
  register: (id: string, ref: RefObject<HallAnchor | null>, read: () => HallCopy) => () => void;
  reportDestination: (id: string, rect: Rect) => void;
};

const HallFlightContext = createContext<HallFlightContextValue | null>(null);

export function HallFlightProvider({ children }: { children: ReactNode }) {
  const anchors = useRef(new Map<string, Anchor>());
  const origins = useRef(new Map<string, Rect>());
  const progress = useRef(new Animated.Value(0)).current;
  const afterFlight = useRef<(() => void) | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);

  const register = useCallback((id: string, ref: RefObject<HallAnchor | null>, read: () => HallCopy) => {
    anchors.current.set(id, { ref, read });
    return () => {
      const current = anchors.current.get(id);
      if (current?.ref === ref) anchors.current.delete(id);
    };
  }, []);

  const play = useCallback((next: Flight, done?: () => void) => {
    progress.setValue(0);
    afterFlight.current = done ?? null;
    setFlight(next);
  }, [progress]);

  const launch = useCallback((id: string, go: () => void) => {
    const anchor = anchors.current.get(id);
    const node = anchor?.ref.current;
    if (!anchor || !node) {
      go();
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      if (width < 2 || height < 2) {
        go();
        return;
      }
      const from = { x, y, width, height };
      origins.current.set(id, from);
      play({ id, copy: anchor.read(), from, to: null, direction: 'forward', reveal: false });
      go();
    });
  }, [play]);

  const depart = useCallback((id: string, go: () => void) => {
    const origin = origins.current.get(id);
    const anchor = anchors.current.get(id);
    const node = anchor?.ref.current;
    if (!origin || !anchor || !node) {
      go();
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      if (width < 2 || height < 2) {
        go();
        return;
      }
      play(
        {
          id,
          copy: anchor.read(),
          from: { x, y, width, height },
          to: origin,
          direction: 'back',
          reveal: false,
        },
        go,
      );
    });
  }, [play]);

  const reportDestination = useCallback((id: string, rect: Rect) => {
    setFlight((current) => {
      if (!current || current.id !== id || current.to || current.direction !== 'forward') return current;
      if (rect.width < 2 || rect.height < 2) return current;
      return { ...current, to: rect };
    });
  }, []);

  useEffect(() => {
    if (!flight || flight.to) return;
    const timer = setTimeout(() => {
      const done = afterFlight.current;
      afterFlight.current = null;
      setFlight((current) => (current && !current.to ? null : current));
      done?.();
    }, 700);
    return () => clearTimeout(timer);
  }, [flight]);

  useEffect(() => {
    if (!flight?.to) return;
    const revealAt = flight.direction === 'forward' ? 0.9 : 1.2;
    const listener = progress.addListener(({ value }) => {
      if (value < revealAt) return;
      progress.removeListener(listener);
      setFlight((current) => (current && !current.reveal ? { ...current, reveal: true } : current));
    });
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      progress.removeListener(listener);
      const done = afterFlight.current;
      afterFlight.current = null;
      setFlight(null);
      done?.();
    };
    const anim = Animated.spring(progress, {
      toValue: 1,
      useNativeDriver: true,
      damping: 20,
      stiffness: 180,
      mass: 0.8,
      restDisplacementThreshold: 0.001,
      restSpeedThreshold: 0.001,
    });
    anim.start(({ finished }) => {
      if (finished) finish();
    });
    return () => {
      anim.stop();
      finish();
    };
  }, [flight?.to, flight?.direction, progress]);

  const value = useMemo(
    () => ({ flight, launch, depart, register, reportDestination }),
    [flight, launch, depart, register, reportDestination],
  );

  return (
    <HallFlightContext.Provider value={value}>
      <View style={styles.host}>
        {children}
        <HallFlightOverlay flight={flight} progress={progress} />
      </View>
    </HallFlightContext.Provider>
  );
}

function HallFlightOverlay({ flight, progress }: { flight: Flight | null; progress: Animated.Value }) {
  if (!flight) return null;
  const to = flight.to ?? flight.from;
  const scaleX = to.width / flight.from.width;
  const scaleY = to.height / flight.from.height;
  const shiftX = (to.x + to.width / 2) - (flight.from.x + flight.from.width / 2);
  const shiftY = (to.y + to.height / 2) - (flight.from.y + flight.from.height / 2);
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, shiftX] });
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [0, shiftY] });
  const scaleXAnim = progress.interpolate({ inputRange: [0, 1], outputRange: [1, scaleX] });
  const scaleYAnim = progress.interpolate({ inputRange: [0, 1], outputRange: [1, scaleY] });
  const fade = progress.interpolate({
    inputRange: [0, 0.86, 1],
    outputRange: flight.direction === 'forward' ? [1, 1, 0] : [1, 1, 1],
    extrapolate: 'clamp',
  });
  const lift = progress.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [1, 1.03, 1],
    extrapolate: 'clamp',
  });
  const { copy } = flight;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.flyer,
        {
          left: flight.from.x,
          top: flight.from.y,
          width: flight.from.width,
          height: flight.from.height,
          opacity: fade,
          transform: [
            { translateX },
            { translateY },
            { scaleX: scaleXAnim },
            { scaleY: scaleYAnim },
            { scale: lift },
          ],
        },
      ]}
    >
      <View style={styles.clip}>
        <Image source={copy.source} style={styles.photo} resizeMode="cover" />
        <View style={styles.scrim} />
        <View style={styles.copy}>
          <View style={styles.topRow}>
            {copy.kicker ? (
              <View style={styles.kickerPill}>
                <T size={11} weight="semi" color={colors.ivory}>{copy.kicker}</T>
              </View>
            ) : <View />}
            {copy.liveLabel ? <LivePulseBadge label={copy.liveLabel} /> : null}
          </View>
          <View style={styles.textBlock}>
            <T weight="bold" size={18} color={colors.ivory} numberOfLines={2}>{copy.title}</T>
            {copy.subtitle ? <T size={13} color={colors.gold} numberOfLines={1}>{copy.subtitle}</T> : null}
            {copy.meta ? <T size={12} color={colors.ivory} numberOfLines={2}>{copy.meta}</T> : null}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

export function useHallFlight() {
  const value = useContext(HallFlightContext);
  if (!value) throw new Error('HallFlightProvider is missing');
  return value;
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
  flyer: {
    position: 'absolute',
    zIndex: 400,
    elevation: 24,
    shadowColor: '#001428',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
  },
  clip: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: 16,
    backgroundColor: colors.greenDeep,
  },
  photo: {
    width: '100%',
    height: '100%',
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