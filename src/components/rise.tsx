import { useFocusEffect } from 'expo-router';
import { useCallback, type PropsWithChildren } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Duration, Ease } from '@/constants/motion';

/**
 * A card or row that rises into place every time its page is shown, 40 ms after the one before it.
 * Tabs stay loaded, so an animation that only runs on first load would not be seen again.
 */
export function Rise({ index = 0, style, children }: PropsWithChildren<{ index?: number; style?: StyleProp<ViewStyle> }>) {
  const shown = useSharedValue(0);
  useFocusEffect(
    useCallback(() => {
      shown.set(0);
      shown.set(withDelay(index * Duration.stagger, withTiming(1, { duration: Duration.item, easing: Ease.screen })));
      return () => shown.set(withDelay(Duration.nav, withTiming(0, { duration: 0 }), ReduceMotion.Never));
    }, [shown, index]),
  );
  const rise = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ translateY: (1 - shown.get()) * 12 }] }));
  return <Animated.View style={[style, rise]}>{children}</Animated.View>;
}
