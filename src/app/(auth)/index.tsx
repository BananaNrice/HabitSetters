import { router } from 'expo-router';
import { View } from 'react-native';

import { Body, Button, Heading, Screen } from '@/components/ui';
import { Colors } from '@/constants/theme';

export default function Welcome() {
  return (
    <Screen background={Colors.gold}>
      <Body>Welcome to HABITSTACKERS</Body>
      <Heading>stop starting over.</Heading>
      <Body>Start stacking. Keep building stronger.</Body>
      <View style={{ flex: 1 }} />
      <Button label="Log in" onPress={() => router.push('/login')} />
      <Button label="Sign up" outline onPress={() => router.push('/signup')} />
    </Screen>
  );
}
