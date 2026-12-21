import { AppError } from "./errors";
import { env } from "./env";

/**
 * Origin check for cookie-authenticated route handler mutations.
 *
 * Browsers send Origin on cross-origin and same-origin POSTs; when it is absent
 * we fall back to Referer. Requests with neither are rejected: non-browser
 * clients must use a signed webhook or an explicit token instead of a session
 * cookie.
 */
export function assertSameOrigin(request: Request) {
  const allowed = new URL(env.APP_URL).origin;

  const origin = request.headers.get("origin");
  if (origin) {
    if (origin !== allowed) throw new AppError("Invalid origin", 403, "CSRF_BLOCKED");
    return;
  }

  const referer = request.headers.get("referer");
  if (!referer) throw new AppError("Missing origin", 403, "CSRF_BLOCKED");
  let refererOrigin: string;
  try {
    refererOrigin = new URL(referer).origin;
  } catch {
    throw new AppError("Invalid referer", 403, "CSRF_BLOCKED");
  }
  if (refererOrigin !== allowed) throw new AppError("Invalid origin", 403, "CSRF_BLOCKED");
}
