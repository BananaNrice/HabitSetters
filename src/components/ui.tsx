// Shared building blocks. Every screen is made from these so layout stays consistent.
import { useFocusEffect } from 'expo-router';
import { useCallback, type PropsWithChildren, type ReactNode } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Duration, Ease, popIn } from '@/constants/motion';
import { Colors, Fonts, Type } from '@/constants/theme';
import { initials } from '@/lib/member-data';

import { Icon, type IconName } from './icons';
import { PressableScale } from './pressable-scale';

export function Screen({ children, background = Colors.white }: PropsWithChildren<{ background?: string }>) {
  const shown = useSharedValue(0);
  useFocusEffect(
    useCallback(() => {
      shown.set(0);
      shown.set(withTiming(1, { duration: Duration.screen, easing: Ease.screen }));
      // Once out of sight, reset so coming back never flashes the old content first.
      return () => shown.set(withDelay(Duration.nav, withTiming(0, { duration: 0 }), ReduceMotion.Never));
    }, [shown]),
  );
  const rise = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ translateY: (1 - shown.get()) * 10 }] }));
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: background }]}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View style={[styles.fill, rise]}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Pins its buttons to the bottom of the screen. */
export const Footer = ({ children }: PropsWithChildren) => <View style={styles.footer}>{children}</View>;

export const Logo = ({ size = 40 }: { size?: number }) => (
  <Image
    accessibilityLabel="HABITSETTERS logo"
    source={require('@/assets/images/logo.png')}
    style={{ width: size, height: size, borderRadius: size / 4 }}
  />
);

export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
      <Icon name={icon} weight={icon === 'back' ? 2.5 : 2} />
    </PressableScale>
  );
}

/** Back circle on the left; logo, or whatever is passed, on the right. */
export function TopBar({ onBack, right = <Logo /> }: { onBack?: () => void; right?: ReactNode }) {
  return (
    <View style={styles.topBar}>
      {onBack ? <IconButton icon="back" label="Back" onPress={onBack} /> : <View />}
      {right}
    </View>
  );
}

type TextProps = PropsWithChildren<{ style?: StyleProp<TextStyle> }>;

/** Headings always start with a capital letter, even when the words come from data (a topic, a name). */
const capitalFirst = (children: ReactNode) => (typeof children === 'string' ? children.charAt(0).toUpperCase() + children.slice(1) : children);

export const Heading = ({ children, style }: TextProps) => (
  <Text accessibilityRole="header" style={[Type.heading, style]}>{capitalFirst(children)}</Text>
);
export const Section = ({ children, style }: TextProps) => (
  <Text accessibilityRole="header" style={[Type.section, style]}>{capitalFirst(children)}</Text>
);
export const Body = ({ children, style }: TextProps) => <Text style={[Type.body, style]}>{children}</Text>;
export const Detail = ({ children, style }: TextProps) => <Text style={[Type.detail, style]}>{children}</Text>;
export const Label = ({ children, style }: TextProps) => <Text style={[Type.label, style]}>{children}</Text>;

/** Page heading with an optional line above and below, inset 8 like the mockup. */
export function Title({ over, title, children }: PropsWithChildren<{ over?: string; title: string }>) {
  return (
    <View style={styles.title}>
      {!!over && <Text style={[Type.small, { color: Colors.muted }]}>{over}</Text>}
      <Heading>{title}</Heading>
      {!!children && <Body style={{ marginTop: 4 }}>{children}</Body>}
    </View>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'text';
  disabled?: boolean;
  loading?: boolean;
  danger?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = 'primary', disabled, loading, danger, style }: ButtonProps) {
  const off = disabled && !loading;
  const color = off ? Colors.disabled : variant === 'primary' ? Colors.white : danger ? Colors.error : Colors.ink;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={[styles.button, styles[variant], off && variant !== 'text' && styles.off, style]}>
      {loading && <ActivityIndicator color={color} />}
      <Text style={[styles.buttonText, { color }]}>{label}</Text>
    </PressableScale>
  );
}

export function Tick({ size = 20, color = Colors.sunshine }: { size?: number; color?: string }) {
  return (
    <Animated.View entering={popIn()}>
      <Icon name="check" size={size} color={color} weight={3} />
    </Animated.View>
  );
}

type CheckboxProps = PropsWithChildren<{ checked: boolean; onToggle: () => void; label: string }>;

export function Checkbox({ checked, onToggle, label, children }: CheckboxProps) {
  return (
    <PressableScale accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }} onPress={onToggle} style={styles.checkRow}>
      <View style={[styles.box, checked && { backgroundColor: Colors.ink }]}>
        {checked && <Tick size={16} color={Colors.gold} />}
      </View>
      <Text style={[Type.detail, styles.fill, { color: Colors.ink }]}>
        {label}
        {children}
      </Text>
    </PressableScale>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && { backgroundColor: Colors.butter }]}>
      <Text style={Type.small}>{label}</Text>
    </PressableScale>
  );
}

type OptionProps = { title: string; detail: string; selected: boolean; onPress: () => void };

export function Option({ title, detail, selected, onPress }: OptionProps) {
  return (
    <PressableScale accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={[styles.option, selected && styles.optionOn]}>
      <View style={styles.fill}>
        <Text style={Type.title}>{title}</Text>
        <Text style={[Type.detail, { color: Colors.text }]}>{detail}</Text>
      </View>
      <View style={[styles.radio, selected && { backgroundColor: Colors.ink }]}>
        {selected && <Tick size={14} color={Colors.butter} />}
      </View>
    </PressableScale>
  );
}

function Knob({ on }: { on: boolean }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: withTiming(on ? 22 : 0, { duration: 200, easing: Ease.screen }) }],
  }));
  return <Animated.View style={[styles.knob, style]} />;
}

type SwitchProps = { title: string; detail: string; value: boolean; onChange: (v: boolean) => void };

export function SwitchCard({ title, detail, value, onChange }: SwitchProps) {
  return (
    <View style={styles.switchCard}>
      <View style={styles.switchRow}>
        <Text style={[Type.title, styles.fill]}>{title}</Text>
        <PressableScale
          accessibilityRole="switch"
          accessibilityLabel={title}
          accessibilityState={{ checked: value }}
          hitSlop={8}
          onPress={() => onChange(!value)}
          style={[styles.switch, value && { backgroundColor: Colors.gold }]}>
          <Knob on={value} />
        </PressableScale>
      </View>
      <Text style={[Type.detail, { color: Colors.text }]}>{detail}</Text>
    </View>
  );
}

export function Avatar({ name, color = Colors.gold, size = 84 }: { name: string; color?: string; size?: number }) {
  return (
    <View style={[styles.avatar, { backgroundColor: color, width: size, height: size, borderRadius: size / 2 }]} accessibilityElementsHidden>
      <Text style={[styles.initials, size < 70 && { fontSize: 16 }]} maxFontSizeMultiplier={1.2}>{initials(name)}</Text>
    </View>
  );
}

/** A grey box holding a list of rows with thin lines between them. */
export const RowGroup = ({ children }: PropsWithChildren) => <View style={styles.group}>{children}</View>;

type RowProps = { label: string; value?: string; onPress?: () => void; last?: boolean };

/** Opens something when pressable. Without onPress or a value it is marked "Coming soon". */
export function Row({ label, value, onPress, last }: RowProps) {
  const right = value ?? (onPress ? undefined : 'Coming soon');
  const inner = (
    <>
      <Text style={[styles.rowLabel, !onPress && { color: Colors.muted }]}>{label}</Text>
      {right ? <Text style={[Type.detail, styles.rowValue]}>{right}</Text> : <Icon name="forward" />}
    </>
  );
  const style = [styles.row, !last && styles.rowLine];
  if (!onPress) return <View style={style} accessible>{inner}</View>;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={style}>
      {inner}
    </PressableScale>
  );
}

export const Card = ({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) => (
  <View style={[styles.card, style]}>{children}</View>
);

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  footer: { marginTop: 'auto', paddingTop: 20, gap: 4 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  iconButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.pill, alignItems: 'center', justifyContent: 'center' },
  title: { paddingTop: 20, paddingHorizontal: 8, gap: 4 },
  button: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  primary: { height: 60, borderRadius: 30, backgroundColor: Colors.ink },
  outline: { height: 60, borderRadius: 30, backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.ink },
  text: { height: 44 },
  off: { backgroundColor: Colors.empty, borderColor: Colors.empty },
  buttonText: { fontFamily: Fonts.strong, fontSize: 16 },
  checkRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, backgroundColor: Colors.pill },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, borderWidth: 2, borderColor: Colors.empty },
  optionOn: { borderColor: Colors.ink, backgroundColor: Colors.butterTint },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  switchCard: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.mist, gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switch: { width: 54, height: 32, padding: 3, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: Colors.ink },
  avatar: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: Fonts.heading, fontSize: 32, color: Colors.ink },
  group: { backgroundColor: Colors.mist, borderRadius: 22, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 50, paddingVertical: 10 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: Colors.hairline },
  rowLabel: { fontFamily: Fonts.medium, fontSize: 16, lineHeight: 22, color: Colors.ink, flexShrink: 1 },
  rowValue: { flexShrink: 0, textAlign: 'right' },
  card: { backgroundColor: Colors.mist, borderRadius: 24, paddingVertical: 16, paddingHorizontal: 18, gap: 8 },
});
