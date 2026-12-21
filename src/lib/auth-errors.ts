// Turns Supabase Auth errors from the reset-password flow into plain messages, so the member is told
// what actually happened: a wait before the next link, no connection, or a link that no longer works.
// Kept apart from Supabase so it can be tested.
import { SUPPORT_EMAIL } from './support';

type AuthErrorLike = { name?: string; message?: string; status?: number; code?: string } | null | undefined;

const NETWORK = /network request failed|network connection|failed to fetch|fetch failed|timed out|offline|internet connection/i;

/** True when the request never reached Supabase (no signal, app waking up), so trying again can work. */
export function isNetworkError(error: unknown): boolean {
  const e = error as AuthErrorLike;
  if (!e) return false;
  if (e.name === 'AuthRetryableFetchError') return true;
  if (e.status === 0) return true;
  return NETWORK.test(e.message ?? '');
}

/** Seconds Supabase asks the member to wait before another email, or null when it gives none. */
export function waitSeconds(error: unknown): number | null {
  const match = /after (\d+) seconds?/i.exec((error as AuthErrorLike)?.message ?? '');
  return match ? Number(match[1]) : null;
}

export type ResetRequestProblem = { message: string; wait: number | null };

/** What to show when "Send reset link" fails. */
export function resetRequestProblem(error: unknown): ResetRequestProblem {
  const e = error as AuthErrorLike;
  if (isNetworkError(e)) return { message: 'We could not send that. Check your connection and try again.', wait: null };
  const wait = waitSeconds(e);
  if (wait !== null) {
    return { message: `For your security, you can ask for another link in ${wait} ${wait === 1 ? 'second' : 'seconds'}.`, wait };
  }
  if (e?.code === 'over_email_send_rate_limit' || e?.status === 429 || /rate limit/i.test(e?.message ?? '')) {
    return { message: 'Too many reset emails have been sent recently. Please try again later.', wait: null };
  }
  if (e?.code === 'email_address_not_authorized') {
    return { message: `We can’t send email to this address right now. Please write to ${SUPPORT_EMAIL} for help.`, wait: null };
  }
  return { message: 'We could not send that link. Please try again in a minute.', wait: null };
}

/** Shown when the link in the email no longer works (used already, or expired). */
export const LINK_USED_MESSAGE =
  'This link has already been used or has expired. If you just chose a new password, log in with it. Otherwise, ask for a new link from Forgot password.';

/** Shown when the link is fine but the app could not reach Supabase to finish signing in. */
export const LINK_OFFLINE_MESSAGE =
  'We couldn’t reach HabitSetters to finish your reset. Check your connection, then tap Try again.';

/** Runs `attempt` until it succeeds or fails for a reason other than the network, waiting between tries. */
export async function retryOnNetwork<T extends { error: unknown }>(
  attempt: () => Promise<T>,
  tries = 3,
  delayMs = 1500,
): Promise<T> {
  let result = await attempt();
  for (let i = 1; i < tries && result.error && isNetworkError(result.error); i += 1) {
    await new Promise((resolve) => setTimeout(resolve, delayMs * i));
    result = await attempt();
  }
  return result;
}
