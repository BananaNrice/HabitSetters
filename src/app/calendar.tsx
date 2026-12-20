import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Detail, Screen, Title, TopBar } from '@/components/ui';
import { cellIn } from '@/constants/motion';
import { Colors, Fonts, Type } from '@/constants/theme';
import { dayKey, isDone } from '@/lib/member-data';
import { lastPracticeDay, REFLECT_DAYS, type Side } from '@/lib/stack';
import { useStacks } from '@/lib/stack-data';
import { useMemberData } from '@/lib/store';
import { useToday } from '@/lib/use-today';

export default function Calendar() {
  const { data } = useMemberData();
  const { current: stack } = useStacks();
  const today = useToday();
  const year = today.getFullYear();
  const month = today.getMonth();
  const date = today.getDate();
  const length = new Date(year, month + 1, 0).getDate();
  const lastPractice = lastPracticeDay(today);
  const cells: number[] = [...Array(new Date(year, month, 1).getDay()).fill(0), ...Array.from({ length }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);

  const sideDone = (n: number, side: Side) => {
    const tasks = (stack?.tasks ?? []).filter((t) => t.side === side);
    return tasks.length > 0 && tasks.every((t) => isDone(data, t.id, dayKey(new Date(year, month, n))));
  };
  const practice = Array.from({ length: lastPractice }, (_, i) => i + 1);
  const inner = practice.filter((n) => sideDone(n, 'inner')).length;
  const outer = practice.filter((n) => sideDone(n, 'outer')).length;
  const full = practice.filter((n) => sideDone(n, 'inner') && sideDone(n, 'outer')).length;
  const name = today.toLocaleString('en-CA', { month: 'long' });

  return (
    <Screen>
      <TopBar onBack={() => router.back()} />
      <Title title={`${name}.`}>
        {stack?.topic || 'This month'} · {date > lastPractice ? 'Reflect days' : `Day ${date} of ${lastPractice}`}
      </Title>
      <View style={styles.stats}>
        <Stat value={full} label="Days completed" color={Colors.ink} text={Colors.white} />
        <Stat value={inner} label="Inner Set" color={Colors.mist} />
        <Stat value={outer} label="Outer Set" color={Colors.gold} />
      </View>
      <View style={[styles.week, { marginTop: 16 }]}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <Text key={i} style={[Type.label, styles.weekday]}>{d}</Text>
        ))}
      </View>
      <View style={styles.grid}>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} style={styles.week}>
            {cells.slice(w * 7, w * 7 + 7).map((n, i) => {
              if (!n) return <View key={i} style={styles.blank} />;
              const reflect = n > lastPractice;
              const [a, b] = [sideDone(n, 'inner'), sideDone(n, 'outer')];
              const ghost = n > date ? Colors.hairline : Colors.line;
              return (
                <Animated.View
                  key={i}
                  entering={cellIn(n)}
                  accessible
                  accessibilityLabel={reflect ? `Day ${n}, reflect day` : `Day ${n}, Inner ${a ? 'done' : 'not done'}, Outer ${b ? 'done' : 'not done'}`}
                  style={[styles.cell, reflect && styles.reflectCell, n === date && { borderColor: Colors.ink }]}>
                  <Text style={[Type.small, n > date && !reflect && { color: Colors.disabled }]}>{n}</Text>
                  {reflect ? (
                    <Text style={styles.reflectText} numberOfLines={1}>Reflect</Text>
                  ) : (
                    <View style={styles.dots}>
                      <View style={[styles.dot, a ? { backgroundColor: Colors.ink, borderColor: Colors.ink } : { borderColor: ghost }]} />
                      <View style={[styles.dot, b ? { backgroundColor: Colors.gold, borderColor: Colors.ink } : { borderColor: ghost }]} />
                    </View>
                  )}
                </Animated.View>
              );
            })}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <Key label="Inner done" style={{ backgroundColor: Colors.ink, borderColor: Colors.ink }} />
        <Key label="Outer done" style={{ backgroundColor: Colors.gold, borderColor: Colors.ink }} />
        <Key label="Not done" style={{ borderColor: Colors.line }} />
        <Key label="Reflect days" style={{ backgroundColor: Colors.butter, borderColor: Colors.butter, width: 14, borderRadius: 4 }} />
      </View>
      <Detail style={styles.missed}>Missed a day? It still counts as part of your month. Pick it back up today.</Detail>
      <View style={styles.next}>
        <Text style={Type.title}>{date > lastPractice ? 'Reflect days are here' : `Reflect days start ${name.slice(0, 3)} ${lastPractice + 1}`}</Text>
        <Text style={[Type.detail, { color: Colors.ink }]}>{REFLECT_DAYS - 1} days of short journal prompts, then a celebration of your month.</Text>
      </View>
    </Screen>
  );
}

function Stat({ value, label, color, text = Colors.ink }: { value: number; label: string; color: string; text?: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: color }]}>
      <Text style={[Type.section, { color: text }]}>{value}</Text>
      <Text style={[Type.label, { color: text }]}>{label}</Text>
    </View>
  );
}

function Key({ label, style }: { label: string; style: object }) {
  return (
    <View style={styles.key}>
      <View style={[styles.dot, style]} />
      <Text style={[Type.detail, { color: Colors.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 8, marginTop: 16 },
  stat: { flex: 1, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  grid: { marginTop: 6, gap: 6 },
  week: { flexDirection: 'row', gap: 6 },
  weekday: { flex: 1, textAlign: 'center' },
  blank: { flex: 1, height: 54 },
  cell: { flex: 1, height: 54, borderRadius: 14, borderWidth: 2, borderColor: Colors.faint, alignItems: 'center', justifyContent: 'center', gap: 5 },
  reflectCell: { backgroundColor: Colors.butter, borderColor: Colors.ochre },
  reflectText: { fontFamily: Fonts.section, fontSize: 10, color: Colors.ink },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 8, marginTop: 14, paddingHorizontal: 8 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  missed: { marginTop: 'auto', paddingTop: 16, marginHorizontal: 8, color: Colors.text },
  next: { marginTop: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.butter },
});
