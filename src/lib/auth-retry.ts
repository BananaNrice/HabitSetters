// When the server turns down a call because the sign-in token has run out, get a fresh token
// and try that call once more. Pure logic, so it can be tested without the app.
//
// Why: after the app sat in the background for over an hour, its sign-in token had expired.
// On return, Supabase's first attempt to renew it can fail (the phone's connection is still
// waking up), and Supabase then waits a minute before it tries again. Meanwhile every load
// went out without a valid token, the server answered 401, and the app showed "Could not load
// the feed. Check your connection." even with full signal.

type Fetch = typeof fetch;

/** Data and link calls that a fresh token can fix. Sign-in calls and uploads are left alone. */
export function isTokenRejection(url: string, status: number): boolean {
  if (status !== 401) return false;
  return url.includes('/rest/v1/') || url.includes('/storage/v1/object/sign/') || url.includes('/storage/v1/object/list/');
}

/** A body that can be sent a second time (text or nothing; not a file stream). */
function canResend(body: unknown): boolean {
  return body == null || typeof body === 'string';
}

export function retryWithFreshToken(base: Fetch, freshToken: () => Promise<string | null>): Fetch {
  return (async (input: Parameters<Fetch>[0], init?: Parameters<Fetch>[1]) => {
    const response = await base(input, init);
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    if (!isTokenRejection(url, response.status) || !canResend(init?.body)) return response;
    const token = await freshToken();
    if (!token) return response;
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return base(input, { ...init, headers });
  }) as Fetch;
}

/** Runs `refresh` once for everyone who asks at the same moment, and not again for `pauseMs` after it fails. */
export function sharedRefresh(refresh: () => Promise<string | null>, pauseMs = 10000): () => Promise<string | null> {
  let running: Promise<string | null> | null = null;
  let failedAt = 0;
  return () => {
    if (running) return running;
    if (failedAt && Date.now() - failedAt < pauseMs) return Promise.resolve(null);
    running = refresh()
      .catch(() => null)
      .then((token) => {
        failedAt = token ? 0 : Date.now();
        return token;
      })
      .finally(() => {
        running = null;
      });
    return running;
  };
}
