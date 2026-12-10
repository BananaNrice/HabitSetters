import { router, useLocalSearchParams } from 'expo-router';

import { Body, Heading, Screen, TopBar } from '@/components/ui';

// Placeholder until the real policy and terms are ready. The sign-up screen already asks members to agree to them.
export default function Legal() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const title = doc === 'terms' ? 'terms.' : 'privacy policy.';
  return (
    <Screen>
      <TopBar onBack={() => router.back()} />
      <Heading style={{ marginTop: 18, marginHorizontal: 8 }}>{title}</Heading>
      <Body style={{ marginTop: 12, marginHorizontal: 8 }}>This page is coming soon.</Body>
    </Screen>
  );
}
