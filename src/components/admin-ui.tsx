// Pieces used only on the admin screens, built from the same tokens as the rest of the app.
import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Type } from '@/constants/theme';

import { Icon, type IconName } from './icons';
import { PressableScale } from './pressable-scale';
import { Logo } from './ui';

/** Logo and name on the left; on the right the way back to the member view, then the Admin badge. */
export function AdminHeader({ name, onMemberView }: { name: string; onMemberView?: () => void }) {
  return (
    <View style={styles.header}>
      <Logo size={36} />
      <Text numberOfLines={1} style={styles.name}>{name}</Text>
      {onMemberView ? (
        <PressableScale accessibilityRole="button" accessibilityLabel="Member view" onPress={onMemberView} style={styles.link}>
          <Text style={styles.linkText}>Member view</Text>
        </PressableScale>
      ) : null}
      <Text style={styles.badge}>Admin</Text>
    </View>
  );
}

type Tone = 'ink' | 'mist' | 'gold';
const tones: Record<Tone, { bg: string; fg: string }> = {
  ink: { bg: Colors.ink, fg: Colors.white },
  mist: { bg: Colors.mist, fg: Colors.ink },
  gold: { bg: Colors.gold, fg: Colors.ink },
};

export function StatTile({ value, of, label, tone }: { value: number; of?: number; label: string; tone: Tone }) {
  const { bg, fg } = tones[tone];
  return (
    <View style={[styles.tile, { backgroundColor: bg }]} accessible accessibilityLabel={`${value}${of !== undefined ? ` of ${of}` : ''} ${label}`}>
      <Text style={[styles.tileValue, { color: fg }]}>
        {value}
        {of !== undefined ? <Text style={styles.tileOf}>/{of}</Text> : null}
      </Text>
      <Text style={[Type.label, { color: fg }]}>{label}</Text>
    </View>
  );
}

/** Two filled or empty dots: Inner Stack (black) then Outer Stack (gold). */
export function Dots({ inner, outer }: { inner: boolean; outer: boolean }) {
  return (
    <View style={styles.dots} accessibilityLabel={`Inner ${inner ? 'done' : 'not done'}, outer ${outer ? 'done' : 'not done'}`}>
      <View style={[styles.dot, inner ? { backgroundColor: Colors.ink, borderColor: Colors.ink } : null]} />
      <View style={[styles.dot, outer ? { backgroundColor: Colors.gold, borderColor: Colors.gold } : null]} />
    </View>
  );
}

/** The rounded pill that holds a pair of choices such as All and Not done. */
export const SegmentBox = ({ children }: PropsWithChildren) => <View style={styles.segment}>{children}</View>;

export function IconChip({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} style={styles.chip}>
      <Icon name={icon} size={18} />
      <Text style={Type.small}>{label}</Text>
    </PressableScale>
  );
}

/** One task inside a stack card: the time of day, the title and a way to remove it. */
export function TaskLine({ when, title, onPress, onRemove }: { when: string; title: string; onPress: () => void; onRemove: () => void }) {
  return (
    <View style={styles.taskLine}>
      <PressableScale accessibilityRole="button" accessibilityLabel={`Edit ${title}`} onPress={onPress} style={styles.taskMain}>
        <Text style={styles.tag}>{when}</Text>
        <Text numberOfLines={2} style={[Type.body, styles.taskTitle]}>{title}</Text>
      </PressableScale>
      <PressableScale accessibilityRole="button" accessibilityLabel={`Remove ${title}`} onPress={onRemove} style={styles.remove}>
        <Icon name="close" size={20} />
      </PressableScale>
    </View>
  );
}

/** A date range such as "Dec 1 to 25 · practise". */
export function SchedulePill({ label, tone }: { label: string; tone: 'ink' | 'butter' }) {
  return <Text style={[styles.schedule, tone === 'ink' ? { backgroundColor: Colors.ink, color: Colors.white } : { backgroundColor: Colors.butter, color: Colors.ink }]}>{label}</Text>;
}

export function AddTask({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} style={styles.add}>
      <Icon name="plus" size={18} />
      <Text style={Type.small}>Add task</Text>
    </PressableScale>
  );
}

/** Opens a list of choices, like a drop-down. */
export function SelectField({ label, value, onPress }: { label: string; value: string; onPress: () => void }): ReactNode {
  return (
    <View style={styles.flex}>
      <Text style={[Type.label, styles.fieldLabel]}>{label}</Text>
      <PressableScale accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={styles.select}>
        <Text style={[Type.body, { color: Colors.ink }]}>{value}</Text>
        <Icon name="down" size={20} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1, fontFamily: Fonts.medium, fontSize: 16, color: Colors.ink },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontFamily: Fonts.strong, fontSize: 14, color: Colors.ink, textDecorationLine: 'underline' },
  badge: { ...Type.small, backgroundColor: Colors.gold, color: Colors.ink, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 22, overflow: 'hidden' },
  tile: { flex: 1, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16, gap: 2 },
  tileValue: { fontFamily: Fonts.heading, fontSize: 28, lineHeight: 34 },
  tileOf: { fontSize: 18 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: Colors.line },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 26, backgroundColor: Colors.pill },
  chip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, backgroundColor: Colors.pill },
  taskLine: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.white, borderRadius: 18, paddingLeft: 12, minHeight: 56 },
  taskMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  taskTitle: { flex: 1, color: Colors.ink },
  tag: { ...Type.label, color: Colors.white, backgroundColor: Colors.ink, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 14, overflow: 'hidden' },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  add: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, borderRadius: 22, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.ink },
  schedule: { ...Type.small, alignSelf: 'flex-start', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 24, overflow: 'hidden' },
  flex: { flex: 1 },
  fieldLabel: { marginBottom: 5 },
  select: { height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.field, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
