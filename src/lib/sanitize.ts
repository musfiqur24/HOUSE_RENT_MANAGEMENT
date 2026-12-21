/** Escapes HTML so markdown/plain text announcements cannot inject scripts. */
export function sanitizeRichText(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Removes Mongo operator keys ($ and .) from plain object inputs. */
export function stripMongoOperators<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripMongoOperators) as T;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith("$") || key.includes(".")) continue;
      out[key] = stripMongoOperators(child);
    }
    return out as T;
  }
  return value;
}
