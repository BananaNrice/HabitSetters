// A light tap felt in the hand when something is sent or reacted to, like most messaging apps.
// Does nothing on the web or where the phone has haptics turned off.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function tap() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

export function success() {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}
