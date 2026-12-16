// The round picture for a person: their profile photo, or their initials on a soft circle.
// The coach gets the gold circle.
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { useAvatar } from '@/lib/avatars';
import { initials } from '@/lib/member-data';

type Props = {
  /** A user id, or 'coach' for the coach. */
  peer: string;
  name: string;
  isCoach?: boolean;
  size?: number;
  selected?: boolean;
  /** The circle colour behind initials, when not the default. */
  color?: string;
};

export function PersonAvatar({ peer, name, isCoach, size = 48, selected, color }: Props) {
  const photo = useAvatar(peer);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? (isCoach ? Colors.gold : Colors.pill) },
        selected && styles.selected,
      ]}>
      <Text maxFontSizeMultiplier={1.2} style={[styles.text, { fontSize: Math.round(size * 0.36) }]}>{initials(name)}</Text>
      {photo ? (
        <Image
          source={{ uri: photo.url, cacheKey: photo.path }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
          recyclingKey={photo.path}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  selected: { borderWidth: 2, borderColor: Colors.ink },
  text: { fontFamily: Fonts.section, letterSpacing: -0.3, color: Colors.ink },
});
