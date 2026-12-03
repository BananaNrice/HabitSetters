import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Button, Heading, Screen, Section } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { sampleStack } from '@/lib/sample-stack';
import { isReflectDay, LAST_PRACTICE_DAY, type Side, type Task } from '@/lib/stack';

export default function Today() {
  const { user } = useAuth();
  // Not saved yet: check-ins reset when the app restarts.
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [reward, setReward] = useState(false);
  const today = new Date();
  const allDone = sampleStack.every((t) => done[t.id]);

  function toggle(task: Task) {
    const turningOn = !done[task.id];
    setDone({ ...done, [task.id]: turningOn });
    if (turningOn && task.side === 'outer') setReward(true);
  }

  const side = (name: Side) =>
    sampleStack
      .filter((t) => t.side === name)
      .map((task) => (
        <Pressable
          key={task.id}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: !!done[task.id] }}
          onPress={() => toggle(task)}
          style={[styles.task, name === 'outer' && { backgroundColor: Colors.gold }]}>
          <View style={[styles.circle, done[task.id] && { backgroundColor: Colors.ink }]}>
            {done[task.id] && <Text style={styles.tick}>✓</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.when}>{task.when}</Text>
            <Text style={styles.title}>{task.title}</Text>
            <Text style={styles.detail}>{task.detail}</Text>
          </View>
        </Pressable>
      ));

  return (
    <Screen>
      <Body>Hello, {user?.name}</Body>
      <Heading>
        {isReflectDay(today) ? 'time to reflect.' : `day ${today.getDate()} of ${LAST_PRACTICE_DAY}.`}
      </Heading>
      <Section>inner stack</Section>
      {side('inner')}
      <Section>outer stack</Section>
      {side('outer')}
      {allDone && <Body>Day {today.getDate()} stacked.</Body>}

      <Modal visible={reward} transparent animationType="slide" onRequestClose={() => setReward(false)}>
        <View style={styles.backdrop}>
          <View style={styles.reward}>
            <Heading>you made someone’s day.</Heading>
            <Body>Showing up is what counts, so keep going.</Body>
            <Button label="Keep stacking" onPress={() => setReward(false)} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  task: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 22, backgroundColor: Colors.mist },
  circle: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  tick: { color: Colors.sunshine, fontSize: 20, fontWeight: '800' },
  when: { fontFamily: Fonts.strong, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.7, color: Colors.ink },
  title: { fontFamily: Fonts.strong, fontSize: 16, lineHeight: 24, color: Colors.ink },
  detail: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 20, color: Colors.ink },
  backdrop: { flex: 1, justifyContent: 'flex-end', padding: 20, backgroundColor: 'rgba(17,17,17,0.55)' },
  reward: { backgroundColor: Colors.gold, borderRadius: 32, padding: 24, gap: 12 },
});
