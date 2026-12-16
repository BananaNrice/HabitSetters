// Announcements, the one-to-one thread between each member and the coach, and private chats between members.
// The database decides who may read and write: members only see their own thread, coaches see all.
import type { SupabaseClient } from '@supabase/supabase-js';

export type Announcement = { id: string; body: string; createdAt: string };
export type Message = { id: string; memberId: string; senderId: string; body: string; createdAt: string };
export type Thread = { memberId: string; name: string; last: string };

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

export async function loadThread(client: SupabaseClient, memberId: string): Promise<Message[]> {
  const rows = ok(
    await client.from('direct_messages').select('id, member_id, sender_id, body, created_at').eq('member_id', memberId).order('created_at', { ascending: false }).limit(200),
  ) as { id: string; member_id: string; sender_id: string; body: string; created_at: string }[] | null;
  return (rows ?? [])
    .map((r) => ({ id: r.id, memberId: r.member_id, senderId: r.sender_id, body: r.body, createdAt: r.created_at }))
    .reverse();
}

export async function sendMessage(client: SupabaseClient, memberId: string, body: string) {
  ok(await client.from('direct_messages').insert({ member_id: memberId, body }).select('id'));
}

/** Coaches only. Members who have a thread, newest message first, and every other member so a new chat can be started. */
export async function loadThreads(client: SupabaseClient, coachId: string): Promise<{ threads: Thread[]; others: { memberId: string; name: string }[] }> {
  const [messages, people] = await Promise.all([
    client.from('direct_messages').select('member_id, body, created_at').order('created_at', { ascending: false }).limit(500),
    client.from('profiles').select('id, display_name, role').order('display_name'),
  ]);
  const names = new Map(((ok(people) ?? []) as { id: string; display_name: string; role: string }[]).filter((p) => p.role === 'member' && p.id !== coachId).map((p) => [p.id, p.display_name]));
  const seen = new Map<string, Thread>();
  for (const m of (ok(messages) ?? []) as { member_id: string; body: string }[]) {
    if (!seen.has(m.member_id) && names.has(m.member_id)) seen.set(m.member_id, { memberId: m.member_id, name: names.get(m.member_id) ?? '', last: m.body });
  }
  const threads = [...seen.values()];
  const others = [...names].filter(([id]) => !seen.has(id)).map(([memberId, name]) => ({ memberId, name }));
  return { threads, others };
}

/** The newest announcement's time, or null when there are none. Used for the bell's "new" dot. */
export async function loadLatestAnnouncementTime(client: SupabaseClient): Promise<string | null> {
  const rows = ok(await client.from('announcements').select('created_at').order('created_at', { ascending: false }).limit(1)) as { created_at: string }[] | null;
  return rows?.[0]?.created_at ?? null;
}

// Private chats between members (member_messages). Members can't read each other's profiles,
// so names come from the database functions, which also leave out anyone either member blocked.
export type Person = { memberId: string; name: string; isCoach: boolean };
export type MemberChat = { memberId: string; name: string; last: string; lastAt: string };

/** Everyone a member can start a chat with: other members first, then the coach. */
export async function loadCommunityMembers(client: SupabaseClient): Promise<Person[]> {
  const rows = ok(await client.rpc('community_members')) as { id: string; display_name: string; is_coach: boolean }[] | null;
  return (rows ?? []).map((r) => ({ memberId: r.id, name: r.display_name, isCoach: r.is_coach }));
}

/** The member's chats with other members, newest first. */
export async function loadMemberChats(client: SupabaseClient): Promise<MemberChat[]> {
  const rows = ok(await client.rpc('member_conversations')) as { other_id: string; other_name: string; last_body: string; last_at: string }[] | null;
  return (rows ?? []).map((r) => ({ memberId: r.other_id, name: r.other_name, last: r.last_body, lastAt: r.last_at }));
}

/** The messages between the signed-in member and one other member, oldest first. */
export async function loadMemberThread(client: SupabaseClient, me: string, other: string): Promise<Message[]> {
  const rows = ok(
    await client
      .from('member_messages')
      .select('id, sender_id, body, created_at')
      .or(`and(sender_id.eq.${me},recipient_id.eq.${other}),and(sender_id.eq.${other},recipient_id.eq.${me})`)
      .order('created_at', { ascending: false })
      .limit(200),
  ) as { id: string; sender_id: string; body: string; created_at: string }[] | null;
  return (rows ?? []).map((r) => ({ id: r.id, memberId: other, senderId: r.sender_id, body: r.body, createdAt: r.created_at })).reverse();
}

export async function sendMemberMessage(client: SupabaseClient, recipient: string, body: string) {
  ok(await client.rpc('send_member_message', { recipient, message: body }));
}
