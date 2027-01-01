// A fetch for the Supabase client that gives up on a request that gets no answer.
//
// On a weak mobile signal a request can hang for a minute or more instead of failing. The app
// waits for the first sign-in check and the first loads before it hides the splash screen, so a
// hung request kept members on the yellow splash screen. Uploads and downloads of files (photos,
// videos, PDFs) get a much longer limit, because they can take a while on a slow connection, but
// they still end instead of spinning forever.

type Fetch = typeof fetch;

export const QUICK_REQUEST_MS = 15000;
/** Uploads and downloads of files: long enough for a big video on a slow connection. */
export const FILE_REQUEST_MS = 10 * 60 * 1000;

/**
 * True for the short calls that should answer in seconds: sign-in, data, and the storage calls
 * that only ask for a link or a list of files (not uploads or downloads).
 */
export function isQuickRequest(url: string): boolean {
  return (
    url.includes('/auth/v1/') ||
    url.includes('/rest/v1/') ||
    url.includes('/storage/v1/object/sign/') ||
    url.includes('/storage/v1/object/list/')
  );
}

export function timedFetch(base: Fetch, timeoutMs = QUICK_REQUEST_MS, fileTimeoutMs = FILE_REQUEST_MS): Fetch {
  return (async (input: Parameters<Fetch>[0], init?: Parameters<Fetch>[1]) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    const limit = isQuickRequest(url) ? timeoutMs : fileTimeoutMs;
    const stop = new AbortController();
    const outer = init?.signal;
    if (outer) {
      if (outer.aborted) stop.abort();
      else outer.addEventListener('abort', () => stop.abort(), { once: true });
    }
    const timer = setTimeout(() => stop.abort(), limit);
    try {
      return await base(input, { ...init, signal: stop.signal });
    } finally {
      clearTimeout(timer);
    }
  }) as Fetch;
}
