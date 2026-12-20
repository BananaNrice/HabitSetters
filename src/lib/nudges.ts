// Nudges: a short note from the coach to a member who has not finished today's sets. The server
// sends the push, puts the note in the member's coach chat and allows one nudge a day.
import type { SupabaseClient } from '@supabase/supabase-js';

export const NUDGE_MAX = 280;
/** A nudge counts as "today's" for this long, the same window the server uses for its limit. */
const NUDGE_WINDOW_MS = 20 * 60 * 60 * 1000;

/** The friendly note the coach starts from. They can change it before sending. */
export function nudgeText(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  const hello = first && first !== 'Member' ? `Hi ${first}, ` : 'Hi, ';
  return `${hello}just checking in. How are your sets going today? You’ve got this.`;
}

/** Turns the server's refusal into words for the coach. */
export function nudgeProblem(message: string): string {
  if (/already nudged/i.test(message)) return 'You already nudged them today. You can still send a message in chat.';
  if (/only the coach/i.test(message)) return 'Only the coach can send nudges.';
  if (/not found/i.test(message)) return 'That member could not be found.';
  if (/short note/i.test(message)) return `Write a short note first (${NUDGE_MAX} characters at most).`;
  return 'The nudge did not send. Check your connection and try again.';
}

export async function sendNudge(client: SupabaseClient, memberId: string, note: string) {
  const { error } = await client.rpc('send_nudge', { target: memberId, note: note.trim() });
  if (error) throw new Error(nudgeProblem(error.message));
}

/** Members the coach has nudged in the last day. */
export async function loadNudged(client: SupabaseClient, now = new Date()): Promise<Set<string>> {
  const since = new Date(now.getTime() - NUDGE_WINDOW_MS).toISOString();
  const { data, error } = await client.from('nudges').select('member_id').gte('created_at', since);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row: { member_id: string }) => row.member_id));
}
