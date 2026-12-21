import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
  create: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ connectDB: mocks.connectDB }));
vi.mock("@/modules/sms/model", () => ({
  SmsLogModel: {
    create: (...args: any[]) => mocks.create(...args),
    findOne: (...args: any[]) => mocks.findOne(...args),
    findOneAndUpdate: (...args: any[]) => mocks.findOneAndUpdate(...args),
  },
}));

import { applyGatewayStatus, createSmsLogOnce } from "@/modules/sms/repository";

describe("SMS duplicate prevention", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns the existing log when the unique (relatedType, relatedId) index rejects a second insert", async () => {
    mocks.create.mockRejectedValue(Object.assign(new Error("E11000 duplicate key"), { code: 11000 }));
    const existing = { _id: "log1", status: "SENT" };
    mocks.findOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(existing) });

    const result = await createSmsLogOnce({ relatedType: "PAYMENT", relatedId: "pay1", to: "+8801712345678", body: "x" });

    expect(result).toEqual({ log: existing, created: false });
    expect(mocks.findOne).toHaveBeenCalledWith({ relatedType: "PAYMENT", relatedId: "pay1" });
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });

  it("creates the first log", async () => {
    const created = { _id: "log1", status: "QUEUED" };
    mocks.create.mockResolvedValue(created);
    await expect(createSmsLogOnce({ relatedType: "PAYMENT", relatedId: "pay1" })).resolves.toEqual({ log: created, created: true });
  });

  it("rethrows non-duplicate errors", async () => {
    mocks.create.mockRejectedValue(new Error("boom"));
    await expect(createSmsLogOnce({ relatedType: "PAYMENT", relatedId: "pay1" })).rejects.toThrow("boom");
  });

  it("never downgrades DELIVERED when a FAILED webhook arrives", async () => {
    mocks.findOneAndUpdate.mockReturnValue({ lean: vi.fn().mockResolvedValue(null) });

    await applyGatewayStatus("gw-1", "FAILED", { reason: "carrier error" });

    const [filter, update] = mocks.findOneAndUpdate.mock.calls[0];
    expect(filter).toMatchObject({ gatewayMessageId: "gw-1", status: { $ne: "DELIVERED" } });
    expect(update.$set).toMatchObject({ status: "FAILED", lastError: "carrier error" });
  });

  it("applies DELIVERED idempotently (only when not already delivered)", async () => {
    mocks.findOneAndUpdate.mockReturnValue({ lean: vi.fn().mockResolvedValue(null) });

    await applyGatewayStatus("gw-1", "DELIVERED");

    const [filter, update] = mocks.findOneAndUpdate.mock.calls[0];
    expect(filter).toMatchObject({ gatewayMessageId: "gw-1", status: { $ne: "DELIVERED" } });
    expect(update.$set).toMatchObject({ status: "DELIVERED" });
  });
});
