import { cookies } from "next/headers";
import { env } from "./env";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifySessionToken as verifyToken,
  type SessionPayload,
} from "./auth-token";

export type { SessionPayload } from "./auth-token";

const COOKIE = SESSION_COOKIE;

export async function createSessionToken(payload: SessionPayload) {
  return signSessionToken(payload, env.AUTH_SECRET);
}

export async function verifySessionToken(token: string) {
  return verifyToken(token, env.AUTH_SECRET);
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  try {
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string) {
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(COOKIE);
}

export { COOKIE };
