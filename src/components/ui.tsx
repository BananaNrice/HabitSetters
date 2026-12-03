import type { PropsWithChildren } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';

export function Screen({ children, background = Colors.white }: PropsWithChildren<{ background?: string }>) {
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: background }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export const Heading = ({ children }: PropsWithChildren) => (
  <Text accessibilityRole="header" style={styles.heading}>{children}</Text>
);

export const Section = ({ children }: PropsWithChildren) => (
  <Text accessibilityRole="header" style={styles.section}>{children}</Text>
);

export const Body = ({ children }: PropsWithChildren) => <Text style={styles.body}>{children}</Text>;

type ButtonProps = { label: string; onPress: () => void; disabled?: boolean; outline?: boolean };

export function Button({ label, onPress, disabled, outline }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        outline && styles.buttonOutline,
        disabled && styles.buttonDisabled,
        pressed && styles.pressed,
      ]}>
      <Text style={[styles.buttonText, outline && { color: Colors.ink }, disabled && { color: Colors.muted }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={Colors.line}
        {...props}
        style={[styles.input, !!error && { borderColor: Colors.error }]}
      />
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </View>
  );
}

type CheckboxProps = { checked: boolean; onToggle: () => void; label: string };

export function Checkbox({ checked, onToggle, label }: CheckboxProps) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onToggle} style={styles.checkRow}>
      <View style={[styles.box, checked && { backgroundColor: Colors.ink }]}>
        {checked && <Text style={styles.tick}>✓</Text>}
      </View>
      <Text style={styles.checkLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, padding: 20, gap: 14 },
  heading: { fontFamily: Fonts.heading, fontSize: 32, lineHeight: 38, letterSpacing: -1, color: Colors.ink },
  section: { fontFamily: Fonts.section, fontSize: 20, lineHeight: 26, color: Colors.ink },
  body: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, color: Colors.ink },
  button: { minHeight: 60, borderRadius: 30, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonOutline: { backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.ink },
  buttonDisabled: { backgroundColor: Colors.empty, borderColor: Colors.empty },
  buttonText: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.white },
  pressed: { opacity: 0.8 },
  field: { gap: 6 },
  label: { fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: Colors.muted },
  input: { height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.field, paddingHorizontal: 16, fontFamily: Fonts.body, fontSize: 16, color: Colors.ink },
  error: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 20, color: Colors.error },
  checkRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  tick: { color: Colors.gold, fontSize: 14, fontWeight: '700' },
  checkLabel: { flex: 1, fontFamily: Fonts.body, fontSize: 14, lineHeight: 20, color: Colors.ink },
});
