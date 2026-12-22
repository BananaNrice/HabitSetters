// Reads the link in a Supabase email (reset password, confirm email) when it opens the app.
// Supabase sends the person back to the app with the session in the part after "#":
//   habitsetters://reset-password#access_token=…&refresh_token=…&type=recovery
// or, when the link has expired, with an error instead. Kept apart from Supabase so it can be tested.

import { LINK_USED_MESSAGE } from './auth-errors';

export type AuthLink =
  | { kind: 'session'; accessToken: string; refreshToken: string; type: string }
  | { kind: 'error'; message: string }
  | { kind: 'none' };

export function parseAuthLink(link: string | null | undefined): AuthLink {
  if (!link) return { kind: 'none' };
  // Some browsers hand the app the link with the "#" written as "%23". Read it the same way.
  const url = !link.includes('#') && /%23(access_token|error)/i.test(link) ? link.replace(/%23/i, '#') : link;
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
      message: expired ? LINK_USED_MESSAGE : 'This link could not be opened. Please ask for a new one from Forgot password.',
    };
  }
  return { kind: 'none' };
}
