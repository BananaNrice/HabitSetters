import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/field';
import { Button, Detail, Footer, Screen, Title, TopBar } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { checkPassword, passwordStrength, strengthName } from '@/lib/validation';

export default function ChangePassword() {
  const { changePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(false);

  const problem = checkPassword(password);
  const mismatch = again && again !== password ? 'These passwords don’t match' : '';
  const strength = passwordStrength(password);

  async function save() {
    setBusy(true);
    setMessage('');
    try {
      await changePassword(password);
      setSaved(true);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not change your password');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <TopBar onBack={() => router.back()} />
      <Title title="change password.">Choose a new password for your account.</Title>
      <View style={styles.form}>
        <Field label="New password" value={password} onChangeText={setPassword} error={problem} helper="Use 8 or more characters with a letter and a number" ok={`${strengthName(strength)} password`} strength={strength} secureTextEntry autoComplete="new-password" />
        <Field label="Confirm new password" value={again} onChangeText={setAgain} error={mismatch} secureTextEntry autoComplete="new-password" />
        {!!message && <Detail style={{ color: Colors.error }}>{message}</Detail>}
        {saved && <Detail style={{ color: Colors.ink }}>Your password has been changed.</Detail>}
      </View>
      <Footer>
        <Button label="Save password" onPress={save} loading={busy} disabled={!!problem || !password || again !== password || saved} />
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({ form: { marginTop: 20, marginHorizontal: 8, gap: 20 } });
