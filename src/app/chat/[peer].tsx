// One conversation, opened from the chat list or a push. Works the same for both people:
// newest messages at the bottom, runs of bubbles with the time under the last one, a day line,
// "Seen" when the other person has read your last message, and live updates.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icons';
import { PersonAvatar } from '@/components/person-avatar';
import { PressableScale } from '@/components/pressable-scale';
import { Skeleton } from '@/components/skeleton';
import { IconButton } from '@/components/ui';
import { CardShadow, Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { blockMember } from '@/lib/blocks';
import { deleteChatMessage, loadConversation, loadPeerReadAt, loadPeople, markChatRead, sendChatMessage } from '@/lib/chat';
import {
  clockTime, COACH_PEER, dayLine, isMine, layoutMessages, mergeMessages, seenMessageId, threadKey, usesCoachTable,
  type ChatMessage, type Shown,
} from '@/lib/chat-logic';
import { reportChat, REPORTED_LATEST } from '@/lib/chat-reports';
import { useDraft } from '@/lib/drafts';
import { tap } from '@/lib/haptics';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';
import { useLive, type LiveTable } from '@/lib/use-live';

export default function Conversation() {
  const params = useLocalSearchParams<{ peer: string; name?: string }>();
  const peer = String(params.peer ?? '');
  const { user } = useAuth();
  const { isCoach, loading: rolesLoading } = useStacks();
  const me = user?.id ?? '';
  const ready = Boolean(me && peer && !rolesLoading);
  const thread = ready ? threadKey(me, peer, isCoach) : '';
  const coachChat = !isCoach && peer === COACH_PEER;
  // A push tap opens the chat without a name, so look it up.
  const [lookedUp, setLookedUp] = useState('');
  useEffect(() => {
    if (params.name || coachChat || !ready || !supabase) return;
    let live = true;
    loadPeople(supabase, me, isCoach)
      .then((people) => {
        const found = people.find((p) => p.peer === peer);
        if (live && found) setLookedUp(found.name);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [params.name, coachChat, ready, me, peer, isCoach]);
  const name = params.name || (coachChat ? 'Coach' : lookedUp || 'Chat');
  const first = name.split(' ')[0];
  // A chat between two members can be reported and blocked. Chats with the coach can't.
  const memberChat = ready && !isCoach && !coachChat;

  const [server, setServer] = useState<ChatMessage[] | null>(null);
  const [pending, setPending] = useState<ChatMessage[]>([]);
  const [peerReadAt, setPeerReadAt] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [draft, setDraft] = useDraft(`chat:${me}:${peer}`);

  const refresh = useCallback(async () => {
    if (!supabase || !ready) return;
    try {
      const [messages, readAt] = await Promise.all([loadConversation(supabase, me, peer, isCoach), loadPeerReadAt(supabase, me, thread)]);
      setServer(messages);
      setPeerReadAt(readAt);
      setProblem('');
      markChatRead(supabase, thread).catch(() => undefined);
    } catch {
      setProblem('Could not load messages. Check your connection.');
    }
  }, [ready, me, peer, isCoach, thread]);

  // Live: new or removed messages in this chat, and the other person reading it.
  const coachTable = usesCoachTable(peer, isCoach);
  const live: LiveTable[] = ready
    ? [
        coachTable
          ? { table: 'direct_messages', filter: `member_id=eq.${isCoach ? peer : me}` }
          : { table: 'member_messages', filter: `recipient_id=eq.${me}` },
        { table: 'chat_reads', filter: `thread=eq.${thread}` },
      ]
    : [];
  useLive(ready ? `chat:${thread}` : '', live, refresh);

  useFocusEffect(
    useCallback(() => {
      refresh();
      // A slow backup in case live updates are not getting through.
      const timer = setInterval(refresh, 20000);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  const messages = useMemo(() => mergeMessages(server ?? [], pending), [server, pending]);
  const shown = useMemo(() => layoutMessages(messages, (m) => isMine(m, me, peer, isCoach)), [messages, me, peer, isCoach]);
  const seenId = seenMessageId(shown, peerReadAt);

  async function deliver(message: ChatMessage) {
    if (!supabase) return;
    setPending((all) => [message, ...all.filter((m) => m.id !== message.id)]);
    try {
      const saved = await sendChatMessage(supabase, me, peer, isCoach, message.body);
      setPending((all) => all.filter((m) => m.id !== message.id));
      setServer((all) => [saved, ...(all ?? []).filter((m) => m.id !== saved.id)]);
      setProblem('');
    } catch {
      setPending((all) => all.map((m) => (m.id === message.id ? { ...m, status: 'failed' } : m)));
    }
  }

  function send() {
    const body = draft.trim();
    if (!body || !ready) return;
    setDraft('');
    tap();
    deliver({ id: `local-${Date.now()}`, senderId: me, body, createdAt: new Date().toISOString(), status: 'sending' });
  }

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace('/community');
  }

  async function block() {
    if (!supabase) return;
    try {
      await blockMember(supabase, peer);
      leave();
    } catch {
      setProblem('Could not block that member. Try again.');
    }
  }

  function confirmBlock() {
    Alert.alert(`Block ${name}?`, 'Neither of you can message the other, this chat is hidden and you won’t see their posts. They are not told. You can unblock them in Settings.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: () => void block() },
    ]);
  }

  /** Reports one message, or with no id the last few messages they sent you. */
  function report(messageId: string | null) {
    Alert.alert(
      messageId ? 'Report this message?' : `Report ${name}?`,
      messageId
        ? 'Your coach will see this message so they can look into it. They will not see that it was you.'
        : `Your coach will see the last ${REPORTED_LATEST} messages ${first} sent you so they can look into it. They will not see that it was you.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Report',
          style: 'destructive',
          onPress: async () => {
            if (!supabase) return;
            try {
              await reportChat(supabase, peer, messageId);
              Alert.alert('Thank you', `Your coach has been told and will look at it. You can also block ${first} so neither of you can message the other.`, [
                { text: 'Not now', style: 'cancel' },
                { text: `Block ${first}`, style: 'destructive', onPress: () => void block() },
              ]);
            } catch {
              setProblem('Could not send that report. Try again.');
            }
          },
        },
      ],
    );
  }

  function menu() {
    const theirs = messages.some((m) => m.senderId === peer);
    Alert.alert(name, undefined, [
      ...(theirs ? [{ text: `Report ${first}`, onPress: () => report(null) }] : []),
      { text: `Block ${first}`, style: 'destructive' as const, onPress: confirmBlock },
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  function options(m: Shown) {
    if (m.status === 'failed') {
      Alert.alert('Message not sent', undefined, [
        { text: 'Try again', onPress: () => deliver({ ...m, status: 'sending', createdAt: new Date().toISOString() }) },
        { text: 'Delete', style: 'destructive', onPress: () => setPending((all) => all.filter((p) => p.id !== m.id)) },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }
    if (!m.mine && memberChat && !m.status && m.senderId === peer) {
      Alert.alert('Message options', undefined, [
        { text: 'Report this message', onPress: () => report(m.id) },
        { text: `Block ${first}`, style: 'destructive', onPress: confirmBlock },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }
    if (!m.mine || m.status || m.senderId !== me) return;
    Alert.alert('Delete this message?', 'It disappears for both of you.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!supabase) return;
          setServer((all) => (all ?? []).filter((x) => x.id !== m.id));
          try {
            await deleteChatMessage(supabase, peer, isCoach, m.id);
          } catch {
            setProblem('Could not delete that message.');
            refresh();
          }
        },
      },
    ]);
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.fill}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <IconButton icon="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/community'))} />
          <PersonAvatar peer={peer} name={name} isCoach={coachChat} size={40} ring />
          <View style={styles.headerText}>
            <View style={styles.nameRow}>
              <Text numberOfLines={1} style={styles.name}>{name}</Text>
              {coachChat ? <Text style={styles.coachTag}>Coach</Text> : null}
            </View>
            <Text style={Type.detail}>{coachChat ? 'Private chat with your coach' : 'Private chat'}</Text>
          </View>
          {memberChat ? <IconButton icon="more" label={`Report or block ${name}`} onPress={menu} /> : null}
        </View>

        {problem ? <Text accessibilityRole="alert" style={styles.problem}>{problem}</Text> : null}

        {server === null && !problem ? (
          <MessagesSkeleton />
        ) : (
          <FlatList
            inverted
            style={styles.messages}
            data={shown}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}
            initialNumToRender={20}
            windowSize={11}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={Type.section}>No messages yet.</Text>
                <Text style={[Type.body, styles.emptyText]}>{coachChat ? 'Ask your coach anything. Only the two of you can see this chat.' : `Say hello to ${name.split(' ')[0]}.`}</Text>
              </View>
            }
            renderItem={({ item }) => <Bubble message={item} seen={item.id === seenId} hasOptions={item.mine || memberChat} onLongPress={() => options(item)} />}
          />
        )}

        <View style={styles.composerBar}>
          <View style={styles.composer}>
            <TextInput
              accessibilityLabel={`Message ${name}`}
              placeholder="Message"
              placeholderTextColor={Colors.line}
              value={draft}
              onChangeText={setDraft}
              maxLength={2000}
              multiline
              style={styles.input}
            />
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Send message"
              disabled={!draft.trim() || !ready}
              onPress={send}
              style={[styles.send, (!draft.trim() || !ready) && { backgroundColor: Colors.disabled }]}>
              <Icon name="send" size={22} color={Colors.white} />
            </PressableScale>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Bubble({ message: m, seen, hasOptions, onLongPress }: { message: Shown; seen: boolean; hasOptions: boolean; onLongPress: () => void }) {
  const status = m.status === 'sending' ? 'Sending…' : m.status === 'failed' ? 'Not sent. Tap to try again.' : seen ? 'Seen' : '';
  return (
    <View style={m.startOfRun ? styles.runStart : undefined}>
      {m.newDay ? (
        <View style={styles.dayPill}>
          <Text style={styles.day}>{dayLine(m.createdAt)}</Text>
        </View>
      ) : null}
      <PressableScale
        accessibilityRole="text"
        accessibilityLabel={`${m.mine ? 'You' : 'They'} said ${m.body}, ${clockTime(m.createdAt)}${status ? `, ${status}` : ''}`}
        accessibilityHint={hasOptions ? (m.mine ? 'Long press for options' : 'Long press to report or block') : undefined}
        onPress={m.status === 'failed' ? onLongPress : undefined}
        onLongPress={onLongPress}
        style={[styles.bubble, m.mine ? styles.mine : styles.theirs, m.endOfRun && (m.mine ? styles.mineTail : styles.theirsTail), m.status === 'sending' && styles.sending]}>
        <Text style={styles.bubbleText} selectable>{m.body}</Text>
      </PressableScale>
      {m.endOfRun || status ? (
        <Text style={[styles.meta, m.mine && styles.metaMine, m.status === 'failed' && { color: Colors.error }]}>
          {status && m.status ? status : `${clockTime(m.createdAt)}${status ? ` · ${status}` : ''}`}
        </Text>
      ) : null}
    </View>
  );
}

function MessagesSkeleton() {
  return (
    <View style={styles.skeleton} accessibilityLabel="Loading messages">
      {[160, 220, 120, 200, 90].map((w, i) => (
        <Skeleton key={i} width={w} height={44} radius={20} style={{ alignSelf: i % 2 ? 'flex-end' : 'flex-start' }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: Colors.white },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: Colors.white, borderBottomWidth: 1.5, borderBottomColor: Colors.hairline },
  headerText: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontFamily: Fonts.section, fontSize: 18, color: Colors.ink, flexShrink: 1 },
  coachTag: { overflow: 'hidden', backgroundColor: Colors.gold, color: Colors.ink, fontFamily: Fonts.strong, fontSize: 13, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 8 },
  problem: { ...Type.detail, color: Colors.error, paddingHorizontal: 20, paddingTop: 8 },
  // The messages sit on a soft grey so the bubbles stand out, like the cards on the feed.
  messages: { flex: 1, backgroundColor: Colors.field },
  list: { paddingHorizontal: 16, paddingVertical: 12, flexGrow: 1 },
  runStart: { marginTop: 10 },
  dayPill: { alignSelf: 'center', paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.hairline, marginTop: 14, marginBottom: 8 },
  day: { fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: Colors.muted },
  bubble: { maxWidth: '80%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20, marginTop: 3, borderWidth: 1, boxShadow: CardShadow },
  theirs: { alignSelf: 'flex-start', backgroundColor: Colors.white, borderColor: Colors.hairline },
  mine: { alignSelf: 'flex-end', backgroundColor: Colors.gold, borderColor: Colors.honey },
  theirsTail: { borderBottomLeftRadius: 6 },
  mineTail: { borderBottomRightRadius: 6 },
  sending: { opacity: 0.6 },
  bubbleText: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 22, color: Colors.ink },
  meta: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.muted, marginTop: 4, marginHorizontal: 8 },
  metaMine: { alignSelf: 'flex-end' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, gap: 8, transform: [{ scaleY: -1 }] },
  emptyText: { textAlign: 'center' },
  skeleton: { flex: 1, justifyContent: 'flex-end', gap: 10, paddingHorizontal: 16, paddingBottom: 16, backgroundColor: Colors.field },
  composerBar: { backgroundColor: Colors.white, borderTopWidth: 1.5, borderTopColor: Colors.hairline, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, padding: 6, borderRadius: 28, backgroundColor: Colors.field, borderWidth: 1.5, borderColor: Colors.hairline },
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 12, paddingTop: 11, paddingBottom: 11, fontFamily: Fonts.body, fontSize: 16, color: Colors.ink },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
});
