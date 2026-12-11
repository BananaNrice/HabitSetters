import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/field';
import { Icon } from '@/components/icons';
import { Choice } from '@/components/reflect';
import { Button, Footer, Heading, IconButton, Screen } from '@/components/ui';
import { Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { dayKey } from '@/lib/member-data';
import { loadCheckIn, saveCheckIn, type CheckIn } from '@/lib/reflection';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';
import { useToday } from '@/lib/use-today';

const EFFORT = [{ id: 'easy', label: 'Easy' }, { id: 'ok', label: 'Some days' }, { id: 'hard', label: 'Hard' }] as const;
const REMINDERS = [{ id: 'yes', label: 'Yes' }, { id: 'some', label: 'Somewhat' }, { id: 'no', label: 'Not really' }] as const;

export default function MonthlyCheckIn() {
  const { user } = useAuth();
  const { current } = useStacks();
  const month = dayKey(useToday()).slice(0, 7);
  const topic = current?.topic.trim().toLowerCase() || 'this stack';
  const [overall, setOverall] = useState(0);
  const [effort, setEffort] = useState<CheckIn['effort'] | ''>('');
  const [reminders, setReminders] = useState<CheckIn['reminders'] | ''>('');
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  // A check-in already sent this month can be changed and sent again.
  useEffect(() => {
    if (!supabase) return;
    loadCheckIn(supabase, month)
      .then((c) => {
        if (!c) return;
        setOverall(c.overall);
        setEffort(c.effort);
        setReminders(c.reminders);
        setNote(c.note);
      })
      .catch(() => undefined);
  }, [month]);

  const left = (overall ? 0 : 1) + (effort ? 0 : 1) + (reminders ? 0 : 1);
  const ready = left === 0;

  async function send() {
    if (!ready || !user) return;
    setSaving(true);
    setProblem('');
    try {
      if (supabase) await saveCheckIn(supabase, user.id, month, { overall, effort: effort as CheckIn['effort'], reminders: reminders as CheckIn['reminders'], note });
      setSent(true);
    } catch {
      setProblem('That did not send. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  if (sent) {
    return (
      <Screen>
        <View style={styles.top}>
          <IconButton icon="back" label="Back to reflect days" onPress={() => router.back()} />
          <Text style={Type.label}>Monthly check-in</Text>
        </View>
        <View style={styles.doneBody} accessibilityRole="alert">
          <View style={styles.badge}>
            <Icon name="check" size={28} color={Colors.sunshine} weight={3} />
          </View>
          <Heading>thank you.</Heading>
          <Text style={Type.body}>Your coach will read your check-in before building next month’s stack.</Text>
        </View>
        <Footer>
          <Button label="Back to reflect days" onPress={() => router.back()} />
        </Footer>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.top}>
        <IconButton icon="back" label="Back to reflect days" onPress={() => router.back()} />
        <Text style={Type.label}>Monthly check-in</Text>
      </View>
      <View style={styles.words}>
        <Heading>how was {topic} for you?</Heading>
        <Text style={[Type.body, { marginTop: 8 }]}>A few quick questions. Your coach reads every check-in and uses them to shape the next stack.</Text>
      </View>

      <View style={styles.group} accessibilityRole="radiogroup">
        <Text style={Type.title}>How was this stack overall?</Text>
        <View style={styles.row}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Choice key={n} flex label={String(n)} on={overall === n} onPress={() => setOverall(n)} />
          ))}
        </View>
        <View style={styles.ends}>
          <Text style={Type.detail}>Not for me</Text>
          <Text style={Type.detail}>Loved it</Text>
        </View>
      </View>

      <View style={styles.group} accessibilityRole="radiogroup">
        <Text style={Type.title}>How easy was it to stay consistent?</Text>
        <View style={styles.row}>
          {EFFORT.map((o) => (
            <Choice key={o.id} flex label={o.label} on={effort === o.id} onPress={() => setEffort(o.id)} />
          ))}
        </View>
      </View>

      <View style={styles.group} accessibilityRole="radiogroup">
        <Text style={Type.title}>Did the reminders help?</Text>
        <View style={styles.row}>
          {REMINDERS.map((o) => (
            <Choice key={o.id} flex label={o.label} on={reminders === o.id} onPress={() => setReminders(o.id)} />
          ))}
        </View>
      </View>

      <View style={styles.group}>
        <Field label="Anything you’d like your coach to know? (optional)" value={note} onChangeText={setNote} multiline maxLength={2000} />
      </View>
      {problem ? <Text accessibilityRole="alert" style={[Type.detail, { color: Colors.error, marginTop: 8 }]}>{problem}</Text> : null}

      <Footer>
        <Button label="Send to your coach" onPress={send} disabled={!ready} loading={saving} />
        <Text accessibilityLiveRegion="polite" style={[Type.detail, styles.hint]}>{ready ? 'Ready to send' : `${left} ${left === 1 ? 'question' : 'questions'} left`}</Text>
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { paddingTop: 24, paddingHorizontal: 8 },
  group: { marginTop: 22, gap: 10, paddingHorizontal: 4 },
  row: { flexDirection: 'row', gap: 8 },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  hint: { textAlign: 'center', fontFamily: Fonts.medium },
  doneBody: { paddingTop: 60, paddingHorizontal: 8, gap: 12 },
  badge: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
});
