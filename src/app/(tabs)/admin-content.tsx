import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { AdminHeader, IconChip } from '@/components/admin-ui';
import { Field } from '@/components/field';
import { Icon } from '@/components/icons';
import { PressableScale } from '@/components/pressable-scale';
import { Rise } from '@/components/rise';
import { Body, Button, Screen, Section, Title } from '@/components/ui';
import { SkeletonGroup, SkeletonRow } from '@/components/skeleton';
import { Colors, Type } from '@/constants/theme';
import { loadAnnouncements, postAnnouncement, type Announcement } from '@/lib/chat';
import { checkVideoUrl, deletePost, loadPosts, pickPdf, pickVideo, savePost, type PickedFile, type PickedVideo, type Post } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import { useDisplayName } from '@/lib/use-display-name';
import { useViewMode } from '@/lib/view-mode';

const short = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const kindOf = (p: Post) => [p.videoUrl || p.videoPath ? 'Video' : '', p.filePath ? 'PDF' : ''].filter(Boolean).join(' + ') || 'Message';

export default function AdminContent() {
  const name = useDisplayName();
  const { setAdminView } = useViewMode();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [editing, setEditing] = useState<Post | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [video, setVideo] = useState('');
  const [showVideo, setShowVideo] = useState(false);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [dropFile, setDropFile] = useState(false);
  const [clip, setClip] = useState<PickedVideo | null>(null);
  const [dropClip, setDropClip] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');
  const [notes, setNotes] = useState<Announcement[]>([]);
  const [noting, setNoting] = useState(false);
  const [noteProblem, setNoteProblem] = useState('');

  const refresh = useCallback(async () => {
    if (!supabase) return;
    try {
      const [found, announced] = await Promise.all([loadPosts(supabase), loadAnnouncements(supabase)]);
      setPosts(found);
      setNotes(announced.slice(0, 3));
    } catch {
      setProblem('Could not load your posts. Check your connection.');
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  async function announce() {
    if (!supabase || !note.trim() || noting) return;
    setNoting(true);
    try {
      await postAnnouncement(supabase, note.trim());
      setNote('');
      setNoteProblem('');
      await refresh();
    } catch {
      setNoteProblem('That did not send. Check your connection and try again.');
    } finally {
      setNoting(false);
    }
  }

  function reset() {
    setEditing(null);
    setTitle('');
    setBody('');
    setVideo('');
    setShowVideo(false);
    setFile(null);
    setDropFile(false);
    setClip(null);
    setDropClip(false);
  }

  function edit(post: Post) {
    setEditing(post);
    setTitle(post.title);
    setBody(post.body);
    setVideo(post.videoUrl ?? '');
    setShowVideo(Boolean(post.videoUrl));
    setFile(null);
    setDropFile(false);
    setClip(null);
    setDropClip(false);
    setProblem('');
  }

  async function choosePdf() {
    try {
      const picked = await pickPdf();
      if (picked) {
        setFile(picked);
        setDropFile(false);
      }
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not open that file.');
    }
  }

  async function chooseVideo() {
    try {
      const picked = await pickVideo();
      if (picked) {
        setClip(picked);
        setDropClip(false);
        setProblem('');
      }
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not open your videos.');
    }
  }

  const videoError = showVideo ? checkVideoUrl(video) : '';
  const ready = title.trim().length > 0 && !videoError && !saving;

  async function post() {
    if (!supabase || !ready) return;
    setSaving(true);
    try {
      await savePost(supabase, { title, body, videoUrl: showVideo ? video : '' }, { existing: editing ?? undefined, file, dropFile, video: clip, dropVideo: dropClip });
      reset();
      setProblem('');
      await refresh();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That did not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  function remove(item: Post) {
    Alert.alert(`Delete “${item.title}”?`, 'Members will no longer see it. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!supabase) return;
          try {
            await deletePost(supabase, item);
            if (editing?.id === item.id) reset();
            await refresh();
          } catch {
            setProblem('Could not delete that post. Try again.');
          }
        },
      },
    ]);
  }

  const clipLabel = clip?.name ?? (!dropClip ? editing?.videoName : null);
  const fileLabel = file?.name ?? (!dropFile ? editing?.fileName : null);

  return (
    <Screen>
      <AdminHeader name={name} onMemberView={() => setAdminView(false)} />
      <Title title="Announcement.">Members see it behind the bell on Today, and get a push notification.</Title>
      <Rise index={0} style={styles.form}>
        <Field label="Announcement" placeholder="Write a note to all members" value={note} onChangeText={setNote} multiline maxLength={5000} />
        {noteProblem ? <Text accessibilityRole="alert" style={[Type.detail, { color: Colors.error }]}>{noteProblem}</Text> : null}
        <Button label="Send announcement" onPress={announce} disabled={!note.trim()} loading={noting} />
        {notes.map((n) => (
          <View key={n.id} style={styles.sent}>
            <Text style={Type.label}>Sent {short(n.createdAt)}</Text>
            <Text numberOfLines={3} style={Type.body}>{n.body}</Text>
          </View>
        ))}
      </Rise>

      <View style={{ marginTop: 28 }}>
        <Title title={editing ? 'Edit post.' : 'New post.'} />
      </View>

      <Rise index={1} style={styles.form}>
        <Field label="Post title" placeholder="For example: Week 2 check-in" value={title} onChangeText={setTitle} maxLength={120} />
        <Field label="Message" placeholder="Write to your members" value={body} onChangeText={setBody} multiline maxLength={5000} />
        {showVideo ? (
          <Field
            label="Video link"
            placeholder="https://"
            value={video}
            onChangeText={setVideo}
            error={checkVideoUrl(video)}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            maxLength={500}
          />
        ) : null}
        {clipLabel ? (
          <View style={styles.fileRow}>
            <Icon name="play" size={20} />
            <Text numberOfLines={1} style={[Type.body, styles.flex]}>{clipLabel}</Text>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Remove video"
              onPress={() => {
                setClip(null);
                setDropClip(true);
              }}
              style={styles.round}>
              <Icon name="close" size={18} />
            </PressableScale>
          </View>
        ) : null}
        {fileLabel ? (
          <View style={styles.fileRow}>
            <Icon name="document" size={20} />
            <Text numberOfLines={1} style={[Type.body, styles.flex]}>{fileLabel}</Text>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Remove file"
              onPress={() => {
                setFile(null);
                setDropFile(true);
              }}
              style={styles.round}>
              <Icon name="close" size={18} />
            </PressableScale>
          </View>
        ) : null}
        <View style={styles.chips}>
          <IconChip icon="play" label={showVideo ? 'Remove video link' : 'Add video link'} onPress={() => (showVideo ? (setShowVideo(false), setVideo('')) : setShowVideo(true))} />
          <IconChip icon="play" label={clipLabel ? 'Change video' : 'Upload video'} onPress={chooseVideo} />
          <IconChip icon="document" label={fileLabel ? 'Change file' : 'Add file'} onPress={choosePdf} />
        </View>
        {problem ? <Text accessibilityRole="alert" style={[Type.detail, { color: Colors.error }]}>{problem}</Text> : null}
        <Button label={editing ? 'Save changes' : 'Post to members'} onPress={post} disabled={!ready} loading={saving} />
        {editing ? <Button label="Cancel" variant="text" onPress={reset} /> : null}
      </Rise>

      <Rise index={2} style={{ marginTop: 28 }}>
        <Section>Published</Section>
        {posts === null ? (
          <SkeletonGroup label="Loading posts">
            {[0, 1, 2].map((i) => <SkeletonRow key={i} circle={40} />)}
          </SkeletonGroup>
        ) : posts.length === 0 ? <Body style={{ marginTop: 8 }}>Nothing posted yet.</Body> : null}
        {(posts ?? []).map((p, i) => (
          <View key={p.id} style={[styles.item, i > 0 && styles.divider]}>
            <View style={styles.flex}>
              <Text numberOfLines={2} style={Type.title}>{p.title}</Text>
              <Text style={Type.detail}>{kindOf(p)} · {short(p.createdAt)}</Text>
            </View>
            <PressableScale accessibilityRole="button" accessibilityLabel={`Edit ${p.title}`} onPress={() => edit(p)} style={styles.round}>
              <Icon name="edit" size={18} />
            </PressableScale>
            <PressableScale accessibilityRole="button" accessibilityLabel={`Delete ${p.title}`} onPress={() => remove(p)} style={styles.round}>
              <Icon name="trash" size={18} />
            </PressableScale>
          </View>
        ))}
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { marginTop: 18, gap: 14 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.mist },
  sent: { gap: 4, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.mist },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: Colors.hairline },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.pill, alignItems: 'center', justifyContent: 'center' },
});
