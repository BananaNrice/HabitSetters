// Shows the coach's **bold** and ==highlighted== words, and the field the coach writes them in.
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { Colors, Fonts, Type } from '@/constants/theme';
import { hasMarks, parseRichText, plainText, toggleMark, type Mark, type Selection } from '@/lib/rich-text';

import { Field } from './field';
import { PressableScale } from './pressable-scale';

type TextProps = { text: string; style?: StyleProp<TextStyle>; numberOfLines?: number };

/** Text with the coach's bold and highlight. Screen readers hear the plain words. */
export function RichText({ text, style, numberOfLines }: TextProps) {
  return (
    <Text style={style} numberOfLines={numberOfLines} accessibilityLabel={plainText(text)}>
      {parseRichText(text).map((span, i) => (
        <Text key={i} style={[span.bold && styles.bold, span.highlight && styles.highlight]}>
          {span.text}
        </Text>
      ))}
    </Text>
  );
}

type FieldProps = { label: string; placeholder: string; value: string; onChangeText: (text: string) => void; maxLength: number };

/** A message field with Bold and Highlight buttons, and a preview once anything is marked. */
export function RichTextField({ label, placeholder, value, onChangeText, maxLength }: FieldProps) {
  const [selection, setSelection] = useState<Selection>({ start: value.length, end: value.length });
  // Set only right after a button press, so the words just marked stay selected.
  const [forced, setForced] = useState<Selection | undefined>(undefined);
  const [hint, setHint] = useState('');

  function apply(mark: Mark) {
    const next = toggleMark(value, selection, mark);
    if (next.text.length > maxLength) {
      setHint('That would make the message too long.');
      return;
    }
    setHint(selection.start === selection.end ? 'Type between the marks, or select words first and tap again.' : '');
    onChangeText(next.text);
    setSelection(next.selection);
    setForced(next.selection);
  }

  return (
    <View style={styles.wrap}>
      <Field
        label={label}
        placeholder={placeholder}
        value={value}
        onChangeText={(text) => {
          setHint('');
          onChangeText(text);
        }}
        multiline
        maxLength={maxLength}
        selection={forced}
        onSelectionChange={(e) => {
          setSelection(e.nativeEvent.selection);
          setForced(undefined);
        }}
      />
      <View style={styles.bar}>
        <FormatButton label="Bold" sample={<Text style={styles.bold}>B</Text>} onPress={() => apply('bold')} />
        <FormatButton label="Highlight" sample={<Text style={[styles.bold, styles.highlight]}> H </Text>} onPress={() => apply('highlight')} />
        <Text style={[Type.detail, styles.tip]}>Select words, then tap.</Text>
      </View>
      {hint ? <Text style={Type.detail}>{hint}</Text> : null}
      {hasMarks(value) ? (
        <View style={styles.preview}>
          <Text style={Type.label}>How members see it</Text>
          <RichText text={value} style={Type.body} />
        </View>
      ) : null}
    </View>
  );
}

function FormatButton({ label, sample, onPress }: { label: string; sample: ReactNode; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.button}>
      <Text style={styles.sample}>{sample}</Text>
      <Text style={Type.small}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  bold: { fontFamily: Fonts.strong, color: Colors.ink },
  highlight: { backgroundColor: Colors.highlight, color: Colors.ink },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  button: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, backgroundColor: Colors.pill },
  sample: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.ink },
  tip: { flexShrink: 1 },
  preview: { gap: 6, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: Colors.hairline, backgroundColor: Colors.white },
});
