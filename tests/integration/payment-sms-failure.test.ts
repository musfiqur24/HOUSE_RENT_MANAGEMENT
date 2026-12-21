import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Integration: a confirmed payment must be recorded even when the SMS layer
 * blows up. The SMS service is mocked to reject, simulating a provider failure
 * that escapes its own error handling.
 */
const mocks = vi.hoisted(() => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
  writeAudit: vi.fn().mockResolvedValue(undefined),
  tenancyFindById: vi.fn(),
  paymentCreate: vi.fn(),
  paymentFindByIdAndUpdate: vi.fn(),
  invoiceFind: vi.fn(),
  counterFindOneAndUpdate: vi.fn(),
  notifyUsers: vi.fn().mockResolvedValue(undefined),
  notifyAdmins: vi.fn().mockResolvedValue(undefined),
  queuePaymentReceivedSms: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ connectDB: mocks.connectDB }));
vi.mock("@/modules/audit/service", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/modules/notifications/service", () => ({ notifyUsers: mocks.notifyUsers, notifyAdmins: mocks.notifyAdmins }));
vi.mock("@/modules/sms/service", () => ({ queuePaymentReceivedSms: mocks.queuePaymentReceivedSms }));
vi.mock("@/modules/tenancies/model", () => ({
  TenancyModel: { findById: (...args: any[]) => mocks.tenancyFindById(...args) },
}));
vi.mock("@/modules/billing/model", () => ({
  PaymentModel: {
    create: (...args: any[]) => mocks.paymentCreate(...args),
    findByIdAndUpdate: (...args: any[]) => mocks.paymentFindByIdAndUpdate(...args),
  },
  InvoiceModel: { find: (...args: any[]) => mocks.invoiceFind(...args) },
}));
vi.mock("@/modules/payments/model", () => ({
  CounterModel: { findOneAndUpdate: (...args: any[]) => mocks.counterFindOneAndUpdate(...args) },
}));

import { recordPayment } from "@/modules/payments/service";

describe("payment flow is independent of SMS delivery", () => {
  beforeEach(() => vi.clearAllMocks());

  it("records and allocates the payment even when the SMS provider fails", async () => {
    const tenancyDoc = { _id: "ten1", apartmentId: "apt1" };
    mocks.tenancyFindById.mockReturnValue({
      lean: vi.fn().mockResolvedValue(tenancyDoc),
      session: () => ({ lean: vi.fn().mockResolvedValue(tenancyDoc) }),
    });
    mocks.counterFindOneAndUpdate.mockResolvedValue({ seq: 1 });
    const payment = {
      _id: "pay1",
      amount: 5000,
      status: "CONFIRMED",
      receiptNo: "RCP-000001",
      paidAt: new Date("2026-01-01"),
      save: vi.fn().mockResolvedValue(undefined),
    };
    mocks.paymentCreate.mockResolvedValue(payment);
    mocks.invoiceFind.mockReturnValue({
      sort: vi.fn().mockResolvedValue([]),
      session: () => ({ sort: vi.fn().mockResolvedValue([]) }),
    });
    mocks.paymentFindByIdAndUpdate.mockResolvedValue({});
    mocks.queuePaymentReceivedSms.mockRejectedValue(new Error("SMS gateway is down"));

    await expect(
      recordPayment({ tenancyId: "ten1", amountMinor: 5000, method: "CASH", recordedBy: "admin1", source: "ADMIN" })
    ).resolves.toBe(payment);

    expect(mocks.paymentCreate).toHaveBeenCalledTimes(1);
    expect(mocks.writeAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "payment.record" }), undefined);
    expect(mocks.queuePaymentReceivedSms).toHaveBeenCalledTimes(1);
  });
});
