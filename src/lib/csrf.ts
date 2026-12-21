import { AppError } from "./errors";
import { env } from "./env";

/** Origin check for cookie-authenticated route handler mutations. */
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return; // Same-origin browsers that omit Origin are protected by SameSite cookies.
  const allowed = new URL(env.APP_URL).origin;
  if (origin !== allowed) throw new AppError("Invalid origin", 403, "CSRF_BLOCKED");
}
