// Coach moderation: remove a member from the community. The database checks the caller is a coach
// (see 20261215010000_moderation.sql). Their feed photos are deleted first, because files are not
// removed with the post rows.
import type { SupabaseClient } from '@supabase/supabase-js';

import { FEED_BUCKET, removePhotoFiles } from './photos';

export async function removeMember(client: SupabaseClient, memberId: string) {
  const posts = await client.from('feed_posts').select('photos').eq('author_id', memberId);
  const paths = ((posts.data ?? []) as { photos: string[] | null }[]).flatMap((p) => p.photos ?? []);
  await removePhotoFiles(client, paths, FEED_BUCKET).catch(() => undefined);
  const { error } = await client.rpc('remove_member', { target: memberId });
  if (error) throw new Error(error.message);
}

export const REMOVE_WARNING =
  'This deletes all their feed posts and the private messages they sent to other members, and ends their access to the app. They cannot rejoin by paying again. Their account is not deleted.';
