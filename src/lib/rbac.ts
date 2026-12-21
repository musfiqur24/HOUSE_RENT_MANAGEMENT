import type { SessionPayload } from "./session";
import { forbidden, unauthorized } from "./errors";

export type Role = "ADMIN" | "SUPER_ADMIN" | "TENANT";

export function requireAuth(session: SessionPayload | null): asserts session is SessionPayload {
  if (!session) unauthorized();
}

export function requireRole(session: SessionPayload | null, roles: Role[]): asserts session is SessionPayload {
  requireAuth(session);
  if (session.mustChangePassword) forbidden("You must change your password before continuing");
  if (!roles.includes(session.role)) forbidden();
}

export function requireAdmin(session: SessionPayload | null): asserts session is SessionPayload {
  requireRole(session, ["ADMIN", "SUPER_ADMIN"]);
}

export function requireTenant(session: SessionPayload | null): asserts session is SessionPayload & { tenancyId: string; tenantProfileId: string } {
  requireRole(session, ["TENANT"]);
  if (!session.tenancyId || !session.tenantProfileId) forbidden("No active tenancy");
}
