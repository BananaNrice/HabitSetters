// Can the phone reach the server? Pure logic with no React, so it can be tested on its own.
//
// One quick try is not enough on a phone. Right after the app opens, or after a switch
// between wifi and data, iOS often loses the first request ("the network connection was
// lost") or takes a few seconds to wake the radio. So we try a few times, with a longer
// wait each time, before we tell the member they are offline.

type Fetch = (url: string, init: { method: string; signal: AbortSignal }) => Promise<unknown>;

export type ReachableOptions = {
  tries?: number;
  timeoutMs?: number;
  pauseMs?: number;
};

export async function reachable(
  baseUrl: string | undefined,
  fetchFn: Fetch,
  { tries = 3, timeoutMs = 8000, pauseMs = 1500 }: ReachableOptions = {},
): Promise<boolean> {
  if (!baseUrl) return true; // demo mode has no server to reach
  for (let i = 0; i < tries; i += 1) {
    if (i > 0) await new Promise((done) => setTimeout(done, pauseMs));
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), timeoutMs);
    try {
      // Any answer, even an error page, means the network works. Only a failed request counts as offline.
      await fetchFn(`${baseUrl}/auth/v1/health`, { method: 'GET', signal: stop.signal });
      return true;
    } catch {
      // try again
    } finally {
      clearTimeout(timer);
    }
  }
  return false;
}
