import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const paymentDoc = (over: Record<string, unknown> = {}) => ({
    _id: "pay1",
    tenancyId: "ten1",
    apartmentId: "apt1",
    amount: 5000,
    status: "CONFIRMED",
    method: "CASH",
    receiptNo: "RCP-1",
    paidAt: new Date("2026-01-01"),
    save: vi.fn().mockResolvedValue(undefined),
    ...over,
  });

  const invoiceDocs: any[] = [];

  return {
    connectDB: vi.fn().mockResolvedValue(undefined),
    writeAudit: vi.fn().mockResolvedValue(undefined),
    tenancyFindById: vi.fn(),
    paymentCreate: vi.fn(),
    paymentFindById: vi.fn(),
    paymentFindByIdAndUpdate: vi.fn(),
    invoiceFind: vi.fn(),
    invoiceFindById: vi.fn(),
    invoiceFindByIdAndUpdate: vi.fn(),
    invoiceDocs,
    paymentDoc,
    counterFindOneAndUpdate: vi.fn(),
  };
});

vi.mock("@/lib/db", () => ({ connectDB: mocks.connectDB }));
vi.mock("@/modules/audit/service", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/modules/notifications/service", () => ({
  notifyUsers: vi.fn().mockResolvedValue(undefined),
  notifyAdmins: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/modules/sms/service", () => ({
  queuePaymentReceivedSms: vi.fn().mockResolvedValue(null),
}));
vi.mock("../../src/modules/payments/model", () => ({
  CounterModel: { findOneAndUpdate: mocks.counterFindOneAndUpdate },
}));
vi.mock("@/modules/tenancies/model", () => ({
  TenancyModel: { findById: (...args: any[]) => mocks.tenancyFindById(...args) },
}));
vi.mock("@/modules/billing/model", () => ({
  PaymentModel: {
    create: (...args: any[]) => mocks.paymentCreate(...args),
    findById: (...args: any[]) => mocks.paymentFindById(...args),
    findByIdAndUpdate: (...args: any[]) => mocks.paymentFindByIdAndUpdate(...args),
  },
  InvoiceModel: {
    find: (...args: any[]) => mocks.invoiceFind(...args),
    findById: (...args: any[]) => mocks.invoiceFindById(...args),
  },
}));

import { allocatePayment, recordPayment } from "@/modules/payments/service";

function makeInvoice(over: Record<string, unknown> = {}) {
  return {
    _id: over._id ?? "inv1",
    tenancyId: "ten1",
    status: "ISSUED",
    balance: 10000,
    paidAmount: 0,
    total: 10000,
    dueDate: new Date("2026-01-10"),
    createdAt: new Date("2026-01-01"),
    save: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
}

describe("billing allocation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.counterFindOneAndUpdate.mockResolvedValue({ seq: 1 });
  });

  it("allocates oldest invoice first and partially pays when amount is insufficient", async () => {
    const oldInvoice = makeInvoice({ _id: "inv-old", balance: 10000, paidAmount: 0, total: 10000, dueDate: new Date("2026-01-10") });
    const newInvoice = makeInvoice({ _id: "inv-new", balance: 8000, paidAmount: 0, total: 8000, dueDate: new Date("2026-02-10") });
    const sort = vi.fn().mockResolvedValue([oldInvoice, newInvoice]);
    mocks.invoiceFind.mockReturnValue({ sort });
    mocks.paymentFindByIdAndUpdate.mockResolvedValue({});

    const result = await allocatePayment("pay1", "ten1", 6000);

    expect(mocks.invoiceFind).toHaveBeenCalledWith({
      tenancyId: "ten1",
      status: { $in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] },
      balance: { $gt: 0 },
    });
    expect(sort).toHaveBeenCalledWith({ dueDate: 1, createdAt: 1 });
    expect(oldInvoice.paidAmount).toBe(6000);
    expect(oldInvoice.balance).toBe(4000);
    expect(oldInvoice.status).toBe("PARTIALLY_PAID");
    expect(newInvoice.paidAmount).toBe(0);
    expect(newInvoice.balance).toBe(8000);
    expect(oldInvoice.save).toHaveBeenCalledTimes(1);
    expect(newInvoice.save).not.toHaveBeenCalled();
    expect(result).toEqual({ allocated: 6000, credit: 0 });
    expect(mocks.paymentFindByIdAndUpdate).toHaveBeenCalledWith("pay1", { creditAmount: 0 });
  });

  it("allocates across multiple invoices oldest-first and leaves overpayment as credit", async () => {
    const inv1 = makeInvoice({ _id: "inv1", balance: 5000, paidAmount: 0, total: 5000, dueDate: new Date("2026-01-10") });
    const inv2 = makeInvoice({ _id: "inv2", balance: 4000, paidAmount: 0, total: 4000, dueDate: new Date("2026-02-10") });
    mocks.invoiceFind.mockReturnValue({ sort: vi.fn().mockResolvedValue([inv1, inv2]) });
    mocks.paymentFindByIdAndUpdate.mockResolvedValue({});

    const result = await allocatePayment("pay2", "ten1", 12000);

    expect(inv1.paidAmount).toBe(5000);
    expect(inv1.balance).toBe(0);
    expect(inv1.status).toBe("PAID");
    expect(inv2.paidAmount).toBe(4000);
    expect(inv2.balance).toBe(0);
    expect(inv2.status).toBe("PAID");
    expect(result).toEqual({ allocated: 9000, credit: 3000 });
    expect(mocks.paymentFindByIdAndUpdate).toHaveBeenCalledWith("pay2", { creditAmount: 3000 });
  });

  it("prioritizes preferred invoice but still allocates remainder to older invoices", async () => {
    const invOld = makeInvoice({ _id: "inv-old", balance: 3000, paidAmount: 0, total: 3000, dueDate: new Date("2026-01-10") });
    const invPreferred = makeInvoice({ _id: "inv-preferred", balance: 2000, paidAmount: 0, total: 2000, dueDate: new Date("2026-02-10") });
    mocks.invoiceFind.mockReturnValue({ sort: vi.fn().mockResolvedValue([invOld, invPreferred]) });
    mocks.paymentFindByIdAndUpdate.mockResolvedValue({});

    const result = await allocatePayment("pay3", "ten1", 4000, "inv-preferred");

    // preferred gets paid first
    expect(invPreferred.paidAmount).toBe(2000);
    expect(invPreferred.balance).toBe(0);
    expect(invPreferred.status).toBe("PAID");
    expect(invOld.paidAmount).toBe(2000);
    expect(invOld.balance).toBe(1000);
    expect(invOld.status).toBe("PARTIALLY_PAID");
    expect(result).toEqual({ allocated: 4000, credit: 0 });
  });

  it("recordPayment creates a confirmed payment and allocates it", async () => {
    mocks.tenancyFindById.mockReturnValue({ lean: vi.fn().mockResolvedValue({ _id: "ten1", apartmentId: "apt1" }) });
    const created = mocks.paymentDoc({ _id: "pay-created", amount: 7000, status: "CONFIRMED" });
    mocks.paymentCreate.mockResolvedValue(created);
    const inv = makeInvoice({ _id: "inv1", balance: 7000, paidAmount: 0, total: 7000 });
    mocks.invoiceFind.mockReturnValue({ sort: vi.fn().mockResolvedValue([inv]) });
    mocks.paymentFindByIdAndUpdate.mockResolvedValue({});

    const payment = await recordPayment({
      tenancyId: "ten1",
      amountMinor: 7000,
      method: "CASH",
      recordedBy: "admin1",
      source: "ADMIN",
    });

    expect(mocks.connectDB).toHaveBeenCalled();
    expect(mocks.paymentCreate).toHaveBeenCalledTimes(1);
    const createArg = mocks.paymentCreate.mock.calls[0][0];
    expect(createArg.status).toBe("CONFIRMED");
    expect(createArg.amount).toBe(7000);
    expect(createArg.source).toBe("ADMIN");
    expect(inv.balance).toBe(0);
    expect(inv.status).toBe("PAID");
    expect(mocks.writeAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "payment.record", actorId: "admin1" }));
    expect(payment).toBe(created);
  });

  it("recordPayment stores tenant claim as pending and does not allocate", async () => {
    mocks.tenancyFindById.mockReturnValue({ lean: vi.fn().mockResolvedValue({ _id: "ten1", apartmentId: "apt1" }) });
    const created = mocks.paymentDoc({ _id: "pay-claim", amount: 5000, status: "PENDING_CONFIRMATION", receiptNo: undefined });
    mocks.paymentCreate.mockResolvedValue(created);

    const payment = await recordPayment({
      tenancyId: "ten1",
      amountMinor: 5000,
      method: "MOBILE_WALLET",
      reference: "TXN1",
      source: "TENANT_CLAIM",
      confirm: false,
    });

    expect(mocks.invoiceFind).not.toHaveBeenCalled();
    expect(mocks.paymentFindByIdAndUpdate).not.toHaveBeenCalled();
    expect(mocks.writeAudit).not.toHaveBeenCalled();
    const createArg = mocks.paymentCreate.mock.calls[0][0];
    expect(createArg.status).toBe("PENDING_CONFIRMATION");
    expect(createArg.receiptNo).toBeUndefined();
    expect(payment.status).toBe("PENDING_CONFIRMATION");
  });

  it("rejects non-positive amounts", async () => {
    mocks.tenancyFindById.mockReturnValue({ lean: vi.fn().mockResolvedValue({ _id: "ten1", apartmentId: "apt1" }) });

    await expect(
      recordPayment({ tenancyId: "ten1", amountMinor: 0, method: "CASH" })
    ).rejects.toMatchObject({ code: "BAD_AMOUNT" });
  });
});
