import { SignJWT, jwtVerify } from "jose";

/**
 * Single source of truth for session JWTs.
 *
 * The token is signed with HS256 and carries the role claim, so both the proxy
 * (route gate) and the server (pages/actions) can authorize from the same
 * signed claims. The cookie is httpOnly; nothing is ever stored in
 * localStorage. Role claims are still revalidated against the database before
 * privileged work (see getCurrentUser), because a JWT stays valid until expiry.
 */

export const SESSION_COOKIE = "hrms_session";
export const SESSION_ISSUER = "home-rental";
export const SESSION_AUDIENCE = "home-rental-web";
export const SESSION_ALG = "HS256";
export const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

export const DEV_AUTH_SECRET = "dev-secret-change-me-please-123456";

export type SessionRole = "ADMIN" | "SUPER_ADMIN" | "TENANT";

export type SessionPayload = {
  sub: string;
  role: SessionRole;
  name: string;
  phone: string;
  tokenVersion: number;
  tenantProfileId?: string;
  tenancyId?: string;
  mustChangePassword: boolean;
};

export function isSessionRole(value: unknown): value is SessionRole {
  return value === "ADMIN" || value === "SUPER_ADMIN" || value === "TENANT";
}

/**
 * Fails closed in production when the secret is missing, the dev default, or
 * too short. Called lazily (per request), never at module load, so `next build`
 * does not need runtime secrets.
 */
export function resolveAuthSecret(raw?: string | null): string {
  const value = raw && raw.length > 0 ? raw : DEV_AUTH_SECRET;
  if (process.env.NODE_ENV === "production" && (value === DEV_AUTH_SECRET || value.length < 32)) {
    throw new Error("AUTH_SECRET must be a random string of at least 32 characters in production");
  }
  return value;
}

function secretKey(raw?: string | null) {
  return new TextEncoder().encode(resolveAuthSecret(raw));
}

export async function signSessionToken(payload: SessionPayload, rawSecret?: string | null): Promise<string> {
  return new SignJWT({
    role: payload.role,
    name: payload.name,
    phone: payload.phone,
    tokenVersion: payload.tokenVersion,
    ...(payload.tenantProfileId ? { tenantProfileId: payload.tenantProfileId } : {}),
    ...(payload.tenancyId ? { tenancyId: payload.tenancyId } : {}),
    mustChangePassword: payload.mustChangePassword,
  })
    .setProtectedHeader({ alg: SESSION_ALG, typ: "JWT" })
    .setSubject(payload.sub)
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS)
    .sign(secretKey(rawSecret));
}

export async function verifySessionToken(token: string, rawSecret?: string | null): Promise<SessionPayload> {
  const { payload } = await jwtVerify(token, secretKey(rawSecret), {
    algorithms: [SESSION_ALG],
    issuer: SESSION_ISSUER,
    audience: SESSION_AUDIENCE,
  });
  if (typeof payload.sub !== "string" || !payload.sub) throw new Error("Invalid session subject");
  if (!isSessionRole(payload.role)) throw new Error("Invalid session role");
  if (typeof payload.tokenVersion !== "number") throw new Error("Invalid session version");
  return {
    sub: payload.sub,
    role: payload.role,
    name: typeof payload.name === "string" ? payload.name : "",
    phone: typeof payload.phone === "string" ? payload.phone : "",
    tokenVersion: payload.tokenVersion,
    tenantProfileId: typeof payload.tenantProfileId === "string" ? payload.tenantProfileId : undefined,
    tenancyId: typeof payload.tenancyId === "string" ? payload.tenancyId : undefined,
    mustChangePassword: payload.mustChangePassword === true,
  };
}
