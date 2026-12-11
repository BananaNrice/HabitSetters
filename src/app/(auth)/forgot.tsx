import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/field';
import { Button, Detail, Footer, Screen, Title, TopBar } from '@/components/ui';
import { Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { checkEmail } from '@/lib/validation';

export default function Forgot() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await resetPassword(email);
      setSent(true);
    } catch {
      setError('We could not send that. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <TopBar onBack={() => router.back()} />
      <Title title={sent ? 'check your email.' : 'forgot your password?'}>
        {sent ? 'If that email has an account, a link to choose a new password is on its way.' : 'Enter the email you signed up with and we’ll send you a link.'}
      </Title>
      {sent ? (
        <View style={styles.form} accessibilityLiveRegion="polite">
          <Detail>It can take a minute. Check your spam folder if you don’t see it.</Detail>
        </View>
      ) : (
        <View style={styles.form}>
          <Field label="Email" value={email} onChangeText={setEmail} error={checkEmail(email)} problem={error} helper="The email you signed up with" ok="Looks good" autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" />
        </View>
      )}
      <Footer>
        {sent ? (
          <Button label="Back to log in" onPress={() => router.back()} />
        ) : (
          <>
            <Button label="Send reset link" onPress={submit} loading={busy} disabled={!!checkEmail(email)} />
            <Text style={styles.hint}>{checkEmail(email) ? '1 field left to complete' : 'All set. Tap to send.'}</Text>
          </>
        )}
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { marginTop: 24, paddingHorizontal: 8, gap: 16 },
  hint: { ...Type.detail, textAlign: 'center', lineHeight: 44 },
});
