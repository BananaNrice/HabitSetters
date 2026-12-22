import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icons';
import { PressableScale } from '@/components/pressable-scale';
import { RichText } from '@/components/rich-text';
import { Rise } from '@/components/rise';
import { Body, Heading, IconButton, Screen } from '@/components/ui';
import { SkeletonCard, SkeletonGroup } from '@/components/skeleton';
import { Colors, Fonts, Type } from '@/constants/theme';
import { markSeen, readSeen } from '@/lib/announcement-seen';
import { useAuth } from '@/lib/auth';
import { deleteAnnouncement, loadAnnouncements, type Announcement } from '@/lib/chat';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';

const when = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export default function Announcements() {
  const { user } = useAuth();
  const { isCoach } = useStacks();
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
          // This page is what members see, so the coach's scheduled ones stay on the Content page.
          const shown = found.filter((a) => !a.scheduled);
          setItems(shown);
          setProblem('');
          if (shown[0] && userId) markSeen(userId, shown[0].at);
        })
        .catch(() => setProblem('Could not load announcements. Check your connection.'));
    }, [userId]),
  );

  const isNew = (a: Announcement) => !isCoach && (!seenBefore || new Date(a.at).getTime() > new Date(seenBefore).getTime());

  function remove(a: Announcement) {
    Alert.alert('Delete this announcement?', 'Members will no longer see it. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!supabase) return;
          try {
            await deleteAnnouncement(supabase, a.id);
            setItems((all) => (all ?? []).filter((x) => x.id !== a.id));
          } catch {
            setProblem('Could not delete that announcement. Try again.');
          }
        },
      },
    ]);
  }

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
              <View style={[styles.card, fresh && styles.fresh]}>
                <View style={styles.cardTop}>
                  <Text style={styles.who}>Coach · {when(a.at)}</Text>
                  {fresh ? <Text style={styles.badge}>New</Text> : null}
                  {isCoach ? (
                    <PressableScale accessibilityRole="button" accessibilityLabel="Delete this announcement" onPress={() => remove(a)} style={styles.round}>
                      <Icon name="trash" size={18} />
                    </PressableScale>
                  ) : null}
                </View>
                <RichText text={a.body} style={[styles.bodyText, fresh && { fontFamily: Fonts.medium }]} />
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
  card: { borderRadius: 24, paddingVertical: 16, paddingHorizontal: 18, gap: 8, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.mist },
  // New notes: a light yellow card with a gold edge, so the coach's highlighted words still stand out.
  fresh: { backgroundColor: Colors.butterTint, borderColor: Colors.gold, borderWidth: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 28 },
  who: { flex: 1, fontFamily: Fonts.strong, fontSize: 14, color: Colors.ink },
  bodyText: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, color: Colors.ink },
  badge: { overflow: 'hidden', backgroundColor: Colors.ink, color: Colors.white, fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
  round: { width: 44, height: 44, marginVertical: -8, borderRadius: 22, backgroundColor: Colors.pill, alignItems: 'center', justifyContent: 'center' },
});
