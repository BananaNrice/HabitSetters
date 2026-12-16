// Announcements, and one-to-one chats: each member's chat with the coach (direct_messages) and
// private chats between members (member_messages). The database decides who may read and write.
// A coach always gets the coach chats, in the admin view and in the member view, so every
// conversation is one thread on both sides (see chat-logic.ts).
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  COACH_PEER, isUnread, isValidPeer, threadKey, usesCoachTable, type ChatMessage, type InboxRow, type Peer,
} from './chat-logic';

export type Announcement = { id: string; body: string; createdAt: string };

function ok<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export async function loadAnnouncements(client: SupabaseClient): Promise<Announcement[]> {
  const rows = ok(await client.from('announcements').select('id, body, created_at').order('created_at', { ascending: false }).limit(100)) as
    | { id: string; body: string; created_at: string }[]
    | null;
  return (rows ?? []).map((r) => ({ id: r.id, body: r.body, createdAt: r.created_at }));
}

/** Coaches only (the database refuses anyone else). */
export async function postAnnouncement(client: SupabaseClient, body: string) {
  ok(await client.from('announcements').insert({ body }).select('id'));
}

/** The newest announcement's time, or null when there are none. Used for the bell's "new" dot. */
export async function loadLatestAnnouncementTime(client: SupabaseClient): Promise<string | null> {
  const rows = ok(await client.from('announcements').select('created_at').order('created_at', { ascending: false }).limit(1)) as { created_at: string }[] | null;
  return rows?.[0]?.created_at ?? null;
}

// ---- One-to-one chats ----

export type Person = { peer: Peer; name: string; isCoach: boolean };

type ReadRow = { thread: string; user_id: string; read_at: string };

async function myReads(client: SupabaseClient, me: string): Promise<Map<string, string>> {
  const rows = ok(await client.from('chat_reads').select('thread, user_id, read_at').eq('user_id', me)) as ReadRow[] | null;
  return new Map((rows ?? []).map((r) => [r.thread, r.read_at]));
}

/** Every chat the signed-in person has, newest first, with whether it has unread messages. */
export async function loadInbox(client: SupabaseClient, me: string, iAmCoach: boolean): Promise<InboxRow[]> {
  if (iAmCoach) {
    const [rows, reads] = await Promise.all([client.rpc('coach_inbox'), myReads(client, me)]);
    return ((ok(rows) ?? []) as { member_id: string; member_name: string; last_body: string; last_at: string; last_from_member: boolean }[]).map((r) => ({
      peer: r.member_id,
      name: r.member_name,
      isCoach: false,
      last: r.last_body,
      lastAt: r.last_at,
      lastFromMe: !r.last_from_member,
      unread: isUnread({ at: r.last_at, fromMe: !r.last_from_member }, reads.get(threadKey(me, r.member_id, true))),
    }));
  }

  const [chats, coachLast, reads] = await Promise.all([
    client.rpc('member_conversations'),
    client.from('direct_messages').select('sender_id, body, created_at').eq('member_id', me).order('created_at', { ascending: false }).limit(1),
    myReads(client, me),
  ]);
  const rows: InboxRow[] = ((ok(chats) ?? []) as { other_id: string; other_name: string; last_body: string; last_at: string; last_from_me: boolean }[]).map((r) => ({
    peer: r.other_id,
    name: r.other_name,
    isCoach: false,
    last: r.last_body,
    lastAt: r.last_at,
    lastFromMe: r.last_from_me,
    unread: isUnread({ at: r.last_at, fromMe: r.last_from_me }, reads.get(threadKey(me, r.other_id, false))),
  }));
  const coach = ((ok(coachLast) ?? []) as { sender_id: string; body: string; created_at: string }[])[0];
  if (coach) {
    const fromMe = coach.sender_id === me;
    rows.push({
      peer: COACH_PEER,
      name: 'Coach',
      isCoach: true,
      last: coach.body,
      lastAt: coach.created_at,
      lastFromMe: fromMe,
      unread: isUnread({ at: coach.created_at, fromMe }, reads.get(threadKey(me, COACH_PEER, false))),
    });
  }
  return rows.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

/** Everyone the signed-in person can start a chat with. Members: other members, then the coach. Coaches: every member. */
export async function loadPeople(client: SupabaseClient, me: string, iAmCoach: boolean): Promise<Person[]> {
  if (iAmCoach) {
    const rows = ok(await client.from('profiles').select('id, display_name, role').eq('role', 'member').order('display_name')) as { id: string; display_name: string }[] | null;
    return (rows ?? []).filter((r) => r.id !== me).map((r) => ({ peer: r.id, name: r.display_name, isCoach: false }));
  }
  const rows = ok(await client.rpc('community_members')) as { id: string; display_name: string; is_coach: boolean }[] | null;
  const people = (rows ?? []).map((r) => ({ peer: r.is_coach ? COACH_PEER : r.id, name: r.display_name, isCoach: r.is_coach }));
  // One Coach entry, even if there is more than one coach account.
  return people.filter((p, i) => !p.isCoach || people.findIndex((q) => q.isCoach) === i);
}

/** The messages of one chat, newest first. */
export async function loadConversation(client: SupabaseClient, me: string, peer: Peer, iAmCoach: boolean): Promise<ChatMessage[]> {
  type Row = { id: string; sender_id: string; body: string; created_at: string };
  if (!isValidPeer(peer) || (iAmCoach && peer === COACH_PEER)) throw new Error('Unknown chat');
  let rows: Row[] | null;
  if (usesCoachTable(peer, iAmCoach)) {
    const member = iAmCoach ? peer : me;
    rows = ok(await client.from('direct_messages').select('id, sender_id, body, created_at').eq('member_id', member).order('created_at', { ascending: false }).limit(300)) as Row[] | null;
  } else {
    rows = ok(
      await client
        .from('member_messages')
        .select('id, sender_id, body, created_at')
        .or(`and(sender_id.eq.${me},recipient_id.eq.${peer}),and(sender_id.eq.${peer},recipient_id.eq.${me})`)
        .order('created_at', { ascending: false })
        .limit(300),
    ) as Row[] | null;
  }
  return (rows ?? []).map((r) => ({ id: r.id, senderId: r.sender_id, body: r.body, createdAt: r.created_at }));
}

/** Sends a message and returns the new message as the server saved it. */
export async function sendChatMessage(client: SupabaseClient, me: string, peer: Peer, iAmCoach: boolean, body: string): Promise<ChatMessage> {
  if (!isValidPeer(peer) || (iAmCoach && peer === COACH_PEER)) throw new Error('Unknown chat');
  if (usesCoachTable(peer, iAmCoach)) {
    const member = iAmCoach ? peer : me;
    const row = ok(await client.from('direct_messages').insert({ member_id: member, body }).select('id, sender_id, body, created_at').single()) as {
      id: string; sender_id: string; body: string; created_at: string;
    };
    return { id: row.id, senderId: row.sender_id, body: row.body, createdAt: row.created_at };
  }
  const id = ok(await client.rpc('send_member_message', { recipient: peer, message: body })) as string;
  return { id, senderId: me, body: body.trim(), createdAt: new Date().toISOString() };
}

export async function deleteChatMessage(client: SupabaseClient, peer: Peer, iAmCoach: boolean, id: string) {
  const table = usesCoachTable(peer, iAmCoach) ? 'direct_messages' : 'member_messages';
  ok(await client.from(table).delete().eq('id', id).select('id'));
}

export async function markChatRead(client: SupabaseClient, thread: string) {
  ok(await client.rpc('mark_chat_read', { thread }));
}

/** When the other person last read this chat, for "Seen". */
export async function loadPeerReadAt(client: SupabaseClient, me: string, thread: string): Promise<string | null> {
  const rows = ok(await client.from('chat_reads').select('read_at').eq('thread', thread).neq('user_id', me).order('read_at', { ascending: false }).limit(1)) as
    | { read_at: string }[]
    | null;
  return rows?.[0]?.read_at ?? null;
}
