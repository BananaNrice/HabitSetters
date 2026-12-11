// The bell in the header of Today. A dot shows when Cher has posted something the member has not opened yet.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { hasNewAnnouncement, readSeen } from '@/lib/announcement-seen';
import { useAuth } from '@/lib/auth';
import { loadLatestAnnouncementTime } from '@/lib/chat';
import { supabase } from '@/lib/supabase';

import { Icon } from './icons';
import { PressableScale } from './pressable-scale';

export function AnnouncementBell() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const [fresh, setFresh] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!supabase || !userId || userId === 'demo') return;
      loadLatestAnnouncementTime(supabase)
        .then((latest) => setFresh(hasNewAnnouncement(latest, readSeen(userId))))
        .catch(() => undefined);
    }, [userId]),
  );

  return (
    <View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={fresh ? 'Announcements, new' : 'Announcements'}
        onPress={() => router.push('/announcements')}
        style={styles.button}>
        <Icon name="bell" />
      </PressableScale>
      {fresh ? <View accessibilityElementsHidden style={styles.dot} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.pill, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 6, right: 6, width: 14, height: 14, borderRadius: 7, backgroundColor: Colors.gold, borderWidth: 2, borderColor: Colors.ink },
});
