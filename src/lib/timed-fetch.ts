// A fetch for the Supabase client that gives up on a request that gets no answer.
//
// On a weak mobile signal a request can hang for a minute or more instead of failing. The app
// waits for the first sign-in check and the first loads before it hides the splash screen, so a
// hung request kept members on the yellow splash screen. Uploads (photos, videos, files) are left
// alone, because they can take longer on a slow connection.

type Fetch = typeof fetch;

export const QUICK_REQUEST_MS = 15000;

/** True for the short calls that should answer in seconds: sign-in and data, not storage uploads. */
export function isQuickRequest(url: string): boolean {
  return url.includes('/auth/v1/') || url.includes('/rest/v1/');
}

export function timedFetch(base: Fetch, timeoutMs = QUICK_REQUEST_MS): Fetch {
  return (async (input: Parameters<Fetch>[0], init?: Parameters<Fetch>[1]) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    if (!isQuickRequest(url)) return base(input, init);
    const stop = new AbortController();
    const outer = init?.signal;
    if (outer) {
      if (outer.aborted) stop.abort();
      else outer.addEventListener('abort', () => stop.abort(), { once: true });
    }
    const timer = setTimeout(() => stop.abort(), timeoutMs);
    try {
      return await base(input, { ...init, signal: stop.signal });
    } finally {
      clearTimeout(timer);
    }
  }) as Fetch;
}
