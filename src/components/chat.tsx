// The Community screen: the Feed, and the Individual chat between a member and the coach (a coach picks a member).
// Announcements live behind the bell on Today; the coach writes them on the admin Content page.
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts, Type } from '@/constants/theme';
import { loadThread, loadThreads, sendMessage, type Message, type Thread } from '@/lib/chat';
import { initials } from '@/lib/member-data';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { useDisplayName } from '@/lib/use-display-name';
import { useKeyboardPadding } from '@/lib/use-keyboard-padding';
import { useViewMode } from '@/lib/view-mode';

import { AdminHeader } from './admin-ui';
import { useDraft } from '@/lib/drafts';
import { Feed } from './feed';
import { Icon } from './icons';
import { PressableScale } from './pressable-scale';
import { Heading, Logo } from './ui';

type Tab = 'feed' | 'individual';
type Chatter = { memberId: string; name: string };

const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA');
const short = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
function dayLabel(iso: string) {
  const d = day(iso);
  if (d === new Date().toLocaleDateString('en-CA')) return 'Today';
  return short(iso);
}

export function Chat({ coach }: { coach: boolean }) {
  const { user } = useAuth();
  const name = useDisplayName();
  const { setAdminView } = useViewMode();
  const userId = user?.id ?? '';
  const [keyboardRef, keyboardPadding] = useKeyboardPadding();

  const [tab, setTab] = useState<Tab>('feed');
  const [thread, setThread] = useState<Message[] | null>(null);
  const [people, setPeople] = useState<{ threads: Thread[]; others: Chatter[] }>({ threads: [], others: [] });
  const [picked, setPicked] = useState<Chatter | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const scroller = useRef<{ scrollToEnd: (options?: { animated?: boolean }) => void } | null>(null);

  const active = coach ? (picked ?? (people.threads[0] ? { memberId: people.threads[0].memberId, name: people.threads[0].name } : null)) : userId ? { memberId: userId, name: 'Coach' } : null;
  const activeId = active?.memberId ?? '';
  const [draft, setDraft] = useDraft(`chat:${userId}:${activeId}`);

  const refresh = useCallback(async () => {
    if (!supabase || !userId) return;
    try {
      const found = await Promise.all([
        coach ? loadThreads(supabase, userId) : Promise.resolve(null),
        activeId ? loadThread(supabase, activeId) : Promise.resolve([] as Message[]),
      ]);
      if (found[0]) setPeople(found[0]);
      setThread(found[1]);
      setProblem('');
    } catch {
      setProblem('Could not load messages. Check your connection.');
    }
  }, [coach, userId, activeId]);

  useFocusEffect(
    useCallback(() => {
      refresh();
      const timer = setInterval(refresh, 10000);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  async function send() {
    const body = draft.trim();
    if (!body || !supabase || sending) return;
    if (tab === 'individual' && !activeId) return;
    setSending(true);
    try {
      await sendMessage(supabase, activeId, body);
      setDraft('');
      setProblem('');
      await refresh();
    } catch {
      setProblem('That did not send. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  }

  const canWrite = tab === 'individual' && Boolean(activeId);
  const empty = thread?.length === 0 && !choosing;
  const chips: Chatter[] = [
    ...people.threads.map((t) => ({ memberId: t.memberId, name: t.name })),
    ...(picked && !people.threads.some((t) => t.memberId === picked.memberId) ? [picked] : []),
  ];

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.fill}>
      <View ref={keyboardRef} collapsable={false} style={styles.fill}>
        <View style={[styles.page, { paddingBottom: 4 + keyboardPadding }]}>
          {coach ? (
            <AdminHeader name={name} onMemberView={() => setAdminView(false)} />
          ) : (
            <View style={styles.top}>
              <Logo size={36} />
              <Heading>chat.</Heading>
            </View>
          )}
          {coach ? <Heading style={styles.coachTitle}>chat.</Heading> : null}

          <View style={styles.segment} accessibilityRole="tablist">
            {(['feed', 'individual'] as const).map((id) => (
              <PressableScale
                key={id}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === id }}
                onPress={() => setTab(id)}
                style={[styles.segmentItem, tab === id && { backgroundColor: Colors.ink }]}>
                <Text style={[styles.segmentText, tab === id && { color: Colors.white }]}>{id === 'feed' ? 'Feed' : 'Individual'}</Text>
              </PressableScale>
            ))}
          </View>

          {tab === 'individual' && coach ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.people} contentContainerStyle={styles.peopleRow}>
              {chips.map((p) => (
                <Person key={p.memberId} label={p.name.split(' ')[0]} initialsOf={p.name} selected={!choosing && p.memberId === activeId} onPress={() => { setPicked(p); setChoosing(false); }} />
              ))}
              <PressableScale accessibilityRole="button" accessibilityLabel="Start a new chat" onPress={() => setChoosing((c) => !c)} style={styles.person}>
                <View style={[styles.circle, { backgroundColor: Colors.ink }]}>
                  <Icon name="plus" size={22} color={Colors.white} />
                </View>
                <Text style={styles.personName}>New</Text>
              </PressableScale>
            </ScrollView>
          ) : null}
          {tab === 'individual' && !coach ? (
            <View style={styles.people}>
              <View style={styles.peopleRow}>
                <Person label="Coach" initialsOf="Coach" selected onPress={() => undefined} />
              </View>
            </View>
          ) : null}

          {tab === 'feed' ? (
            <Feed coach={coach} />
          ) : (
            <>
          <ScrollView
            ref={(node) => {
              scroller.current = node;
            }}
            style={styles.fill}
            contentContainerStyle={[styles.feed, empty && styles.feedEmpty]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => tab === 'individual' && scroller.current?.scrollToEnd({ animated: false })}>
            {problem ? <Text accessibilityRole="alert" style={[Type.detail, { color: Colors.error }]}>{problem}</Text> : null}

            {tab === 'individual' && coach && choosing ? (
              <View style={styles.list}>
                <Text style={Type.small}>Start a chat with</Text>
                {people.others.length === 0 ? <Text style={Type.detail}>Every member already has a chat.</Text> : null}
                {people.others.map((p) => (
                  <PressableScale key={p.memberId} accessibilityRole="button" onPress={() => { setPicked(p); setChoosing(false); }} style={styles.pick}>
                    <Text style={Type.title}>{p.name}</Text>
                  </PressableScale>
                ))}
              </View>
            ) : empty ? (
              <EmptyChat body={coach ? 'Send the first message below.' : 'Say hello to your coach below.'} />
            ) : (
              (thread ?? []).map((m, i, all) => {
                const mine = m.senderId === userId;
                return (
                  <View key={m.id} style={styles.fill}>
                    {i === 0 || day(all[i - 1].createdAt) !== day(m.createdAt) ? <Text style={styles.day}>{dayLabel(m.createdAt)}</Text> : null}
                    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                      <Text style={[styles.bubbleText, mine && { fontFamily: Fonts.medium }]}>{m.body}</Text>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          {canWrite && !(tab === 'individual' && choosing) ? (
            <View style={styles.composer}>
              <TextInput
                accessibilityLabel={`Message ${coach ? (active?.name ?? '') : 'your coach'}`}
                placeholder={`Message ${coach ? (active?.name.split(' ')[0] ?? '') : 'your coach'}`}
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
                disabled={!draft.trim() || sending}
                onPress={send}
                style={[styles.send, (!draft.trim() || sending) && { backgroundColor: Colors.disabled }]}>
                <Icon name="send" size={22} color={Colors.white} />
              </PressableScale>
            </View>
          ) : null}
            </>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

function Person({ label, initialsOf, selected, onPress }: { label: string; initialsOf: string; selected: boolean; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={label} onPress={onPress} style={styles.person}>
      <View style={[styles.circle, selected ? { backgroundColor: Colors.gold, borderWidth: 2, borderColor: Colors.ink } : { backgroundColor: Colors.pill }]}>
        <Text style={styles.circleText}>{initials(initialsOf)}</Text>
      </View>
      <Text numberOfLines={1} style={[styles.personName, selected && { color: Colors.ink }]}>{label}</Text>
    </PressableScale>
  );
}

function EmptyChat({ body }: { body: string }) {
  return (
    <View style={styles.empty}>
      <View accessibilityElementsHidden style={styles.art}>
        <View style={[styles.dash, { width: 160, marginLeft: -14 }]} />
        <View style={[styles.dash, { width: 190, marginLeft: 12 }]} />
        <View style={[styles.dash, { width: 220, backgroundColor: Colors.gold, borderStyle: 'solid', borderColor: Colors.ink, borderBottomWidth: 8 }]} />
        <View style={styles.plus}>
          <Icon name="plus" size={24} color={Colors.sunshine} />
        </View>
      </View>
      <View style={styles.emptyWords}>
        <Heading>no messages yet.</Heading>
        <Text style={[Type.body, { marginTop: 10 }]}>{body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingTop: 4 },
  coachTitle: { paddingHorizontal: 8, paddingTop: 16 },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 28, backgroundColor: Colors.pill, marginTop: 16, marginBottom: 14 },
  segmentItem: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.ink },
  people: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: Colors.hairline, paddingBottom: 12 },
  peopleRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 4 },
  person: { width: 68, alignItems: 'center', gap: 6 },
  circle: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  circleText: { fontFamily: Fonts.section, fontSize: 20, letterSpacing: -0.3, color: Colors.ink },
  personName: { fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: Colors.text },
  feed: { paddingVertical: 12, paddingHorizontal: 4, gap: 12, flexGrow: 1 },
  feedEmpty: { justifyContent: 'flex-start' },
  day: { alignSelf: 'center', fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: Colors.muted, marginVertical: 6 },
  bubble: { maxWidth: '82%', paddingVertical: 12, paddingHorizontal: 16, marginBottom: 8 },
  theirs: { alignSelf: 'flex-start', backgroundColor: Colors.pill, borderWidth: 1.5, borderColor: Colors.line, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomRightRadius: 22, borderBottomLeftRadius: 6 },
  mine: { alignSelf: 'flex-end', backgroundColor: Colors.gold, borderWidth: 1.5, borderColor: Colors.ink, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomLeftRadius: 22, borderBottomRightRadius: 6 },
  bubbleText: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, color: Colors.ink },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, padding: 6, marginTop: 8, marginBottom: 8, borderRadius: 32, backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.line },
  input: { flex: 1, minHeight: 48, maxHeight: 120, borderRadius: 24, paddingHorizontal: 14, paddingTop: 13, paddingBottom: 13, fontFamily: Fonts.body, fontSize: 16, color: Colors.ink },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 8, paddingBottom: 4 },
  noteText: { fontFamily: Fonts.medium, fontSize: 14, color: Colors.muted },
  list: { gap: 8 },
  pick: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 20, backgroundColor: Colors.mist },
  empty: { alignItems: 'stretch' },
  art: { alignSelf: 'center', width: 260, alignItems: 'center', gap: 14, marginTop: 24 },
  dash: { height: 34, borderRadius: 17, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.line },
  plus: { position: 'absolute', right: -6, top: -18, width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  emptyWords: { paddingTop: 40, paddingHorizontal: 4 },
});
