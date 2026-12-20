// Coach only: reports from private chats between members. The coach can't read those chats, so
// each report shows the copy of the messages the member chose to share when they reported.
// The coach can delete the reported messages, remove the member from the community, or dismiss.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { SkeletonGroup, SkeletonRow } from '@/components/skeleton';
import { Button, Detail, Heading, Logo, Screen, TopBar } from '@/components/ui';
import { Colors, Fonts, Type } from '@/constants/theme';
import { clockTime, dayLine } from '@/lib/chat-logic';
import { dismissChatReport, loadChatReports, removeReportedMessages, type ChatReport } from '@/lib/chat-reports';
import { removeMember, REMOVE_WARNING } from '@/lib/moderation';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';

export default function ChatReports() {
  const { isCoach, loading } = useStacks();
  const [reports, setReports] = useState<ChatReport[] | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase || !isCoach) return;
    try {
      setReports(await loadChatReports(supabase));
      setProblem('');
    } catch {
      setProblem('Could not load reports. Check your connection.');
    }
  }, [isCoach]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  async function act(id: string, run: () => Promise<void>, failed: string) {
    setBusy(id);
    try {
      await run();
      await refresh();
    } catch {
      setProblem(failed);
    } finally {
      setBusy(null);
    }
  }

  function deleteMessages(r: ChatReport) {
    Alert.alert('Delete these messages?', 'They disappear from the chat for both members. The report is closed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void act(r.id, () => removeReportedMessages(supabase!, r.id), 'Could not delete those messages.') },
    ]);
  }

  function remove(r: ChatReport) {
    Alert.alert(`Remove ${r.memberName}?`, REMOVE_WARNING, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          void act(
            r.id,
            async () => {
              await removeMember(supabase!, r.memberId);
              await dismissChatReport(supabase!, r.id);
            },
            'Could not remove that member.',
          ),
      },
    ]);
  }

  function dismiss(r: ChatReport) {
    void act(r.id, () => dismissChatReport(supabase!, r.id), 'Could not dismiss that report.');
  }

  return (
    <Screen>
      <TopBar onBack={() => (router.canGoBack() ? router.back() : router.replace('/admin-messages'))} right={<Logo size={40} />} />
      <View style={styles.title}>
        <Heading>Reported chats.</Heading>
        <Text style={[Type.body, { marginTop: 8 }]}>
          A member shared these messages when they reported them. You are not told who reported. Try to act within 24 hours.
        </Text>
      </View>

      {problem ? <Detail style={styles.problem}>{problem}</Detail> : null}

      {!loading && !isCoach ? <Text style={[Type.body, styles.empty]}>Only a coach can see reports.</Text> : null}

      {isCoach && reports === null && !problem ? (
        <SkeletonGroup label="Loading reports" style={styles.list}>
          {[0, 1].map((i) => <SkeletonRow key={i} />)}
        </SkeletonGroup>
      ) : null}

      {reports && reports.length === 0 ? <Text style={[Type.body, styles.empty]}>Nothing reported. Reports from private chats show up here.</Text> : null}

      <View style={styles.list}>
        {(reports ?? []).map((r) => {
          const first = r.memberName.split(' ')[0];
          return (
            <View key={r.id} style={styles.card}>
              <Text style={Type.title}>{r.memberName}</Text>
              <Text style={Type.detail}>Reported {dayLine(r.createdAt).toLowerCase()}, {clockTime(r.createdAt)}{r.memberRemoved ? ' · Already removed' : ''}</Text>
              {r.reason ? <Text style={[Type.body, styles.reason]}>“{r.reason}”</Text> : null}
              <View style={styles.messages}>
                {r.messages.length === 0 ? (
                  <Text style={Type.detail}>No messages were included. The messages may have been deleted.</Text>
                ) : (
                  r.messages.map((m) => (
                    <View key={m.id} style={styles.bubble}>
                      <Text style={styles.bubbleText} selectable>{m.body}</Text>
                      <Text style={styles.meta}>{dayLine(m.at)} · {clockTime(m.at)}</Text>
                    </View>
                  ))
                )}
              </View>
              <View style={styles.actions}>
                {r.messages.length > 0 ? (
                  <Button label="Delete these messages" variant="outline" disabled={busy !== null} loading={busy === r.id} onPress={() => deleteMessages(r)} />
                ) : null}
                {!r.memberRemoved ? <Button label={`Remove ${first} from the community`} danger variant="text" disabled={busy !== null} onPress={() => remove(r)} /> : null}
                <Button label="Dismiss report" variant="text" disabled={busy !== null} onPress={() => dismiss(r)} />
              </View>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { paddingTop: 18, paddingHorizontal: 8 },
  problem: { marginTop: 12, color: Colors.error, textAlign: 'center' },
  empty: { marginTop: 24, paddingHorizontal: 8 },
  list: { marginTop: 18, gap: 14 },
  card: { padding: 16, borderRadius: 20, backgroundColor: Colors.mist, gap: 4 },
  reason: { marginTop: 6 },
  messages: { marginTop: 10, gap: 6 },
  bubble: { alignSelf: 'flex-start', maxWidth: '90%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: Colors.white },
  bubbleText: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 22, color: Colors.ink },
  meta: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.muted, marginTop: 4 },
  actions: { marginTop: 10, gap: 4 },
});
