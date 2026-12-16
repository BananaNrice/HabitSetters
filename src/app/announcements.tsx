import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Rise } from '@/components/rise';
import { Body, Heading, IconButton, Screen } from '@/components/ui';
import { SkeletonCard, SkeletonGroup } from '@/components/skeleton';
import { Colors, Fonts, Type } from '@/constants/theme';
import { markSeen, readSeen } from '@/lib/announcement-seen';
import { useAuth } from '@/lib/auth';
import { loadAnnouncements, type Announcement } from '@/lib/chat';
import { supabase } from '@/lib/supabase';

const when = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export default function Announcements() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const [items, setItems] = useState<Announcement[] | null>(null);
  const [problem, setProblem] = useState('');
  // Announcements newer than the last visit are marked, then this visit counts as seen.
  const [seenBefore] = useState(() => readSeen(userId));

  useFocusEffect(
    useCallback(() => {
      if (!supabase) return;
      loadAnnouncements(supabase)
        .then((found) => {
          setItems(found);
          setProblem('');
          if (found[0] && userId) markSeen(userId, found[0].createdAt);
        })
        .catch(() => setProblem('Could not load announcements. Check your connection.'));
    }, [userId]),
  );

  const isNew = (a: Announcement) => !seenBefore || new Date(a.createdAt).getTime() > new Date(seenBefore).getTime();

  return (
    <Screen>
      <View style={styles.top}>
        <IconButton icon="back" label="Back" onPress={() => router.back()} />
      </View>
      <View style={styles.title}>
        <Heading>Announcements.</Heading>
        <Body style={{ marginTop: 6 }}>Notes from your coach.</Body>
      </View>
      {problem ? <Text accessibilityRole="alert" style={[Type.detail, { color: Colors.error, marginTop: 12 }]}>{problem}</Text> : null}
      {items === null && !problem ? (
        <SkeletonGroup label="Loading announcements" style={styles.list}>
          {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
        </SkeletonGroup>
      ) : null}
      {items && items.length === 0 ? <Body style={styles.empty}>Nothing yet. When your coach posts a note, it shows up here.</Body> : null}
      <View style={styles.list}>
        {(items ?? []).map((a, i) => {
          const fresh = isNew(a);
          return (
            <Rise key={a.id} index={Math.min(i, 5)}>
              <View style={[styles.card, { backgroundColor: fresh ? Colors.gold : Colors.mist }]}>
                <View style={styles.cardTop}>
                  <Text style={styles.who}>Coach · {when(a.createdAt)}</Text>
                  {fresh ? <Text style={styles.badge}>New</Text> : null}
                </View>
                <Text style={[styles.bodyText, fresh && { fontFamily: Fonts.medium }]}>{a.body}</Text>
              </View>
            </Rise>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center' },
  title: { paddingTop: 20, paddingHorizontal: 8 },
  empty: { marginTop: 24, paddingHorizontal: 8 },
  list: { marginTop: 20, gap: 12 },
  card: { borderRadius: 24, paddingVertical: 16, paddingHorizontal: 18, gap: 8, borderWidth: 1.5, borderColor: Colors.line },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  who: { fontFamily: Fonts.strong, fontSize: 14, color: Colors.ink },
  bodyText: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, color: Colors.ink },
  badge: { overflow: 'hidden', backgroundColor: Colors.ink, color: Colors.white, fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
});
