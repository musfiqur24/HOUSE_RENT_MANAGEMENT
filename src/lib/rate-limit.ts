type Bucket = { count: number; resetAt: number; blockedUntil?: number };

const buckets = new Map<string, Bucket>();

/**
 * Simple in-memory sliding-window rate limiter with lockout/backoff.
 * For multi-instance production use Redis; this protects single-instance dev deployments.
 */
export function rateLimit(key: string, max: number, windowMs: number, lockoutMs = 5 * 60 * 1000) {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { count: 0, resetAt: now + windowMs };

  if (bucket.blockedUntil && now < bucket.blockedUntil) {
    buckets.set(key, bucket);
    return { allowed: false, retryAfterMs: bucket.blockedUntil - now };
  }
  if (now >= bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + windowMs;
    bucket.blockedUntil = undefined;
  }
  bucket.count += 1;
  if (bucket.count > max) {
    bucket.blockedUntil = now + lockoutMs;
    buckets.set(key, bucket);
    return { allowed: false, retryAfterMs: lockoutMs };
  }
  buckets.set(key, bucket);
  return { allowed: true, retryAfterMs: 0 };
}

export function resetRateLimit(key: string) {
  buckets.delete(key);
}

export function clientKey(request: Request, suffix = "") {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || request.headers.get("x-real-ip") || "unknown";
  return `${ip}:${suffix}`;
}
