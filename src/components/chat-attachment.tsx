// A photo or file in a chat message: photos show in the bubble and open full screen when tapped,
// files show as a row with their name and size and open in the in-app browser.
import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icons';
import { PressableScale } from '@/components/pressable-scale';
import { StoredPhoto } from '@/components/stored-photo';
import { Colors, Fonts } from '@/constants/theme';
import { CHAT_BUCKET, openChatFile } from '@/lib/chat-files';
import { fileSizeText, type ChatAttachment } from '@/lib/chat-logic';
import { usePhotoUrls } from '@/lib/photos';
import { supabase } from '@/lib/supabase';

type Props = {
  attachment: ChatAttachment;
  /** Who sent it, for screen readers: "You" or a first name. */
  from: string;
  onLongPress?: () => void;
};

export function ChatAttachmentView({ attachment, from, onLongPress }: Props) {
  const urls = usePhotoUrls(attachment.path ? [attachment.path] : [], CHAT_BUCKET);
  const [viewing, setViewing] = useState(false);
  const [opening, setOpening] = useState(false);

  if (attachment.kind === 'photo') {
    const uri = attachment.localUri ?? urls[attachment.path];
    return (
      <>
        <PressableScale
          accessibilityRole="imagebutton"
          accessibilityLabel={`Photo from ${from}. Tap to view.`}
          disabled={!uri}
          onPress={() => setViewing(true)}
          onLongPress={onLongPress}
          style={styles.photoBox}>
          {attachment.localUri ? (
            <Image source={{ uri: attachment.localUri }} style={styles.photo} contentFit="cover" transition={150} recyclingKey={attachment.localUri} />
          ) : (
            <StoredPhoto path={attachment.path} url={urls[attachment.path]} style={styles.photo} radius={16} />
          )}
        </PressableScale>
        <Modal visible={viewing} animationType="fade" transparent onRequestClose={() => setViewing(false)}>
          <SafeAreaView style={styles.viewer}>
            <PressableScale accessibilityRole="button" accessibilityLabel="Close photo" onPress={() => setViewing(false)} style={styles.viewerClose}>
              <Icon name="close" size={22} color={Colors.white} />
            </PressableScale>
            {attachment.localUri ? (
              <Image accessibilityLabel={`Photo from ${from}`} source={{ uri: attachment.localUri }} style={styles.fill} contentFit="contain" />
            ) : (
              <StoredPhoto accessibilityLabel={`Photo from ${from}`} path={attachment.path} url={urls[attachment.path]} style={styles.fill} contentFit="contain" />
            )}
          </SafeAreaView>
        </Modal>
      </>
    );
  }

  async function open() {
    if (!supabase || !attachment.path || opening) return;
    setOpening(true);
    try {
      await openChatFile(supabase, attachment.path);
    } catch {
      Alert.alert('Unable to open this file', 'Please check your connection and try again.');
    } finally {
      setOpening(false);
    }
  }

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`File from ${from}: ${attachment.name}, ${fileSizeText(attachment.size)}. Tap to open.`}
      disabled={!attachment.path}
      onPress={() => void open()}
      onLongPress={onLongPress}
      style={styles.file}>
      <View style={styles.fileIcon}>
        <Icon name="document" size={22} color={Colors.ink} />
      </View>
      <View style={styles.fill}>
        <Text numberOfLines={2} style={styles.fileName}>{attachment.name}</Text>
        <Text style={styles.fileMeta}>{opening ? 'Opening…' : `${fileSizeText(attachment.size)} · Tap to open`}</Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  photoBox: { borderRadius: 16, overflow: 'hidden' },
  photo: { width: 220, height: 220, borderRadius: 16 },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)' },
  viewerClose: { alignSelf: 'flex-end', width: 48, height: 48, borderRadius: 24, margin: 12, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  file: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 200, maxWidth: 260, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.hairline },
  fileIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: Colors.mist, alignItems: 'center', justifyContent: 'center' },
  fileName: { fontFamily: Fonts.strong, fontSize: 15, lineHeight: 20, color: Colors.ink },
  fileMeta: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.muted, marginTop: 2 },
});
