import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// Integration test: runs ONLY against a *_test database (never the dev database in .env).
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/home_rental_test?replicaSet=rs0&directConnection=true";

type RecordPaymentFn = (input: {
  tenancyId: string;
  amountMinor: number;
  method: string;
  reference?: string;
  source?: string;
  confirm?: boolean;
}) => Promise<{ _id: string; status: string }>;

let recordPayment: RecordPaymentFn;
let PaymentModel: {
  init: () => Promise<unknown>;
  updateOne: (filter: Record<string, unknown>, update: Record<string, unknown>) => Promise<unknown>;
};
let TenancyModel: {
  init: () => Promise<unknown>;
  create: (doc: Record<string, unknown>) => Promise<{ _id: unknown }>;
};
let tenancyId = "";

const claim = (reference?: string, method: string = "BANK") =>
  recordPayment({
    tenancyId,
    amountMinor: 100_000,
    method,
    reference,
    source: "TENANT_CLAIM",
    confirm: false,
  });

const isDuplicateError = (err: unknown) => (err as { code?: string })?.code === "DUPLICATE_TRANSACTION";

before(async () => {
  const { connectDB } = await import("../../lib/db");
  await connectDB();
  const dbName = mongoose.connection.db?.databaseName || "";
  assert.ok(dbName.includes("test"), `refusing to run against non-test database "${dbName}"`);
  await mongoose.connection.dropDatabase();

  PaymentModel = (await import("../billing/model")).PaymentModel as unknown as typeof PaymentModel;
  TenancyModel = (await import("../tenancies/model")).TenancyModel as unknown as typeof TenancyModel;
  recordPayment = (await import("./service")).recordPayment as unknown as RecordPaymentFn;
  await PaymentModel.init();
  await TenancyModel.init();

  const tenancy = await TenancyModel.create({
    ownerId: new mongoose.Types.ObjectId(),
    apartmentId: new mongoose.Types.ObjectId(),
    tenantProfileId: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    startDate: new Date(),
    monthlyRent: 1_000_000,
  });
  tenancyId = String(tenancy._id);
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("sequential duplicate transaction ID (normalised) is blocked", async () => {
  await claim(" txn 123-Ab ");
  await assert.rejects(claim("TXN123AB"), isDuplicateError);
});

test("cash with no reference is allowed repeatedly; cash with a duplicate reference is blocked", async () => {
  await claim(undefined, "CASH");
  await claim(undefined, "CASH");
  await claim("CASH-9", "CASH");
  await assert.rejects(claim("cash9", "CASH"), isDuplicateError);
});

test("same reference under a different method is allowed", async () => {
  await claim("MULTI-1", "BANK");
  await claim("multi1", "MOBILE_WALLET");
});

test("resubmission is allowed after rejection", async () => {
  const first = await claim("REJ-1");
  await PaymentModel.updateOne({ _id: first._id }, { $set: { status: "REJECTED" } });
  await claim("rej1");
});

test("resubmission is allowed after reversal", async () => {
  const confirmed = await recordPayment({
    tenancyId,
    amountMinor: 5_000,
    method: "BANK",
    reference: "REV-9",
    source: "ADMIN",
  });
  assert.equal(confirmed.status, "CONFIRMED");
  await PaymentModel.updateOne({ _id: confirmed._id }, { $set: { status: "REVERSED" } });
  await claim("rev9", "BANK");
});

test("concurrent duplicate submissions record exactly once", async () => {
  const results = await Promise.allSettled([claim("RACE-7"), claim("race7")]);
  const fulfilled = results.filter((result) => result.status === "fulfilled");
  const rejected = results.filter((result) => result.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.ok(isDuplicateError((rejected[0] as PromiseRejectedResult).reason));
});
