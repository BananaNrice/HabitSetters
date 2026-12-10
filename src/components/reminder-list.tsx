import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Type } from '@/constants/theme';
import { nextTime, REMINDERS, timeLabel } from '@/lib/reminders';

import { PressableScale } from './pressable-scale';
import { Rise } from './rise';

type Props = { times: Record<string, string>; onChange: (times: Record<string, string>) => void };

/** One card per reminder. Tapping a time moves to the next suggested time. */
export function ReminderList({ times, onChange }: Props) {
  return (
    <View style={styles.list}>
      {REMINDERS.map((r, i) => (
        <Rise index={i} key={r.id} style={[styles.reminder, r.outer && { backgroundColor: Colors.gold }]}>
          <View style={styles.flex}>
            <Text style={Type.title}>{r.title}</Text>
            <Text style={[Type.detail, r.outer && { color: Colors.ink }]}>{r.detail}</Text>
          </View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Change ${r.title} time, now ${timeLabel(times[r.id])}`}
            onPress={() => onChange({ ...times, [r.id]: nextTime(r.id, times[r.id]) })}
            style={styles.time}>
            <Text style={styles.timeText}>{timeLabel(times[r.id])}</Text>
          </PressableScale>
        </Rise>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { marginTop: 18, gap: 8 },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingRight: 10, paddingLeft: 18, borderRadius: 22, backgroundColor: Colors.mist },
  time: { height: 44, minWidth: 108, paddingHorizontal: 16, borderRadius: 22, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  timeText: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.white },
});
