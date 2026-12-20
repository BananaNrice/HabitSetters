// One conversation, opened from the chat list or a push. Works the same for both people:
// newest messages at the bottom, runs of bubbles with the time under the last one, a day line,
// "Seen" when the other person has read your last message, and live updates. Either person can
// send a photo (from the library or the camera) or a file such as a PDF, up to 10 MB.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { Alert, FlatList, KeyboardAvoidingView, Linking, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChatAttachmentView } from '@/components/chat-attachment';
import { Icon } from '@/components/icons';
import { PersonAvatar } from '@/components/person-avatar';
import { PressableScale } from '@/components/pressable-scale';
import { Skeleton } from '@/components/skeleton';
import { IconButton } from '@/components/ui';
import { Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { blockMember } from '@/lib/blocks';
import { deleteChatMessage, loadConversation, loadPeerReadAt, loadPeople, markChatRead, sendChatMessage } from '@/lib/chat';
import { pickChatFile, pickChatPhoto, removeChatFiles, uploadChatAttachment, type PickedAttachment } from '@/lib/chat-files';
import {
  clockTime, COACH_PEER, dayLine, fileSizeText, isMine, layoutMessages, mergeMessages, messagePreview, seenMessageId, threadKey, usesCoachTable,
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
  const [picked, setPicked] = useState<PickedAttachment | null>(null);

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

  async function deliver(message: ChatMessage, file?: PickedAttachment) {
    if (!supabase) return;
    const client = supabase;
    const show = (next: ChatMessage) => setPending((all) => [next, ...all.filter((m) => m.id !== message.id)]);
    show(message);
    // Upload the photo or file first. Once it is uploaded, a retry sends the same file again.
    const upload = async (): Promise<ChatMessage> => {
      if (!file || !message.attachment || message.attachment.path) return message;
      const uploaded = await uploadChatAttachment(client, me, file);
      const next = { ...message, attachment: { ...uploaded, localUri: file.localUri } };
      show(next);
      return next;
    };
    let outgoing: ChatMessage = message;
    try {
      outgoing = await upload();
      const saved = await sendChatMessage(client, me, peer, isCoach, outgoing.body, outgoing.attachment);
      // Keep showing the photo from this phone, so it doesn't load again.
      const localUri = outgoing.attachment?.localUri;
      const shownSaved = saved.attachment && localUri ? { ...saved, attachment: { ...saved.attachment, localUri } } : saved;
      setPending((all) => all.filter((m) => m.id !== message.id));
      setServer((all) => [shownSaved, ...(all ?? []).filter((m) => m.id !== saved.id)]);
      setProblem('');
    } catch {
      const failed: ChatMessage = { ...outgoing, status: 'failed' };
      setPending((all) => all.map((m) => (m.id === message.id ? failed : m)));
    }
  }

  // The file chosen for each message still sending, so a retry can upload it.
  const [files, setFiles] = useState<Record<string, PickedAttachment>>({});

  function send() {
    const body = draft.trim();
    if ((!body && !picked) || !ready) return;
    const id = `local-${Date.now()}`;
    const file = picked;
    setDraft('');
    setPicked(null);
    tap();
    if (file) setFiles((all) => ({ ...all, [id]: file }));
    const attachment = file ? { path: '', kind: file.kind, name: file.name, type: file.type, size: file.size, localUri: file.localUri } : undefined;
    deliver({ id, senderId: me, body, createdAt: new Date().toISOString(), status: 'sending', attachment }, file ?? undefined);
  }

  async function choose(source: 'library' | 'camera' | 'file') {
    try {
      const chosen = source === 'file' ? await pickChatFile() : await pickChatPhoto(source);
      if (chosen) setPicked(chosen);
    } catch (e) {
      const reason = e instanceof Error ? e.message : '';
      if (reason === 'camera-denied') {
        Alert.alert('Camera access is off', 'To take a photo, allow HABITSETTERS to use the camera in your phone’s Settings.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings().catch(() => undefined) },
        ]);
      } else {
        Alert.alert('Unable to add this', reason || 'Please try again.');
      }
    }
  }

  function attach() {
    Alert.alert('Add to your message', 'Photos and files up to 10 MB. PDF, Word, Excel, PowerPoint, text and CSV files are accepted.', [
      { text: 'Photo library', onPress: () => void choose('library') },
      { text: 'Take a photo', onPress: () => void choose('camera') },
      { text: 'Choose a file', onPress: () => void choose('file') },
      { text: 'Cancel', style: 'cancel' },
    ]);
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
    Alert.alert(`Block ${name}?`, 'Neither of you will be able to message the other, this chat will be hidden and you will no longer see their posts. They will not be notified. You can unblock them at any time in Settings.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: () => void block() },
    ]);
  }

  /** Reports one message, or with no id the last few messages they sent you. */
  function report(messageId: string | null) {
    Alert.alert(
      messageId ? 'Report this message?' : `Report ${name}?`,
      messageId
        ? 'Coach Cher will be notified and will receive a copy of this message, including any photo or file, so she can review it. Your name will not be shared with her.'
        : `Coach Cher will be notified and will receive a copy of the last ${REPORTED_LATEST} messages ${first} sent you, including any photos or files, so she can review them. Your name will not be shared with her.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Report',
          style: 'destructive',
          onPress: async () => {
            if (!supabase) return;
            try {
              await reportChat(supabase, peer, messageId);
              Alert.alert('Report sent', `Thank you. Coach Cher has been notified and will review it. You can also block ${first} so that neither of you can message the other.`, [
                { text: 'Not now', style: 'cancel' },
                { text: `Block ${first}`, style: 'destructive', onPress: () => void block() },
              ]);
            } catch {
              setProblem('Your report could not be sent. Please try again.');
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
        { text: 'Try again', onPress: () => deliver({ ...m, status: 'sending', createdAt: new Date().toISOString() }, files[m.id]) },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setPending((all) => all.filter((p) => p.id !== m.id));
            // A file uploaded for a message that never sent is removed too.
            if (supabase && m.attachment?.path) removeChatFiles(supabase, [m.attachment.path]).catch(() => undefined);
          },
        },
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
    Alert.alert('Delete this message?', m.attachment ? 'The message and its attachment will be deleted for both of you.' : 'The message will be deleted for both of you.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!supabase) return;
          setServer((all) => (all ?? []).filter((x) => x.id !== m.id));
          try {
            await deleteChatMessage(supabase, peer, isCoach, m);
          } catch {
            setProblem('The message could not be deleted. Please try again.');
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
            renderItem={({ item }) => <Bubble message={item} from={item.mine ? 'you' : first} seen={item.id === seenId} hasOptions={item.mine || memberChat} onLongPress={() => options(item)} />}
          />
        )}

        {picked ? (
          <View style={styles.picked}>
            {picked.kind === 'photo' ? (
              <Image source={{ uri: picked.localUri }} style={styles.pickedPhoto} accessibilityLabel="Photo to send" />
            ) : (
              <View style={styles.pickedIcon}>
                <Icon name="document" size={22} color={Colors.ink} />
              </View>
            )}
            <View style={styles.flex}>
              <Text numberOfLines={1} style={Type.title}>{picked.kind === 'photo' ? 'Photo' : picked.name}</Text>
              <Text style={Type.detail}>{fileSizeText(picked.size)} · Sends with your message</Text>
            </View>
            <PressableScale accessibilityRole="button" accessibilityLabel="Remove attachment" hitSlop={8} onPress={() => setPicked(null)} style={styles.pickedRemove}>
              <Icon name="close" size={18} color={Colors.ink} />
            </PressableScale>
          </View>
        ) : null}

        <View style={styles.composer}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Add a photo or file"
            disabled={!ready}
            onPress={attach}
            style={styles.attach}>
            <Icon name="plus" size={22} color={Colors.ink} />
          </PressableScale>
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
            disabled={(!draft.trim() && !picked) || !ready}
            onPress={send}
            style={[styles.send, ((!draft.trim() && !picked) || !ready) && { backgroundColor: Colors.disabled }]}>
            <Icon name="send" size={22} color={Colors.white} />
          </PressableScale>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Bubble({ message: m, from, seen, hasOptions, onLongPress }: { message: Shown; from: string; seen: boolean; hasOptions: boolean; onLongPress: () => void }) {
  const status = m.status === 'sending' ? 'Sending…' : m.status === 'failed' ? 'Not sent. Tap to try again.' : seen ? 'Seen' : '';
  return (
    <View style={m.startOfRun ? styles.runStart : undefined}>
      {m.newDay ? <Text style={styles.day}>{dayLine(m.createdAt)}</Text> : null}
      <PressableScale
        accessibilityRole="text"
        accessibilityLabel={`${m.mine ? 'You' : 'They'} said ${messagePreview(m.body, m.attachment?.kind)}, ${clockTime(m.createdAt)}${status ? `, ${status}` : ''}`}
        accessibilityHint={hasOptions ? (m.mine ? 'Long press for options' : 'Long press to report or block') : undefined}
        onPress={m.status === 'failed' ? onLongPress : undefined}
        onLongPress={onLongPress}
        style={[
          styles.bubble,
          m.mine ? styles.mine : styles.theirs,
          m.endOfRun && (m.mine ? styles.mineTail : styles.theirsTail),
          m.attachment && styles.withAttachment,
          m.status === 'sending' && styles.sending,
        ]}>
        {m.attachment ? <ChatAttachmentView attachment={m.attachment} from={from} onLongPress={onLongPress} /> : null}
        {m.body.trim() ? <Text style={[styles.bubbleText, m.attachment && styles.caption]} selectable>{m.body}</Text> : null}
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.hairline },
  headerText: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontFamily: Fonts.section, fontSize: 18, color: Colors.ink, flexShrink: 1 },
  coachTag: { overflow: 'hidden', backgroundColor: Colors.gold, color: Colors.ink, fontFamily: Fonts.strong, fontSize: 13, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 8 },
  problem: { ...Type.detail, color: Colors.error, paddingHorizontal: 20, paddingTop: 8 },
  list: { paddingHorizontal: 16, paddingVertical: 12, flexGrow: 1 },
  runStart: { marginTop: 10 },
  day: { alignSelf: 'center', fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: Colors.muted, marginTop: 14, marginBottom: 8 },
  bubble: { maxWidth: '80%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20, marginTop: 3 },
  theirs: { alignSelf: 'flex-start', backgroundColor: Colors.pill },
  mine: { alignSelf: 'flex-end', backgroundColor: Colors.gold },
  theirsTail: { borderBottomLeftRadius: 6 },
  mineTail: { borderBottomRightRadius: 6 },
  sending: { opacity: 0.6 },
  bubbleText: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 22, color: Colors.ink },
  meta: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.muted, marginTop: 4, marginHorizontal: 6 },
  metaMine: { alignSelf: 'flex-end' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, gap: 8, transform: [{ scaleY: -1 }] },
  emptyText: { textAlign: 'center' },
  skeleton: { flex: 1, justifyContent: 'flex-end', gap: 10, paddingHorizontal: 16, paddingBottom: 16 },
  flex: { flex: 1 },
  withAttachment: { padding: 6 },
  caption: { paddingHorizontal: 8, paddingTop: 6, paddingBottom: 2 },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, marginTop: 6, padding: 8, borderRadius: 18, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.hairline },
  pickedPhoto: { width: 48, height: 48, borderRadius: 10 },
  pickedIcon: { width: 48, height: 48, borderRadius: 10, backgroundColor: Colors.mist, alignItems: 'center', justifyContent: 'center' },
  pickedRemove: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.mist, alignItems: 'center', justifyContent: 'center' },
  attach: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, padding: 6, marginHorizontal: 12, marginTop: 6, marginBottom: 8, borderRadius: 28, backgroundColor: Colors.field, borderWidth: 1.5, borderColor: Colors.hairline },
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 12, paddingTop: 11, paddingBottom: 11, fontFamily: Fonts.body, fontSize: 16, color: Colors.ink },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
});
