import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icons';
import { PressableScale } from '@/components/pressable-scale';
import { Rise } from '@/components/rise';
import { Button, Footer, Screen, SwitchCard, Title, TopBar } from '@/components/ui';
import { Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { findEntry, saveEntry, setDone } from '@/lib/member-data';
import { shareReflection, unshareReflection } from '@/lib/share-reflection';
import { MAX_PHOTOS, pickPhotos, takePhoto, uploadPhoto, usePhotoUrls, type PickedPhoto } from '@/lib/photos';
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
  // The reminder that no proof is needed fades away once the member has written a few reflections.
  const newHere = data.journal.filter((e) => e.text.trim() || e.photos.length > 0).length < 3;

  const dirty =
    text !== (existing?.text ?? '') ||
    shared !== (existing?.shared ?? false) ||
    items.length !== (existing?.photos.length ?? 0) ||
    items.some((i) => i.picked);

  function leave() {
    if (!dirty) return router.back();
    Alert.alert('Leave without saving?', 'What you wrote or added here will be lost.', [
      { text: 'Keep writing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  }

  function addPicked(picked: PickedPhoto[]) {
    setItems((all) => [...all, ...picked.map((p) => ({ id: `${p.uri}-${all.length}`, picked: p }))].slice(0, MAX_PHOTOS));
  }

  async function fromLibrary() {
    try {
      addPicked(await pickPhotos(MAX_PHOTOS - items.length));
    } catch {
      setProblem('We could not open your photos. Please try again.');
    }
  }

  async function fromCamera() {
    try {
      const photo = await takePhoto();
      if (photo) addPicked([photo]);
    } catch (error) {
      setProblem(error instanceof Error && error.message === 'camera-denied' ? 'Allow the camera for HABITSETTERS in Settings to take a photo.' : 'We could not open the camera. Please try again.');
    }
  }

  function addPhotos() {
    setProblem('');
    Alert.alert('Add a photo', undefined, [
      { text: 'Take a photo', onPress: fromCamera },
      { text: 'Choose from library', onPress: fromLibrary },
      { text: 'Cancel', style: 'cancel' },
    ]);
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
      // Sharing posts it to the feed, so it needs the network. Do it before saving so the two never disagree.
      if (supabase && user && user.id !== 'demo') {
        if (shared && (text.trim() || photos.length > 0)) {
          await shareReflection(supabase, user.id, { taskId, day, title: task?.title ?? 'Reflection', text, photos });
        } else if (existing?.shared || shared) {
          await unshareReflection(supabase, taskId, day);
        }
      }
      update((d) => saveEntry(d, { taskId, day, text: text.trim(), shared, photos }));
      if (shared && !existing?.shared && (text.trim() || photos.length > 0)) {
        Alert.alert('Posted to the feed', 'You can find it in Community, under Feed.', [{ text: 'OK', onPress: () => router.back() }]);
      } else {
        router.back();
      }
    } catch {
      setProblem('That did not save. Check your connection and try again.');
      setSaving(false);
    }
  }

  function justMark() {
    update((d) => setDone(d, taskId, day, true));
    router.back();
  }

  function remove() {
    Alert.alert('Delete this reflection?', 'Its words and photos are removed, including from the feed if you shared it. Your check-in stays.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            if (supabase && user && user.id !== 'demo' && existing?.shared) await unshareReflection(supabase, taskId, day);
          } catch {
            setProblem('That did not delete. Check your connection and try again.');
            return;
          }
          update((d) => saveEntry(d, { taskId, day, text: '', shared: false, photos: [] }));
          router.back();
        },
      },
    ]);
  }

  return (
    <Screen>
      <TopBar onBack={leave} right={<View />} />
      <Title over={`Day ${Number(day.slice(8))} · Inner Stack`} title={`${task?.title.toLowerCase() ?? 'reflect'}.`}>
        {task?.detail}
      </Title>

      <Rise index={0} style={styles.block}>
        <Text style={styles.label}>How did it feel to do this? <Text style={styles.optional}>(optional)</Text></Text>
        <TextInput
          accessibilityLabel="How it felt, optional"
          placeholder="Write as much or as little as you like"
          placeholderTextColor={Colors.muted}
          value={text}
          maxLength={5000}
          multiline
          onChangeText={setText}
          style={styles.input}
        />
        {newHere ? <Text style={[Type.detail, styles.helper]}>You do this task on your own. No proof needed, just share how it felt.</Text> : null}
      </Rise>

      {canAddPhotos && (
        <Rise index={1} style={styles.block}>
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
              <PressableScale accessibilityRole="button" accessibilityLabel="Add a photo" onPress={addPhotos} style={styles.addPill}>
                <Icon name="plus" size={18} />
                <Text style={Type.small}>{items.length === 0 ? 'Add a photo' : 'Add'}</Text>
              </PressableScale>
            )}
          </View>
        </Rise>
      )}

      <Rise index={2} style={styles.who}>
        <SwitchCard
          title="Share on the feed"
          detail={shared ? 'Posts to the feed with your name.' : data.coachCanReadJournal ? 'Private to you and Coach Cher.' : 'Private to you.'}
          value={shared}
          onChange={setShared}
        />
      </Rise>

      {problem ? <Text accessibilityLiveRegion="polite" style={styles.problem}>{problem}</Text> : null}

      <Footer>
        <Button
          label={existing ? 'Save changes' : empty ? 'Mark done' : 'Save and mark done'}
          onPress={!existing && empty ? justMark : save}
          loading={saving}
        />
        {existing ? <Button label="Delete this reflection" variant="text" danger onPress={remove} disabled={saving} /> : null}
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { ...Type.title, marginBottom: 10 },
  optional: { fontFamily: Fonts.body, color: Colors.muted },
  block: { marginTop: 18, paddingHorizontal: 8 },
  heading: { color: Colors.muted, marginBottom: 8 },
  helper: { marginTop: 8, paddingHorizontal: 4 },
  addPill: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 18, borderRadius: 24, backgroundColor: Colors.pill, alignSelf: 'center' },
  input: {
    minHeight: 120,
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
  who: { marginTop: 16 },
  problem: { ...Type.small, color: Colors.error, marginTop: 12, marginHorizontal: 8 },
});
