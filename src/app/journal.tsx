import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icons';
import { PressableScale } from '@/components/pressable-scale';
import { Rise } from '@/components/rise';
import { Button, Footer, Option, Screen, Title, TopBar } from '@/components/ui';
import { Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { findEntry, saveEntry, setDone } from '@/lib/member-data';
import { MAX_PHOTOS, pickPhotos, uploadPhoto, usePhotoUrls, type PickedPhoto } from '@/lib/photos';
import { useStacks } from '@/lib/stack-data';
import { useMemberData } from '@/lib/store';
import { supabase } from '@/lib/supabase';

/** A photo on this reflection: already saved (has a path) or just chosen (has the phone's file). */
type Item = { id: string; path?: string; picked?: PickedPhoto };

export default function Reflection() {
  const { taskId, day } = useLocalSearchParams<{ taskId: string; day: string }>();
  const { data, update } = useMemberData();
  const { user } = useAuth();
  const task = useStacks().findTask(taskId);
  const existing = findEntry(data, taskId, day);

  const [text, setText] = useState(existing?.text ?? '');
  const [shared, setShared] = useState(existing?.shared ?? false);
  const [items, setItems] = useState<Item[]>(() => (existing?.photos ?? []).map((path) => ({ id: path, path })));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  // Photos are stored in the member's account, so they need Supabase and a real sign-in.
  const canAddPhotos = Boolean(supabase) && !!user && user.id !== 'demo';
  const urls = usePhotoUrls(items.flatMap((i) => (i.path ? [i.path] : [])));
  const empty = !text.trim() && items.length === 0;

  async function addPhotos() {
    setProblem('');
    try {
      const picked = await pickPhotos(MAX_PHOTOS - items.length);
      setItems((all) => [...all, ...picked.map((p) => ({ id: `${p.uri}-${all.length}`, picked: p }))].slice(0, MAX_PHOTOS));
    } catch {
      setProblem('We could not open your photos. Please try again.');
    }
  }

  async function save() {
    setSaving(true);
    setProblem('');
    try {
      const photos: string[] = [];
      for (const item of items) {
        if (item.path) photos.push(item.path);
        else if (item.picked && supabase && user) photos.push(await uploadPhoto(supabase, user.id, item.picked));
      }
      update((d) => saveEntry(d, { taskId, day, text: text.trim(), shared, photos }));
      router.back();
    } catch {
      setProblem('We could not upload your photos. Check your connection and try again.');
      setSaving(false);
    }
  }

  function justMark() {
    update((d) => setDone(d, taskId, day, true));
    router.back();
  }

  function remove() {
    Alert.alert('Delete this reflection?', 'Its words and photos are removed, including from the community if you shared it. Your check-in stays.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          update((d) => saveEntry(d, { taskId, day, text: '', shared: false, photos: [] }));
          router.back();
        },
      },
    ]);
  }

  return (
    <Screen>
      <TopBar onBack={() => router.back()} right={<Text style={styles.optional}>Optional</Text>} />
      <Title over={`Day ${Number(day.slice(8))} · Inner Stack`} title={`${task?.title.toLowerCase() ?? 'reflect'}.`}>
        {task?.detail}
      </Title>

      <Rise index={0} style={styles.block}>
        <Text accessibilityRole="header" style={Type.title}>How did it feel to do this?</Text>
        <Text style={[Type.detail, styles.helper]}>You do this task on your own, on paper or out in the world. There is nothing to prove here. Just tell us what it was like.</Text>
        <TextInput
          accessibilityLabel="How it felt"
          placeholder="What did you feel while doing this?"
          placeholderTextColor={Colors.muted}
          value={text}
          maxLength={5000}
          multiline
          onChangeText={setText}
          style={styles.input}
        />
      </Rise>

      {canAddPhotos && (
        <Rise index={1} style={styles.block}>
          <Text accessibilityRole="header" style={[Type.small, styles.heading]}>Add a photo if you’d like · up to {MAX_PHOTOS}</Text>
          <View style={styles.photos}>
            {items.map((item) => {
              const uri = item.picked?.uri ?? (item.path ? urls[item.path] : undefined);
              return (
                <View key={item.id} style={styles.thumb}>
                  {uri ? <Image source={{ uri }} contentFit="cover" style={styles.image} accessibilityLabel="Photo on your reflection" /> : null}
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel="Remove photo"
                    onPress={() => setItems((all) => all.filter((i) => i.id !== item.id))}
                    style={styles.remove}>
                    <Icon name="close" size={14} color={Colors.white} weight={2.6} />
                  </PressableScale>
                </View>
              );
            })}
            {items.length < MAX_PHOTOS && (
              <PressableScale accessibilityRole="button" accessibilityLabel="Add photos" onPress={addPhotos} style={[styles.thumb, styles.add]}>
                <Icon name="plus" size={22} />
                <Text style={Type.small}>Add</Text>
              </PressableScale>
            )}
          </View>
        </Rise>
      )}

      <Rise index={2} style={styles.who}>
        <Text accessibilityRole="header" style={[Type.small, styles.heading]}>Who can see this?</Text>
        <Option
          title="Keep private"
          detail={data.coachCanReadJournal ? 'Only you and Coach Cher. You can change this on your profile.' : 'Only you. You can let Coach Cher read it from your profile.'}
          selected={!shared}
          onPress={() => setShared(false)}
        />
        <Option
          title="Share with the community"
          detail="Members can see it with your name. You can make it private again any time."
          selected={shared}
          onPress={() => setShared(true)}
        />
      </Rise>

      {problem ? <Text accessibilityLiveRegion="polite" style={styles.problem}>{problem}</Text> : null}

      <Footer>
        <Button label="Save and mark done" onPress={save} loading={saving} disabled={empty && !existing} />
        {existing ? (
          <Button label="Delete this reflection" variant="text" danger onPress={remove} disabled={saving} />
        ) : (
          <Button label="Skip writing, just mark done" variant="text" onPress={justMark} disabled={saving} />
        )}
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  optional: { ...Type.small, backgroundColor: Colors.pill, paddingVertical: 7, paddingHorizontal: 14, borderRadius: 17, overflow: 'hidden' },
  block: { marginTop: 18, paddingHorizontal: 8 },
  heading: { color: Colors.muted, marginBottom: 8 },
  helper: { marginTop: 4, marginBottom: 12 },
  input: {
    minHeight: 150,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.field,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontFamily: Fonts.body,
    fontSize: 16,
    lineHeight: 24,
    color: Colors.ink,
    textAlignVertical: 'top',
  },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumb: { width: 84, height: 84, borderRadius: 18, backgroundColor: Colors.mist },
  image: { width: '100%', height: '100%', borderRadius: 18 },
  remove: { position: 'absolute', top: -8, right: -8, width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  add: { borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.field, alignItems: 'center', justifyContent: 'center', gap: 2 },
  who: { marginTop: 22, gap: 8 },
  problem: { ...Type.small, color: Colors.error, marginTop: 12, marginHorizontal: 8 },
});
