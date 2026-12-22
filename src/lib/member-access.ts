// Member access: Coach Cher gives a membership to someone who paid her directly, for the TestFlight
// launch. Two switches turn it off for the App Store version:
// - the build flag EXPO_PUBLIC_MANUAL_MEMBERSHIPS (anything but 1 hides the screen and its button), and
// - the server switch in public.app_switches (see 20261230000000_manual_memberships.sql), which
//   blocks the database functions even for an older build.
// Memberships already given keep working after either switch goes off.
import type { SupabaseClient } from '@supabase/supabase-js';

import { manualMembershipsSwitchedOn, type AccessRow, type GiveResult } from './member-access-rules';

export * from './member-access-rules';

export const manualMembershipsEnabled = manualMembershipsSwitchedOn(process.env.EXPO_PUBLIC_MANUAL_MEMBERSHIPS);

const fail = (message: string | undefined): never => {
  throw new Error(message || 'Something went wrong. Please try again.');
};

/** Whether the server still lets Cher give access. False before the migration is applied too. */
export async function loadAccessSwitch(client: SupabaseClient): Promise<boolean> {
  const { data, error } = await client.rpc('manual_memberships_on');
  return !error && data === true;
}

export async function loadMemberAccess(client: SupabaseClient): Promise<AccessRow[]> {
  const { data, error } = await client.rpc('coach_member_access');
  if (error) fail(error.message);
  return (data ?? []) as AccessRow[];
}

/** Gives or extends access until `ends` (YYYY-MM-DD, the first day without access). */
export async function giveAccess(client: SupabaseClient, email: string, ends: string): Promise<GiveResult> {
  const { data, error } = await client.rpc('coach_give_membership', { member_email: email, ends });
  if (error) fail(error.message);
  return data as GiveResult;
}

/** Ends access today, or cancels an invite. */
export async function endAccess(client: SupabaseClient, email: string): Promise<string> {
  const { data, error } = await client.rpc('coach_end_membership', { member_email: email });
  if (error) fail(error.message);
  return data as string;
}
