// Turns a RevenueCat webhook event into the membership dates to save. No Deno or Node APIs here,
// so the same rules run in the Edge Function and in the tests.

export const MEMBER_ENTITLEMENT = 'member';

// Events that carry the member's current expiry. CANCELLATION keeps access until that date,
// and RevenueCat sets it to the refund time when Apple refunds.
const DATED_EVENTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
  'PRODUCT_CHANGE',
  'SUBSCRIPTION_EXTENDED',
  'TEMPORARY_ENTITLEMENT_GRANT',
  'CANCELLATION',
  'BILLING_ISSUE',
  'EXPIRATION',
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RevenueCatEvent = {
  type?: string;
  app_user_id?: string;
  aliases?: string[];
  entitlement_ids?: string[] | null;
  entitlement_id?: string | null;
  purchased_at_ms?: number | null;
  expiration_at_ms?: number | null;
  environment?: string;
};

export type MembershipAction =
  | { kind: 'save'; userId: string; startsOn: string; endsOn: string }
  | { kind: 'ignore'; reason: string };

const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The first day with no access: the expiry day itself only when it expires at midnight UTC. */
function endDay(ms: number) {
  const day = 24 * 60 * 60 * 1000;
  return utcDay(Math.ceil(ms / day) * day);
}

/** The Supabase user id, which the app passes to RevenueCat as the app user id. */
function memberId(event: RevenueCatEvent) {
  return [event.app_user_id, ...(event.aliases ?? [])].find((id): id is string => typeof id === 'string' && UUID.test(id));
}

export function membershipFromEvent(event: RevenueCatEvent | undefined, options: { allowSandbox: boolean }): MembershipAction {
  if (!event?.type) return { kind: 'ignore', reason: 'no event' };
  if (event.type === 'TEST') return { kind: 'ignore', reason: 'test event' };
  if (!DATED_EVENTS.has(event.type)) return { kind: 'ignore', reason: `${event.type} does not change the membership` };
  if (event.environment === 'SANDBOX' && !options.allowSandbox) return { kind: 'ignore', reason: 'sandbox purchase' };

  const entitlements = event.entitlement_ids ?? (event.entitlement_id ? [event.entitlement_id] : []);
  if (!entitlements.includes(MEMBER_ENTITLEMENT)) return { kind: 'ignore', reason: 'not the member entitlement' };

  const userId = memberId(event);
  if (!userId) return { kind: 'ignore', reason: 'no Supabase user id on the event' };
  if (!event.expiration_at_ms) return { kind: 'ignore', reason: 'no expiry date' };

  const startsOn = utcDay(event.purchased_at_ms ?? event.expiration_at_ms);
  return { kind: 'save', userId, startsOn, endsOn: endDay(event.expiration_at_ms) };
}

/** Compares the Authorization header with the secret without leaking how much matched. */
export function sameSecret(given: string | null, expected: string | undefined) {
  if (!given || !expected) return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}
