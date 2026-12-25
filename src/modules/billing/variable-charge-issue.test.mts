import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// Integration test: runs ONLY against a *_test database (never the dev database in .env).
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/home_rental_test?replicaSet=rs0&directConnection=true";

const ACTOR = "000000000000000000000001";

type InvoiceLineLike = { name: string; amount: number; type?: string; entered?: boolean };
type InvoiceLike = { _id: unknown; status: string; total: number; lineItems: InvoiceLineLike[] };

let generateInvoice: (input: Record<string, unknown>) => Promise<{ invoice: InvoiceLike; created: boolean }>;
let issueInvoice: (actorId: string, invoiceId: string) => Promise<InvoiceLike>;
let setVariableAmount: (actorId: string, invoiceId: string, name: string, amountMinor: number) => Promise<InvoiceLike>;
let applyAdjustment: (actorId: string, invoiceId: string, amountMinor: number, note: string) => Promise<InvoiceLike>;
let NotificationModel: { init: () => Promise<unknown>; find: (query: Record<string, unknown>) => { lean: () => Promise<any[]> } };
let InvoiceModel: { init: () => Promise<unknown>; findById: (id: string) => { lean: () => Promise<InvoiceLike> }; updateOne: (filter: Record<string, unknown>, update: Record<string, unknown>) => Promise<unknown> };
let LedgerEntryModel: { init: () => Promise<unknown>; find: (query: Record<string, unknown>) => { lean: () => Promise<any[]> } };
let recordPayment: (input: Record<string, unknown>) => Promise<unknown>;
let hashPassword: (password: string) => Promise<string>;
let UserModel: { init: () => Promise<unknown>; create: (doc: Record<string, unknown>) => Promise<{ _id: unknown }>; findOne: (query: Record<string, unknown>) => { lean: () => Promise<{ _id: unknown } | null> } };
let TenancyModel: { init: () => Promise<unknown>; create: (doc: Record<string, unknown>) => Promise<{ _id: unknown }> };
let tenancyId = "";

const variableLine = (invoice: InvoiceLike) =>
  invoice.lineItems.find((line) => line.type === "VARIABLE") as InvoiceLineLike;
const isVariableNotEntered = (err: unknown) => (err as { code?: string })?.code === "VARIABLE_NOT_ENTERED";

before(async () => {
  const { connectDB } = await import("../../lib/db");
  await connectDB();
  const dbName = mongoose.connection.db?.databaseName || "";
  assert.ok(dbName.includes("test"), `refusing to run against non-test database "${dbName}"`);
  await mongoose.connection.dropDatabase();

  ({ InvoiceModel } = await import("./model"));
  ({ UserModel } = await import("../auth/model"));
  ({ NotificationModel } = await import("../notifications/model"));
  ({ LedgerEntryModel } = await import("../ledger/model"));
  recordPayment = (await import("../payments/service")).recordPayment as typeof recordPayment;
  ({ hashPassword } = await import("../../lib/password"));
  ({ TenancyModel } = await import("../tenancies/model"));
  const service = await import("./service");
  generateInvoice = service.generateInvoice as typeof generateInvoice;
  issueInvoice = service.issueInvoice as typeof issueInvoice;
  setVariableAmount = service.setVariableAmount as typeof setVariableAmount;
  applyAdjustment = service.applyAdjustment as typeof applyAdjustment;
  await InvoiceModel.init();
  await UserModel.init();
  await NotificationModel.init();
  await LedgerEntryModel.init();
  await TenancyModel.init();

  const tenantUser = await UserModel.create({
    role: "TENANT",
    name: "Var Tenant",
    phone: "01710000009",
    passwordHash: await hashPassword("initial123"),
    isActive: true,
  });
  const tenancy = await TenancyModel.create({
    ownerId: new mongoose.Types.ObjectId(),
    apartmentId: new mongoose.Types.ObjectId(),
    tenantProfileId: new mongoose.Types.ObjectId(),
    userId: tenantUser._id,
    startDate: new Date("2026-01-01"),
    monthlyRent: 1_000_000,
    dueDay: 10,
    chargeTemplate: [
      { key: "WATER", name: "Water", amount: 0, type: "VARIABLE" },
      { key: "SERVICE", name: "Service", amount: 50_000, type: "FIXED" },
    ],
  });
  tenancyId = String(tenancy._id);
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("issuing is blocked while a variable charge has not been entered", async () => {
  const { invoice } = await generateInvoice({ tenancyId, period: "2026-01" });
  assert.equal(variableLine(invoice).amount, 0);
  assert.ok(!variableLine(invoice).entered, "variable line starts unentered");
  await assert.rejects(issueInvoice(ACTOR, String(invoice._id)), isVariableNotEntered);
  const after = await InvoiceModel.findById(String(invoice._id)).lean();
  assert.equal(after.status, "DRAFT");
});

test("entering an explicit 0 allows issuing", async () => {
  const { invoice } = await generateInvoice({ tenancyId, period: "2026-02" });
  await assert.rejects(issueInvoice(ACTOR, String(invoice._id)), isVariableNotEntered);
  const updated = await setVariableAmount(ACTOR, String(invoice._id), "Water", 0);
  assert.equal(variableLine(updated).entered, true);
  const issued = await issueInvoice(ACTOR, String(invoice._id));
  assert.equal(issued.status, "ISSUED");
  assert.equal(issued.total, 1_050_000);
});

test("entering an amount allows issuing and is included in the total", async () => {
  const { invoice } = await generateInvoice({ tenancyId, period: "2026-03" });
  await setVariableAmount(ACTOR, String(invoice._id), "Water", 25_000);
  const issued = await issueInvoice(ACTOR, String(invoice._id));
  assert.equal(issued.status, "ISSUED");
  assert.equal(issued.total, 1_075_000);
});

test("a variable amount supplied at generation counts as entered, including 0", async () => {
  const { invoice } = await generateInvoice({ tenancyId, period: "2026-04", variableAmounts: { Water: 0 } });
  assert.equal(variableLine(invoice).entered, true);
  const issued = await issueInvoice(ACTOR, String(invoice._id));
  assert.equal(issued.status, "ISSUED");
});

test("variable amount can be edited after issuing with a ledger adjustment; paid invoices are locked", async () => {
  const { invoice } = await generateInvoice({ tenancyId, period: "2026-05" });
  await setVariableAmount(ACTOR, String(invoice._id), "Water", 10_000);
  const issued = await issueInvoice(ACTOR, String(invoice._id));
  assert.equal(issued.status, "ISSUED");
  assert.equal(issued.total, 1_060_000);

  const edited: any = await setVariableAmount(ACTOR, String(invoice._id), "Water", 15_000);
  assert.equal(edited.total, 1_065_000);
  assert.equal(edited.balance, 1_065_000);
  const adjustments = await LedgerEntryModel.find({ refId: String(invoice._id), type: "ADJUSTMENT" }).lean();
  assert.equal(adjustments.length, 1);
  assert.equal(adjustments[0]?.debit, 5_000);

  // Re-saving the same amount is a no-op (no second adjustment).
  await setVariableAmount(ACTOR, String(invoice._id), "Water", 15_000);
  assert.equal((await LedgerEntryModel.find({ refId: String(invoice._id), type: "ADJUSTMENT" }).lean()).length, 1);

  await recordPayment({ tenancyId, amountMinor: 1_065_000, method: "BANK", reference: "VAR-PAID-1", source: "ADMIN", invoiceId: String(invoice._id) });
  const paid = await InvoiceModel.findById(String(invoice._id)).lean();
  assert.equal(paid.status, "PAID");
  await assert.rejects(setVariableAmount(ACTOR, String(invoice._id), "Water", 20_000));
});

test("extra adjustment on an issued invoice updates totals once per amount, ledgers and notifies the tenant", async () => {
  const { invoice } = await generateInvoice({ tenancyId, period: "2026-06" });
  await setVariableAmount(ACTOR, String(invoice._id), "Water", 10_000);
  await issueInvoice(ACTOR, String(invoice._id));

  const afterExtra: any = await applyAdjustment(ACTOR, String(invoice._id), 5_000, "Extra cleaning");
  assert.equal(afterExtra.total, 1_065_000);
  assert.equal(afterExtra.balance, 1_065_000);
  assert.equal(afterExtra.adjustments, 5_000);

  const afterDiscount: any = await applyAdjustment(ACTOR, String(invoice._id), -2_000, "Goodwill discount");
  assert.equal(afterDiscount.total, 1_063_000);
  assert.equal(afterDiscount.adjustments, 3_000);

  const adjustments = await LedgerEntryModel.find({ refId: String(invoice._id), type: "ADJUSTMENT" }).lean();
  assert.ok(adjustments.some((entry: any) => entry.debit === 5_000));
  assert.ok(adjustments.some((entry: any) => entry.credit === 2_000));

  const tenant = await UserModel.findOne({ phone: "01710000009" }).lean();
  const notes = await NotificationModel.find({ userId: tenant?._id, type: "INVOICE_ADJUSTED" }).lean();
  assert.ok(notes.length >= 2);

  await recordPayment({ tenancyId, amountMinor: 1_063_000, method: "BANK", reference: "VAR-PAID-2", source: "ADMIN", invoiceId: String(invoice._id) });
  const paid = await InvoiceModel.findById(String(invoice._id)).lean();
  assert.equal(paid.status, "PAID");
  await assert.rejects(applyAdjustment(ACTOR, String(invoice._id), 1_000, "Too late"));
});

test("variable amount can be edited on an OVERDUE invoice", async () => {
  const { invoice } = await generateInvoice({ tenancyId, period: "2026-07" });
  await setVariableAmount(ACTOR, String(invoice._id), "Water", 10_000);
  await issueInvoice(ACTOR, String(invoice._id));
  await InvoiceModel.updateOne({ _id: invoice._id }, { $set: { status: "OVERDUE" } });

  const edited: any = await setVariableAmount(ACTOR, String(invoice._id), "Water", 12_000);
  assert.equal(edited.total, 1_062_000);
  assert.equal(edited.status, "OVERDUE");
  const adjustments = await LedgerEntryModel.find({ refId: String(invoice._id), type: "ADJUSTMENT" }).lean();
  assert.ok(adjustments.some((entry: any) => entry.debit === 2_000));
});
