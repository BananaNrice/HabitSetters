// Shared layout for the full-page notices in Option D: Error, Offline, Session expired and Membership ended.
// It does not use Screen, because these can show before any navigation exists.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Heading, Logo } from '@/components/ui';
import { Icon, type IconName } from '@/components/icons';
import { Colors, Type } from '@/constants/theme';

export type Pill = { width: number; left: number; color: string; dashed?: boolean; rotate?: number };

type Props = {
  label: string;
  badge: IconName;
  pills: Pill[];
  title: string;
  body: string;
  extra?: ReactNode;
  primary: { label: string; onPress: () => void };
  secondary?: { label: string; onPress: () => void };
  /** A quiet red text button under the others, such as Delete my account. */
  tertiary?: { label: string; onPress: () => void };
};

export function StatusScreen({ label, badge, pills, title, body, extra, primary, secondary, tertiary }: Props) {
  return (
    <SafeAreaView style={styles.fill}>
      <View style={styles.page}>
        <View style={styles.top}>
          <Logo size={36} />
          <Text style={styles.label}>{label}</Text>
        </View>
        <View style={styles.art} accessible accessibilityRole="image" accessibilityLabel={`Illustration: ${label}`}>
          {pills.map((p, i) => (
            <View
              key={i}
              style={[
                styles.pill,
                { width: p.width, marginLeft: p.left, backgroundColor: p.dashed ? undefined : p.color },
                p.dashed ? styles.dashed : styles.solid,
                p.rotate ? { transform: [{ rotate: `${p.rotate}deg` }, { translateY: -6 }] } : null,
              ]}
            />
          ))}
          <View style={styles.badge}>
            <Icon name={badge} color={Colors.sunshine} />
          </View>
        </View>
        <View style={styles.words}>
          <Heading>{title}</Heading>
          <Text style={[Type.body, { marginTop: 10 }]}>{body}</Text>
        </View>
        {extra}
        <View style={styles.footer}>
          <Button label={primary.label} onPress={primary.onPress} />
          {secondary ? <Button label={secondary.label} variant="text" onPress={secondary.onPress} /> : <View style={{ height: 44 }} />}
          {tertiary ? <Button label={tertiary.label} variant="text" danger onPress={tertiary.onPress} /> : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: Colors.white },
  page: { flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { ...Type.label },
  art: { marginTop: 40, alignSelf: 'center', width: 260, alignItems: 'center', gap: 14 },
  pill: { height: 34, borderRadius: 17, borderWidth: 2, borderColor: Colors.ink },
  solid: { boxShadow: `0 8px 0 ${Colors.ink}` },
  dashed: { borderStyle: 'dashed', borderColor: Colors.line },
  badge: { position: 'absolute', right: -6, top: -18, width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  words: { paddingTop: 40, paddingHorizontal: 8 },
  footer: { marginTop: 'auto', gap: 4, paddingTop: 20 },
});
