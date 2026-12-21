import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  connectDB: vi.fn().mockResolvedValue(undefined),
  tenancyFindById: vi.fn(),
  paymentCreate: vi.fn(),
  invoiceFind: vi.fn(),
  paymentFindByIdAndUpdate: vi.fn(),
  writeAudit: vi.fn().mockResolvedValue(undefined),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
// Actions authorize through the DB-validated current user, not the raw JWT.
vi.mock("@/lib/current-user", () => ({ getCurrentUser: mocks.getSession }));
vi.mock("@/lib/db", () => ({ connectDB: mocks.connectDB }));
vi.mock("@/modules/audit/service", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/modules/tenancies/model", () => ({
  TenancyModel: { findById: (...args: any[]) => mocks.tenancyFindById(...args) },
}));
vi.mock("@/modules/billing/model", () => ({
  PaymentModel: {
    create: (...args: any[]) => mocks.paymentCreate(...args),
    findById: (...args: any[]) => ({ /* not used */ }),
    findByIdAndUpdate: (...args: any[]) => mocks.paymentFindByIdAndUpdate(...args),
  },
  InvoiceModel: {
    find: (...args: any[]) => mocks.invoiceFind(...args),
  },
}));

import { recordManualPaymentAction, submitPaymentClaimAction, approveClaimAction } from "@/modules/payments/actions";

function fd(entries: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

describe("authorization (action-level)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects tenant sessions for admin-only manual payment recording", async () => {
    mocks.getSession.mockResolvedValue({
      sub: "tenant-user",
      role: "TENANT",
      name: "Tenant",
      phone: "01700000000",
      tokenVersion: 0,
      mustChangePassword: false,
      tenancyId: "tenancy-A",
      tenantProfileId: "profile-A",
    });

    const res = await recordManualPaymentAction(null, fd({
      tenancyId: "tenancy-A",
      amount: "100",
      method: "CASH",
    }));

    expect(res).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
  });

  it("rejects tenant sessions for admin-only claim approval", async () => {
    mocks.getSession.mockResolvedValue({
      sub: "tenant-user",
      role: "TENANT",
      name: "Tenant",
      phone: "01700000000",
      tokenVersion: 0,
      mustChangePassword: false,
      tenancyId: "tenancy-A",
      tenantProfileId: "profile-A",
    });

    await approveClaimAction(fd({ paymentId: "pay1" }));

    // approveClaimAction swallows errors and logs; critical invariant is no DB mutation.
    expect(mocks.paymentFindByIdAndUpdate).not.toHaveBeenCalled();
    expect(mocks.writeAudit).not.toHaveBeenCalled();
  });

  it("tenant cannot submit a claim for another tenancy (action uses session tenancy, ignores input)", async () => {
    mocks.getSession.mockResolvedValue({
      sub: "tenant-user",
      role: "TENANT",
      name: "Tenant",
      phone: "01700000000",
      tokenVersion: 0,
      mustChangePassword: false,
      tenancyId: "tenancy-A",
      tenantProfileId: "profile-A",
    });
    mocks.tenancyFindById.mockReturnValue({ lean: vi.fn().mockResolvedValue({ _id: "tenancy-A", apartmentId: "apt1" }) });
    mocks.paymentCreate.mockResolvedValue({ _id: "pay1", status: "PENDING_CONFIRMATION" });

    // Even if a malicious client tried to smuggle another tenancyId, the action never reads it.
    const form = fd({ amount: "50", method: "MOBILE_WALLET", transactionId: "TXN123", tenancyId: "tenancy-B" });
    const res = await submitPaymentClaimAction(null, form);

    expect(res).toMatchObject({ ok: true });
    expect(mocks.tenancyFindById).toHaveBeenCalledWith("tenancy-A");
    const createArg = mocks.paymentCreate.mock.calls[0][0];
    expect(createArg.tenancyId).toBe("tenancy-A");
    expect(createArg.tenancyId).not.toBe("tenancy-B");
    expect(createArg.status).toBe("PENDING_CONFIRMATION");
  });

  it("rejects unauthenticated claim submission", async () => {
    mocks.getSession.mockResolvedValue(null);

    const res = await submitPaymentClaimAction(null, fd({ amount: "50", method: "CASH", transactionId: "TXN123" }));

    expect(res).toMatchObject({ ok: false, code: "UNAUTHORIZED" });
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
  });
});
