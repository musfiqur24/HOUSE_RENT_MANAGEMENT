/** Backoff ladder for retryable SMS failures: 1m, 5m, 15m, 1h. */
export const SMS_RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000] as const;

/**
 * Delay before the next attempt, based on how many attempts already failed.
 * Attempt 1 failed -> 1m, 2 -> 5m, 3 -> 15m, 4+ -> 1h.
 */
export function retryDelayMs(failedAttempts: number): number {
  const index = Math.max(0, Math.min(failedAttempts - 1, SMS_RETRY_DELAYS_MS.length - 1));
  return SMS_RETRY_DELAYS_MS[index];
}

export function nextAttemptAt(failedAttempts: number, now: Date = new Date()): Date {
  return new Date(now.getTime() + retryDelayMs(failedAttempts));
}

/** Gateway HTTP statuses that are worth retrying (network-ish / server-side). */
export function isRetryableHttpStatus(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}

/** A retry is allowed while the provider says it is retryable and budget remains. */
export function shouldRetry(input: { retryable: boolean; attempts: number; maxAttempts: number }): boolean {
  return input.retryable && input.attempts < input.maxAttempts;
}
