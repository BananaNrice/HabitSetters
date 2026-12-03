import { router } from 'expo-router';
import { useState } from 'react';

import { Body, Button, Checkbox, Field, Heading, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { checkDob, checkEmail, checkName, checkPassword, dobToIso, formatDob } from '@/lib/validation';

export default function SignUp() {
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [password, setPassword] = useState('');
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const errors = { name: checkName(name), email: checkEmail(email), dob: checkDob(dob), password: checkPassword(password) };
  const ready = terms && Object.values(errors).every((e) => !e);
  // Only show an error once something has been typed.
  const shown = (value: string, error: string) => (value ? error : '');

  async function submit() {
    setBusy(true);
    setMessage('');
    try {
      const needsConfirmation = await signUp({ name, email, password, dateOfBirth: dobToIso(dob), marketing });
      if (needsConfirmation) setMessage('Check your email to confirm your account, then log in.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not create your account');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Button label="Back" outline onPress={() => router.back()} />
      <Heading>start your stack.</Heading>
      <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" placeholder="Jamie Santos" error={shown(name, errors.name)} />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" error={shown(email, errors.email)} />
      <Field label="Date of birth" value={dob} onChangeText={(v) => setDob(formatDob(v))} keyboardType="number-pad" placeholder="MM / DD / YYYY" error={dob.length === 14 ? errors.dob : ''} />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder="At least 8 characters" error={shown(password, errors.password)} />
      <Checkbox checked={terms} onToggle={() => setTerms(!terms)} label="I agree to the Terms and Privacy Policy, and I confirm I’m 18 or older. (required)" />
      <Checkbox checked={marketing} onToggle={() => setMarketing(!marketing)} label="Email me tips and HABITSTACKERS news. (optional, unsubscribe anytime)" />
      {!!message && <Body>{message}</Body>}
      <Button label={busy ? 'Creating your account…' : 'Create account'} onPress={submit} disabled={busy || !ready} />
    </Screen>
  );
}
