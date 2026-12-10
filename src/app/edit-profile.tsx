import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/field';
import { Rise } from '@/components/rise';
import { Avatar, Button, Detail, Footer, Label, Option, Screen, TopBar } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { SUPPORT_STYLES } from '@/lib/member-data';
import { useMemberData } from '@/lib/store';
import { useDisplayName } from '@/lib/use-display-name';
import { checkName } from '@/lib/validation';

export default function EditProfile() {
  const { data, update } = useMemberData();
  const current = useDisplayName();
  const [name, setName] = useState(current);
  const [why, setWhy] = useState(data.why);
  const [style, setStyle] = useState(data.supportStyle);

  function save() {
    update((d) => ({ ...d, displayName: name.trim(), why: why.trim(), supportStyle: style }));
    router.back();
  }

  return (
    <Screen>
      <TopBar onBack={() => router.back()} right={<Label>Edit profile</Label>} />
      <View style={styles.person}>
        <Avatar name={name} color={Colors.butter} />
        <Detail style={styles.flex}>Your initials show here. Photos are coming later.</Detail>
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
  fields: { marginTop: 20, marginHorizontal: 8, gap: 20 },
  support: { marginTop: 20, gap: 8 },
});
