// The welcome screen's header: a row of thin bars that fill one after another,
// each with its own short message underneath. With Reduce Motion on, the bars
// jump straight to full and only the words change.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Colors, Fonts } from '@/constants/theme';

/** Edit these to change what the welcome header says. Keep each one short. */
export const WELCOME_MESSAGES = [
  'Small sets. Every day.',
  'Showing up beats starting over.',
  'Your people are already here.',
  'Coached by Cher. Built by you.',
] as const;

/** How long each message stays before the next bar starts filling. */
export const STEP_MS = 3200;

export function WelcomeProgress({ messages = WELCOME_MESSAGES }: { messages?: readonly string[] }) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const fill = useSharedValue(0);

  // Restart from the first message each time the screen comes into view, and stop when it leaves.
  useFocusEffect(
    useCallback(() => {
      let step = 0;
      let timer: ReturnType<typeof setTimeout>;
      const run = () => {
        setIndex(step);
        fill.set(0);
        fill.set(reduced ? 1 : withTiming(1, { duration: STEP_MS, easing: Easing.linear }));
        timer = setTimeout(() => {
          step = (step + 1) % messages.length;
          run();
        }, STEP_MS);
      };
      run();
      return () => clearTimeout(timer);
    }, [fill, messages.length, reduced]),
  );

  const current = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));

  return (
    <View style={styles.card} accessible accessibilityRole="text" accessibilityLabel={messages[index]}>
      <View style={styles.bars}>
        {messages.map((_, i) => (
          <View key={i} style={styles.track}>
            {i < index && <View style={[styles.done, { width: '100%' }]} />}
            {i === index && <Animated.View style={[styles.done, current]} />}
          </View>
        ))}
      </View>
      <Animated.Text key={index} entering={reduced ? undefined : FadeIn.duration(260)} style={styles.message} numberOfLines={1}>
        {messages[index]}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: 'rgba(255, 255, 255, 0.92)', borderRadius: 20, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, gap: 8 },
  bars: { flexDirection: 'row', gap: 6 },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(17, 17, 17, 0.14)', overflow: 'hidden' },
  done: { height: '100%', borderRadius: 2, backgroundColor: Colors.ink },
  message: { fontFamily: Fonts.strong, fontSize: 15, lineHeight: 20, color: Colors.ink },
});
