// Announcements, and one-to-one chats: each member's chat with the coach (direct_messages) and
// private chats between members (member_messages). The database decides who may read and write.
// A coach always gets the coach chats, in the admin view and in the member view, so every
// conversation is one thread on both sides (see chat-logic.ts).
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  attachmentFromRow, COACH_PEER, isUnread, isValidPeer, messagePreview, threadKey, usesCoachTable,
  type ChatAttachment, type ChatMessage, type InboxRow, type Peer,
} from './chat-logic';
import { CHAT_BUCKET } from './chat-files';

/** `at` is when members see it: now, or the time the coach scheduled it for. */
export type Announcement = { id: string; body: string; at: string; scheduled: boolean };

type AnnouncementRow = { id: string; body: string; publish_at: string };

/**
 * Newest first. Members only ever get announcements whose time has come. The coach also gets
 * the scheduled ones, marked `scheduled`, so screens for members leave them out.
 */
export async function loadAnnouncements(client: SupabaseClient): Promise<Announcement[]> {
  const rows = ok(await client.from('announcements').select('id, body, publish_at').order('publish_at', { ascending: false }).limit(100)) as AnnouncementRow[] | null;
  const now = Date.now();
  return (rows ?? []).map((r) => ({ id: r.id, body: r.body, at: r.publish_at, scheduled: new Date(r.publish_at).getTime() > now }));
}

/** Coaches only (the database refuses anyone else). With `publishAt`, members see it and get the push then. */
export async function postAnnouncement(client: SupabaseClient, body: string, publishAt?: Date) {
  ok(await client.from('announcements').insert(publishAt ? { body, publish_at: publishAt.toISOString() } : { body }).select('id'));
}

/**
 * Coaches only. Changes the words of an announcement. Editing never sends a second push: the push
 * goes out once, when the announcement is posted or its scheduled time comes.
 *
 * For a scheduled one, `publishAt` moves it to a new time, or `'now'` sends it at the next minute
 * check. The time only moves while it has not gone out yet, so a push can never go twice. If it went
 * out while the coach was editing, the new words are still saved and `timeKept` is true.
 */
export async function updateAnnouncement(
  client: SupabaseClient,
  id: string,
  body: string,
  publishAt?: Date | 'now',
): Promise<{ timeKept: boolean }> {
  if (publishAt) {
    const at = publishAt === 'now' ? new Date() : publishAt;
    const moved = ok(
      await client.from('announcements').update({ body, publish_at: at.toISOString() }).eq('id', id).is('pushed_at', null).select('id'),
    ) as { id: string }[] | null;
    if (moved?.length) return { timeKept: false };
  }
  const rows = ok(await client.from('announcements').update({ body }).eq('id', id).select('id')) as { id: string }[] | null;
  if (!rows?.length) throw new Error('Could not save that announcement.');
  return { timeKept: Boolean(publishAt) };
}

/** Coaches only. Members stop seeing it; a scheduled one is never sent. */
export async function deleteAnnouncement(client: SupabaseClient, id: string) {
  const rows = ok(await client.from('announcements').delete().eq('id', id).select('id')) as { id: string }[] | null;
  if (!rows?.length) throw new Error('Could not delete that announcement.');
}

/** The newest announcement members can see, or null when there are none. Used for the bell's "new" dot. */
export async function loadLatestAnnouncementTime(client: SupabaseClient): Promise<string | null> {
  const rows = ok(
    await client.from('announcements').select('publish_at').lte('publish_at', new Date().toISOString()).order('publish_at', { ascending: false }).limit(1),
  ) as { publish_at: string }[] | null;
  return rows?.[0]?.publish_at ?? null;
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
    client.from('direct_messages').select('sender_id, body, attachment_kind, created_at').eq('member_id', me).order('created_at', { ascending: false }).limit(1),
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
  const coach = ((ok(coachLast) ?? []) as { sender_id: string; body: string; attachment_kind: string | null; created_at: string }[])[0];
  if (coach) {
    const fromMe = coach.sender_id === me;
    rows.push({
      peer: COACH_PEER,
      name: 'Coach',
      isCoach: true,
      last: messagePreview(coach.body, coach.attachment_kind),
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

const MESSAGE_COLUMNS = 'id, sender_id, body, created_at, attachment_path, attachment_kind, attachment_name, attachment_type, attachment_size';

type MessageRow = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
  attachment_path: string | null;
  attachment_kind: string | null;
  attachment_name: string | null;
  attachment_type: string | null;
  attachment_size: number | null;
};

const toMessage = (r: MessageRow): ChatMessage => ({ id: r.id, senderId: r.sender_id, body: r.body, createdAt: r.created_at, attachment: attachmentFromRow(r) });

/** The messages of one chat, newest first. */
export async function loadConversation(client: SupabaseClient, me: string, peer: Peer, iAmCoach: boolean): Promise<ChatMessage[]> {
  if (!isValidPeer(peer) || (iAmCoach && peer === COACH_PEER)) throw new Error('Unknown chat');
  let rows: MessageRow[] | null;
  if (usesCoachTable(peer, iAmCoach)) {
    const member = iAmCoach ? peer : me;
    rows = ok(await client.from('direct_messages').select(MESSAGE_COLUMNS).eq('member_id', member).order('created_at', { ascending: false }).limit(300)) as MessageRow[] | null;
  } else {
    rows = ok(
      await client
        .from('member_messages')
        .select(MESSAGE_COLUMNS)
        .or(`and(sender_id.eq.${me},recipient_id.eq.${peer}),and(sender_id.eq.${peer},recipient_id.eq.${me})`)
        .order('created_at', { ascending: false })
        .limit(300),
    ) as MessageRow[] | null;
  }
  return (rows ?? []).map(toMessage);
}

/**
 * Sends a message and returns the new message as the server saved it. An attachment must already
 * be uploaded (see uploadChatAttachment), so its path is set.
 */
export async function sendChatMessage(
  client: SupabaseClient,
  me: string,
  peer: Peer,
  iAmCoach: boolean,
  body: string,
  attachment?: ChatAttachment,
): Promise<ChatMessage> {
  if (!isValidPeer(peer) || (iAmCoach && peer === COACH_PEER)) throw new Error('Unknown chat');
  const file = attachment?.path
    ? { attachment_path: attachment.path, attachment_kind: attachment.kind, attachment_name: attachment.name, attachment_type: attachment.type, attachment_size: attachment.size }
    : null;
  if (usesCoachTable(peer, iAmCoach)) {
    const member = iAmCoach ? peer : me;
    const row = ok(await client.from('direct_messages').insert({ member_id: member, body, ...file }).select(MESSAGE_COLUMNS).single()) as MessageRow;
    return toMessage(row);
  }
  const id = ok(
    await client.rpc(
      'send_member_message',
      file
        ? {
            recipient: peer,
            message: body,
            file_path: file.attachment_path,
            file_kind: file.attachment_kind,
            file_name: file.attachment_name,
            file_type: file.attachment_type,
            file_size: file.attachment_size,
          }
        : { recipient: peer, message: body },
    ),
  ) as string;
  return { id, senderId: me, body: body.trim(), createdAt: new Date().toISOString(), attachment: attachment ? { ...attachment, localUri: undefined } : undefined };
}

/** Deletes one of your messages, and its photo or file. */
export async function deleteChatMessage(client: SupabaseClient, peer: Peer, iAmCoach: boolean, message: { id: string; attachment?: ChatAttachment }) {
  const table = usesCoachTable(peer, iAmCoach) ? 'direct_messages' : 'member_messages';
  ok(await client.from(table).delete().eq('id', message.id).select('id'));
  if (message.attachment?.path) await client.storage.from(CHAT_BUCKET).remove([message.attachment.path]).catch(() => undefined);
}

/**
 * Every chat file in the signed-in person's chats, sent or received. Used before an account is
 * deleted: the chats go with the account, so their files are removed too.
 */
export async function myChatFilePaths(client: SupabaseClient, me: string): Promise<string[]> {
  const [members, coach] = await Promise.all([
    client.from('member_messages').select('attachment_path').not('attachment_path', 'is', null).or(`sender_id.eq.${me},recipient_id.eq.${me}`),
    client.from('direct_messages').select('attachment_path').not('attachment_path', 'is', null).eq('member_id', me),
  ]);
  const rows = [...((ok(members) ?? []) as { attachment_path: string }[]), ...((ok(coach) ?? []) as { attachment_path: string }[])];
  return rows.map((r) => r.attachment_path);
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
