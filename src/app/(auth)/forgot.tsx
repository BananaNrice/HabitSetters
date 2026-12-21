import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/field';
import { Button, Detail, Footer, Screen, Title, TopBar } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { resetRequestProblem } from '@/lib/auth-errors';
import { useAuth } from '@/lib/auth';
import { checkEmail } from '@/lib/validation';

// Supabase lets each account ask for one reset email a minute.
const RESEND_AFTER = 60;

export default function Forgot() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // When the member may ask for another link, and how many seconds are left until then.
  const [waitUntil, setWaitUntil] = useState(0);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (!waitUntil) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((waitUntil - Date.now()) / 1000));
      setLeft(seconds);
      if (!seconds) setWaitUntil(0);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [waitUntil]);

  function startWait(seconds: number) {
    setWaitUntil(Date.now() + seconds * 1000);
    setLeft(seconds);
  }

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await resetPassword(email);
      setSent(true);
      startWait(RESEND_AFTER);
    } catch (e) {
      const problem = resetRequestProblem(e);
      // A wait is shown as a countdown under the button, so it never shows an old number.
      setError(problem.wait ? '' : problem.message);
      if (problem.wait) startWait(problem.wait);
    } finally {
      setBusy(false);
    }
  }

  const waiting = left > 0;
  const waitText = `For your security, you can ask for another link in ${left} ${left === 1 ? 'second' : 'seconds'}.`;

  return (
    <Screen>
      <TopBar onBack={() => router.back()} />
      <Title title={sent ? 'Check your email.' : 'Forgot your password?'}>
        {sent ? 'If that email has an account, a link to choose a new password is on its way.' : 'Enter the email you signed up with and we’ll send you a link.'}
      </Title>
      {sent ? (
        <View style={styles.form} accessibilityLiveRegion="polite">
          <Detail>It can take a minute. Check your spam folder if you don’t see it. Open the newest email on this phone and tap its link once.</Detail>
          {!!error && <Detail style={{ color: Colors.error }}>{error}</Detail>}
        </View>
      ) : (
        <View style={styles.form}>
          <Field label="Email" value={email} onChangeText={setEmail} error={checkEmail(email)} problem={error} helper="The email you signed up with" ok="Looks good" autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" />
        </View>
      )}
      <Footer>
        {sent ? (
          <>
            <Button label="Back to log in" onPress={() => router.back()} />
            <Button label={waiting ? `Send again in ${left}s` : 'Send the link again'} variant="text" loading={busy} disabled={waiting} onPress={submit} />
          </>
        ) : (
          <>
            <Button label="Send reset link" onPress={submit} loading={busy} disabled={!!checkEmail(email) || waiting} />
            <Text style={[styles.hint, waiting && styles.wait]} accessibilityLiveRegion="polite">
              {checkEmail(email) ? '1 field left to complete' : waiting ? waitText : 'All set. Tap to send.'}
            </Text>
          </>
        )}
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { marginTop: 24, paddingHorizontal: 8, gap: 16 },
  hint: { ...Type.detail, textAlign: 'center', lineHeight: 44 },
  wait: { lineHeight: 20, paddingVertical: 12, paddingHorizontal: 8 },
});
