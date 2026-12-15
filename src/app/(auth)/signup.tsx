import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/field';
import { Button, Checkbox, Detail, Footer, Label, Screen, Title, TopBar } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { checkDob, checkEmail, checkName, checkPassword, dobToIso, formatDob, passwordStrength, strengthName } from '@/lib/validation';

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
  const left = [...Object.values(errors).map((e) => !e), terms].filter((ok) => !ok).length;
  const strength = passwordStrength(password);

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
      <TopBar onBack={() => router.back()} />
      <Title title="start your stack.">Create your account to join as a founding member.</Title>
      <View style={styles.form}>
        <Field label="Your name" value={name} onChangeText={setName} error={errors.name} helper="How Coach Cher will greet you" ok="Nice to meet you" autoComplete="name" placeholder="Jamie Santos" />
        <Field label="Email" value={email} onChangeText={setEmail} error={errors.email} helper="Your receipt and login go here" ok="Looks good" autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" />
        <Field label="Date of birth" value={dob} onChangeText={(v) => setDob(formatDob(v))} error={errors.dob} helper="HABITSETTERS is for adults. We use this to confirm you’re 18 or older" ok="Thanks" keyboardType="number-pad" placeholder="MM / DD / YYYY" />
        <Field label="Password" value={password} onChangeText={setPassword} error={errors.password} helper="Use 8 or more characters with a letter and a number" ok={`${strengthName(strength)} password`} strength={strength} secureTextEntry autoComplete="new-password" placeholder="At least 8 characters" />
        <View>
          <Label>Your choices</Label>
          <Checkbox checked={terms} onToggle={() => setTerms(!terms)} label="I agree to the Terms and Privacy Policy, and I confirm I’m 18 or older. (required)" />
          <Text style={styles.docs}>
            Read the <Text accessibilityRole="link" style={Type.small} onPress={() => router.push({ pathname: '/legal', params: { doc: 'terms' } })}>Terms</Text>, <Text accessibilityRole="link" style={Type.small} onPress={() => router.push({ pathname: '/legal', params: { doc: 'privacy' } })}>Privacy Policy</Text> and <Text accessibilityRole="link" style={Type.small} onPress={() => router.push({ pathname: '/legal', params: { doc: 'guidelines' } })}>Community guidelines</Text>.
          </Text>
          <Detail style={styles.notice}>We collect your name, email and date of birth to run your membership. Only you and Coach Cher see your answers. We never sell your information.</Detail>
          <Checkbox checked={marketing} onToggle={() => setMarketing(!marketing)} label="Email me tips and HABITSETTERS news. (optional, unsubscribe anytime)" />
        </View>
        {!!message && <Detail style={{ color: Colors.ink }}>{message}</Detail>}
      </View>
      <Footer>
        <Button label="Create account" onPress={submit} loading={busy} disabled={left > 0} />
        <Text style={styles.hint}>{left ? `${left} ${left === 1 ? 'step' : 'steps'} left to complete` : 'All set. Tap to create your account.'}</Text>
        <Text style={styles.switch}>
          Already a member? <Text accessibilityRole="link" style={Type.small} onPress={() => router.replace('/login')}>Log in</Text>
        </Text>
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { marginTop: 24, paddingHorizontal: 8, gap: 16 },
  docs: { ...Type.detail, paddingLeft: 36, marginTop: 2, marginBottom: 6 },
  notice: { paddingLeft: 36, marginBottom: 6 },
  hint: { ...Type.detail, textAlign: 'center', lineHeight: 44 },
  switch: { ...Type.detail, textAlign: 'center' },
});
