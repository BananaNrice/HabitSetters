// Reflection days: the last 5 days of the month. Days 1 to 4 have a journal prompt, Day 5 is a celebration
// that introduces next month's sets. Built from D-Reflect, D-Checkin and D-BetweenStacks.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';

import { Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { dayKey } from '@/lib/member-data';
import { isEntryShared, loadCheckIn, loadEntries, loadPrompts, nextMonthStart, reflectProgress, saveEntry, shareEntry, unshareEntry } from '@/lib/reflection';
import {
  CELEBRATION_DAY,
  fillPrompt,
  hasJournal,
  nextMonthKey,
  reflectionDate,
  REFLECTION_DAY_NUMBERS,
  resolvePrompt,
  setName,
  type PromptRow,
} from '@/lib/reflection-prompts';
import { lastPracticeDay, type MonthStack, type Side } from '@/lib/stack';
import { useStacks } from '@/lib/stack-data';
import { useMemberData } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { memberStats } from '@/lib/sync';
import { useToday } from '@/lib/use-today';

import { AnnouncementBell } from './announcement-bell';
import { Icon } from './icons';
import { PressableScale } from './pressable-scale';
import { Rise } from './rise';
import { Button, Chip, Heading, Logo, Screen, SwitchCard } from './ui';

/** A tappable answer in the check-in survey. */
export function Choice({ label, on, onPress, flex }: { label: string; on: boolean; onPress: () => void; flex?: boolean }) {
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.choice, flex && { flex: 1 }, on && { backgroundColor: Colors.butter, borderColor: Colors.ink }]}>
      <Text style={styles.choiceText}>{label}</Text>
    </PressableScale>
  );
}

export function ReflectDays() {
  const { user } = useAuth();
  const { data } = useMemberData();
  const { all, current } = useStacks();
  const today = useToday();
  const month = dayKey(today).slice(0, 7);
  const practiceDays = lastPracticeDay(today);
  const { n: todayN, of } = reflectProgress(today);
  const stats = memberStats(all, data.checkIns, month);
  const next = all.find((s) => s.month === nextMonthKey(month)) ?? null;
  const signedIn = Boolean(supabase && user && user.id !== 'demo');

  // The day the member picked. A new day moves them to it.
  const [picked, setPicked] = useState<{ on: number; day: number } | null>(null);
  const [prompts, setPrompts] = useState<{ templates: PromptRow[]; overrides: PromptRow[] }>({ templates: [], overrides: [] });
  const [entries, setEntries] = useState<Record<number, string>>({});
  const [checkInSent, setCheckInSent] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!supabase || !user) return;
      loadPrompts(supabase, month).then(setPrompts).catch(() => undefined);
      if (user.id !== 'demo') loadEntries(supabase, month).then(setEntries).catch(() => undefined);
      loadCheckIn(supabase, month).then((c) => setCheckInSent(Boolean(c))).catch(() => undefined);
    }, [month, user]),
  );

  const day = Math.min(Math.max(picked && picked.on === todayN ? picked.day : todayN, 1), of);
  const prompt = useMemo(
    () => fillPrompt(resolvePrompt(day, prompts.templates, prompts.overrides).prompt, current, practiceDays),
    [day, prompts, current, practiceDays],
  );

  return (
    <Screen>
      <View style={styles.brand}>
        <Logo size={36} />
        <Text style={[Type.label, styles.flex]}>Reflect · day {todayN} of {of}</Text>
        <AnnouncementBell />
      </View>

      <View style={styles.days}>
        {REFLECTION_DAY_NUMBERS.map((d) =>
          d <= todayN ? (
            <Chip key={d} label={d === CELEBRATION_DAY ? 'Celebrate' : `Day ${d}`} selected={d === day} onPress={() => setPicked({ on: todayN, day: d })} />
          ) : (
            <View key={d} accessible accessibilityLabel={`${d === CELEBRATION_DAY ? 'Celebration' : `Day ${d}`}, not open yet`} style={styles.locked}>
              <Text style={[Type.small, { color: Colors.disabled }]}>{d === CELEBRATION_DAY ? 'Celebrate' : `Day ${d}`}</Text>
            </View>
          ),
        )}
      </View>

      <View style={styles.title}>
        <Heading>{prompt.title}</Heading>
      </View>

      <Rise index={0}>
        <View style={styles.message}>
          <Text style={[Type.body, { color: Colors.ink }]}>{prompt.intro}</Text>
          {prompt.prompt ? (
            <View style={styles.question} accessible accessibilityLabel={`Journal prompt: ${prompt.prompt}`}>
              <Text style={Type.label}>Journal prompt</Text>
              <Text style={Type.section}>{prompt.prompt}</Text>
            </View>
          ) : null}
          {prompt.outro ? <Text style={[Type.body, { color: Colors.ink }]}>{prompt.outro}</Text> : null}
        </View>
      </Rise>

      <Rise index={1}>
        {hasJournal(day) ? (
          <Journal
            key={`${month}-${day}`}
            month={month}
            day={day}
            question={prompt.prompt}
            saved={entries[day] ?? ''}
            signedIn={signedIn}
            onSaved={(body) => setEntries((e) => ({ ...e, [day]: body }))}
          />
        ) : (
          <NextSets month={nextMonthKey(month)} stack={next} />
        )}
      </Rise>

      <Rise index={2}>
        <View accessibilityLabel="Your month in numbers" style={styles.stats}>
          <Stat value={stats.month} label={`Of ${practiceDays} days completed`} />
          <Stat value={stats.inner} label="Inner Set days" />
          <Stat value={stats.outer} label="Outer Set days" />
        </View>
      </Rise>

      <Rise index={3}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Monthly check-in. ${checkInSent ? 'Sent to your coach' : 'A short survey your coach reads'}`}
          onPress={() => router.push('/check-in')}
          style={styles.step}>
          <View style={[styles.num, checkInSent && { backgroundColor: Colors.ink }]}>
            {checkInSent ? <Icon name="check" size={18} color={Colors.sunshine} weight={3} /> : <Icon name="document" size={18} />}
          </View>
          <View style={styles.flex}>
            <Text style={Type.title}>Monthly check-in</Text>
            <Text style={Type.detail}>{checkInSent ? 'Sent to your coach' : 'A short survey your coach reads'}</Text>
          </View>
          <Icon name="forward" size={20} />
        </PressableScale>
      </Rise>

      {day !== CELEBRATION_DAY ? (
        <Rise index={4} style={{ marginTop: 'auto', paddingTop: 12 }}>
          <PressableScale accessibilityRole="button" onPress={() => router.push('/next-stack')} style={styles.next}>
            <Icon name="clock" size={20} color={Colors.white} />
            <Text style={[Type.title, styles.flex, { color: Colors.white }]}>
              Your next sets unlock {nextMonthStart(today).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
            </Text>
            <Icon name="forward" size={20} color={Colors.white} />
          </PressableScale>
        </Rise>
      ) : null}
    </Screen>
  );
}

type JournalProps = { month: string; day: number; question: string; saved: string; signedIn: boolean; onSaved: (body: string) => void };

/** The private answer for one reflection day, with the choice to share a copy on the feed. */
function Journal({ month, day, question, saved, signedIn, onSaved }: JournalProps) {
  const { user } = useAuth();
  const date = reflectionDate(month, day);
  // Null until the member types, so an answer that loads after the screen opens still shows.
  const [typed, setText] = useState<string | null>(null);
  const text = typed ?? saved;
  const [shared, setShared] = useState(false);
  const [wasShared, setWasShared] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!supabase || !user || !signedIn) return;
    isEntryShared(supabase, user.id, day, date)
      .then((on) => {
        setShared(on);
        setWasShared(on);
      })
      .catch(() => undefined);
  }, [user, signedIn, day, date]);

  const dirty = text.trim() !== saved.trim() || shared !== wasShared;

  async function store(body: string, share: boolean) {
    if (!supabase || !user) return;
    // Share first, so the feed never shows something the journal does not hold.
    if (share && body) await shareEntry(supabase, user.id, { day, date, question, text: body });
    else if (wasShared) await unshareEntry(supabase, user.id, day, date);
    await saveEntry(supabase, user.id, month, day, body);
    onSaved(body);
    setText(null);
    const nowShared = share && Boolean(body);
    setShared(nowShared);
    setWasShared(nowShared);
    setNote(!body ? 'Answer removed.' : nowShared ? 'Saved and shared with the group.' : 'Saved. Only you can read it.');
  }

  async function save() {
    if (!signedIn) return setProblem('Sign in to save your reflection.');
    setSaving(true);
    setProblem('');
    setNote('');
    try {
      await store(text.trim(), shared);
    } catch {
      setProblem('That did not save. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  function remove() {
    Alert.alert('Delete this answer?', 'It is removed from your journal, and from the feed if you shared it.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          setProblem('');
          try {
            await store('', false);
          } catch {
            setProblem('That did not delete. Check your connection and try again.');
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  }

  return (
    <View style={styles.journal}>
      <Text style={styles.label}>Your journal</Text>
      <TextInput
        accessibilityLabel={`Your answer to: ${question}`}
        placeholder="Write as much or as little as you like"
        placeholderTextColor={Colors.muted}
        value={text}
        maxLength={5000}
        multiline
        onChangeText={(v) => {
          setText(v);
          setNote('');
        }}
        style={styles.input}
      />
      <SwitchCard
        title="Share with the group"
        detail={shared ? 'Posts a copy to the feed with your name and today’s prompt.' : 'Private. Only you can read it.'}
        value={shared}
        onChange={(v) => {
          setShared(v);
          setNote('');
        }}
      />
      {problem ? <Text accessibilityLiveRegion="polite" style={styles.problem}>{problem}</Text> : null}
      {note && !dirty ? <Text accessibilityLiveRegion="polite" style={[Type.detail, styles.note]}>{note}</Text> : null}
      <Button label={saved ? 'Save changes' : 'Save my reflection'} onPress={save} loading={saving} disabled={!dirty || (!text.trim() && !saved)} />
      {saved ? <Button label="Delete this answer" variant="text" danger onPress={remove} disabled={saving} /> : null}
    </View>
  );
}

/** Day 5 introduces next month's sets, from the stack Cher already built. */
function NextSets({ month, stack }: { month: string; stack: MonthStack | null }) {
  const monthName = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).toLocaleDateString('en-US', { month: 'long' });
  if (!stack || stack.tasks.length === 0) {
    return (
      <View style={styles.nextCard}>
        <Text style={[Type.label, { color: Colors.butter }]}>Coming up</Text>
        <Text style={[Type.section, { color: Colors.white }]}>{monthName}’s sets are on their way.</Text>
        <Text style={[Type.detail, { color: Colors.white }]}>Your coach is getting them ready. They unlock on {monthName} 1.</Text>
      </View>
    );
  }
  const side = (which: Side) => {
    const tasks = stack.tasks.filter((t) => t.side === which);
    if (tasks.length === 0) return null;
    return (
      <View style={[styles.nextSide, which === 'outer' && { backgroundColor: Colors.gold }]}>
        <Text style={[Type.label, { color: Colors.ink }]}>{which === 'inner' ? 'Inner Set' : 'Outer Set'}</Text>
        <Text style={Type.title}>{setName(stack, which)}</Text>
        {tasks.map((t) => (
          <Text key={t.id} style={[Type.detail, { color: Colors.ink }]}>
            {t.when ? `${t.when}: ` : ''}
            {t.title}
          </Text>
        ))}
      </View>
    );
  };
  return (
    <View style={styles.nextCard}>
      <Text style={[Type.label, { color: Colors.butter }]}>Starting {monthName} 1</Text>
      <Text style={[Type.section, { color: Colors.white }]}>{stack.topic.trim() ? `Next up: ${stack.topic.trim()}.` : `Next up: ${monthName}’s sets.`}</Text>
      {side('inner')}
      {side('outer')}
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  locked: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: Colors.faint, alignItems: 'center', justifyContent: 'center' },
  title: { paddingTop: 18, paddingHorizontal: 8 },
  message: { marginTop: 14, gap: 12, padding: 18, borderRadius: 24, backgroundColor: Colors.butter },
  question: { gap: 4, padding: 14, borderRadius: 18, backgroundColor: Colors.butterTint },
  journal: { marginTop: 16, gap: 12 },
  label: { ...Type.title, paddingHorizontal: 8 },
  input: {
    minHeight: 140,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.field,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontFamily: Fonts.body,
    fontSize: 16,
    lineHeight: 24,
    color: Colors.ink,
    textAlignVertical: 'top',
  },
  problem: { ...Type.small, color: Colors.error, marginHorizontal: 8 },
  note: { marginHorizontal: 8, color: Colors.success },
  nextCard: { marginTop: 16, gap: 10, padding: 18, borderRadius: 24, backgroundColor: Colors.ink },
  nextSide: { gap: 2, padding: 14, borderRadius: 18, backgroundColor: Colors.mist },
  stats: { marginTop: 18, flexDirection: 'row', gap: 8, padding: 14, borderRadius: 24, backgroundColor: Colors.mist },
  stat: { flex: 1, gap: 4 },
  statValue: { fontFamily: Fonts.heading, fontSize: 28, lineHeight: 32, letterSpacing: -1, color: Colors.ink },
  statLabel: { fontFamily: Fonts.medium, fontSize: 13, lineHeight: 18, color: Colors.ink },
  step: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 22, backgroundColor: Colors.mist },
  num: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.gold, alignItems: 'center', justifyContent: 'center' },
  next: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 20, borderRadius: 30, backgroundColor: Colors.ink },
  choice: { minHeight: 48, minWidth: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 2, borderColor: Colors.empty, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  choiceText: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.ink },
});
