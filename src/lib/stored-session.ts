// Reads who is signed in on this phone straight from the saved Supabase session, with no network.
//
// When the app opens with an expired access token and no working connection (a weak signal,
// or mobile data that is not getting through), Supabase cannot refresh the token. It then reports
// "no session" even though the member never signed out, and the app showed the Log in / Sign up
// screen. The saved session is still on the phone, and Supabase refreshes it by itself once the
// connection comes back. So we keep the member signed in from it in the meantime.
// If the server has really ended the session, the next refresh signs them out as before.

export type StoredUser = { id: string; name: string };

/** The key supabase-js uses for the saved session: sb-<project ref>-auth-token. */
export function sessionStorageKey(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
}

/** The member in a saved session, or null if there is no usable one. */
export function storedUser(raw: string | null | undefined): StoredUser | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as {
      refresh_token?: unknown;
      user?: { id?: unknown; user_metadata?: { display_name?: unknown } } | null;
    } | null;
    if (!saved || typeof saved.refresh_token !== 'string' || !saved.refresh_token) return null;
    const id = saved.user?.id;
    if (typeof id !== 'string' || !id) return null;
    const name = saved.user?.user_metadata?.display_name;
    return { id, name: typeof name === 'string' && name ? name : 'friend' };
  } catch {
    return null;
  }
}
