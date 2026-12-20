import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnnouncementBell } from '@/components/announcement-bell';
import { Icon } from '@/components/icons';
import { PressableScale } from '@/components/pressable-scale';
import { Rise } from '@/components/rise';
import { Body, Button, Heading, IconButton, Logo, Screen, Section, Tick } from '@/components/ui';
import { Ease, sheetIn } from '@/constants/motion';
import { Colors, Fonts, Type } from '@/constants/theme';
import { dayKey, dayState, findEntry, isDone, setDone } from '@/lib/member-data';
import { ReflectDays } from '@/components/reflect';
import { isReflectDay, lastPracticeDay, type Side, type Task } from '@/lib/stack';
import { useStacks } from '@/lib/stack-data';
import { useMemberData } from '@/lib/store';
import { useToday } from '@/lib/use-today';
import { useDisplayName } from '@/lib/use-display-name';

const greeting = (hour: number) => (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');

export default function Today() {
  const name = useDisplayName();
  const { data, update } = useMemberData();
  const { current: stack } = useStacks();
  const tasks = stack?.tasks ?? [];
  const insets = useSafeAreaInsets();
  const [reward, setReward] = useState(false);
  const today = useToday();
  const day = dayKey(today);
  const date = today.getDate();
  const reflecting = isReflectDay(today);
  const allDone = dayState(data, tasks, day) === 'stacked';
  const thanked = data.checkIns.filter((c) => tasks.some((t) => t.id === c.taskId && t.side === 'outer')).length;

  function toggle(task: Task) {
    const turningOn = !isDone(data, task.id, day);
    update((d) => setDone(d, task.id, day, turningOn));
    if (turningOn && task.side === 'outer') setReward(true);
  }

  const side = (name: Side, theme: string, first: number) => (
    <>
      <View style={styles.sideHead}>
        <Section>{name === 'inner' ? 'Inner Set' : 'Outer Set'}</Section>
        {theme ? <Text style={Type.detail}>{theme}</Text> : null}
      </View>
      {tasks
        .filter((t) => t.side === name)
        .map((task, i) => (
          <TaskCard
            key={task.id}
            index={first + i}
            task={task}
            done={isDone(data, task.id, day)}
            written={!!findEntry(data, task.id, day)}
            onToggle={() => toggle(task)}
            onJournal={() => router.push({ pathname: '/journal', params: { taskId: task.id, day } })}
          />
        ))}
    </>
  );

  if (reflecting) return <ReflectDays />;

  return (
    <Screen>
      <View style={styles.top}>
        <View style={styles.brand}>
          <Logo size={36} />
          <Text numberOfLines={1} style={styles.hello}>{greeting(today.getHours())}, {name.split(' ')[0]}</Text>
        </View>
        <View style={styles.actions}>
          <AnnouncementBell />
          <IconButton icon="calendar" label="View this month" onPress={() => router.push('/calendar')} />
        </View>
      </View>
      <View style={styles.head}>
        <Heading>{`Day ${date} of ${lastPracticeDay(today)}.`}</Heading>
      </View>

      {!stack || tasks.length === 0 ? (
        <View style={styles.reflect}>
          <Text style={Type.title}>This month’s sets aren’t ready yet.</Text>
          <Text style={[Type.detail, { color: Colors.ink }]}>Once it’s set up, your tasks will show here.</Text>
        </View>
      ) : (
        <View style={styles.tasks}>
          {side('inner', stack.innerHeading, 0)}
          {side('outer', stack.outerHeading, tasks.filter((t) => t.side === 'inner').length)}
        </View>
      )}

      {allDone && (
        <Animated.View entering={FadeInDown.duration(320)} style={styles.allDone}>
          <Text style={[Type.section, { color: Colors.white }]}>Day {date} complete.</Text>
          <Tick size={24} color={Colors.gold} />
        </Animated.View>
      )}

      <Modal visible={reward} transparent animationType="none" onRequestClose={() => setReward(false)}>
        <Animated.View entering={FadeIn.duration(200)} style={[styles.scrim, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          <Animated.View accessibilityViewIsModal entering={sheetIn()} style={styles.sheet}>
            <Heading style={{ maxWidth: 250 }}>You made someone’s day.</Heading>
            <Body style={{ color: Colors.ink }}>
              That’s {thanked} {thanked === 1 ? 'day' : 'days'} of {stack?.outerHeading || 'your Outer Set'}. Showing up is what counts, so keep going.
            </Body>
            <Button label="Keep going" onPress={() => setReward(false)} style={{ marginTop: 6 }} />
          </Animated.View>
        </Animated.View>
      </Modal>
    </Screen>
  );
}

type CardProps = { task: Task; index: number; done: boolean; written: boolean; onToggle: () => void; onJournal: () => void };

function TaskCard({ task, index, done, written, onToggle, onJournal }: CardProps) {
  const outer = task.side === 'outer';
  const scale = useSharedValue(1);
  const bounce = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const words = (
    <View style={styles.flex}>
      <Text style={[Type.label, outer && { color: Colors.ink }]}>{task.when}</Text>
      <Text style={Type.title}>{task.title}</Text>
      <Text style={[Type.detail, outer && { color: Colors.ink }]}>{task.detail}</Text>
    </View>
  );
  return (
    <Rise index={index}>
      <Animated.View style={[styles.task, outer && { backgroundColor: Colors.gold }, bounce]}>
        <PressableScale
          accessibilityRole="checkbox"
          accessibilityLabel={task.title}
          accessibilityState={{ checked: done }}
          onPress={() => {
            if (!done) scale.set(withSequence(withTiming(1.03, { duration: 145 }), withTiming(1, { duration: 215, easing: Ease.pop })));
            onToggle();
          }}
          style={[styles.circle, done && { backgroundColor: Colors.ink }]}>
          {done && <Tick />}
        </PressableScale>
        {outer ? (
          words
        ) : (
          <PressableScale accessibilityRole="button" accessibilityLabel={`${written ? 'Edit' : 'Add'} your reflection on ${task.title}`} onPress={onJournal} style={styles.open}>
            {words}
            <View style={styles.journal}>
              <Text style={Type.small}>Journal</Text>
              <Icon name="forward" size={16} weight={2.2} />
            </View>
          </PressableScale>
        )}
      </Animated.View>
    </Rise>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { flexShrink: 1, fontFamily: Fonts.medium, fontSize: 16, color: Colors.ink },
  head: { marginTop: 18, marginHorizontal: 8, gap: 10 },
  tasks: { marginTop: 16, gap: 10 },
  sideHead: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 8, paddingTop: 4 },
  task: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 22, backgroundColor: Colors.mist },
  circle: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  journal: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reflect: { marginTop: 18, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.butter, gap: 2 },
  allDone: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 18, paddingHorizontal: 20, borderRadius: 22, backgroundColor: Colors.ink },
  scrim: { flex: 1, justifyContent: 'flex-end', padding: 20, backgroundColor: Colors.scrim },
  sheet: { backgroundColor: Colors.gold, borderRadius: 32, paddingTop: 28, paddingHorizontal: 24, paddingBottom: 22, gap: 12 },
});
