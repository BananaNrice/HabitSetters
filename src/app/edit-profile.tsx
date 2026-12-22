import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/field';
import { PersonAvatar } from '@/components/person-avatar';
import { PressableScale } from '@/components/pressable-scale';
import { Rise } from '@/components/rise';
import { Button, Detail, Footer, Label, Option, Screen, TopBar } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { forgetAvatar, linkForAvatar, setAvatar, useAvatar } from '@/lib/avatars';
import { SUPPORT_STYLES } from '@/lib/member-data';
import { pickProfilePhoto, removeProfilePhoto, saveProfilePhoto, shrinkProfilePhoto } from '@/lib/photos';
import { useMemberData } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { useDisplayName } from '@/lib/use-display-name';
import { checkName } from '@/lib/validation';

export default function EditProfile() {
  const { data, update } = useMemberData();
  const current = useDisplayName();
  const [name, setName] = useState(current);
  const [why, setWhy] = useState(data.why);
  const [style, setStyle] = useState(data.supportStyle);
  const { user } = useAuth();
  const me = user?.id ?? '';
  const photo = useAvatar(me);
  const [busy, setBusy] = useState<'saving' | 'removing' | null>(null);
  // The new photo, shown from this phone while it uploads, so the change shows at once.
  const [preview, setPreview] = useState<string | null>(null);
  const [photoNote, setPhotoNote] = useState('');
  const [photoProblem, setPhotoProblem] = useState('');

  async function choosePhoto(source: 'library' | 'camera') {
    if (!supabase || !me) return;
    setPhotoProblem('');
    setPhotoNote('');
    try {
      const picked = await pickProfilePhoto(source);
      if (!picked) return;
      setBusy('saving');
      const small = await shrinkProfilePhoto(picked);
      setPreview(small.uri);
      const path = await saveProfilePhoto(supabase, me, small, photo?.path ?? null);
      // Every avatar in the app switches to the new photo now, not at the next check.
      const url = await linkForAvatar(path).catch(() => null);
      if (url) setAvatar(me, { path, url });
      else forgetAvatar(me);
      setPhotoNote('Photo saved. It now shows on your profile, in chats and in the feed.');
    } catch (error) {
      setPhotoProblem(error instanceof Error && error.message === 'camera-denied'
        ? 'Allow camera access in Settings to take a photo.'
        : 'Could not save your photo. Check your connection and try again.');
    } finally {
      setPreview(null);
      setBusy(null);
    }
  }

  async function dropPhoto() {
    if (!supabase || !me) return;
    setBusy('removing');
    setPhotoProblem('');
    setPhotoNote('');
    try {
      await removeProfilePhoto(supabase, me, photo?.path ?? null);
      setAvatar(me, null);
      setPhotoNote('Photo removed.');
    } catch {
      setPhotoProblem('Could not remove your photo. Try again.');
    } finally {
      setBusy(null);
    }
  }

  const photoButton = busy === 'saving' ? 'Saving photo…' : busy === 'removing' ? 'Removing photo…' : photo ? 'Change photo' : 'Add photo';

  function photoOptions() {
    Alert.alert('Profile photo', 'Everyone in the HabitSetters community can see it.', [
      { text: 'Choose from library', onPress: () => choosePhoto('library') },
      { text: 'Take a photo', onPress: () => choosePhoto('camera') },
      ...(photo ? [{ text: 'Remove photo', style: 'destructive' as const, onPress: dropPhoto }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  function save() {
    update((d) => ({ ...d, displayName: name.trim(), why: why.trim(), supportStyle: style }));
    router.back();
  }

  return (
    <Screen>
      <TopBar onBack={() => router.back()} right={<Label>Edit profile</Label>} />
      <View style={styles.person}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={photo ? 'Change profile photo' : 'Add profile photo'}
          accessibilityState={{ busy: !!busy, disabled: !!busy }}
          disabled={!!busy}
          onPress={photoOptions}
          style={styles.photo}>
          <PersonAvatar peer={me} name={name} size={84} color={Colors.butter} />
          {preview ? <Image source={{ uri: preview }} style={styles.preview} contentFit="cover" /> : null}
          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color={Colors.white} />
            </View>
          ) : null}
        </PressableScale>
        <View style={styles.flex}>
          <PressableScale accessibilityRole="button" disabled={!!busy} onPress={photoOptions} style={styles.photoButton}>
            <Text style={[styles.photoButtonText, busy && styles.photoButtonBusy]}>{photoButton}</Text>
          </PressableScale>
          <Detail>{photoProblem || photoNote || 'Shows in chats, the feed and your profile.'}</Detail>
        </View>
      </View>
      <View style={styles.fields}>
        <Field label="Display name" value={name} onChangeText={setName} error={checkName(name)} helper="This is what we call you in the app." maxLength={40} autoComplete="nickname" />
        <Field label="My why" value={why} onChangeText={setWhy} maxLength={200} multiline placeholder="I want to…" helper="Only you and Coach Cher can see this." />
      </View>
      <View style={styles.support}>
        <Label style={styles.inset}>Support style</Label>
        {SUPPORT_STYLES.map((s, i) => (
          <Rise index={i} key={s.id}>
            <Option title={s.title} detail={s.detail} selected={style === s.id} onPress={() => setStyle(s.id)} />
          </Rise>
        ))}
      </View>
      <Footer>
        <Button label="Save changes" onPress={save} disabled={!!checkName(name)} />
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inset: { marginHorizontal: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 8, marginTop: 20 },
  photo: { width: 84, height: 84, borderRadius: 42 },
  preview: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 42 },
  busy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 42, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  photoButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  photoButtonText: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.ink, textDecorationLine: 'underline' },
  photoButtonBusy: { textDecorationLine: 'none', color: Colors.muted },
  fields: { marginTop: 20, marginHorizontal: 8, gap: 20 },
  support: { marginTop: 20, gap: 8 },
});
