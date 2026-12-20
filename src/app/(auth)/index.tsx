import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Button, Footer } from '@/components/ui';
import { WelcomeProgress } from '@/components/welcome-progress';
import { Colors } from '@/constants/theme';

// Welcome: the community photo fills the screen. A dark fade at the top keeps the story-style
// header readable (bars, logo, rotating headline), and a gold fade at the bottom holds the buttons.
export default function Welcome() {
  // White clock and battery over the dark top fade; back to dark once another screen is in front.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );
  return (
    <View style={styles.page}>
      <Image
        source={require('@/assets/images/welcome-background.jpg')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
        accessible={false}
      />
      <Fade style={styles.top} color={Colors.ink} from={0.85} mid={0.55} to={0} />
      <Fade style={styles.bottom} color={Colors.gold} from={0} mid={0.85} to={1} />
      <SafeAreaView style={styles.fill}>
        <View style={styles.content}>
          <WelcomeProgress />
          <View style={styles.fill} />
          <Footer>
            <Button label="Log in" onPress={() => router.push('/login')} />
            <Button label="Sign up" variant="outline" onPress={() => router.push('/signup')} />
          </Footer>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: Colors.gold },
  fill: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
  // The fades cover the top and bottom only, so the faces in the middle stay clear.
  top: { position: 'absolute', left: 0, right: 0, top: 0, height: '62%' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '34%' },
});

/** A vertical colour fade laid over the photo. */
function Fade({ style, color, from, mid, to }: { style: StyleProp<ViewStyle>; color: string; from: number; mid: number; to: number }) {
  const id = `fade-${color.slice(1)}`;
  return (
    <View style={style} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={from} />
            <Stop offset="0.6" stopColor={color} stopOpacity={mid} />
            <Stop offset="1" stopColor={color} stopOpacity={to} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
