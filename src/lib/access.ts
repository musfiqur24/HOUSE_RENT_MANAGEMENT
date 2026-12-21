import { forbidden } from "./errors";
import type { SessionPayload } from "./session";

/**
 * Who is asking. Anything with a user id and role can be scoped.
 * - SUPER_ADMIN: platform owner, unrestricted.
 * - ADMIN: property manager, restricted to records with ownerId === sub.
 * - TENANT: portal user, restricted to their own tenancy (handled separately).
 */
export type Viewer = Pick<SessionPayload, "sub" | "role">;

export function isSuperAdmin(viewer: Viewer) {
  return viewer.role === "SUPER_ADMIN";
}

/**
 * Mongo filter fragment that limits a collection to what the viewer may see.
 * Super admins get an empty filter (everything); admins get `{ ownerId: sub }`.
 */
export function ownerFilter(viewer: Viewer, field = "ownerId"): Record<string, unknown> {
  if (viewer.role === "TENANT") forbidden("Tenant sessions cannot access admin workspaces");
  return isSuperAdmin(viewer) ? {} : { [field]: viewer.sub };
}

/** Throws 403 when an admin tries to touch a record owned by another admin. */
export function assertOwner(viewer: Viewer, ownerId: unknown): void {
  if (isSuperAdmin(viewer)) return;
  if (!ownerId || String(ownerId) !== viewer.sub) {
    forbidden("You do not have access to this resource");
  }
}

/** True when the viewer may read the record without throwing. */
export function canAccessOwner(viewer: Viewer, ownerId: unknown): boolean {
  return isSuperAdmin(viewer) || (!!ownerId && String(ownerId) === viewer.sub);
}
