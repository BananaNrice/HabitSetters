// Opened by the link in a reset-password email (habitsetters://reset-password). The link signs
// the person in (see auth.tsx), and they choose a new password before going on. The root layout
// keeps them on this screen until it is saved.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/field';
import { Button, Detail, Footer, Screen, Title } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { checkPassword, passwordStrength, strengthName } from '@/lib/validation';

export default function ResetPassword() {
  const { changePassword, finishRecovery, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const problem = checkPassword(password);
  const mismatch = again && again !== password ? 'These passwords do not match' : '';
  const strength = passwordStrength(password);

  async function save() {
    setBusy(true);
    setMessage('');
    try {
      await changePassword(password);
      finishRecovery();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Your password could not be saved. Please try again.');
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title title="Choose a new password.">Enter a new password for your account. You will stay logged in on this phone.</Title>
      <View style={styles.form}>
        <Field label="New password" value={password} onChangeText={setPassword} error={problem} helper="Use 8 or more characters with a letter and a number" ok={`${strengthName(strength)} password`} strength={strength} secureTextEntry autoComplete="new-password" />
        <Field label="Confirm new password" value={again} onChangeText={setAgain} error={mismatch} secureTextEntry autoComplete="new-password" />
        {!!message && <Detail style={{ color: Colors.error }}>{message}</Detail>}
      </View>
      <Footer>
        <Button label="Save new password" onPress={save} loading={busy} disabled={!!problem || !password || again !== password} />
        <Button label="Cancel and log out" variant="text" disabled={busy} onPress={() => void signOut().catch(() => undefined)} />
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { marginTop: 20, marginHorizontal: 8, gap: 20 },
});
