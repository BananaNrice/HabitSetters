import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { ReminderList } from '@/components/reminder-list';
import { Button, Detail, Footer, Screen, Title, TopBar } from '@/components/ui';
import { reminderTimes } from '@/lib/reminders';
import { useMemberData } from '@/lib/store';

export default function Reminders() {
  const { data, update } = useMemberData();
  const [times, setTimes] = useState(() => reminderTimes(data.reminders));

  function save(reminders: Record<string, string>) {
    update((d) => ({ ...d, reminders }));
    router.back();
  }

  return (
    <Screen>
      <TopBar onBack={() => router.back()} />
      <Title title="when should we remind you?">Pick times that fit your day. Tap a time to change it.</Title>
      <ReminderList times={times} onChange={setTimes} />
      <Detail style={styles.note}>Your times are saved, but reminders aren’t being sent yet. When they are, we’ll skip a reminder once that part of your stack is done, and never send more than 3 a day.</Detail>
      <Footer>
        <Button label="Save my times" onPress={() => save(times)} />
        {Object.keys(data.reminders).length > 0 && <Button label="Turn my reminders off" variant="text" onPress={() => save({})} />}
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: 18, marginHorizontal: 8 },
});
