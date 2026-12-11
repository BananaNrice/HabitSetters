// A reflection shared "on the feed" becomes a feed post, linked to the reflection it came from.
import type { SupabaseClient } from '@supabase/supabase-js';

import { FEED_BUCKET, removePhotoFiles } from './photos';

const REFLECTION_BUCKET = 'reflection-photos';

/** Removes the feed post made from this reflection, and its photo copies. Nothing happens if there is none. */
export async function unshareReflection(client: SupabaseClient, taskId: string, day: string) {
  const { data, error } = await client.from('feed_posts').select('id, photos').eq('source_task', taskId).eq('source_day', day);
  if (error) throw new Error(error.message);
  for (const post of (data ?? []) as { id: string; photos: string[] }[]) {
    const { error: removeError } = await client.from('feed_posts').delete().eq('id', post.id);
    if (removeError) throw new Error(removeError.message);
    await removePhotoFiles(client, post.photos ?? [], FEED_BUCKET).catch(() => undefined);
  }
}

/** Posts the reflection to the feed, replacing an earlier post made from the same reflection. */
export async function shareReflection(
  client: SupabaseClient,
  userId: string,
  input: { taskId: string; day: string; title: string; text: string; photos: string[] },
) {
  await unshareReflection(client, input.taskId, input.day);
  const copies: string[] = [];
  try {
    for (const path of input.photos) {
      const target = `${userId}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await client.storage.from(REFLECTION_BUCKET).copy(path, target, { destinationBucket: FEED_BUCKET });
      if (error) throw new Error(error.message);
      copies.push(target);
    }
    const { error } = await client.from('feed_posts').insert({
      body: input.text.trim(),
      photos: copies,
      source_task: input.taskId,
      source_day: input.day,
      source_title: input.title.slice(0, 120),
    });
    if (error) throw new Error(error.message);
  } catch (error) {
    await removePhotoFiles(client, copies, FEED_BUCKET).catch(() => undefined);
    throw error;
  }
}
