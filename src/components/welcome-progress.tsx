// The welcome screen's header, laid out like a story: thin bars along the top that fill
// one after another, the logo with a welcome line under them, then a big headline and
// a short line that change with each bar. With Reduce Motion on, the bars jump straight
// to full and only the words change.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Logo } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';

export type WelcomeMessage = { title: string; line: string };

/** Edit these to change what the welcome header says. Keep each title to a few words. */
export const WELCOME_MESSAGES: readonly WelcomeMessage[] = [
  { title: 'Stop starting over.', line: 'Start setting habits. Keep building stronger.' },
  { title: 'Small sets, every day.', line: 'Little wins add up faster than you think.' },
  { title: 'Your people are here.', line: 'Check in, cheer each other on, keep going.' },
  { title: 'Coached by Cher.', line: 'Built by you, one set at a time.' },
];

/** How long each message stays before the next bar starts filling. */
export const STEP_MS = 4000;

export function WelcomeProgress({ messages = WELCOME_MESSAGES }: { messages?: readonly WelcomeMessage[] }) {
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
  const message = messages[index];

  return (
    <View style={styles.header}>
      <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {messages.map((_, i) => (
          <View key={i} style={styles.track}>
            {i < index && <View style={[styles.done, { width: '100%' }]} />}
            {i === index && <Animated.View style={[styles.done, current]} />}
          </View>
        ))}
      </View>
      <View style={styles.brand}>
        <Logo size={28} />
        <Text style={styles.welcome}>Welcome to HABITSETTERS</Text>
      </View>
      <Animated.View key={index} entering={reduced ? undefined : FadeIn.duration(320)} accessible accessibilityLabel={`${message.title} ${message.line}`}>
        <Text accessibilityRole="header" style={styles.title}>{message.title.toUpperCase()}</Text>
        <Text style={styles.line}>{message.line}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 18 },
  bars: { flexDirection: 'row', gap: 4 },
  track: { flex: 1, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(255, 255, 255, 0.35)', overflow: 'hidden' },
  done: { height: '100%', borderRadius: 1.5, backgroundColor: Colors.white },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  welcome: { fontFamily: Fonts.medium, fontSize: 16, lineHeight: 22, color: Colors.white },
  title: { fontFamily: Fonts.heading, fontSize: 38, lineHeight: 42, letterSpacing: -0.5, color: Colors.white },
  line: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, color: 'rgba(255, 255, 255, 0.88)', marginTop: 10 },
});
