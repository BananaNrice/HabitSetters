// Reflect days, from D-Reflect, D-ReflectQuestions, D-Checkin and D-BetweenStacks.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { dayKey } from '@/lib/member-data';
import { loadAnswers, loadCheckIn, nextMonthStart, QUESTIONS, reflectProgress } from '@/lib/reflection';
import { LAST_PRACTICE_DAY } from '@/lib/stack';
import { useStacks } from '@/lib/stack-data';
import { useMemberData } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { memberStats } from '@/lib/sync';
import { useToday } from '@/lib/use-today';

import { AnnouncementBell } from './announcement-bell';
import { Icon } from './icons';
import { PressableScale } from './pressable-scale';
import { Rise } from './rise';
import { Heading, Logo, Screen, Section } from './ui';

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
  const { all } = useStacks();
  const today = useToday();
  const month = dayKey(today).slice(0, 7);
  const { n, of } = reflectProgress(today);
  const stats = memberStats(all, data.checkIns, month);
  const written = data.journal.filter((e) => e.day.startsWith(month) && (e.text.trim() || e.photos.length > 0)).length;
  const [answered, setAnswered] = useState(0);
  const [sent, setSent] = useState(false);
  const unlocks = nextMonthStart(today).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

  useFocusEffect(
    useCallback(() => {
      if (!supabase || !user) return;
      loadAnswers(supabase, month).then((a) => setAnswered(a.filter(Boolean).length)).catch(() => undefined);
      loadCheckIn(supabase, month).then((c) => setSent(Boolean(c))).catch(() => undefined);
    }, [month, user]),
  );

  const steps: { title: string; detail: string; done: boolean; go: () => void }[] = [
    { title: 'Reflection questions', detail: answered > 0 ? `Done · ${answered} of ${QUESTIONS} answered` : `${QUESTIONS} short questions`, done: answered > 0, go: () => router.push('/reflect-questions') },
    { title: 'Monthly check-in', detail: sent ? 'Sent to your coach' : 'A short survey your coach reads', done: sent, go: () => router.push('/check-in') },
  ];

  return (
    <Screen>
      <View style={styles.brand}>
        <Logo size={36} />
        <Text style={[Type.label, styles.flex]}>Reflect · day {n} of {of}</Text>
        <AnnouncementBell />
      </View>
      <View style={styles.title}>
        <Heading>look what you stacked.</Heading>
      </View>

      <Rise index={0}>
        <View accessibilityLabel="Your month in numbers" style={styles.stats}>
          <Stat value={stats.month} label={`of ${LAST_PRACTICE_DAY} days stacked`} />
          <Stat value={written} label="reflections written" />
          <Stat value={stats.outer} label="outer actions done" />
        </View>
      </Rise>

      <Rise index={1}>
        <Section style={styles.section}>your reflection</Section>
        {steps.map((s, i) => (
          <PressableScale key={s.title} accessibilityRole="button" accessibilityLabel={`${s.title}. ${s.detail}`} onPress={s.go} style={styles.step}>
            <View style={[styles.num, s.done && { backgroundColor: Colors.ink }]}>
              {s.done ? <Icon name="check" size={18} color={Colors.sunshine} weight={3} /> : <Text style={styles.numText}>{i + 1}</Text>}
            </View>
            <View style={styles.flex}>
              <Text style={Type.title}>{s.title}</Text>
              <Text style={Type.detail}>{s.detail}</Text>
            </View>
            <Icon name="forward" size={20} />
          </PressableScale>
        ))}
      </Rise>

      <Rise index={2} style={{ marginTop: 'auto', paddingTop: 20 }}>
        <PressableScale accessibilityRole="button" onPress={() => router.push('/next-stack')} style={styles.next}>
          <Icon name="clock" size={20} color={Colors.white} />
          <Text style={[Type.title, styles.flex, { color: Colors.white }]}>Your next stack unlocks {unlocks}</Text>
          <Icon name="forward" size={20} color={Colors.white} />
        </PressableScale>
      </Rise>
    </Screen>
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
  title: { paddingTop: 20, paddingHorizontal: 8 },
  stats: { marginTop: 18, flexDirection: 'row', gap: 8, padding: 14, borderRadius: 24, backgroundColor: Colors.butter },
  stat: { flex: 1, gap: 4 },
  statValue: { fontFamily: Fonts.heading, fontSize: 32, lineHeight: 36, letterSpacing: -1, color: Colors.ink },
  statLabel: { fontFamily: Fonts.medium, fontSize: 13, lineHeight: 18, color: Colors.ink },
  section: { marginTop: 24, marginBottom: 8, paddingHorizontal: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 22, backgroundColor: Colors.mist, marginBottom: 8 },
  num: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.gold, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: Fonts.section, fontSize: 16, color: Colors.ink },
  next: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 20, borderRadius: 30, backgroundColor: Colors.ink },
  choice: { minHeight: 48, minWidth: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 2, borderColor: Colors.empty, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  choiceText: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.ink },
});
