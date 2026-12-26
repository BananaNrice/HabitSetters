import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AdminHeader, IconChip } from '@/components/admin-ui';
import { Field } from '@/components/field';
import { Icon } from '@/components/icons';
import { PressableScale } from '@/components/pressable-scale';
import { RichText, RichTextField } from '@/components/rich-text';
import { Rise } from '@/components/rise';
import { Body, Button, Chip, Screen, Section, Title } from '@/components/ui';
import { SkeletonGroup, SkeletonRow } from '@/components/skeleton';
import { Colors, Type } from '@/constants/theme';
import { updateAnnouncement } from '@/lib/announcement-edit';
import { deleteAnnouncement, loadAnnouncements, postAnnouncement, type Announcement } from '@/lib/chat';
import { checkVideoUrl, deletePost, loadPosts, pickPdf, pickVideo, savePost, type PickedFile, type PickedVideo, type Post } from '@/lib/posts';
import { atTime, dayLabel, dayOptions, defaultSchedule, MINUTES, planFor, scheduleProblem, stepHour, timeLabel, whenLabel } from '@/lib/schedule';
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
  const [noteDone, setNoteDone] = useState('');
  // Scheduling: off sends straight away. The day, hour and minute are in the phone's time zone.
  const [later, setLater] = useState(false);
  const [plan, setPlan] = useState(() => defaultSchedule(new Date()));
  // The announcement being edited, if any. Editing never sends a second push.
  const [editingNote, setEditingNote] = useState<Announcement | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    try {
      const [found, announced] = await Promise.all([loadPosts(supabase), loadAnnouncements(supabase)]);
      setPosts(found);
      setNotes(announced);
    } catch {
      setProblem('Could not load your posts. Check your connection.');
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const sendAt = atTime(plan.day, plan.hour, plan.minute);
  // A scheduled announcement being edited keeps its time unless the coach picks another one.
  const timeUnchanged = Boolean(editingNote?.scheduled && later && sendAt.getTime() === new Date(editingNote.at).getTime());
  const timeProblem = later && !timeUnchanged ? scheduleProblem(sendAt, new Date()) : '';

  function editNote(n: Announcement) {
    setEditingNote(n);
    setNote(n.body);
    setNoteProblem('');
    setNoteDone('');
    setLater(n.scheduled);
    setPlan(n.scheduled ? planFor(new Date(n.at)) : defaultSchedule(new Date()));
  }

  function stopEditingNote() {
    setEditingNote(null);
    setNote('');
    setNoteProblem('');
    setLater(false);
    setPlan(defaultSchedule(new Date()));
  }

  async function saveNoteEdit(n: Announcement) {
    if (!supabase) return;
    const publishAt = !n.scheduled || timeUnchanged ? undefined : later ? sendAt : 'now';
    const { timeKept } = await updateAnnouncement(supabase, n.id, note.trim(), publishAt);
    stopEditingNote();
    setNoteDone(
      timeKept
        ? 'Saved. It had already gone out, so its time stayed the same.'
        : !n.scheduled
          ? 'Saved. Members see the new words, with no new notification.'
          : publishAt === 'now'
            ? 'Saved. It goes out to all members within a minute.'
            : `Saved. It goes out ${whenLabel(later ? sendAt : new Date(n.at), new Date())}.`,
    );
  }

  async function announce() {
    if (!supabase || !note.trim() || noting || timeProblem) return;
    setNoting(true);
    try {
      if (editingNote) {
        await saveNoteEdit(editingNote);
      } else {
        await postAnnouncement(supabase, note.trim(), later ? sendAt : undefined);
        setNote('');
        setNoteProblem('');
        setNoteDone(later ? `Scheduled for ${whenLabel(sendAt, new Date())}.` : 'Sent to all members.');
        setLater(false);
      }
      await refresh();
    } catch {
      setNoteProblem(editingNote ? 'That did not save. Check your connection and try again.' : 'That did not send. Check your connection and try again.');
    } finally {
      setNoting(false);
    }
  }

  function removeNote(n: Announcement) {
    Alert.alert(
      n.scheduled ? 'Delete this scheduled announcement?' : 'Delete this announcement?',
      n.scheduled ? 'It will not be sent. This cannot be undone.' : 'Members will no longer see it. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (!supabase) return;
            try {
              await deleteAnnouncement(supabase, n.id);
              if (editingNote?.id === n.id) stopEditingNote();
              setNoteDone('');
              await refresh();
            } catch {
              setNoteProblem('Could not delete that announcement. Try again.');
            }
          },
        },
      ],
    );
  }

  const scheduled = notes.filter((n) => n.scheduled).reverse();
  const sent = notes.filter((n) => !n.scheduled).slice(0, 5);
  const today = new Date();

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
      <Title title={editingNote ? 'Edit announcement.' : 'Announcement.'}>
        {editingNote && !editingNote.scheduled
          ? 'Members already got the push notification. Saving changes the words they see, with no new notification.'
          : 'Members see it behind the bell on Today, and get a push notification.'}
      </Title>
      <Rise index={0} style={styles.form}>
        <RichTextField
          label="Announcement"
          placeholder="Write a note to all members"
          value={note}
          onChangeText={(text) => {
            setNote(text);
            setNoteDone('');
          }}
          maxLength={5000}
        />
        {!editingNote || editingNote.scheduled ? (
          <View style={styles.chips}>
            <Chip label="Send now" selected={!later} onPress={() => setLater(false)} />
            <Chip label="Schedule for later" selected={later} onPress={() => setLater(true)} />
          </View>
        ) : null}
        {later ? (
          <View style={styles.schedule}>
            <Text style={Type.label}>Day</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days} keyboardShouldPersistTaps="handled">
              {dayOptions(today).map((day) => (
                <Chip key={day.toDateString()} label={dayLabel(day, today)} selected={day.toDateString() === plan.day.toDateString()} onPress={() => setPlan((p) => ({ ...p, day }))} />
              ))}
            </ScrollView>
            <Text style={Type.label}>Time</Text>
            <View style={styles.time}>
              <PressableScale accessibilityRole="button" accessibilityLabel="An hour earlier" onPress={() => setPlan((p) => ({ ...p, hour: stepHour(p.hour, -1) }))} style={styles.round}>
                <Icon name="back" size={18} />
              </PressableScale>
              <Text accessibilityLiveRegion="polite" style={[Type.section, styles.clock]}>{timeLabel(plan.hour, plan.minute)}</Text>
              <PressableScale accessibilityRole="button" accessibilityLabel="An hour later" onPress={() => setPlan((p) => ({ ...p, hour: stepHour(p.hour, 1) }))} style={styles.round}>
                <Icon name="next" size={18} />
              </PressableScale>
            </View>
            <View style={styles.chips}>
              {MINUTES.map((m) => (
                <Chip key={m} label={`:${String(m).padStart(2, '0')}`} selected={plan.minute === m} onPress={() => setPlan((p) => ({ ...p, minute: m }))} />
              ))}
            </View>
            <Text style={[Type.detail, timeProblem ? { color: Colors.error } : null]}>
              {timeProblem || `Members see it, and get the push, ${whenLabel(sendAt, today)}.`}
            </Text>
          </View>
        ) : null}
        {noteProblem ? <Text accessibilityRole="alert" style={[Type.detail, { color: Colors.error }]}>{noteProblem}</Text> : null}
        {noteDone ? <Text accessibilityLiveRegion="polite" style={[Type.detail, { color: Colors.success }]}>{noteDone}</Text> : null}
        <Button
          label={editingNote ? 'Save changes' : later ? 'Schedule announcement' : 'Send announcement'}
          onPress={announce}
          disabled={!note.trim() || Boolean(timeProblem)}
          loading={noting}
        />
        {editingNote ? <Button label="Cancel" variant="text" onPress={stopEditingNote} /> : null}
        {scheduled.length ? <Section>Scheduled</Section> : null}
        {scheduled.map((n) => (
          <NoteCard key={n.id} note={n} label={`Goes out ${whenLabel(new Date(n.at), today)}`} editing={editingNote?.id === n.id} onEdit={() => editNote(n)} onDelete={() => removeNote(n)} />
        ))}
        {sent.length ? <Section>Sent</Section> : null}
        {sent.map((n) => (
          <NoteCard key={n.id} note={n} label={`Sent ${short(n.at)}`} editing={editingNote?.id === n.id} onEdit={() => editNote(n)} onDelete={() => removeNote(n)} />
        ))}
      </Rise>

      <View style={{ marginTop: 28 }}>
        <Title title={editing ? 'Edit post.' : 'New post.'} />
      </View>

      <Rise index={1} style={styles.form}>
        <Field label="Post title" placeholder="For example: Week 2 check-in" value={title} onChangeText={setTitle} maxLength={120} />
        <RichTextField label="Message" placeholder="Write to your members" value={body} onChangeText={setBody} maxLength={5000} />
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

function NoteCard({ note, label, editing, onEdit, onDelete }: { note: Announcement; label: string; editing: boolean; onEdit: () => void; onDelete: () => void }) {
  return (
    <View style={[styles.sent, note.scheduled && styles.waiting]}>
      <View style={styles.noteTop}>
        <Text style={[Type.label, styles.flex]}>{editing ? 'Editing above' : label}</Text>
        <PressableScale accessibilityRole="button" accessibilityLabel={note.scheduled ? 'Edit this scheduled announcement' : 'Edit this announcement'} onPress={onEdit} style={[styles.round, styles.small]}>
          <Icon name="edit" size={18} />
        </PressableScale>
        <PressableScale accessibilityRole="button" accessibilityLabel={note.scheduled ? 'Delete this scheduled announcement' : 'Delete this announcement'} onPress={onDelete} style={[styles.round, styles.small]}>
          <Icon name="trash" size={18} />
        </PressableScale>
      </View>
      <RichText text={note.body} numberOfLines={3} style={Type.body} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { marginTop: 18, gap: 14 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.mist },
  sent: { gap: 4, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.mist },
  waiting: { backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.gold, borderStyle: 'dashed' },
  noteTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: -6 },
  small: { backgroundColor: Colors.white },
  schedule: { gap: 10, padding: 16, borderRadius: 20, backgroundColor: Colors.mist },
  days: { gap: 8, paddingRight: 8 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  clock: { minWidth: 110, textAlign: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: Colors.hairline },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.pill, alignItems: 'center', justifyContent: 'center' },
});
