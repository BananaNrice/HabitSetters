// Which of the coach's resources a member has opened, so the new ones are marked "New" on Sets
// and the Sets tab gets a dot. Kept in the database, so it is the same on every phone.
// Each member only ever sees their own rows; the coach cannot see who opened what.
import type { SupabaseClient } from '@supabase/supabase-js';

function ok<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export async function loadReadPostIds(client: SupabaseClient, me: string): Promise<Set<string>> {
  const rows = ok(await client.from('post_reads').select('post_id').eq('user_id', me).limit(1000)) as { post_id: string }[] | null;
  return new Set((rows ?? []).map((r) => r.post_id));
}

/** Records that the member opened this resource. Safe to call more than once. */
export async function markPostRead(client: SupabaseClient, me: string, postId: string) {
  const { error } = await client.from('post_reads').upsert({ user_id: me, post_id: postId }, { onConflict: 'user_id,post_id', ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

/** The ids of posts the member has not opened yet. */
export const unreadPostIds = (postIds: string[], read: Set<string>) => postIds.filter((id) => !read.has(id));

/** The newest posts' ids, for the Sets tab dot. */
export async function loadPostIds(client: SupabaseClient): Promise<string[]> {
  const rows = ok(await client.from('posts').select('id').order('created_at', { ascending: false }).limit(100)) as { id: string }[] | null;
  return (rows ?? []).map((r) => r.id);
}
