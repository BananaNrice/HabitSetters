import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { AddTask, AdminHeader, IconChip, SchedulePill, SelectField, TaskLine } from '@/components/admin-ui';
import { Field } from '@/components/field';
import { Rise } from '@/components/rise';
import { Body, Button, Card, Detail, Footer, Screen, Section, Title } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { saveStack } from '@/lib/remote';
import { REFLECT_DAYS, type Side } from '@/lib/stack';
import { useStacks } from '@/lib/stack-data';
import {
  checkDraft,
  cleanDraft,
  draftFromStack,
  emptyDraft,
  emptyTask,
  MAX_TASKS_PER_SIDE,
  monthLabel,
  shiftMonth,
  type DraftTask,
  type StackDraft,
} from '@/lib/stack-builder';
import { supabase } from '@/lib/supabase';
import { useDisplayName } from '@/lib/use-display-name';
import { useToday } from '@/lib/use-today';

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function AdminBuild() {
  const name = useDisplayName();
  const { all, isCoach, reload } = useStacks();
  const today = useToday();
  const thisMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  // Cher builds ahead, so this opens on next month.
  const [month, setMonth] = useState(shiftMonth(thisMonth, 1));
  const open = (m: string) => {
    const found = all.find((s) => s.month === m);
    return found ? draftFromStack(found) : emptyDraft(m);
  };
  const [draft, setDraft] = useState<StackDraft>(() => open(month));
  const [editing, setEditing] = useState<{ side: Side; index: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const exists = all.some((s) => s.month === month);
  const missing = checkDraft(draft);

  if (!isCoach) {
    return (
      <Screen>
        <AdminHeader name={name} />
        <Title title="Build the sets." />
        <Body>This page is for admins only.</Body>
      </Screen>
    );
  }

  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const lastPractice = lastDay - REFLECT_DAYS;
  const shortName = SHORT[monthIndex];
  const monthName = monthLabel(month).replace(` ${month.slice(0, 4)}`, month.slice(0, 4) === thisMonth.slice(0, 4) ? '' : ` ${month.slice(0, 4)}`);

  function chooseMonth() {
    const options = [0, 1, 2, 3].map((n) => shiftMonth(thisMonth, n));
    Alert.alert('Month', undefined, [
      ...options.map((m) => ({
        text: monthLabel(m),
        onPress: () => {
          setMonth(m);
          setDraft(open(m));
          setEditing(null);
          setProblem('');
        },
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  const set = (patch: Partial<StackDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const setTask = (side: Side, index: number, patch: Partial<DraftTask>) =>
    setDraft((d) => ({ ...d, [side]: d[side].map((t, i) => (i === index ? { ...t, ...patch } : t)) }));
  const addTask = (side: Side) => {
    setDraft((d) => ({ ...d, [side]: [...d[side], emptyTask()] }));
    setEditing({ side, index: draft[side].length });
  };
  const removeTask = (side: Side, index: number) => {
    setDraft((d) => ({ ...d, [side]: d[side].filter((_, i) => i !== index) }));
    setEditing(null);
  };

  async function publish() {
    if (!supabase) return setProblem('Connect Supabase to save sets.');
    setProblem('');
    setSaving(true);
    try {
      await saveStack(supabase, draft);
      await reload();
      Alert.alert('Published', `${monthLabel(month)} is ready. Members with an active membership can see it now.`);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  function preview() {
    const d = cleanDraft(draft);
    const lines = (heading: string, rows: DraftTask[]) => `${heading || 'Not named yet'}\n${rows.map((t) => `${t.when ? `${t.when}: ` : ''}${t.title}`).join('\n') || 'No tasks yet'}`;
    Alert.alert(d.topic || 'Preview', `${lines(d.innerHeading, d.inner)}\n\n${lines(d.outerHeading, d.outer)}`);
  }

  const side = (which: Side) => {
    const rows = draft[which];
    const heading = which === 'inner' ? draft.innerHeading : draft.outerHeading;
    return (
      <Card style={which === 'outer' && styles.outer}>
        <View style={styles.sideHead}>
          <Section>{which === 'inner' ? 'Inner Set' : 'Outer Set'}</Section>
          <Detail style={which === 'outer' && { color: Colors.ink }}>{rows.length} of {MAX_TASKS_PER_SIDE} tasks</Detail>
        </View>
        <Field
          hideLabel
          label={`${which === 'inner' ? 'Inner' : 'Outer'} Set name`}
          value={heading}
          onChangeText={(v) => set(which === 'inner' ? { innerHeading: v } : { outerHeading: v })}
          placeholder={which === 'inner' ? 'Name, e.g. Gratitude Within' : 'Name, e.g. Gratitude in Action'}
          maxLength={40}
        />
        {rows.map((task, i) =>
          editing?.side === which && editing.index === i ? (
            <View key={i} style={styles.edit}>
              <Field label="Time of day" value={task.when} onChangeText={(v) => setTask(which, i, { when: v })} placeholder="Morning" maxLength={20} />
              <Field label="Task" value={task.title} onChangeText={(v) => setTask(which, i, { title: v })} placeholder={which === 'inner' ? 'For example: Walk 1 km' : 'One kind act'} maxLength={80} />
              <Field
                label={which === 'inner' ? 'Prompt for the reflection' : 'Note (optional)'}
                value={task.detail}
                onChangeText={(v) => setTask(which, i, { detail: v })}
                multiline
                maxLength={200}
              />
              <Button label="Done" variant="text" onPress={() => setEditing(null)} />
            </View>
          ) : (
            <TaskLine
              key={i}
              when={task.when || 'Time'}
              title={task.title || 'New task'}
              onPress={() => setEditing({ side: which, index: i })}
              onRemove={() => removeTask(which, i)}
            />
          ),
        )}
        {rows.length < MAX_TASKS_PER_SIDE ? <AddTask onPress={() => addTask(which)} /> : null}
      </Card>
    );
  };

  return (
    <Screen>
      <AdminHeader name={name} />
      <Title title="Build the sets.">Members see 1 to 3 tasks on each side. Their Today screen adapts to what you add.</Title>
      <View style={styles.pair}>
        <SelectField label="Month" value={monthName} onPress={chooseMonth} />
        <View style={styles.half}>
          <Field label="Habit" value={draft.topic} onChangeText={(v) => set({ topic: v })} placeholder="e.g. Movement" maxLength={40} />
        </View>
      </View>
      <View style={styles.cards}>
        <Rise index={0}>{side('inner')}</Rise>
        <Rise index={1}>{side('outer')}</Rise>
      </View>
      <View style={styles.block}>
        <Text style={Type.title}>Schedule</Text>
        <SchedulePill tone="ink" label={`${shortName} 1 to ${lastPractice} · practice`} />
        <SchedulePill tone="butter" label={`${shortName} ${lastPractice + 1} to ${lastDay} · reflect`} />
      </View>
      <View style={styles.block}>
        <Text style={Type.title}>Reflections</Text>
        <Detail>The 5 reflection days use your prompts. Change them for every month, or for {monthName} only.</Detail>
        <View style={styles.chips}>
          <IconChip icon="help" label="Reflection prompts" onPress={() => router.push({ pathname: '/reflection-prompts', params: { month } })} />
        </View>
      </View>
      <Footer>
        {problem || missing ? <Detail style={styles.problem}>{problem || missing}</Detail> : null}
        <View style={styles.buttons}>
          <View style={styles.half}>
            <Button label="Preview" variant="outline" onPress={preview} />
          </View>
          <View style={styles.half}>
            <Button label={exists ? 'Save' : 'Publish'} onPress={publish} loading={saving} disabled={!!missing} />
          </View>
        </View>
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 12, marginTop: 16, marginHorizontal: 8 },
  half: { flex: 1 },
  cards: { gap: 14, marginTop: 16 },
  outer: { backgroundColor: Colors.gold },
  sideHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  edit: { gap: 12, backgroundColor: Colors.white, borderRadius: 18, padding: 12 },
  block: { gap: 10, marginTop: 20, marginHorizontal: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  buttons: { flexDirection: 'row', gap: 12 },
  problem: { color: Colors.error, textAlign: 'center' },
});
