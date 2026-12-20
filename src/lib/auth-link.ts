// Reads the link in a Supabase email (reset password, confirm email) when it opens the app.
// Supabase sends the person back to the app with the session in the part after "#":
//   habitsetters://reset-password#access_token=…&refresh_token=…&type=recovery
// or, when the link has expired, with an error instead. Kept apart from Supabase so it can be tested.

export type AuthLink =
  | { kind: 'session'; accessToken: string; refreshToken: string; type: string }
  | { kind: 'error'; message: string }
  | { kind: 'none' };

export function parseAuthLink(url: string | null | undefined): AuthLink {
  if (!url) return { kind: 'none' };
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const params = new URLSearchParams(hash);
  for (const [k, v] of new URLSearchParams(query)) if (!params.has(k)) params.set(k, v);

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'session', accessToken, refreshToken, type: params.get('type') ?? '' };

  const error = params.get('error_description') ?? params.get('error');
  if (error) {
    const expired = /expired|invalid|not found/i.test(error) || params.get('error_code') === 'otp_expired';
    return {
      kind: 'error',
      message: expired
        ? 'This link has expired or has already been used. Please request a new one.'
        : 'This link could not be opened. Please request a new one.',
    };
  }
  return { kind: 'none' };
}
