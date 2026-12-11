import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/field';
import { Icon } from '@/components/icons';
import { Button, Footer, Heading, IconButton, Screen } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { dayKey } from '@/lib/member-data';
import { loadAnswers, QUESTIONS, questionsFor, saveAnswers } from '@/lib/reflection';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';
import { useToday } from '@/lib/use-today';

export default function ReflectQuestions() {
  const { user } = useAuth();
  const { current } = useStacks();
  const month = dayKey(useToday()).slice(0, 7);
  const topic = current?.topic ?? '';
  const questions = questionsFor(topic);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>(() => Array.from({ length: QUESTIONS }, () => ''));
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  // Answers from an earlier visit this month.
  useEffect(() => {
    if (!supabase) return;
    loadAnswers(supabase, month).then(setAnswers).catch(() => undefined);
  }, [month]);

  const setAnswer = (text: string) => setAnswers((a) => a.map((x, i) => (i === step ? text : x)));
  const last = step === QUESTIONS - 1;

  async function next() {
    if (!last) return setStep(step + 1);
    setSaving(true);
    setProblem('');
    try {
      if (supabase && user) await saveAnswers(supabase, user.id, month, answers);
      setDone(true);
    } catch {
      setProblem('That did not save. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  if (done) {
    return (
      <Screen>
        <View style={styles.top}>
          <IconButton icon="back" label="Back to reflect days" onPress={() => router.back()} />
          <Text style={Type.label}>All done</Text>
        </View>
        <View style={styles.doneBody} accessibilityRole="alert">
          <View style={styles.badge}>
            <Icon name="check" size={28} color={Colors.sunshine} weight={3} />
          </View>
          <Heading>reflection saved.</Heading>
          <Text style={Type.body}>You answered {answers.filter((a) => a.trim()).length} of {QUESTIONS}. Your answers are private to you.</Text>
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
        <Text style={Type.label}>Question {step + 1} of {QUESTIONS}</Text>
      </View>
      <View style={styles.bars} accessibilityLabel={`Question ${step + 1} of ${QUESTIONS}`}>
        {questions.map((_, i) => (
          <View key={i} style={[styles.bar, { backgroundColor: i < step ? Colors.ink : i === step ? Colors.gold : Colors.empty }]} />
        ))}
      </View>
      <View style={styles.words}>
        <Text style={Type.label}>Reflect{topic ? ` · ${topic}` : ''}</Text>
        <Heading style={{ marginTop: 8 }}>{questions[step].q}</Heading>
        <Text style={[Type.body, { marginTop: 8 }]}>{questions[step].hint}</Text>
      </View>
      <View style={{ marginTop: 20 }}>
        <Field
          label="Your answer"
          placeholder="Write as much or as little as you like"
          value={answers[step]}
          onChangeText={setAnswer}
          multiline
          maxLength={5000}
          helper="Private to you. Your coach sees it only if you’ve turned on journal sharing."
        />
        {problem ? <Text accessibilityRole="alert" style={[Type.detail, { color: Colors.error, marginTop: 8 }]}>{problem}</Text> : null}
      </View>
      <Footer>
        <Button label={last ? 'Save my reflection' : 'Next question'} onPress={next} loading={saving} />
        {step > 0 ? <Button label="Previous question" variant="text" onPress={() => setStep(step - 1)} /> : null}
        {step === 0 ? <Button label="Skip this one" variant="text" onPress={() => setStep(1)} /> : null}
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bars: { flexDirection: 'row', gap: 6, marginTop: 18 },
  bar: { flex: 1, height: 6, borderRadius: 3 },
  words: { paddingTop: 26, paddingHorizontal: 8 },
  doneBody: { paddingTop: 60, paddingHorizontal: 8, gap: 12 },
  badge: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
});
