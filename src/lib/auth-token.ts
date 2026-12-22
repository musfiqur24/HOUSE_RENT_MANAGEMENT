import { SignJWT, jwtVerify, type JWTPayload } from "jose";

/**
 * Single source of truth for session JWTs.
 *
 * Web sessions are httpOnly cookie tokens (24h). Mobile uses short-lived bearer
 * access tokens (15 min) with a rotating refresh token. Both share the same
 * claims and secret, but different audiences, so a web cookie can never be
 * replayed as a mobile bearer token or vice versa.
 */

export const SESSION_COOKIE = "hrms_session";
export const SESSION_ISSUER = "home-rental";
export const SESSION_AUDIENCE = "home-rental-web";
export const MOBILE_AUDIENCE = "home-rental-mobile";
export const SESSION_ALG = "HS256";
export const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours
export const MOBILE_ACCESS_TTL_SECONDS = 60 * 15; // 15 minutes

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

function toClaims(payload: SessionPayload) {
  return {
    role: payload.role,
    name: payload.name,
    phone: payload.phone,
    tokenVersion: payload.tokenVersion,
    ...(payload.tenantProfileId ? { tenantProfileId: payload.tenantProfileId } : {}),
    ...(payload.tenancyId ? { tenancyId: payload.tenancyId } : {}),
    mustChangePassword: payload.mustChangePassword,
  };
}

function fromClaims(payload: JWTPayload): SessionPayload {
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

async function sign(payload: SessionPayload, audience: string, ttlSeconds: number, rawSecret?: string | null) {
  return new SignJWT(toClaims(payload))
    .setProtectedHeader({ alg: SESSION_ALG, typ: "JWT" })
    .setSubject(payload.sub)
    .setIssuer(SESSION_ISSUER)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSeconds)
    .sign(secretKey(rawSecret));
}

async function verify(token: string, audience: string, rawSecret?: string | null) {
  const { payload } = await jwtVerify(token, secretKey(rawSecret), {
    algorithms: [SESSION_ALG],
    issuer: SESSION_ISSUER,
    audience,
  });
  return fromClaims(payload);
}

export async function signSessionToken(payload: SessionPayload, rawSecret?: string | null): Promise<string> {
  return sign(payload, SESSION_AUDIENCE, SESSION_TTL_SECONDS, rawSecret);
}

export async function verifySessionToken(token: string, rawSecret?: string | null): Promise<SessionPayload> {
  return verify(token, SESSION_AUDIENCE, rawSecret);
}

export async function signMobileAccessToken(payload: SessionPayload, rawSecret?: string | null): Promise<string> {
  return sign(payload, MOBILE_AUDIENCE, MOBILE_ACCESS_TTL_SECONDS, rawSecret);
}

export async function verifyMobileAccessToken(token: string, rawSecret?: string | null): Promise<SessionPayload> {
  return verify(token, MOBILE_AUDIENCE, rawSecret);
}
