// The round picture for a person: their profile photo, or their initials on a soft circle.
// The coach gets the gold circle.
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { useAvatar } from '@/lib/avatars';
import { initials } from '@/lib/member-data';
import { useStoredImage } from '@/lib/stored-image';

type Props = {
  /** A user id, or 'coach' for the coach. */
  peer: string;
  name: string;
  isCoach?: boolean;
  size?: number;
  selected?: boolean;
  /** The circle colour behind initials, when not the default. */
  color?: string;
  /** A thin outline, so an initials circle still shows on a grey card. */
  ring?: boolean;
};

export function PersonAvatar({ peer, name, isCoach, size = 48, selected, color, ring }: Props) {
  const photo = useAvatar(peer);
  // Slow photos are fetched another way after a few seconds (see stored-image.ts).
  const image = useStoredImage(photo?.path, photo?.url);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? (isCoach ? Colors.gold : Colors.pill) },
        ring && styles.ring,
        selected && styles.selected,
      ]}>
      <Text maxFontSizeMultiplier={1.2} style={[styles.text, { fontSize: Math.round(size * 0.36) }]}>{initials(name)}</Text>
      {image.source ? (
        <Image
          source={image.source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
          recyclingKey={photo?.path}
          priority="high"
          onLoad={image.onLoad}
          onError={image.onError}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ring: { borderWidth: 1.5, borderColor: Colors.hairline },
  selected: { borderWidth: 2, borderColor: Colors.ink },
  text: { fontFamily: Fonts.section, letterSpacing: -0.3, color: Colors.ink },
});
