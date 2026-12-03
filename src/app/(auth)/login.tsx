import { router } from 'expo-router';
import { useState } from 'react';

import { Body, Button, Field, Heading, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { checkEmail } from '@/lib/validation';

export default function Login() {
  const { signIn, demo } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
      <Button label="Back" outline onPress={() => router.back()} />
      <Heading>welcome back.</Heading>
      {demo && <Body>Demo mode: any valid email and password will work.</Body>}
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" error={error} />
      <Button label={busy ? 'Logging in…' : 'Log in'} onPress={submit} disabled={busy || !!checkEmail(email) || !password} />
    </Screen>
  );
}
