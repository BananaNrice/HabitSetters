import { Stack } from 'expo-router';

// Settings lives inside the Me tab, so the bottom bar stays on screen as in the mockup.
export const unstable_settings = { initialRouteName: 'index' };

export default function MeLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />;
}
