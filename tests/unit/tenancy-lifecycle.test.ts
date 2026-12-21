import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  return {
    connectDB: vi.fn().mockResolvedValue(undefined),
    writeAudit: vi.fn().mockResolvedValue(undefined),
    hashPassword: vi.fn().mockResolvedValue("hashed_pw"),
    randomPassword: vi.fn().mockReturnValue("TempPass123!"),
    toMinor: vi.fn((n: number) => Math.round(n * 100)),
    fromMinor: vi.fn((n: number) => (n / 100).toFixed(2)),
    apartmentFindById: vi.fn(),
    getActiveTenancyForApartment: vi.fn(),
    findTenantProfileByPhone: vi.fn(),
    createTenantProfile: vi.fn(),
    tenantProfileFindByIdAndUpdate: vi.fn(),
    userFindOne: vi.fn(),
    userCreate: vi.fn(),
    tenancyCreate: vi.fn(),
    tenancyFindById: vi.fn(),
    setApartmentStatus: vi.fn().mockResolvedValue(undefined),
    setUserActiveTenancy: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("@/lib/db", () => ({ connectDB: mocks.connectDB }));
vi.mock("@/modules/audit/service", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/lib/password", () => ({ hashPassword: mocks.hashPassword }));
vi.mock("@/lib/utils", () => ({
  randomPassword: mocks.randomPassword,
  monthKey: (d: Date) => "2026-01",
  cn: (...a: any[]) => a.join(" "),
  nowDhaka: () => new Date(),
  safeId: (v: any) => String(v),
  slugUnit: () => "X",
}));
vi.mock("@/lib/money", () => ({ toMinor: mocks.toMinor, fromMinor: mocks.fromMinor }));
vi.mock("@/modules/properties/model", () => ({
  ApartmentModel: { findById: (...args: any[]) => mocks.apartmentFindById(...args) },
}));
vi.mock("@/modules/auth/model", () => ({
  UserModel: {
    findOne: (...args: any[]) => mocks.userFindOne(...args),
    create: (...args: any[]) => mocks.userCreate(...args),
  },
}));
vi.mock("./repository", () => ({
  getActiveTenancyForApartment: (...args: any[]) => mocks.getActiveTenancyForApartment(...args),
  findTenantProfileByPhone: (...args: any[]) => mocks.findTenantProfileByPhone(...args),
  createTenantProfile: (...args: any[]) => mocks.createTenantProfile(...args),
  setApartmentStatus: (...args: any[]) => mocks.setApartmentStatus(...args),
  setUserActiveTenancy: (...args: any[]) => mocks.setUserActiveTenancy(...args),
}));
vi.mock("./model", () => ({
  TenancyModel: {
    create: (...args: any[]) => mocks.tenancyCreate(...args),
    findById: (...args: any[]) => mocks.tenancyFindById(...args),
  },
  TenantProfileModel: {
    findByIdAndUpdate: (...args: any[]) => mocks.tenantProfileFindByIdAndUpdate(...args),
  },
}));

import { assignTenancy, endTenancy } from "@/modules/tenancies/service";

describe("tenancy lifecycle invariants", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects assignment when apartment already has an active tenancy (one active tenancy per apartment)", async () => {
    mocks.apartmentFindById.mockReturnValue({
      lean: vi.fn().mockResolvedValue({ _id: "apt1", status: "VACANT", isArchived: false }),
    });
    mocks.getActiveTenancyForApartment.mockResolvedValue({ _id: "ten-existing", status: "ACTIVE" });

    await expect(
      assignTenancy("admin1", {
        apartmentId: "507f1f77bcf86cd799439011",
        fullName: "Jane Tenant",
        phone: "01700000000",
        startDate: "2026-01-01",
        monthlyRent: 12000,
        deposit: 0,
        billingDay: 1,
        dueDay: 10,
      })
    ).rejects.toMatchObject({ code: "ALREADY_OCCUPIED", status: 409 });

    expect(mocks.tenancyCreate).not.toHaveBeenCalled();
    expect(mocks.setApartmentStatus).not.toHaveBeenCalled();
    expect(mocks.writeAudit).not.toHaveBeenCalled();
  });

  it("assigns tenancy, creates/reactivates user, marks apartment occupied, and returns generated password once", async () => {
    mocks.apartmentFindById.mockReturnValue({
      lean: vi.fn().mockResolvedValue({ _id: "apt1", status: "VACANT", isArchived: false }),
    });
    mocks.getActiveTenancyForApartment.mockResolvedValue(null);
    mocks.findTenantProfileByPhone.mockResolvedValue(null);
    mocks.createTenantProfile.mockResolvedValue({ _id: "profile1" });
    mocks.userFindOne.mockResolvedValue(null);
    mocks.userCreate.mockResolvedValue({ _id: "user1" });
    mocks.tenancyCreate.mockResolvedValue({ _id: "ten1" });

    const result = await assignTenancy("admin1", {
      apartmentId: "507f1f77bcf86cd799439011",
      fullName: "Jane Tenant",
      phone: "01700000000",
      email: "jane@example.com",
      startDate: "2026-01-01",
      monthlyRent: 12000,
      deposit: 24000,
      billingDay: 1,
      dueDay: 10,
      charges: "Water:200,Gas:100",
    });

    expect(mocks.userCreate).toHaveBeenCalledWith(expect.objectContaining({
      role: "TENANT",
      phone: "01700000000",
      mustChangePassword: true,
      isActive: true,
      tokenVersion: 0,
      tenantProfileId: "profile1",
    }));
    expect(mocks.tenancyCreate).toHaveBeenCalledWith(expect.objectContaining({
      apartmentId: "507f1f77bcf86cd799439011",
      tenantProfileId: "profile1",
      userId: "user1",
      status: "ACTIVE",
      monthlyRent: 1200000,
      deposit: 2400000,
    }));
    expect(mocks.setApartmentStatus).toHaveBeenCalledWith("507f1f77bcf86cd799439011", "OCCUPIED");
    expect(mocks.setUserActiveTenancy).toHaveBeenCalledWith("user1", "ten1", true);
    expect(mocks.writeAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "tenancy.assign", entityType: "Tenancy", entityId: "ten1" }));
    expect(result).toEqual({ tenancyId: "ten1", userPhone: "01700000000", generatedPassword: "TempPass123!" });
  });

  it("ending a tenancy revokes portal access and frees the apartment", async () => {
    const tenancyDoc = {
      _id: "ten1",
      apartmentId: "apt1",
      userId: "user1",
      status: "ACTIVE",
      endDate: null,
      endReason: undefined,
      settlement: undefined,
      save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({ _id: "ten1", status: "ENDED" }),
    };
    mocks.tenancyFindById.mockResolvedValue(tenancyDoc);

    const result = await endTenancy("admin1", {
      tenancyId: "507f1f77bcf86cd799439011",
      endDate: "2026-02-01",
      endReason: "Moved out",
      depositRefund: 1000,
      deductions: 200,
    });

    expect(tenancyDoc.status).toBe("ENDED");
    expect(tenancyDoc.endReason).toBe("Moved out");
    expect(tenancyDoc.save).toHaveBeenCalledTimes(1);
    // revokes portal access (sets activeTenancy null, isActive false, bumps tokenVersion in repo impl)
    expect(mocks.setUserActiveTenancy).toHaveBeenCalledWith("user1", null, false);
    expect(mocks.setApartmentStatus).toHaveBeenCalledWith("apt1", "VACANT");
    expect(mocks.writeAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: "tenancy.end",
      before: { status: "ACTIVE", endDate: null },
    }));
    expect(result).toEqual({ tenancyId: "507f1f77bcf86cd799439011" });
  });

  it("refuses to end a non-active tenancy", async () => {
    mocks.tenancyFindById.mockResolvedValue({ _id: "ten1", status: "ENDED" });

    await expect(
      endTenancy("admin1", { tenancyId: "507f1f77bcf86cd799439011", endDate: "2026-02-01" })
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });

    expect(mocks.setApartmentStatus).not.toHaveBeenCalled();
    expect(mocks.setUserActiveTenancy).not.toHaveBeenCalled();
  });
});
