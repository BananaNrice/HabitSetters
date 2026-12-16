import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/field';
import { Button, Detail, Footer, Screen, Title, TopBar } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { checkEmail } from '@/lib/validation';

export default function Login() {
  const { signIn, demo } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const left = [!checkEmail(email), !!password].filter((ok) => !ok).length;

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await signIn(email, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not log in');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <TopBar onBack={() => router.back()} />
      <Title title="Welcome back.">Log in to pick up your sets where you left them.</Title>
      <View style={styles.form}>
        {demo && <Detail>Demo mode: any valid email and password will work.</Detail>}
        <Field label="Email" value={email} onChangeText={setEmail} error={checkEmail(email)} helper="The email you signed up with" ok="Looks good" autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" />
        <Field label="Password" value={password} onChangeText={setPassword} problem={error} helper="Your password" secureTextEntry autoComplete="current-password" placeholder="Your password" />
      </View>
      <Footer>
        <Button label="Log in" onPress={submit} loading={busy} disabled={left > 0} />
        <Text style={styles.hint}>{left ? `${left} ${left === 1 ? 'field' : 'fields'} left to complete` : 'All set. Tap to log in.'}</Text>
        <Text accessibilityRole="link" style={[Type.small, styles.forgot]} onPress={() => router.push('/forgot')}>
          Forgot your password?
        </Text>
        <Text style={styles.switch}>
          New here? <Text accessibilityRole="link" style={Type.small} onPress={() => router.replace('/signup')}>Sign up</Text>
        </Text>
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { marginTop: 24, paddingHorizontal: 8, gap: 16 },
  hint: { ...Type.detail, textAlign: 'center', lineHeight: 44 },
  forgot: { textAlign: 'center', minHeight: 44, textAlignVertical: 'center' },
  switch: { ...Type.detail, textAlign: 'center', color: Colors.muted },
});
