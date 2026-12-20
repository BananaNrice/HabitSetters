// The sheet the coach sees after tapping Nudge: a friendly note to edit, then Send nudge.
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sheetIn } from '@/constants/motion';
import { Colors, Type } from '@/constants/theme';
import { NUDGE_MAX, nudgeText } from '@/lib/nudges';

import { Field } from './field';
import { Body, Button, Heading } from './ui';

type Props = {
  /** The member being nudged, or null when the sheet is closed. */
  member: { id: string; name: string } | null;
  onSend: (memberId: string, note: string) => Promise<void>;
  onClose: () => void;
};

export function NudgeSheet({ member, onSend, onClose }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={member !== null} transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <Animated.View entering={FadeIn.duration(200)} style={[styles.scrim, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          {/* A new key for each member starts the note fresh. */}
          {member ? <NudgeForm key={member.id} member={member} onSend={onSend} onClose={onClose} /> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function NudgeForm({ member, onSend, onClose }: Omit<Props, 'member'> & { member: { id: string; name: string } }) {
  const [note, setNote] = useState(() => nudgeText(member.name));
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');

  const send = async () => {
    if (!note.trim()) return;
    setSending(true);
    setProblem('');
    try {
      await onSend(member.id, note);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The nudge did not send. Try again.');
      setSending(false);
    }
  };

  return (
    <Animated.View accessibilityViewIsModal entering={sheetIn()} style={styles.sheet}>
      <Heading>Nudge {member.name.trim().split(/\s+/)[0]}</Heading>
      <Body style={{ color: Colors.ink }}>They get a notification with your note, and it stays in your chat with them.</Body>
      <Field label="Your note" value={note} onChangeText={setNote} multiline maxLength={NUDGE_MAX} problem={problem} style={styles.input} />
      <Text style={[Type.label, styles.count]}>
        {note.length} / {NUDGE_MAX}
      </Text>
      <Button label="Send nudge" loading={sending} disabled={!note.trim()} onPress={send} />
      <Button label="Cancel" variant="text" disabled={sending} onPress={onClose} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrim: { flex: 1, justifyContent: 'flex-end', padding: 20, backgroundColor: Colors.scrim },
  sheet: { backgroundColor: Colors.gold, borderRadius: 32, paddingTop: 28, paddingHorizontal: 24, paddingBottom: 14, gap: 12 },
  input: { backgroundColor: Colors.white },
  count: { alignSelf: 'flex-end', color: Colors.ink, marginTop: -6 },
});
