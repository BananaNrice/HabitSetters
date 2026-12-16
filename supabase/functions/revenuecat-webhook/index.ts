// RevenueCat webhook: keeps public.memberships in step with Apple purchases, renewals,
// cancellations, refunds and expiries. Deploy with --no-verify-jwt; RevenueCat proves itself
// with the Authorization header set in its dashboard, which must equal REVENUECAT_WEBHOOK_SECRET.
//
// Secrets: REVENUECAT_WEBHOOK_SECRET (required), REVENUECAT_ALLOW_SANDBOX=1 on the dev project only.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { membershipFromEvent, sameSecret, type RevenueCatEvent } from './event.ts';

function adminKey() {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) return (JSON.parse(keys) as Record<string, string>).default;
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, adminKey()!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (body: unknown, status = 200) => Response.json(body, { status });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!sameSecret(req.headers.get('Authorization'), Deno.env.get('REVENUECAT_WEBHOOK_SECRET'))) {
    return json({ error: 'unauthorized' }, 401);
  }

  let event: RevenueCatEvent | undefined;
  try {
    event = ((await req.json()) as { event?: RevenueCatEvent }).event;
  } catch {
    return json({ error: 'bad body' }, 400);
  }

  const action = membershipFromEvent(event, { allowSandbox: Deno.env.get('REVENUECAT_ALLOW_SANDBOX') === '1' });
  if (action.kind === 'ignore') {
    console.log('Ignored RevenueCat event', event?.type, action.reason);
    return json({ ok: true, ignored: action.reason });
  }

  const { data, error } = await admin.rpc('apply_store_membership', {
    member: action.userId,
    starts: action.startsOn,
    ends: action.endsOn,
  });
  if (error) {
    // A 500 makes RevenueCat retry later.
    console.error('Could not save membership', event?.type, error.message);
    return json({ error: 'could not save' }, 500);
  }
  console.log('Membership', data, event?.type, action.startsOn, action.endsOn);
  return json({ ok: true, result: data });
});
