import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { popIn } from '@/constants/motion';
import { Colors, Fonts, Type } from '@/constants/theme';

import { Icon } from './icons';

type Props = TextInputProps & {
  label: string;
  value: string;
  /** What is wrong with the value, or '' when it is fine. Leave out to skip checking. */
  error?: string;
  helper?: string;
  ok?: string;
  /** A message from outside the field, such as a failed log-in. */
  problem?: string;
  strength?: number;
  /** Keeps the label for screen readers but does not show it. */
  hideLabel?: boolean;
};

export function Field({ label, value, error, helper, ok, problem, strength, hideLabel, style, onBlur, onFocus, ...props }: Props) {
  const [focused, setFocused] = useState(false);
  const [left, setLeft] = useState(false);
  const [settled, setSettled] = useState(value);

  // Wait for a pause in typing before judging the value.
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300);
    return () => clearTimeout(timer);
  }, [value]);

  const checked = error !== undefined && (settled === value || left);
  const wrong = problem || (checked && value ? error : left && !value && error ? 'This field is required' : '');
  const valid = checked && !!value && !error && !problem;
  const message = wrong || (valid ? ok : helper);
  const color = wrong ? Colors.error : valid ? Colors.success : Colors.muted;

  const shake = useSharedValue(0);
  useEffect(() => {
    if (wrong) shake.set(withSequence(...[-4, 4, -2, 0].map((x) => withTiming(x, { duration: 80 }))));
  }, [wrong, shake]);
  const shaking = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));

  return (
    <View>
      {!hideLabel && <Text style={[Type.label, styles.label]}>{label}</Text>}
      <Animated.View style={[styles.ring, focused && styles.ringOn, shaking]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={Colors.line}
          value={value}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            setLeft(true);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            props.multiline && styles.multiline,
            valid && { borderColor: Colors.valid, paddingRight: 48 },
            !!wrong && { borderColor: Colors.error },
            style,
          ]}
        />
        {valid && !props.multiline && (
          <Animated.View entering={popIn()} style={styles.badge}>
            <Icon name="check" size={14} color={Colors.white} weight={3} />
          </Animated.View>
        )}
      </Animated.View>
      {strength !== undefined && !!value && (
        <View style={styles.bars}>
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={[styles.bar, i <= Math.max(1, strength) && { backgroundColor: strength <= 1 ? Colors.error : strength === 2 ? Colors.gold : Colors.success }]}
            />
          ))}
        </View>
      )}
      {!!message && (
        <Animated.Text key={message} entering={FadeIn.duration(240)} accessibilityLiveRegion="polite" style={[Type.detail, styles.message, { color }]}>
          {message}
        </Animated.Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 5 },
  ring: { borderRadius: 19, padding: 3, margin: -3, borderWidth: 0 },
  ringOn: { backgroundColor: 'rgba(233, 185, 54, 0.6)' },
  input: { height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.field, paddingHorizontal: 16, fontFamily: Fonts.body, fontSize: 16, color: Colors.ink },
  multiline: { height: 104, paddingTop: 14, paddingBottom: 14, lineHeight: 24, textAlignVertical: 'top' },
  badge: { position: 'absolute', right: 17, top: 17, width: 24, height: 24, borderRadius: 12, backgroundColor: Colors.valid, alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', gap: 6, paddingTop: 10 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.empty },
  message: { paddingTop: 8 },
});
