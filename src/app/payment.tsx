import { router } from 'expo-router';

import { JoinScreen } from '@/components/payment';

export default function Payment() {
  return <JoinScreen onBack={() => router.back()} />;
}
