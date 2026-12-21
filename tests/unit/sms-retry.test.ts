import { describe, expect, it } from "vitest";
import { isRetryableHttpStatus, nextAttemptAt, retryDelayMs, shouldRetry } from "@/modules/sms/retry";

describe("SMS retry/backoff", () => {
  it("uses the 1m, 5m, 15m, 1h ladder", () => {
    expect(retryDelayMs(0)).toBe(60_000);
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(2)).toBe(5 * 60_000);
    expect(retryDelayMs(3)).toBe(15 * 60_000);
    expect(retryDelayMs(4)).toBe(60 * 60_000);
    expect(retryDelayMs(5)).toBe(60 * 60_000);
  });

  it("computes the next attempt timestamp", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    expect(nextAttemptAt(2, now).toISOString()).toBe("2026-01-01T00:05:00.000Z");
  });

  it("retries only retryable errors with budget left", () => {
    expect(shouldRetry({ retryable: true, attempts: 1, maxAttempts: 4 })).toBe(true);
    expect(shouldRetry({ retryable: true, attempts: 4, maxAttempts: 4 })).toBe(false);
    expect(shouldRetry({ retryable: false, attempts: 1, maxAttempts: 4 })).toBe(false);
  });

  it("classifies gateway HTTP statuses", () => {
    expect(isRetryableHttpStatus(500)).toBe(true);
    expect(isRetryableHttpStatus(503)).toBe(true);
    expect(isRetryableHttpStatus(429)).toBe(true);
    expect(isRetryableHttpStatus(408)).toBe(true);
    expect(isRetryableHttpStatus(400)).toBe(false);
    expect(isRetryableHttpStatus(401)).toBe(false);
    expect(isRetryableHttpStatus(404)).toBe(false);
  });
});
