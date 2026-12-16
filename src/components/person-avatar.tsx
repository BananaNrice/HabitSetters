// The round picture for a person in chats and the feed: their initials on a soft circle.
// The coach gets the gold circle.
import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { initials } from '@/lib/member-data';

type Props = { peer: string; name: string; isCoach?: boolean; size?: number; selected?: boolean };

export function PersonAvatar({ name, isCoach, size = 48, selected }: Props) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: isCoach ? Colors.gold : Colors.pill },
        selected && styles.selected,
      ]}>
      <Text maxFontSizeMultiplier={1.2} style={[styles.text, { fontSize: Math.round(size * 0.36) }]}>{initials(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  selected: { borderWidth: 2, borderColor: Colors.ink },
  text: { fontFamily: Fonts.section, letterSpacing: -0.3, color: Colors.ink },
});
