import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icons';
import { PressableScale } from '@/components/pressable-scale';
import { Rise } from '@/components/rise';
import { Heading, Logo, Screen } from '@/components/ui';
import { Colors, Fonts, Type } from '@/constants/theme';
import { loadPosts, openLink, openPdf, openVideo, type Post } from '@/lib/posts';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';
import { useToday } from '@/lib/use-today';
import { useDisplayName } from '@/lib/use-display-name';

// This month's page. The wording is sample content until Coach Cher's content can be loaded.
const SLABS = [
  { width: 62, shift: -8, color: Colors.white },
  { width: 84, shift: 10, color: Colors.gold },
  { width: 104, shift: 0, color: Colors.white },
];

type Resource = { key: string; icon: IconName; title: string; kind: string; open: () => void };

const short = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** One row per video or file; a post with only a message is a single row that shows its message. */
function resourcesFrom(posts: Post[], showMessage: (post: Post) => void): Resource[] {
  const failed = () => Alert.alert('Could not open that', 'Check your connection and try again.');
  return posts.flatMap((p) => {
    const when = short(p.createdAt);
    const rows: Resource[] = [];
    if (p.videoPath && supabase) {
      const path = p.videoPath;
      rows.push({ key: `${p.id}-u`, icon: 'play', title: p.title, kind: `Video · ${when}`, open: () => openVideo(supabase!, path).catch(failed) });
    }
    if (p.videoUrl) {
      const url = p.videoUrl;
      rows.push({ key: `${p.id}-v`, icon: 'play', title: p.title, kind: `Video · ${when}`, open: () => openLink(url).catch(failed) });
    }
    if (p.filePath && supabase) {
      const path = p.filePath;
      rows.push({ key: `${p.id}-f`, icon: 'document', title: p.videoUrl || p.videoPath ? (p.fileName ?? p.title) : p.title, kind: `PDF · ${when}`, open: () => openPdf(supabase!, path).catch(failed) });
    }
    if (rows.length === 0) rows.push({ key: p.id, icon: 'document', title: p.title, kind: `Message · ${when}`, open: () => showMessage(p) });
    return rows;
  });
}

export default function Stack() {
  const name = useDisplayName();
  const { current: stack } = useStacks();
  const month = useToday().toLocaleString('en-CA', { month: 'long' }).toLowerCase();
  const practise = () => router.navigate('/');
  const [posts, setPosts] = useState<Post[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!supabase) return;
      loadPosts(supabase).then(setPosts).catch(() => undefined);
    }, []),
  );
  const resources = resourcesFrom(posts ?? [], (p) => Alert.alert(p.title, p.body || undefined));

  return (
    <Screen>
      <View style={styles.brand}>
        <Logo size={36} />
        <Text numberOfLines={1} style={styles.hello}>Hi, {name.split(' ')[0]}</Text>
      </View>
      <Heading style={styles.heading}>{stack?.topic ? `${month}: ${stack.topic.toLowerCase()}.` : `${month}.`}</Heading>

      <View style={styles.body}>
        <Rise index={0}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Start here: go to today’s stack" onPress={practise} style={styles.hero}>
            <View style={styles.heroWords}>
              <Text style={styles.lead}>A small daily practice with an Inner Stack and an Outer Stack.</Text>
              <View style={styles.start}>
                <Icon name="play" size={16} color={Colors.white} />
                <Text style={styles.startText}>Start here</Text>
              </View>
            </View>
            <View style={styles.art} accessibilityElementsHidden>
              {SLABS.map((slab) => (
                <View key={slab.width} style={[styles.slab, { width: slab.width, marginLeft: slab.shift, backgroundColor: slab.color }]} />
              ))}
            </View>
          </PressableScale>
        </Rise>

        <Rise index={1} style={styles.tiles}>
          <Tile name="inner" text={stack?.innerHeading || 'Your daily practice'} onPress={practise} />
          <Tile name="outer" text={stack?.outerHeading || 'Your daily action'} outer onPress={practise} />
        </Rise>

        <Rise index={2} style={styles.resources}>
          <Text accessibilityRole="header" style={[Type.small, styles.resourcesTitle]}>Resources</Text>
          {resources.length === 0 ? (
            <Text style={[Type.detail, styles.row]}>{posts ? 'Nothing here yet. Your coach will add videos and worksheets.' : 'Loading…'}</Text>
          ) : null}
          {resources.map((r, i) => (
            <PressableScale key={r.key} accessibilityRole="button" accessibilityLabel={`${r.title}, ${r.kind}`} onPress={r.open} style={[styles.row, i > 0 && styles.divider]}>
              <View style={[styles.round, i === 0 && { backgroundColor: Colors.ink }]}>
                <Icon name={r.icon} size={18} color={i === 0 ? Colors.white : Colors.ink} />
              </View>
              <View style={styles.flex}>
                <Text style={Type.title}>{r.title}</Text>
                <Text style={Type.detail}>{r.kind}</Text>
              </View>
            </PressableScale>
          ))}
        </Rise>
      </View>
    </Screen>
  );
}

function Tile({ name, text, outer, onPress }: { name: string; text: string; outer?: boolean; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${name} stack: ${text}`} onPress={onPress} style={styles.tile}>
      <Text style={[Type.section, styles.tileName, outer && styles.outer]}>{name}</Text>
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
  hero: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 28, backgroundColor: Colors.gold },
  heroWords: { flex: 1, maxWidth: 190, gap: 12 },
  lead: { fontFamily: Fonts.medium, fontSize: 16, lineHeight: 24, color: Colors.ink },
  start: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 24, backgroundColor: Colors.ink },
  startText: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.white },
  art: { alignItems: 'center', gap: 8, paddingBottom: 8 },
  slab: { height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.ink, boxShadow: `0px 8px 0px ${Colors.ink}` },
  tiles: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, minHeight: 132, padding: 16, gap: 8, borderRadius: 24, backgroundColor: Colors.mist },
  tileName: { alignSelf: 'flex-start' },
  outer: { backgroundColor: Colors.gold, paddingHorizontal: 12, paddingBottom: 2, borderRadius: 14, overflow: 'hidden' },
  tileText: { marginTop: 'auto' },
  resources: { paddingHorizontal: 8 },
  resourcesTitle: { marginTop: 4, marginBottom: 2, color: Colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  divider: { borderTopWidth: 1, borderTopColor: Colors.hairline },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.pill, alignItems: 'center', justifyContent: 'center' },
});
