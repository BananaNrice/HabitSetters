import { router } from 'expo-router';
import { View } from 'react-native';

import { Body, Button, Footer, Heading, Screen } from '@/components/ui';
import { Colors } from '@/constants/theme';

// The original welcome screen: gold page, one line of welcome, two buttons.
export default function Welcome() {
  return (
    <Screen background={Colors.gold}>
      <Body>Welcome to HABITSETTERS</Body>
      <Heading>Stop starting over.</Heading>
      <Body>Start setting habits. Keep building stronger.</Body>
      <View style={{ flex: 1 }} />
      <Footer>
        <Button label="Log in" onPress={() => router.push('/login')} />
        <Button label="Sign up" variant="outline" onPress={() => router.push('/signup')} />
      </Footer>
    </Screen>
  );
}
