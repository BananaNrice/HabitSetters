import { useState } from 'react';
import { Alert } from 'react-native';

import { Body, Button, Heading, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';

export default function Me() {
  const { user, signOut, deleteAccount } = useAuth();
  const [error, setError] = useState('');

  const run = (action: () => Promise<void>) => () => {
    setError('');
    action().catch((e) => setError(e instanceof Error ? e.message : 'Something went wrong'));
  };

  function confirmDelete() {
    Alert.alert('Delete your account?', 'This removes your profile, check-ins, journal and messages. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: run(deleteAccount) },
    ]);
  }

  return (
    <Screen>
      <Heading>{user?.name}</Heading>
      {!!error && <Body>{error}</Body>}
      <Button label="Log out" onPress={run(signOut)} />
      <Button label="Delete my account" outline onPress={confirmDelete} />
    </Screen>
  );
}
