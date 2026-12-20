import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Rise } from '@/components/rise';
import { Body, Button, Footer, Heading } from '@/components/ui';
import { WelcomeProgress } from '@/components/welcome-progress';
import { Colors } from '@/constants/theme';

// Welcome: the community photo fills the screen, a header bar cycles short messages,
// and the photo fades into gold where the words and buttons sit (black on yellow).
export default function Welcome() {
  return (
    <View style={styles.page}>
      <Image
        source={require('@/assets/images/welcome-background.jpg')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
        accessible={false}
      />
      <View style={styles.fade} pointerEvents="none">
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={Colors.gold} stopOpacity="0" />
              <Stop offset="0.5" stopColor={Colors.gold} stopOpacity="0.9" />
              <Stop offset="1" stopColor={Colors.gold} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#fade)" />
        </Svg>
      </View>
      <SafeAreaView style={styles.fill}>
        <View style={styles.content}>
          <WelcomeProgress />
          <View style={styles.fill} />
          <Rise style={styles.words}>
            <Body>Welcome to HABITSETTERS</Body>
            <Heading>Stop starting over.</Heading>
            <Body>Start setting habits. Keep building stronger.</Body>
          </Rise>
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
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  // The fade covers the lower part only, so the faces stay clear and the words stay readable.
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '58%' },
  words: { gap: 4 },
});
