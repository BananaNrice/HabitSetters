// The community feed inside the Community tab: share thoughts, photos and links,
// reply to a message, react with an emoji, and report a post. Built from the chat look.
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, FlatList, Modal, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardShadow, Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { blockMember } from '@/lib/blocks';
import {
  deleteFeedPost, dismissReports, EMOJIS, loadFeed, loadReactions, loadReportCounts, MAX_FEED_PHOTOS, reportPost,
  sendFeedPost, toggleReaction, type FeedPost, type Reactions,
} from '@/lib/feed';
import { useDraft } from '@/lib/drafts';
import { success, tap } from '@/lib/haptics';
import { removeMember, REMOVE_WARNING } from '@/lib/moderation';
import { pickPhotos, usePhotoUrls, FEED_BUCKET, type PickedPhoto } from '@/lib/photos';
import { openLink } from '@/lib/posts';
import { retryOnce } from '@/lib/retry';
import { supabase } from '@/lib/supabase';
import { useLive } from '@/lib/use-live';

import { Icon } from './icons';
import { PersonAvatar } from './person-avatar';
import { PressableScale } from './pressable-scale';
import { Skeleton, SkeletonGroup } from './skeleton';
import { Heading } from './ui';

const time = (iso: string) => {
  const d = new Date(iso);
  const today = d.toLocaleDateString('en-CA') === new Date().toLocaleDateString('en-CA');
  return today ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export function Feed({ coach }: { coach: boolean }) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [reactions, setReactions] = useState<Record<string, Reactions>>({});
  const [reports, setReports] = useState<Record<string, number>>({});
  const [reportedOnly, setReportedOnly] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [draft, setDraft] = useDraft(`feed:${userId}`);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [replyTo, setReplyTo] = useState<FeedPost | null>(null);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const [pulling, setPulling] = useState(false);
  const [viewing, setViewing] = useState<{ url: string; path: string; who: string } | null>(null);

  // Once posts are showing, a failed background refresh keeps them and stays quiet; the next one tries again.
  const loaded = useRef(false);

  const paths = (posts ?? []).flatMap((p) => p.photos);
  const urls = usePhotoUrls(paths, FEED_BUCKET);

  const refresh = useCallback(async () => {
    const client = supabase;
    if (!client) return;
    try {
      const [found, r, counts] = await retryOnce(async () => {
        const feed = await loadFeed(client);
        // Report counts are for the coach only; members can't see reports.
        const [reacts, reported] = await Promise.all([loadReactions(client, feed.map((p) => p.id)), coach ? loadReportCounts(client) : {}]);
        return [feed, reacts, reported] as const;
      });
      setPosts(found);
      setReactions(r);
      setReports(counts);
      loaded.current = true;
      setProblem('');
    } catch {
      if (!loaded.current) setProblem('Could not load the feed. Check your connection.');
    }
  }, [coach]);

  // Live: new posts and reactions show up straight away. Polling is only a slow backup.
  useLive(
    userId ? `feed:${userId}` : '',
    coach ? [{ table: 'feed_posts' }, { table: 'feed_reactions' }, { table: 'feed_reports' }] : [{ table: 'feed_posts' }, { table: 'feed_reactions' }],
    refresh,
  );

  useFocusEffect(
    useCallback(() => {
      refresh();
      const timer = setInterval(refresh, 60000);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  async function pullToRefresh() {
    setPulling(true);
    await refresh();
    setPulling(false);
  }

  async function addPhotos() {
    try {
      const picked = await pickPhotos(MAX_FEED_PHOTOS - photos.length);
      if (picked.length) setPhotos((p) => [...p, ...picked].slice(0, MAX_FEED_PHOTOS));
    } catch {
      setProblem('Could not open your photos.');
    }
  }

  const canSend = (draft.trim().length > 0 || photos.length > 0) && !sending;

  async function send() {
    if (!supabase || !canSend) return;
    setSending(true);
    try {
      await sendFeedPost(supabase, userId, { body: draft, replyTo: replyTo?.id ?? null, photos });
      setDraft('');
      setPhotos([]);
      setReplyTo(null);
      success();
      await refresh();
    } catch {
      setProblem('That did not post. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  }

  async function react(post: FeedPost, emoji: string) {
    if (!supabase) return;
    setPicking(null);
    tap();
    const on = Boolean(reactions[post.id]?.[emoji]?.includes(userId));
    // Show the change straight away; the refresh below confirms it.
    setReactions((all) => {
      const mine = all[post.id] ?? {};
      const list = mine[emoji] ?? [];
      const next = on ? list.filter((id) => id !== userId) : [...list, userId];
      return { ...all, [post.id]: { ...mine, [emoji]: next } };
    });
    try {
      await toggleReaction(supabase, post.id, userId, emoji, on);
    } catch {
      setProblem('Could not save that reaction.');
    }
    refresh();
  }

  function more(post: FeedPost) {
    const mine = post.authorId === userId;
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (!mine) {
      buttons.push({
        text: 'Report this post',
        onPress: () =>
          Alert.alert('Report this post?', 'Your coach will be told and will look at it. They will not see that it was you.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Report',
              onPress: async () => {
                try {
                  await reportPost(supabase!, post.id);
                  Alert.alert('Thank you', 'Your coach has been told and will look at this post.');
                  refresh();
                } catch {
                  setProblem('Could not send that report. Try again.');
                }
              },
            },
          ]),
      });
    }
    if (!mine && !post.authorIsCoach) {
      const first = post.authorName.split(' ')[0];
      buttons.push({
        text: `Block ${first}`,
        style: 'destructive',
        onPress: () =>
          Alert.alert(`Block ${post.authorName}?`, 'You will no longer see their posts. They are not told. You can unblock them in Settings.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Block',
              style: 'destructive',
              onPress: async () => {
                try {
                  await blockMember(supabase!, post.authorId);
                  if (replyTo?.authorId === post.authorId) setReplyTo(null);
                  await refresh();
                } catch {
                  setProblem('Could not block that member. Try again.');
                }
              },
            },
          ]),
      });
    }
    if (coach && reports[post.id]) {
      buttons.push({
        text: 'Dismiss reports',
        onPress: async () => {
          try {
            await dismissReports(supabase!, post.id);
            refresh();
          } catch {
            setProblem('Could not clear the reports.');
          }
        },
      });
    }
    if (coach && !mine && !post.authorIsCoach) {
      const first = post.authorName.split(' ')[0];
      buttons.push({
        text: `Remove ${first} from the community`,
        style: 'destructive',
        onPress: () =>
          Alert.alert(`Remove ${post.authorName}?`, REMOVE_WARNING, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Remove',
              style: 'destructive',
              onPress: async () => {
                try {
                  await removeMember(supabase!, post.authorId);
                  if (replyTo?.authorId === post.authorId) setReplyTo(null);
                  await refresh();
                } catch {
                  setProblem('Could not remove that member. Try again.');
                }
              },
            },
          ]),
      });
    }
    if (mine || coach) {
      buttons.push({
        text: 'Delete post',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Delete this post?', 'It disappears for everyone. This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                try {
                  await deleteFeedPost(supabase!, post);
                  if (replyTo?.id === post.id) setReplyTo(null);
                  refresh();
                } catch {
                  setProblem('Could not delete that post. Try again.');
                }
              },
            },
          ]),
      });
    }
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Post options', undefined, buttons);
  }

  const shown = (posts ?? []).filter((p) => !reportedOnly || reports[p.id]);
  const reportedCount = (posts ?? []).filter((p) => reports[p.id]).length;

  return (
    <View style={styles.fill}>
      {coach && reportedCount > 0 ? (
        <PressableScale accessibilityRole="button" accessibilityState={{ selected: reportedOnly }} onPress={() => setReportedOnly((v) => !v)} style={styles.reportBar}>
          <Icon name="alert" size={18} />
          <Text style={[styles.reportBarText, styles.fill]}>{reportedOnly ? 'Showing reported posts only' : `${reportedCount} reported ${reportedCount === 1 ? 'post' : 'posts'} to look at`}</Text>
          <Text style={styles.reportBarAction}>{reportedOnly ? 'Show all' : 'Show'}</Text>
        </PressableScale>
      ) : null}

      <FlatList
        style={styles.fill}
        data={shown}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={7}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pullToRefresh} tintColor={Colors.ink} />}
        ListHeaderComponent={problem ? <Text accessibilityRole="alert" style={[Type.detail, { color: Colors.error }]}>{problem}</Text> : undefined}
        ListEmptyComponent={
          posts === null ? (
            problem ? <View /> : <FeedSkeleton />
          ) : (
            <View style={styles.empty}>
              <Heading>{reportedOnly ? 'Nothing reported.' : 'No posts yet.'}</Heading>
              <Text style={[Type.body, { marginTop: 10 }]}>{reportedOnly ? 'Reported posts will show up here.' : 'Share how your day is going, a small win, or cheer someone on.'}</Text>
            </View>
          )
        }
        renderItem={({ item: p }) => {
          const mine = p.authorId === userId;
          const mineReactions = reactions[p.id] ?? {};
          const chips = EMOJIS.filter((e) => (mineReactions[e]?.length ?? 0) > 0);
          return (
            <View style={[styles.post, p.authorIsCoach ? styles.postCoach : mine && styles.postMine]}>
              <View style={styles.head}>
                <PersonAvatar peer={p.authorId} name={p.authorName} isCoach={p.authorIsCoach} size={40} ring />
                <View style={styles.fill}>
                  <View style={styles.whoRow}>
                    <Text numberOfLines={1} style={[styles.who, styles.whoName]}>{p.authorName}</Text>
                    {p.authorIsCoach ? <Text style={styles.coachTag}>Coach</Text> : null}
                  </View>
                  <Text style={Type.detail}>{time(p.createdAt)}</Text>
                </View>
                {coach && reports[p.id] ? <Text style={styles.flag}>Reported ×{reports[p.id]}</Text> : null}
              </View>

              {p.sourceTitle ? <Text style={styles.source}>Shared reflection · {p.sourceTitle}</Text> : null}

              {p.replyTo && p.replyAuthor ? (
                <View style={styles.quote}>
                  <Text style={styles.quoteWho}>{p.replyAuthor}</Text>
                  <Text numberOfLines={2} style={Type.detail}>{p.replyBody || 'Photo'}</Text>
                </View>
              ) : null}

              {p.body ? <Text style={styles.body}>{p.body}</Text> : null}

              {p.photos.length > 0 ? (
                <View style={styles.photos}>
                  {p.photos.map((path) => (
                    <View key={path} style={[styles.photoBox, p.photos.length === 1 && styles.photoOne]}>
                      {urls[path] ? (
                        <PressableScale
                          accessibilityRole="imagebutton"
                          accessibilityLabel={`Photo shared by ${p.authorName}. Tap to see it full size.`}
                          onPress={() => setViewing({ url: urls[path], path, who: p.authorName })}
                          style={styles.photo}>
                          <Image source={{ uri: urls[path], cacheKey: path }} style={styles.photo} contentFit="cover" transition={150} recyclingKey={path} />
                        </PressableScale>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}

              {p.link ? (
                <PressableScale accessibilityRole="link" accessibilityLabel={`Open link ${p.link.title ?? p.link.site ?? ''}`} onPress={() => openLink(p.link!.url).catch(() => setProblem('Could not open that link.'))} style={styles.link}>
                  {p.link.image ? <Image source={{ uri: p.link.image }} style={styles.linkImage} contentFit="cover" transition={150} accessibilityElementsHidden /> : null}
                  <View style={styles.linkText}>
                    {p.link.site ? <Text style={styles.linkSite}>{p.link.site}</Text> : null}
                    <Text numberOfLines={2} style={Type.title}>{p.link.title ?? p.link.url}</Text>
                  </View>
                </PressableScale>
              ) : null}

              <View style={styles.actions}>
                {chips.map((e) => {
                  const list = mineReactions[e] ?? [];
                  const on = list.includes(userId);
                  return (
                    <PressableScale key={e} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${e} ${list.length}${on ? ', you reacted' : ''}`} onPress={() => react(p, e)} style={[styles.chip, on && styles.chipOn]}>
                      <Text style={styles.chipText}>{e} {list.length}</Text>
                    </PressableScale>
                  );
                })}
                <PressableScale accessibilityRole="button" accessibilityLabel="React to this post" onPress={() => setPicking(picking === p.id ? null : p.id)} style={styles.chip}>
                  <Text style={styles.chipText}>＋ React</Text>
                </PressableScale>
                <PressableScale accessibilityRole="button" accessibilityLabel={`Reply to ${p.authorName}`} onPress={() => setReplyTo(p)} style={styles.chip}>
                  <Text style={styles.chipText}>Reply</Text>
                </PressableScale>
                <PressableScale accessibilityRole="button" accessibilityLabel="More options for this post" onPress={() => more(p)} style={styles.chip}>
                  <Text style={styles.chipText}>•••</Text>
                </PressableScale>
              </View>
              {picking === p.id ? (
                <View style={styles.picker}>
                  {EMOJIS.map((e) => (
                    <PressableScale key={e} accessibilityRole="button" accessibilityLabel={`React with ${e}`} onPress={() => react(p, e)} style={styles.pickEmoji}>
                      <Text style={styles.emoji}>{e}</Text>
                    </PressableScale>
                  ))}
                </View>
              ) : null}
            </View>
          );
        }}
      />

      {replyTo ? (
        <View style={styles.replying}>
          <View style={styles.fill}>
            <Text style={styles.quoteWho}>Replying to {replyTo.authorName}</Text>
            <Text numberOfLines={1} style={Type.detail}>{replyTo.body || 'Photo'}</Text>
          </View>
          <PressableScale accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={() => setReplyTo(null)} style={styles.round}>
            <Icon name="close" size={18} />
          </PressableScale>
        </View>
      ) : null}
      {photos.length > 0 ? (
        <ScrollView horizontal style={styles.previews} contentContainerStyle={styles.previewRow}>
          {photos.map((ph, i) => (
            <View key={ph.uri} style={styles.thumbWrap}>
              <Image source={{ uri: ph.uri }} style={styles.thumb} accessibilityLabel={`Photo ${i + 1} to post`} />
              <PressableScale accessibilityRole="button" accessibilityLabel={`Remove photo ${i + 1}`} onPress={() => setPhotos((all) => all.filter((_, j) => j !== i))} style={styles.thumbX}>
                <Icon name="close" size={14} color={Colors.white} />
              </PressableScale>
            </View>
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.composer}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Add photos" disabled={photos.length >= MAX_FEED_PHOTOS} onPress={addPhotos} style={[styles.round, styles.add, photos.length >= MAX_FEED_PHOTOS && { opacity: 0.4 }]}>
          <Icon name="plus" size={22} />
        </PressableScale>
        <TextInput
          accessibilityLabel="Share with the group"
          placeholder={replyTo ? `Reply to ${replyTo.authorName.split(' ')[0]}` : 'Share with the group'}
          placeholderTextColor={Colors.line}
          value={draft}
          onChangeText={setDraft}
          maxLength={2000}
          multiline
          style={styles.input}
        />
        <PressableScale accessibilityRole="button" accessibilityLabel="Post to the feed" disabled={!canSend} onPress={send} style={[styles.send, !canSend && { backgroundColor: Colors.disabled }]}>
          <Icon name="send" size={22} color={Colors.white} />
        </PressableScale>
      </View>

      <Modal visible={viewing !== null} animationType="fade" transparent onRequestClose={() => setViewing(null)}>
        <SafeAreaView style={styles.viewer}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Close photo" onPress={() => setViewing(null)} style={styles.viewerClose}>
            <Icon name="close" size={22} color={Colors.white} />
          </PressableScale>
          {viewing ? (
            <Image accessibilityLabel={`Photo shared by ${viewing.who}`} source={{ uri: viewing.url, cacheKey: viewing.path }} style={styles.fill} contentFit="contain" />
          ) : null}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

/** Placeholder posts while the feed loads, the same size as real ones. */
function FeedSkeleton() {
  return (
    <SkeletonGroup label="Loading the feed" style={styles.skeletons}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.skeletonPost}>
          <View style={styles.head}>
            <Skeleton width={40} height={40} radius={20} />
            <View style={styles.skeletonLines}>
              <Skeleton width="45%" height={14} />
              <Skeleton width="25%" height={12} />
            </View>
          </View>
          <Skeleton width="92%" height={14} />
          <Skeleton width="70%" height={14} />
          {i === 0 ? <Skeleton height={180} radius={16} /> : null}
        </View>
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  skeletons: { gap: 12 },
  skeletonPost: { borderRadius: 24, paddingVertical: 14, paddingHorizontal: 16, gap: 10, backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.hairline },
  skeletonLines: { flex: 1, gap: 8 },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)' },
  viewerClose: { alignSelf: 'flex-end', width: 48, height: 48, borderRadius: 24, margin: 12, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  list: { paddingTop: 4, paddingBottom: 12, gap: 14, flexGrow: 1 },
  empty: { paddingTop: 32 },
  post: { borderRadius: 24, paddingVertical: 14, paddingHorizontal: 16, gap: 10, backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.hairline, boxShadow: CardShadow },
  postCoach: { borderColor: Colors.gold, borderWidth: 2 },
  postMine: { backgroundColor: Colors.butterTint, borderColor: Colors.butter },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  whoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  whoName: { flexShrink: 1 },
  coachTag: { overflow: 'hidden', backgroundColor: Colors.gold, color: Colors.ink, fontFamily: Fonts.strong, fontSize: 13, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 8 },
  who: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.ink },
  flag: { overflow: 'hidden', backgroundColor: Colors.ink, color: Colors.white, fontFamily: Fonts.strong, fontSize: 12, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
  source: { alignSelf: 'flex-start', overflow: 'hidden', backgroundColor: Colors.gold, color: Colors.ink, fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.5, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
  quote: { borderLeftWidth: 4, borderLeftColor: Colors.gold, paddingLeft: 10, paddingVertical: 6, paddingRight: 10, backgroundColor: Colors.mist, borderRadius: 10 },
  quoteWho: { fontFamily: Fonts.strong, fontSize: 13, color: Colors.ink },
  body: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, color: Colors.ink },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  photoBox: { width: '48.5%', aspectRatio: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: Colors.pill },
  photoOne: { width: '100%', aspectRatio: 4 / 3 },
  photo: { width: '100%', height: '100%' },
  link: { borderRadius: 18, overflow: 'hidden', backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.hairline },
  linkImage: { width: '100%', height: 150, backgroundColor: Colors.pill },
  linkText: { paddingVertical: 10, paddingHorizontal: 14, gap: 2 },
  linkSite: { fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: Colors.muted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.faint },
  chip: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: Colors.hairline },
  chipOn: { backgroundColor: Colors.gold, borderColor: Colors.ink },
  chipText: { fontFamily: Fonts.strong, fontSize: 14, color: Colors.ink },
  picker: { flexDirection: 'row', gap: 4, padding: 6, borderRadius: 28, backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.hairline, alignSelf: 'flex-start' },
  pickEmoji: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 26 },
  reportBar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.butter, marginBottom: 4 },
  reportBarText: { fontFamily: Fonts.medium, fontSize: 14, color: Colors.ink },
  reportBarAction: { fontFamily: Fonts.strong, fontSize: 14, color: Colors.ink },
  replying: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, backgroundColor: Colors.mist, borderWidth: 1.5, borderColor: Colors.hairline, borderLeftWidth: 4, borderLeftColor: Colors.gold, marginTop: 4 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.pill, alignItems: 'center', justifyContent: 'center' },
  previews: { flexGrow: 0, marginTop: 6 },
  previewRow: { gap: 8, paddingVertical: 4 },
  thumbWrap: { width: 72, height: 72 },
  thumb: { width: 72, height: 72, borderRadius: 14 },
  thumbX: { position: 'absolute', top: -6, right: -6, width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  // Same composer as a one-to-one chat (src/app/chat/[peer].tsx).
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, padding: 6, marginTop: 8, marginBottom: 8, borderRadius: 28, backgroundColor: Colors.field, borderWidth: 1.5, borderColor: Colors.hairline },
  add: { backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.hairline },
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 12, paddingTop: 11, paddingBottom: 11, fontFamily: Fonts.body, fontSize: 16, color: Colors.ink },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
});
