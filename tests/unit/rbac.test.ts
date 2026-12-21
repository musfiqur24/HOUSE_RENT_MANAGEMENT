import { describe, expect, it, vi, beforeEach } from "vitest";

const sessionMock = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/session", () => sessionMock);

import { requireAdmin, requireTenant, requireAuth } from "@/lib/rbac";
import { getCurrentUser } from "@/lib/current-user";

describe("RBAC guards", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects unauthenticated access", () => {
    expect(() => requireAuth(null)).toThrowError(expect.objectContaining({ status: 401, code: "UNAUTHORIZED" }));
  });

  it("rejects tenant sessions for admin-only actions", () => {
    const tenantSession = { sub: "u1", role: "TENANT", name: "T", phone: "1", tokenVersion: 0, mustChangePassword: false, tenancyId: "t1", tenantProfileId: "p1" } as any;
    expect(() => requireAdmin(tenantSession)).toThrowError(expect.objectContaining({ status: 403, code: "FORBIDDEN" }));
  });

  it("allows admin sessions for admin-only actions", () => {
    const adminSession = { sub: "a1", role: "ADMIN", name: "A", phone: "1", tokenVersion: 0, mustChangePassword: false } as any;
    expect(() => requireAdmin(adminSession)).not.toThrow();
  });

  it("requires tenant session to have active tenancy context", () => {
    const tenantNoTenancy = { sub: "u1", role: "TENANT", name: "T", phone: "1", tokenVersion: 0, mustChangePassword: false } as any;
    expect(() => requireTenant(tenantNoTenancy)).toThrowError(expect.objectContaining({ status: 403, code: "FORBIDDEN" }));
  });

  it("accepts tenant session with tenancy context", () => {
    const tenantSession = { sub: "u1", role: "TENANT", name: "T", phone: "1", tokenVersion: 0, mustChangePassword: false, tenancyId: "t1", tenantProfileId: "p1" } as any;
    expect(() => requireTenant(tenantSession)).not.toThrow();
  });
});
