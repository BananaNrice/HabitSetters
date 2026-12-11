import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { StatusScreen } from '@/components/status-screen';
import { Colors, Fonts, Type } from '@/constants/theme';
import { daysUntil, nextMonthStart } from '@/lib/reflection';
import { useStacks } from '@/lib/stack-data';
import { useToday } from '@/lib/use-today';

export default function NextStack() {
  const today = useToday();
  const { current } = useStacks();
  const unlocks = nextMonthStart(today);
  const date = unlocks.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const month = unlocks.toLocaleDateString('en-US', { month: 'long' });
  const days = daysUntil(today, unlocks);
  return (
    <StatusScreen
      label="Next stack"
      badge="clock"
      pills={[
        { width: 150, left: -14, color: Colors.butter, dashed: true },
        { width: 170, left: 12, color: Colors.mist, dashed: true },
        { width: 190, left: 0, color: Colors.gold },
        { width: 220, left: 0, color: Colors.ink },
      ]}
      title="your next stack is coming."
      body={`${current?.topic ? `${current.topic} is complete. ` : ''}Your coach is preparing ${month}’s habit, and it unlocks on ${date}.`}
      extra={
        <View style={styles.unlock} accessible accessibilityLabel={`Unlocks in ${days} ${days === 1 ? 'day' : 'days'}`}>
          <Text style={Type.label}>Unlocks in</Text>
          <Text style={styles.days}>{days} {days === 1 ? 'day' : 'days'}</Text>
        </View>
      }
      primary={{ label: 'Revisit your month', onPress: () => router.back() }}
      secondary={{ label: `Turn on a reminder for ${date}`, onPress: () => router.push('/reminders') }}
    />
  );
}

const styles = StyleSheet.create({
  unlock: { marginTop: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 18, borderRadius: 20, backgroundColor: Colors.mist },
  days: { fontFamily: Fonts.section, fontSize: 20, color: Colors.ink },
});
