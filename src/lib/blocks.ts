// Blocking a member: their feed posts stop showing for you. The database does the filtering
// (see 20261215000000_block_members.sql); a coach can't be blocked.
import type { SupabaseClient } from '@supabase/supabase-js';

export type BlockedMember = { id: string; name: string };

export async function blockMember(client: SupabaseClient, id: string) {
  const { error } = await client.rpc('block_member', { target: id });
  if (error) throw new Error(error.message);
}

export async function unblockMember(client: SupabaseClient, id: string) {
  const { error } = await client.rpc('unblock_member', { target: id });
  if (error) throw new Error(error.message);
}

export async function loadBlocked(client: SupabaseClient): Promise<BlockedMember[]> {
  const { data, error } = await client.rpc('load_blocked');
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; display_name: string }[]).map((r) => ({ id: r.id, name: r.display_name }));
}
