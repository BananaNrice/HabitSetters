// The Community screen: the Feed, and Individual chats. Individual is a chat list like any
// messaging app: newest chat first, unread ones in bold with a dot, and New message to start one.
// A member's New message lists other members first and the coach last, so members can still reach
// Coach Cher without her being the default. Each chat opens full screen (src/app/chat/[peer].tsx).
// Announcements live behind the bell on Today; the coach writes them on the admin Content page.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { loadInbox, loadPeople, type Person } from '@/lib/chat';
import { loadChatReports } from '@/lib/chat-reports';
import { retryOnce } from '@/lib/retry';
import { inboxTime, type InboxRow } from '@/lib/chat-logic';
import { useStacks } from '@/lib/stack-data';
import { supabase } from '@/lib/supabase';
import { useDisplayName } from '@/lib/use-display-name';
import { useKeyboardPadding } from '@/lib/use-keyboard-padding';
import { useLive } from '@/lib/use-live';
import { useViewMode } from '@/lib/view-mode';

import { AdminHeader } from './admin-ui';
import { Feed } from './feed';
import { Icon } from './icons';
import { PersonAvatar } from './person-avatar';
import { PressableScale } from './pressable-scale';
import { SkeletonGroup, SkeletonRow } from './skeleton';
import { Heading, Logo } from './ui';

type Tab = 'feed' | 'individual';

/**
 * `coach` only chooses the admin header. Who you talk to comes from the account's role, so a coach
 * sees the same chats in the admin view and the member view, and each conversation is one thread.
 */
export function Chat({ coach }: { coach: boolean }) {
  const { user } = useAuth();
  const name = useDisplayName();
  const { setAdminView } = useViewMode();
  const { isCoach, loading: rolesLoading } = useStacks();
  const me = user?.id ?? '';
  const ready = Boolean(me && !rolesLoading);
  const [keyboardRef, keyboardPadding] = useKeyboardPadding();

  const [tab, setTab] = useState<Tab>('feed');
  const [inbox, setInbox] = useState<InboxRow[] | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [search, setSearch] = useState('');
  const [problem, setProblem] = useState('');
  // Coach only: how many reports from members' private chats are waiting.
  const [chatReports, setChatReports] = useState(0);
  // Once chats are showing, a failed background refresh keeps them and stays quiet; the next one tries again.
  const loaded = useRef(false);

  const refresh = useCallback(async () => {
    if (!supabase || !ready) return;
    const client = supabase;
    try {
      setInbox(await retryOnce(() => loadInbox(client, me, isCoach)));
      loaded.current = true;
      setProblem('');
    } catch {
      if (!loaded.current) setProblem('Could not load your chats. Check your connection.');
    }
    if (isCoach) {
      loadChatReports(supabase)
        .then((found) => setChatReports(found.length))
        .catch(() => undefined);
    }
  }, [ready, me, isCoach]);

  // Live: any new message to this person refreshes the list.
  useLive(
    ready ? `inbox:${me}` : '',
    isCoach
      ? [{ table: 'direct_messages' }]
      : [
          { table: 'direct_messages', filter: `member_id=eq.${me}` },
          { table: 'member_messages', filter: `recipient_id=eq.${me}` },
        ],
    refresh,
  );

  useFocusEffect(
    useCallback(() => {
      refresh();
      const timer = setInterval(refresh, 30000);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  async function openPicker() {
    const opening = !choosing;
    setChoosing(opening);
    setSearch('');
    if (!opening || !supabase) return;
    try {
      setPeople(await loadPeople(supabase, me, isCoach));
    } catch {
      setProblem('Could not load the community. Check your connection.');
    }
  }

  function open(peer: string, who: string) {
    setChoosing(false);
    router.push({ pathname: '/chat/[peer]', params: { peer, name: who } });
  }

  const unread = (inbox ?? []).filter((r) => r.unread).length;
  const term = search.trim().toLowerCase();
  const found = (people ?? []).filter((p) => !term || p.name.toLowerCase().includes(term));

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View ref={keyboardRef} collapsable={false} style={styles.fill}>
        <View style={[styles.page, { paddingBottom: 4 + keyboardPadding }]}>
          {coach ? (
            <AdminHeader name={name} onMemberView={() => setAdminView(false)} />
          ) : (
            <View style={styles.top}>
              <Logo size={36} />
              <Heading>Chat.</Heading>
            </View>
          )}
          {coach ? <Heading style={styles.coachTitle}>Chat.</Heading> : null}

          {isCoach && chatReports > 0 ? (
            <PressableScale accessibilityRole="button" onPress={() => router.push('/chat-reports')} style={styles.reportBar}>
              <Icon name="alert" size={18} />
              <Text style={[styles.reportBarText, styles.fill]}>{`${chatReports} reported ${chatReports === 1 ? 'chat' : 'chats'} to look at`}</Text>
              <Text style={styles.reportBarAction}>Open</Text>
            </PressableScale>
          ) : null}

          <View style={styles.segment} accessibilityRole="tablist">
            {(['feed', 'individual'] as const).map((id) => (
              <PressableScale
                key={id}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === id }}
                accessibilityLabel={id === 'feed' ? 'Feed' : unread ? `Individual, ${unread} unread` : 'Individual'}
                onPress={() => setTab(id)}
                style={[styles.segmentItem, tab === id && { backgroundColor: Colors.ink }]}>
                <Text style={[styles.segmentText, tab === id && { color: Colors.white }]}>{id === 'feed' ? 'Feed' : 'Individual'}</Text>
                {id === 'individual' && unread > 0 ? <View style={styles.unreadDot} /> : null}
              </PressableScale>
            ))}
          </View>

          {tab === 'feed' ? (
            <Feed coach={coach} />
          ) : (
            <View style={styles.fill}>
              <PressableScale accessibilityRole="button" accessibilityState={{ expanded: choosing }} onPress={openPicker} style={styles.newChat}>
                <View style={styles.newIcon}>
                  <Icon name={choosing ? 'close' : 'plus'} size={20} color={Colors.white} />
                </View>
                <Text style={Type.title}>{choosing ? 'Close' : 'New message'}</Text>
              </PressableScale>

              {problem ? <Text accessibilityRole="alert" style={[Type.detail, styles.problem]}>{problem}</Text> : null}

              {choosing ? (
                <>
                  <TextInput
                    accessibilityLabel="Search people"
                    placeholder="Search by name"
                    placeholderTextColor={Colors.line}
                    value={search}
                    onChangeText={setSearch}
                    autoCorrect={false}
                    style={styles.search}
                  />
                  {people === null ? (
                    <SkeletonGroup label="Loading people">
                      {[0, 1, 2, 3].map((i) => <SkeletonRow key={i} />)}
                    </SkeletonGroup>
                  ) : (
                    <FlatList
                      data={found}
                      keyExtractor={(p) => p.peer}
                      keyboardShouldPersistTaps="handled"
                      keyboardDismissMode="on-drag"
                      showsVerticalScrollIndicator={false}
                      contentContainerStyle={found.length ? styles.group : undefined}
                      ItemSeparatorComponent={RowLine}
                      ListEmptyComponent={<Text style={[Type.detail, styles.problem]}>{term ? 'No one by that name.' : isCoach ? 'No members yet.' : 'No other members yet.'}</Text>}
                      renderItem={({ item: p }) => (
                        <PressableScale accessibilityRole="button" accessibilityLabel={p.isCoach ? `${p.name}, Coach` : p.name} onPress={() => open(p.peer, p.isCoach ? 'Coach' : p.name)} style={styles.row}>
                          <PersonAvatar peer={p.peer} name={p.name} isCoach={p.isCoach} size={52} ring />
                          <Text numberOfLines={1} style={[Type.title, styles.rowName]}>{p.name}</Text>
                          {p.isCoach ? <Text style={styles.coachTag}>Coach</Text> : null}
                        </PressableScale>
                      )}
                    />
                  )}
                </>
              ) : inbox === null ? (
                <SkeletonGroup label="Loading chats">
                  {[0, 1, 2, 3, 4].map((i) => <SkeletonRow key={i} circle={52} />)}
                </SkeletonGroup>
              ) : inbox.length === 0 ? (
                <EmptyChat body={isCoach ? 'Tap New message to write to a member.' : 'Tap New message to write to someone in the community.'} />
              ) : (
                <FlatList
                  data={inbox}
                  keyExtractor={(r) => r.peer}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.group}
                  ItemSeparatorComponent={RowLine}
                  renderItem={({ item: r }) => (
                    <PressableScale
                      accessibilityRole="button"
                      accessibilityLabel={`${r.isCoach ? 'Coach' : r.name}${r.unread ? ', unread' : ''}. ${r.lastFromMe ? 'You: ' : ''}${r.last}. ${inboxTime(r.lastAt)}`}
                      onPress={() => open(r.peer, r.name)}
                      style={[styles.row, r.unread && styles.rowUnread]}>
                      <PersonAvatar peer={r.peer} name={r.name} isCoach={r.isCoach} size={52} ring />
                      <View style={styles.rowText}>
                        <View style={styles.rowTop}>
                          <Text numberOfLines={1} style={[styles.rowTitle, r.unread && styles.bold]}>{r.name}</Text>
                          {r.isCoach ? <Text style={styles.coachTag}>Coach</Text> : null}
                          <Text style={[styles.rowTime, r.unread && styles.bold]}>{inboxTime(r.lastAt)}</Text>
                        </View>
                        <View style={styles.rowTop}>
                          <Text numberOfLines={1} style={[styles.preview, r.unread && styles.previewUnread]}>{r.lastFromMe ? `You: ${r.last}` : r.last}</Text>
                          {r.unread ? <View style={styles.rowDot} /> : null}
                        </View>
                      </View>
                    </PressableScale>
                  )}
                />
              )}
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

/** The thin line between rows, starting where the names start so the photos line up in a column. */
function RowLine() {
  return <View style={styles.rowLine} />;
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
        <Heading>No messages yet.</Heading>
        <Text style={[Type.body, { marginTop: 10 }]}>{body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // White like every other tab. Without it the navigator's default grey shows through.
  screen: { flex: 1, backgroundColor: Colors.white },
  page: { flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 },
  coachTitle: { paddingTop: 16 },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 28, backgroundColor: Colors.pill, borderWidth: 1.5, borderColor: Colors.hairline, marginTop: 16, marginBottom: 14 },
  segmentItem: { flex: 1, flexDirection: 'row', gap: 6, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: Fonts.strong, fontSize: 16, color: Colors.ink },
  reportBar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.butter, marginTop: 14 },
  reportBarText: { fontFamily: Fonts.medium, fontSize: 14, color: Colors.ink },
  reportBarAction: { fontFamily: Fonts.strong, fontSize: 14, color: Colors.ink },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.gold },
  newChat: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingHorizontal: 18, marginBottom: 12, borderRadius: 28, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.white },
  newIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  problem: { color: Colors.error, paddingVertical: 6 },
  search: { minHeight: 48, borderRadius: 16, paddingHorizontal: 16, marginBottom: 12, backgroundColor: Colors.field, borderWidth: 1.5, borderColor: Colors.hairline, fontFamily: Fonts.body, fontSize: 16, color: Colors.ink },
  group: { backgroundColor: Colors.white, borderRadius: 24, borderWidth: 1.5, borderColor: Colors.hairline, overflow: 'hidden', marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76, paddingVertical: 12, paddingHorizontal: 14 },
  rowUnread: { backgroundColor: Colors.butterTint },
  rowLine: { height: 1, backgroundColor: Colors.faint, marginLeft: 78 },
  rowName: { flexShrink: 1 },
  rowText: { flex: 1, gap: 2 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowTitle: { flexShrink: 1, fontFamily: Fonts.medium, fontSize: 16, color: Colors.ink },
  rowTime: { marginLeft: 'auto', fontFamily: Fonts.body, fontSize: 13, color: Colors.muted },
  bold: { fontFamily: Fonts.strong, color: Colors.ink },
  preview: { flex: 1, fontFamily: Fonts.body, fontSize: 14, lineHeight: 20, color: Colors.muted },
  previewUnread: { fontFamily: Fonts.medium, color: Colors.ink },
  rowDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.gold, borderWidth: 1.5, borderColor: Colors.ink },
  coachTag: { overflow: 'hidden', backgroundColor: Colors.gold, color: Colors.ink, fontFamily: Fonts.strong, fontSize: 13, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 8 },
  empty: { alignItems: 'stretch' },
  art: { alignSelf: 'center', width: 260, alignItems: 'center', gap: 14, marginTop: 24 },
  dash: { height: 34, borderRadius: 17, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.line },
  plus: { position: 'absolute', right: -6, top: -18, width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  emptyWords: { paddingTop: 40 },
});
