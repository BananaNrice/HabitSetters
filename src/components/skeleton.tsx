// Grey placeholder shapes shown while a screen's data loads, so the layout appears at once
// and does not jump when the real content arrives. They pulse gently; with Reduce Motion on they stay still.
import { useEffect, type PropsWithChildren } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';

type Props = { width?: DimensionValue; height?: number; radius?: number; style?: StyleProp<ViewStyle> };

export function Skeleton({ width = '100%', height = 16, radius = 8, style }: Props) {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    pulse.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [pulse, reduced]);
  const fade = useAnimatedStyle(() => ({ opacity: 1 - pulse.get() * 0.45 }));
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.block, { width, height, borderRadius: radius }, style, fade]} />;
}

/** Holds a group of skeleton shapes and tells screen readers that content is loading. */
export function SkeletonGroup({ label = 'Loading', style, children }: PropsWithChildren<{ label?: string; style?: StyleProp<ViewStyle> }>) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }} style={style}>
      {children}
    </View>
  );
}

/** A list row: a circle and two lines, like a chat or member row. */
export function SkeletonRow({ circle = 48 }: { circle?: number }) {
  return (
    <View style={styles.row}>
      <Skeleton width={circle} height={circle} radius={circle / 2} />
      <View style={styles.lines}>
        <Skeleton width="55%" height={14} />
        <Skeleton width="85%" height={12} />
      </View>
    </View>
  );
}

/** A card the size of a task or post card. */
export function SkeletonCard({ height = 96 }: { height?: number }) {
  return (
    <View style={[styles.card, { minHeight: height }]}>
      <Skeleton width="40%" height={14} />
      <Skeleton width="90%" height={12} />
      <Skeleton width="70%" height={12} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: Colors.empty },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  lines: { flex: 1, gap: 8 },
  card: { borderRadius: 24, backgroundColor: Colors.mist, padding: 18, gap: 10 },
});
