import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  connectDB: vi.fn().mockResolvedValue(undefined),
  userFindById: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/db", () => ({ connectDB: mocks.connectDB }));
vi.mock("@/modules/auth/model", () => ({
  UserModel: { findById: (...args: any[]) => mocks.userFindById(...args) },
}));

import { getCurrentUser } from "@/lib/current-user";

describe("getCurrentUser tenancy isolation / session validity", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns null when session is missing", async () => {
    mocks.getSession.mockResolvedValue(null);
    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("returns null when tokenVersion no longer matches (session revoked)", async () => {
    mocks.getSession.mockResolvedValue({ sub: "u1", role: "TENANT", tokenVersion: 1, tenancyId: "ten1", tenantProfileId: "p1" });
    mocks.userFindById.mockReturnValue({ lean: vi.fn().mockResolvedValue({ _id: "u1", isActive: true, role: "TENANT", tokenVersion: 2, activeTenancyId: "ten1", tenantProfileId: "p1" }) });
    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("returns null for tenant with no active tenancy (access revoked after move-out)", async () => {
    mocks.getSession.mockResolvedValue({ sub: "u1", role: "TENANT", tokenVersion: 2, tenancyId: "ten1", tenantProfileId: "p1" });
    mocks.userFindById.mockReturnValue({ lean: vi.fn().mockResolvedValue({ _id: "u1", isActive: true, role: "TENANT", tokenVersion: 2, activeTenancyId: null, tenantProfileId: "p1" }) });
    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("uses DB-backed activeTenancyId (not stale session) preventing cross-tenancy access", async () => {
    mocks.getSession.mockResolvedValue({ sub: "u1", role: "TENANT", tokenVersion: 3, tenancyId: "ten-stale", tenantProfileId: "p1", name: "T", phone: "1", mustChangePassword: false });
    mocks.userFindById.mockReturnValue({ lean: vi.fn().mockResolvedValue({
      _id: "u1", isActive: true, role: "TENANT", tokenVersion: 3, activeTenancyId: "ten-current", tenantProfileId: "p1", name: "Tenant", mustChangePassword: false,
    }) });

    const user = await getCurrentUser();
    expect(user).not.toBeNull();
    expect(user!.tenancyId).toBe("ten-current");
    expect(user!.tenancyId).not.toBe("ten-stale");
  });
});
