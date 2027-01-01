import './install-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { retryWithFreshToken, sharedRefresh } from './auth-retry';
import { timedFetch } from './timed-fetch';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// After one failed try to renew the sign-in token, supabase-js waits a minute before it tries
// again with the same token. A failure from while the phone was asleep or just waking up should
// not hold back the first loads when the member comes back, so we clear that wait at those
// moments. (Internal field; if a later supabase-js drops it, this does nothing.)
function clearRefreshWait(client: SupabaseClient) {
  (client.auth as unknown as { lastRefreshFailure?: unknown }).lastRefreshFailure = null;
}

// A new sign-in token, shared by every call that was turned down at the same moment.
const freshToken = sharedRefresh(async () => {
  if (!supabase) return null;
  clearRefreshWait(supabase);
  const { data } = await supabase.auth.refreshSession();
  return data.session?.access_token ?? null;
});

// null until .env.local is filled in. In development the app then runs in demo mode.
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: {
          storage: localStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
        // A request that hangs on a weak signal fails after a while instead of keeping the app waiting,
        // and a call turned down for an expired sign-in token is tried once more with a fresh one.
        global: { fetch: retryWithFreshToken(timedFetch(fetch), freshToken) },
      })
    : null;

if (supabase) {
  const client = supabase;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      clearRefreshWait(client);
      client.auth.startAutoRefresh();
    } else client.auth.stopAutoRefresh();
  });
}
