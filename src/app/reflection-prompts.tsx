// Coach Cher's Reflections screen, opened from Build. She writes the 5 reflection days once,
// and can reword a day for a single month without changing the rest.
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { SelectField } from '@/components/admin-ui';
import { Field } from '@/components/field';
import { Rise } from '@/components/rise';
import { Body, Button, Card, Chip, Detail, Footer, Screen, Section, Title, TopBar } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { loadPrompts, removeOverride, resetTemplate, saveOverride, saveTemplate } from '@/lib/reflection';
import {
  CELEBRATION_DAY,
  checkPrompt,
  fillPrompt,
  hasJournal,
  LIMITS,
  PLACEHOLDERS,
  REFLECTION_DAY_NUMBERS,
  resolvePrompt,
  type PromptRow,
  type ReflectionDayNumber,
  type ReflectionPrompt,
} from '@/lib/reflection-prompts';
import { REFLECT_DAYS } from '@/lib/stack';
import { monthLabel, shiftMonth } from '@/lib/stack-builder';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';
import { useToday } from '@/lib/use-today';

type Scope = 'every' | 'month';

export default function ReflectionPrompts() {
  const params = useLocalSearchParams<{ month?: string }>();
  const { all, isCoach } = useStacks();
  const today = useToday();
  const thisMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const [month, setMonth] = useState(params.month && /^\d{4}-\d{2}$/.test(params.month) ? params.month : shiftMonth(thisMonth, 1));
  const [day, setDay] = useState<ReflectionDayNumber>(1);
  const [scope, setScope] = useState<Scope>('every');
  const [rows, setRows] = useState<{ templates: PromptRow[]; overrides: PromptRow[] }>({ templates: [], overrides: [] });
  const [edit, setEdit] = useState<{ key: string; value: ReflectionPrompt } | null>(null);
  const [loaded, setLoaded] = useState(!supabase);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const name = monthLabel(month).replace(` ${month.slice(0, 4)}`, month.slice(0, 4) === thisMonth.slice(0, 4) ? '' : ` ${month.slice(0, 4)}`);
  const stack = all.find((s) => s.month === month) ?? null;
  const practiceDays = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate() - REFLECT_DAYS;

  const refresh = useCallback(async () => {
    if (!supabase) return;
    setRows(await loadPrompts(supabase, month));
  }, [month]);

  useEffect(() => {
    if (!supabase) return;
    let off = false;
    loadPrompts(supabase, month)
      .then((r) => !off && setRows(r))
      .catch(() => !off && setProblem('Could not load the prompts. Check your connection.'))
      .finally(() => !off && setLoaded(true));
    return () => {
      off = true;
    };
  }, [month]);

  const template = rows.templates.find((r) => r.day === day);
  const override = rows.overrides.find((r) => r.day === day);
  const live = resolvePrompt(day, rows.templates, rows.overrides);

  // What the fields start with: the wording that applies to the scope Cher is editing.
  const start = useMemo<ReflectionPrompt>(() => {
    if (scope === 'month') return resolvePrompt(day, rows.templates, rows.overrides).prompt;
    return resolvePrompt(day, rows.templates, []).prompt;
  }, [scope, day, rows]);

  // Cher's edits belong to one day, scope and month. Switching, or saving, starts again from what applies.
  const editKey = `${month}|${day}|${scope}|${JSON.stringify(start)}`;
  const draft = edit?.key === editKey ? edit.value : start;

  if (!isCoach) {
    return (
      <Screen>
        <TopBar onBack={() => router.back()} />
        <Title title="Reflection prompts." />
        <Body>This page is for admins only.</Body>
      </Screen>
    );
  }

  const changed = (Object.keys(draft) as (keyof ReflectionPrompt)[]).some((k) => draft[k].trim() !== start[k].trim()) || (scope === 'month' && !override);
  const missing = checkPrompt(draft, day);
  const preview = fillPrompt(draft, stack, practiceDays);
  const set = (patch: Partial<ReflectionPrompt>) => setEdit({ key: editKey, value: { ...draft, ...patch } });

  function chooseMonth() {
    Alert.alert('Month', undefined, [
      ...[0, 1, 2, 3].map((n) => shiftMonth(thisMonth, n)).map((m) => ({ text: monthLabel(m), onPress: () => setMonth(m) })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  async function run(work: () => Promise<void>, done: string) {
    if (!supabase) return setProblem('Connect Supabase to save prompts.');
    setSaving(true);
    setProblem('');
    try {
      await work();
      await refresh();
      Alert.alert('Saved', done);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const label = day === CELEBRATION_DAY ? 'Day 5, celebration' : `Day ${day}`;
  const save = () =>
    scope === 'every'
      ? run(() => saveTemplate(supabase!, day, draft), `${label} is saved for every month${rows.overrides.some((r) => r.day === day) ? `, except ${name}, which has its own wording` : ''}.`)
      : run(() => saveOverride(supabase!, month, day, draft), `${label} is saved for ${name} only.`);

  const using =
    live.source === 'month' ? `${name} uses its own wording for this day.` : live.source === 'template' ? `${name} uses your wording for every month.` : `${name} uses the starting wording.`;

  return (
    <Screen>
      <TopBar onBack={() => router.back()} />
      <Title title="Reflection prompts.">
        The last {REFLECT_DAYS} days of every month are for reflecting. Days 1 to 4 have a journal prompt, and Day 5 celebrates and shows next month’s sets.
      </Title>

      <View style={styles.pair}>
        <SelectField label="Month" value={name} onPress={chooseMonth} />
      </View>

      <View style={styles.chips}>
        {REFLECTION_DAY_NUMBERS.map((d) => (
          <Chip key={d} label={d === CELEBRATION_DAY ? 'Day 5' : `Day ${d}`} selected={d === day} onPress={() => {
            setDay(d);
            setProblem('');
          }} />
        ))}
      </View>

      <View style={styles.chips}>
        <Chip label="Every month" selected={scope === 'every'} onPress={() => setScope('every')} />
        <Chip label={`${name} only`} selected={scope === 'month'} onPress={() => setScope('month')} />
      </View>
      <Detail style={styles.using}>{loaded ? using : 'Loading…'}</Detail>

      <Rise index={0} style={styles.fields}>
        <Field label="Title" value={draft.title} onChangeText={(v) => set({ title: v })} maxLength={LIMITS.title} />
        <Field label="Message" value={draft.intro} onChangeText={(v) => set({ intro: v })} multiline maxLength={LIMITS.intro} />
        {hasJournal(day) ? (
          <Field label="Journal prompt" value={draft.prompt} onChangeText={(v) => set({ prompt: v })} multiline maxLength={LIMITS.prompt} helper="Members answer this in their private journal." />
        ) : null}
        <Field
          label={day === CELEBRATION_DAY ? 'Celebration' : 'After the prompt (optional)'}
          value={draft.outro}
          onChangeText={(v) => set({ outro: v })}
          multiline
          maxLength={LIMITS.outro}
        />
      </Rise>

      <Rise index={1}>
        <Card style={styles.words}>
          <Text style={Type.title}>Words the app fills in</Text>
          {PLACEHOLDERS.map((p) => (
            <Text key={p.key} style={[Type.detail, { color: Colors.ink }]}>
              {p.key}: {p.meaning}
            </Text>
          ))}
        </Card>
      </Rise>

      <Rise index={2}>
        <Section style={styles.previewHead}>Preview for {name}</Section>
        <View style={styles.preview}>
          <Text style={Type.section}>{preview.title}</Text>
          <Text style={[Type.body, { color: Colors.ink }]}>{preview.intro}</Text>
          {hasJournal(day) && preview.prompt ? (
            <View style={styles.question}>
              <Text style={Type.label}>Journal prompt</Text>
              <Text style={Type.title}>{preview.prompt}</Text>
            </View>
          ) : null}
          {preview.outro ? <Text style={[Type.body, { color: Colors.ink }]}>{preview.outro}</Text> : null}
          {day === CELEBRATION_DAY ? <Detail style={{ color: Colors.ink }}>Next month’s sets show under this message.</Detail> : null}
        </View>
      </Rise>

      <Footer>
        {problem || (changed && missing) ? <Detail style={styles.problem}>{problem || missing}</Detail> : null}
        <Button label={scope === 'every' ? 'Save for every month' : `Save for ${name} only`} onPress={save} loading={saving} disabled={!changed || !!missing} />
        {scope === 'every' && template ? (
          <Button label="Go back to the starting wording" variant="text" disabled={saving} onPress={() => run(() => resetTemplate(supabase!, day), `${label} uses the starting wording again.`)} />
        ) : null}
        {scope === 'month' && override ? (
          <Button
            label="Use the every-month wording"
            variant="text"
            disabled={saving}
            onPress={() => run(() => removeOverride(supabase!, month, day), `${name} uses your every-month wording for ${label} again.`)}
          />
        ) : null}
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', marginTop: 16, marginHorizontal: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  using: { marginTop: 10, marginHorizontal: 8 },
  fields: { gap: 14, marginTop: 16 },
  words: { marginTop: 16, gap: 4 },
  previewHead: { marginTop: 20, marginBottom: 8, paddingHorizontal: 8 },
  preview: { gap: 10, padding: 18, borderRadius: 24, backgroundColor: Colors.butter },
  question: { gap: 4, padding: 14, borderRadius: 18, backgroundColor: Colors.butterTint },
  problem: { color: Colors.error, textAlign: 'center' },
});
