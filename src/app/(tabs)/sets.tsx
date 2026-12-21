import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Modal, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icons';
import { PressableScale } from '@/components/pressable-scale';
import { RichText } from '@/components/rich-text';
import { Rise } from '@/components/rise';
import { SkeletonGroup, SkeletonRow } from '@/components/skeleton';
import { Button, Heading, Logo, Screen } from '@/components/ui';
import { sheetIn } from '@/constants/motion';
import { Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { loadReadPostIds, markPostRead } from '@/lib/post-reads';
import { deletePost, loadPosts, openLink, openPdf, openVideo, type Post } from '@/lib/posts';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';
import { useToday } from '@/lib/use-today';
import { useDisplayName } from '@/lib/use-display-name';

// This month's Sets page: the month's topic, the Inner Set and Outer Set, and Coach Cher's resources.
type Resource = { key: string; post: Post; first: boolean; icon: IconName; title: string; kind: string; open: () => void };

const short = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** One row per video or file; a post with only a message is a single row that shows its message. */
function resourcesFrom(posts: Post[], showMessage: (post: Post) => void): Resource[] {
  const failed = () => Alert.alert('Could not open that', 'Check your connection and try again.');
  return posts.flatMap((p) => {
    const when = short(p.createdAt);
    const rows: Resource[] = [];
    if (p.videoPath && supabase) {
      const path = p.videoPath;
      rows.push({ key: `${p.id}-u`, post: p, first: false, icon: 'play', title: p.title, kind: `Video · ${when}`, open: () => openVideo(supabase!, path).catch(failed) });
    }
    if (p.videoUrl) {
      const url = p.videoUrl;
      rows.push({ key: `${p.id}-v`, post: p, first: false, icon: 'play', title: p.title, kind: `Video · ${when}`, open: () => openLink(url).catch(failed) });
    }
    if (p.filePath && supabase) {
      const path = p.filePath;
      rows.push({ key: `${p.id}-f`, post: p, first: false, icon: 'document', title: p.videoUrl || p.videoPath ? (p.fileName ?? p.title) : p.title, kind: `PDF · ${when}`, open: () => openPdf(supabase!, path).catch(failed) });
    }
    if (rows.length === 0) rows.push({ key: p.id, post: p, first: false, icon: 'document', title: p.title, kind: `Message · ${when}`, open: () => showMessage(p) });
    rows[0].first = true;
    return rows;
  });
}

export default function Sets() {
  const name = useDisplayName();
  const { current: stack } = useStacks();
  const month = useToday().toLocaleString('en-CA', { month: 'long' });
  const practise = () => router.navigate('/');
  const { user } = useAuth();
  const { isCoach } = useStacks();
  const me = user?.id ?? '';
  const [posts, setPosts] = useState<Post[] | null>(null);
  // Resources this member has opened. Null until loaded, so nothing is marked "New" by mistake.
  const [read, setRead] = useState<Set<string> | null>(null);
  const [message, setMessage] = useState<Post | null>(null);
  const refresh = useCallback(() => {
    if (!supabase) return;
    loadPosts(supabase).then(setPosts).catch(() => undefined);
    if (me && me !== 'demo' && !isCoach) loadReadPostIds(supabase, me).then(setRead).catch(() => undefined);
  }, [me, isCoach]);
  useFocusEffect(refresh);

  const isNew = (post: Post) => !isCoach && read !== null && !read.has(post.id);
  function opened(post: Post) {
    if (!supabase || !isNew(post)) return;
    setRead((all) => new Set(all).add(post.id));
    markPostRead(supabase, me, post.id).catch(() => undefined);
  }
  const resources = resourcesFrom(posts ?? [], setMessage);

  function remove(post: Post) {
    Alert.alert(`Delete “${post.title}”?`, 'Members will no longer see it, or its video or file. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!supabase) return;
          try {
            await deletePost(supabase, post);
            setPosts((all) => (all ?? []).filter((p) => p.id !== post.id));
          } catch {
            Alert.alert('Could not delete that', 'Check your connection and try again.');
          }
        },
      },
    ]);
  }

  return (
    <Screen>
      <View style={styles.brand}>
        <Logo size={36} />
        <Text numberOfLines={1} style={styles.hello}>Hi, {name.split(' ')[0]}</Text>
      </View>
      <Heading style={styles.heading}>{stack?.topic ? `${month}: ${stack.topic}.` : `${month}.`}</Heading>

      <View style={styles.body}>
        <Rise index={0}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Start here: go to today’s sets" onPress={practise} style={styles.hero}>
            <View style={styles.heroWords}>
              <Text style={styles.lead}>A small daily practice with an Inner Set and an Outer Set.</Text>
              <View style={styles.start}>
                <Icon name="play" size={16} color={Colors.white} />
                <Text style={styles.startText}>Start here</Text>
              </View>
            </View>
          </PressableScale>
        </Rise>

        <Rise index={1} style={styles.tiles}>
          <Tile name="Inner" text={stack?.innerHeading || 'Your daily practice'} onPress={practise} />
          <Tile name="Outer" text={stack?.outerHeading || 'Your daily action'} outer onPress={practise} />
        </Rise>

        <Rise index={2} style={styles.resources}>
          <Text accessibilityRole="header" style={[Type.small, styles.resourcesTitle]}>Resources</Text>
          {resources.length === 0 && !posts ? (
            <SkeletonGroup label="Loading resources">
              {[0, 1, 2].map((i) => <SkeletonRow key={i} circle={40} />)}
            </SkeletonGroup>
          ) : resources.length === 0 ? (
            <Text style={[Type.detail, styles.row]}>Nothing here yet. Your coach will add videos and worksheets.</Text>
          ) : null}
          {resources.map((r, i) => {
            const fresh = isNew(r.post);
            return (
              <View key={r.key} style={[styles.line, i > 0 && styles.divider]}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`${r.title}, ${r.kind}${fresh ? ', new' : ''}`}
                  onPress={() => {
                    opened(r.post);
                    r.open();
                  }}
                  style={[styles.row, styles.flexRow]}>
                  <View style={[styles.round, i === 0 && { backgroundColor: Colors.ink }]}>
                    <Icon name={r.icon} size={18} color={i === 0 ? Colors.white : Colors.ink} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={Type.title}>{r.title}</Text>
                    <Text style={Type.detail}>{r.kind}</Text>
                  </View>
                  {fresh ? <Text style={styles.badge}>New</Text> : null}
                </PressableScale>
                {isCoach && r.first ? (
                  <PressableScale accessibilityRole="button" accessibilityLabel={`Delete ${r.post.title}`} onPress={() => remove(r.post)} style={styles.round}>
                    <Icon name="trash" size={18} />
                  </PressableScale>
                ) : null}
              </View>
            );
          })}
        </Rise>
      </View>
      <MessageSheet post={message} onClose={() => setMessage(null)} />
    </Screen>
  );
}

/** A resource that is only a message: its title and words, with the coach's bold and highlight. */
function MessageSheet({ post, onClose }: { post: Post | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={post !== null} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(200)} style={[styles.scrim, { paddingBottom: Math.max(insets.bottom, 20) }]}>
        {post ? (
          <Animated.View accessibilityViewIsModal entering={sheetIn()} style={styles.sheet}>
            <Text accessibilityRole="header" style={Type.section}>{post.title}</Text>
            {post.body ? <RichText text={post.body} style={[Type.body, { color: Colors.ink }]} /> : null}
            <Button label="Close" variant="outline" onPress={onClose} />
          </Animated.View>
        ) : null}
      </Animated.View>
    </Modal>
  );
}

function Tile({ name, text, outer, onPress }: { name: string; text: string; outer?: boolean; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${name} Set: ${text}`} onPress={onPress} style={styles.tile}>
      <Text style={[Type.section, styles.tileName, outer && styles.outer]}>{name} Set</Text>
      <Text style={[Type.title, styles.tileText]}>{text}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { flexShrink: 1, fontFamily: Fonts.medium, fontSize: 16, color: Colors.ink },
  heading: { marginTop: 20, marginHorizontal: 8, marginBottom: 16 },
  body: { gap: 14 },
  hero: { paddingVertical: 18, paddingHorizontal: 20, borderRadius: 28, backgroundColor: Colors.gold },
  heroWords: { gap: 12 },
  lead: { fontFamily: Fonts.medium, fontSize: 16, lineHeight: 24, color: Colors.ink },
  start: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 24, backgroundColor: Colors.ink },
  startText: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.white },
  tiles: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, minHeight: 132, padding: 16, gap: 8, borderRadius: 24, backgroundColor: Colors.mist },
  tileName: { alignSelf: 'flex-start' },
  outer: { backgroundColor: Colors.gold, paddingHorizontal: 12, paddingBottom: 2, borderRadius: 14, overflow: 'hidden' },
  tileText: { marginTop: 'auto' },
  resources: { paddingHorizontal: 8 },
  resourcesTitle: { marginTop: 4, marginBottom: 2, color: Colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flexRow: { flex: 1 },
  badge: { overflow: 'hidden', backgroundColor: Colors.gold, color: Colors.ink, fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
  scrim: { flex: 1, justifyContent: 'flex-end', padding: 20, backgroundColor: Colors.scrim },
  sheet: { maxHeight: '85%', backgroundColor: Colors.white, borderRadius: 32, paddingTop: 28, paddingHorizontal: 24, paddingBottom: 14, gap: 14 },
  divider: { borderTopWidth: 1, borderTopColor: Colors.hairline },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.pill, alignItems: 'center', justifyContent: 'center' },
});
