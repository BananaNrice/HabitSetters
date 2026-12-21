// A private photo (feed post, chat message, reflection): a soft pulsing placeholder until the photo
// is on screen, then the photo fades in. Slow photos are fetched another way (see stored-image.ts).
import { Image, type ImageContentFit } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Skeleton } from '@/components/skeleton';
import { useStoredImage } from '@/lib/stored-image';

type Props = {
  /** Storage path; also the cache key. */
  path: string;
  /** Signed link, or undefined while it is being made. */
  url: string | undefined;
  style?: StyleProp<ViewStyle>;
  contentFit?: ImageContentFit;
  accessibilityLabel?: string;
  /** Corner radius of the placeholder, to match the box it sits in. */
  radius?: number;
};

export function StoredPhoto({ path, url, style, contentFit = 'cover', accessibilityLabel, radius = 0 }: Props) {
  const image = useStoredImage(path, url);
  return (
    <View style={[styles.box, style]}>
      {image.loaded ? null : <Skeleton radius={radius} style={styles.fill} />}
      {image.source ? (
        <Image
          accessibilityLabel={accessibilityLabel}
          source={image.source}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          transition={150}
          recyclingKey={path}
          priority="high"
          onLoad={image.onLoad}
          onError={image.onError}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});
