// Editing an announcement the coach already posted or scheduled. Kept apart from chat.ts, which
// loads the phone's file pickers, so the tests can run it.
import type { SupabaseClient } from '@supabase/supabase-js';

function ok<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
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
