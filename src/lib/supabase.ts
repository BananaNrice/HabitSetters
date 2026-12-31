import './install-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { timedFetch } from './timed-fetch';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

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
        // A request that hangs on a weak signal fails after a while instead of keeping the app waiting.
        global: { fetch: timedFetch(fetch) },
      })
    : null;

if (supabase) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
