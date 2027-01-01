// A phone coming back from the background often loses its first request ("the network
// connection was lost"), and a weak signal can drop a few in a row. Trying again after a short
// pause, waiting longer each time, hides those blips. After the last try the error is reported,
// so a real problem still shows. Only use this for loads (reads): trying a write again could
// save it twice.

export type RetryOptions = {
  /** How many times to try in all, the first try included. */
  tries?: number;
  /** The pause before the second try. Each later pause is twice the one before. */
  firstPauseMs?: number;
  /** The longest pause between two tries. */
  maxPauseMs?: number;
};

/** The pause before try number `attempt` (2 for the second try, and so on). */
export function pauseBefore(attempt: number, firstPauseMs: number, maxPauseMs: number): number {
  return Math.min(firstPauseMs * 2 ** (attempt - 2), maxPauseMs);
}

export async function retryWithBackoff<T>(load: () => Promise<T>, { tries = 3, firstPauseMs = 1000, maxPauseMs = 8000 }: RetryOptions = {}): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= Math.max(1, tries); attempt += 1) {
    if (attempt > 1) await new Promise((done) => setTimeout(done, pauseBefore(attempt, firstPauseMs, maxPauseMs)));
    try {
      return await load();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/** One more try after a pause. Kept for callers that want a single quick retry. */
export function retryOnce<T>(load: () => Promise<T>, pauseMs = 1500): Promise<T> {
  return retryWithBackoff(load, { tries: 2, firstPauseMs: pauseMs });
}
