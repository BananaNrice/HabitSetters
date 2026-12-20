// Coach moderation: remove a member from the community. The database checks the caller is a coach
// (see 20261215010000_moderation.sql). Their feed photos are deleted first, because files are not
// removed with the post rows. The photos and files they sent in chats with other members are
// cleared after, once removing them has deleted those messages.
import type { SupabaseClient } from '@supabase/supabase-js';

import { removeChatFolder } from './chat-files';
import { FEED_BUCKET, removePhotoFiles } from './photos';

export async function removeMember(client: SupabaseClient, memberId: string) {
  const posts = await client.from('feed_posts').select('photos').eq('author_id', memberId);
  const paths = ((posts.data ?? []) as { photos: string[] | null }[]).flatMap((p) => p.photos ?? []);
  await removePhotoFiles(client, paths, FEED_BUCKET).catch(() => undefined);
  const { error } = await client.rpc('remove_member', { target: memberId });
  if (error) throw new Error(error.message);
  // Files still in the coach's own chat with them stay, so that chat keeps its history.
  const coachChat = await client.from('direct_messages').select('attachment_path').eq('member_id', memberId).not('attachment_path', 'is', null);
  const keep = ((coachChat.data ?? []) as { attachment_path: string }[]).map((r) => r.attachment_path);
  await removeChatFolder(client, memberId, keep).catch(() => undefined);
}

export const REMOVE_WARNING =
  'This deletes all of their feed posts and the private messages they sent to other members, including any photos and files, and ends their access to the app. They cannot rejoin by purchasing a new membership. Their account is not deleted. Removal does not cancel their Apple subscription, so the app will ask them to cancel it in their Apple account settings.';
