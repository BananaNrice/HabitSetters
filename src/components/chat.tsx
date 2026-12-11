// The chat screen from the Option D mockup (Announcements and Individual tabs), used by members and coaches.
// Members see announcements and their own thread with the coach. Coaches post announcements and pick a member.
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts, Type } from '@/constants/theme';
import { loadAnnouncements, loadThread, loadThreads, postAnnouncement, sendMessage, type Announcement, type Message, type Thread } from '@/lib/chat';
import { initials } from '@/lib/member-data';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { useDisplayName } from '@/lib/use-display-name';
import { useKeyboardPadding } from '@/lib/use-keyboard-padding';
import { useToday } from '@/lib/use-today';
import { useViewMode } from '@/lib/view-mode';

import { AdminHeader } from './admin-ui';
import { Feed } from './feed';
import { Icon } from './icons';
import { PressableScale } from './pressable-scale';
import { Heading, Logo } from './ui';

type Tab = 'announcements' | 'feed' | 'individual';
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
  const now = useToday().getTime();

  const [tab, setTab] = useState<Tab>('announcements');
  const [announcements, setAnnouncements] = useState<Announcement[] | null>(null);
  const [thread, setThread] = useState<Message[] | null>(null);
  const [people, setPeople] = useState<{ threads: Thread[]; others: Chatter[] }>({ threads: [], others: [] });
  const [picked, setPicked] = useState<Chatter | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const scroller = useRef<{ scrollToEnd: (options?: { animated?: boolean }) => void } | null>(null);

  const active = coach ? (picked ?? (people.threads[0] ? { memberId: people.threads[0].memberId, name: people.threads[0].name } : null)) : userId ? { memberId: userId, name: 'Coach' } : null;
  const activeId = active?.memberId ?? '';

  const refresh = useCallback(async () => {
    if (!supabase || !userId) return;
    try {
      const found = await Promise.all([
        loadAnnouncements(supabase),
        coach ? loadThreads(supabase, userId) : Promise.resolve(null),
        activeId ? loadThread(supabase, activeId) : Promise.resolve([] as Message[]),
      ]);
      setAnnouncements(found[0]);
      if (found[1]) setPeople(found[1]);
      setThread(found[2]);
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
      if (tab === 'announcements') await postAnnouncement(supabase, body);
      else await sendMessage(supabase, activeId, body);
      setDraft('');
      setProblem('');
      await refresh();
    } catch {
      setProblem('That did not send. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  }

  const canWrite = tab === 'individual' ? Boolean(activeId) : coach;
  const empty = tab === 'announcements' ? announcements?.length === 0 : thread?.length === 0 && !choosing;
  const chips: Chatter[] = [
    ...people.threads.map((t) => ({ memberId: t.memberId, name: t.name })),
    ...(picked && !people.threads.some((t) => t.memberId === picked.memberId) ? [picked] : []),
  ];

  return (
    <SafeAreaView style={styles.fill}>
      <View ref={keyboardRef} collapsable={false} style={styles.fill}>
        <View style={[styles.page, { paddingBottom: 12 + keyboardPadding }]}>
          {coach ? (
            <AdminHeader name={name} onMemberView={() => setAdminView(false)} />
          ) : (
            <View style={styles.top}>
              <Heading>chat.</Heading>
              <Logo size={36} />
            </View>
          )}
          {coach ? <Heading style={styles.coachTitle}>chat.</Heading> : null}

          <View style={styles.segment} accessibilityRole="tablist">
            {(['announcements', 'feed', 'individual'] as const).map((id) => (
              <PressableScale
                key={id}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === id }}
                onPress={() => setTab(id)}
                style={[styles.segmentItem, tab === id && { backgroundColor: Colors.ink }]}>
                <Text style={[styles.segmentText, tab === id && { color: Colors.white }]}>{id === 'announcements' ? 'Announcements' : id === 'feed' ? 'Feed' : 'Individual'}</Text>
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
            ) : tab === 'announcements' ? (
              empty ? (
                <EmptyChat body={coach ? 'Post a note to all members below.' : 'This is where you and other members cheer each other on. Say hello, or share a small win from today.'} />
              ) : (
                (announcements ?? []).map((a, i) => {
                  const fresh = i === 0 && now - new Date(a.createdAt).getTime() < 7 * 86400000;
                  return (
                    <View key={a.id} style={[styles.card, { backgroundColor: fresh ? Colors.gold : Colors.mist }]}>
                      <View style={styles.cardTop}>
                        <Text style={[styles.cardWho, !fresh && { color: Colors.text }]}>Coach · {short(a.createdAt)}</Text>
                        {fresh ? <Text style={styles.badge}>New</Text> : null}
                      </View>
                      <Text style={[styles.cardBody, fresh && { fontFamily: Fonts.medium }]}>{a.body}</Text>
                    </View>
                  );
                })
              )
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
                accessibilityLabel={tab === 'announcements' ? 'Write an announcement' : `Message ${coach ? (active?.name ?? '') : 'your coach'}`}
                placeholder={tab === 'announcements' ? 'Write an announcement' : `Message ${coach ? (active?.name.split(' ')[0] ?? '') : 'your coach'}`}
                placeholderTextColor={Colors.line}
                value={draft}
                onChangeText={setDraft}
                maxLength={tab === 'announcements' ? 5000 : 2000}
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
          ) : tab === 'announcements' ? (
            <View style={styles.note}>
              <Icon name="lock" size={16} color={Colors.muted} />
              <Text style={styles.noteText}>Only your coach can post announcements</Text>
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
  page: { flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingTop: 4 },
  coachTitle: { paddingHorizontal: 8, paddingTop: 16 },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 28, backgroundColor: Colors.pill, marginTop: 16, marginBottom: 14 },
  segmentItem: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: Fonts.strong, fontSize: 14, color: Colors.ink },
  people: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: Colors.hairline, paddingBottom: 12 },
  peopleRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 4 },
  person: { width: 68, alignItems: 'center', gap: 6 },
  circle: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  circleText: { fontFamily: Fonts.section, fontSize: 20, letterSpacing: -0.3, color: Colors.ink },
  personName: { fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: Colors.text },
  feed: { paddingVertical: 12, paddingHorizontal: 4, gap: 12, flexGrow: 1 },
  feedEmpty: { justifyContent: 'flex-start' },
  card: { borderRadius: 24, paddingVertical: 16, paddingHorizontal: 18, gap: 8 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardWho: { fontFamily: Fonts.strong, fontSize: 14, color: Colors.ink },
  cardBody: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, color: Colors.ink },
  badge: { overflow: 'hidden', backgroundColor: Colors.ink, color: Colors.white, fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
  day: { alignSelf: 'center', fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: Colors.muted, marginVertical: 6 },
  bubble: { maxWidth: '82%', paddingVertical: 12, paddingHorizontal: 16, marginBottom: 8 },
  theirs: { alignSelf: 'flex-start', backgroundColor: Colors.pill, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomRightRadius: 22, borderBottomLeftRadius: 6 },
  mine: { alignSelf: 'flex-end', backgroundColor: Colors.gold, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomLeftRadius: 22, borderBottomRightRadius: 6 },
  bubbleText: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, color: Colors.ink },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingTop: 8 },
  input: { flex: 1, minHeight: 52, maxHeight: 120, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 26, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 14, fontFamily: Fonts.body, fontSize: 16, backgroundColor: Colors.field, color: Colors.ink },
  send: { width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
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
