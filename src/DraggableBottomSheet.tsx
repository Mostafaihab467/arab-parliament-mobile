import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from './theme';

const DISMISS_DRAG = 110;
const DISMISS_VELOCITY = 0.65;

export function DraggableBottomSheet({
  onClose,
  children,
  maxWidth,
  sheetStyle,
  chrome = 'default',
}: {
  onClose: () => void;
  children: ReactNode;
  maxWidth?: number;
  sheetStyle?: StyleProp<ViewStyle>;
  /** Profile sheets use a full-width green header (no white strip above hero). */
  chrome?: 'default' | 'profile';
}) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const slide = useRef(new Animated.Value(windowHeight)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);

  const translateY = Animated.add(slide, drag);

  useEffect(() => {
    drag.setValue(0);
    closing.current = false;
    slide.setValue(windowHeight);
    Animated.spring(slide, {
      toValue: 0,
      damping: 24,
      stiffness: 280,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [slide, windowHeight]);

  const dismiss = () => {
    if (closing.current) return;
    closing.current = true;
    drag.setValue(0);
    Animated.timing(slide, {
      toValue: windowHeight,
      duration: 240,
      useNativeDriver: true,
    }).start(() => onClose());
  };

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 4 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 0.9,
      onPanResponderGrant: () => {
        drag.setValue(0);
      },
      onPanResponderMove: (_, gesture) => {
        drag.setValue(Math.max(0, gesture.dy));
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > DISMISS_DRAG || gesture.vy > DISMISS_VELOCITY) {
          dismiss();
          return;
        }
        Animated.spring(drag, {
          toValue: 0,
          damping: 20,
          stiffness: 280,
          useNativeDriver: true,
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  ).current;

  const scrimOpacity = translateY.interpolate({
    inputRange: [0, windowHeight * 0.35],
    outputRange: [1, 0.15],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.root} pointerEvents="box-none">
      <Pressable style={StyleSheet.absoluteFill} onPress={dismiss}>
        <Animated.View style={[styles.scrim, { opacity: scrimOpacity }]} />
      </Pressable>
      <Animated.View
        style={[
          styles.sheet,
          chrome === 'profile' && styles.sheetProfile,
          sheetStyle,
          {
            maxWidth,
            paddingBottom: 16 + Math.max(insets.bottom, 8),
            maxHeight: windowHeight * 0.88,
            transform: [{ translateY }],
          },
        ]}
      >
        <View
          style={[styles.handleZone, chrome === 'profile' && styles.handleZoneProfile]}
          {...pan.panHandlers}
        >
          <View style={[styles.handleBar, chrome === 'profile' && styles.handleBarProfile]} />
        </View>
        {children}
      </Animated.View>
    </View>
  );
}

function createSheetStyles() {
  return StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
    zIndex: 200,
    elevation: 24,
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10, 42, 35, 0.45)',
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 4,
    borderTopColor: colors.gold,
    paddingHorizontal: 22,
    width: '100%',
    alignSelf: 'center',
  },
  sheetProfile: {
    borderTopWidth: 0,
    paddingHorizontal: 0,
    overflow: 'hidden',
  },
  handleZone: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
    marginHorizontal: -8,
  },
  handleZoneProfile: {
    backgroundColor: colors.green,
    marginHorizontal: 0,
    paddingBottom: 4,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  handleBar: {
    width: 44,
    height: 5,
    borderRadius: 999,
    backgroundColor: colors.line,
  },
  handleBarProfile: {
    backgroundColor: 'rgba(244, 247, 251, 0.45)',
  },
  });
}

let styles = createSheetStyles();

export function refreshSheetStyles() {
  styles = createSheetStyles();
}