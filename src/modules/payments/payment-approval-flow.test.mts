import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// Integration test: runs ONLY against a *_test database (never the dev database in .env).
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/home_rental_test?replicaSet=rs0&directConnection=true";

type PaymentsSvcT = typeof import("./service");
type BillingSvcT = typeof import("../billing/service");
type UserModelT = (typeof import("../auth/model"))["UserModel"];
type TenancyModelT = (typeof import("../tenancies/model"))["TenancyModel"];
type ApartmentModelT = (typeof import("../properties/model"))["ApartmentModel"];
type InvoiceModelT = (typeof import("../billing/model"))["InvoiceModel"];
type PaymentModelT = (typeof import("../billing/model"))["PaymentModel"];
type LedgerEntryModelT = (typeof import("../ledger/model"))["LedgerEntryModel"];
type SettingsModelT = (typeof import("../settings/model"))["SettingsModel"];
type ViewerT = Parameters<PaymentsSvcT["approveClaim"]>[2];

let paymentsSvc: PaymentsSvcT;
let billingSvc: BillingSvcT;
let UserModel: UserModelT;
let TenancyModel: TenancyModelT;
let ApartmentModel: ApartmentModelT;
let InvoiceModel: InvoiceModelT;
let PaymentModel: PaymentModelT;
let LedgerEntryModel: LedgerEntryModelT;
let SettingsModel: SettingsModelT;
let hashPassword: (password: string) => Promise<string>;
let runBillingMaintenance: () => Promise<unknown>;
let claimPaymentSchema: typeof import("./schema")["claimPaymentSchema"];

const ADMIN_ID = "0000000000000000000000aa";
let adminViewer: ViewerT;
let phoneSeq = 0;
const nextPhone = () => `0171${String(++phoneSeq).padStart(6, "0")}`;

async function makeTenancy(startDate: string, charges: { key: string; name: string; amount: number; type: string }[]) {
  const apartment = await ApartmentModel.create({
    ownerId: new mongoose.Types.ObjectId(ADMIN_ID),
    buildingId: new mongoose.Types.ObjectId(),
    floorId: new mongoose.Types.ObjectId(),
    unitCode: `U${++phoneSeq}`,
    defaultRent: 1_000_000,
    chargeTemplate: charges.map((c) => ({ ...c })),
  });
  const user = await UserModel.create({
    role: "TENANT",
    name: "Flow Tenant",
    phone: nextPhone(),
    passwordHash: await hashPassword("initial123"),
    isActive: true,
  });
  const tenancy = await TenancyModel.create({
    ownerId: new mongoose.Types.ObjectId(ADMIN_ID),
    apartmentId: apartment._id,
    tenantProfileId: new mongoose.Types.ObjectId(),
    userId: user._id,
    startDate: new Date(startDate),
    monthlyRent: 1_000_000,
    baseRent: 1_000_000,
    dueDay: 10,
    chargeTemplate: charges,
  });
  user.activeTenancyId = tenancy._id as never;
  await user.save();
  return { tenancyId: String(tenancy._id), apartmentId: String(apartment._id), userId: String(user._id) };
}

const claim = (tenancyId: string, amountMinor: number, reference: string, paidAt?: string, method: string = "BANK") =>
  paymentsSvc.recordPayment({
    tenancyId,
    amountMinor,
    method: method as never,
    reference,
    paidAt: paidAt ? new Date(paidAt) : undefined,
    source: "TENANT_CLAIM",
    confirm: false,
  });

const SERVICE_CHARGE = { key: "SERVICE", name: "Service", amount: 50_000, type: "FIXED" };
const WATER_CHARGE = { key: "WATER", name: "Water", amount: 0, type: "VARIABLE" };

before(async () => {
  const { connectDB } = await import("../../lib/db");
  await connectDB();
  const dbName = mongoose.connection.db?.databaseName || "";
  assert.ok(dbName.includes("test"), `refusing to run against non-test database "${dbName}"`);
  await mongoose.connection.dropDatabase();

  ({ UserModel } = await import("../auth/model"));
  ({ TenancyModel } = await import("../tenancies/model"));
  ({ ApartmentModel } = await import("../properties/model"));
  ({ InvoiceModel, PaymentModel } = await import("../billing/model"));
  ({ LedgerEntryModel } = await import("../ledger/model"));
  ({ SettingsModel } = await import("../settings/model"));
  paymentsSvc = await import("./service");
  billingSvc = await import("../billing/service");
  ({ runBillingMaintenance } = await import("../billing/cron"));
  ({ hashPassword } = await import("../../lib/password"));
  ({ claimPaymentSchema } = await import("./schema"));
  await UserModel.init();
  await TenancyModel.init();
  await ApartmentModel.init();
  await InvoiceModel.init();
  await PaymentModel.init();
  await LedgerEntryModel.init();
  await SettingsModel.init();

  await UserModel.create({
    _id: new mongoose.Types.ObjectId(ADMIN_ID),
    role: "ADMIN",
    name: "Owner Admin",
    phone: "01700000002",
    passwordHash: await hashPassword("adminpass123"),
  });
  adminViewer = { sub: ADMIN_ID, role: "ADMIN" };
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("claim schema: cash needs no transaction ID, non-cash does, paidAt is accepted", () => {
  const cash = claimPaymentSchema.parse({ amount: 100, method: "CASH", transactionId: "" });
  assert.ok(!cash.transactionId);
  assert.throws(() => claimPaymentSchema.parse({ amount: 100, method: "BANK", transactionId: "" }));
  const bank = claimPaymentSchema.parse({ amount: 100, method: "BANK", transactionId: "TXN9", paidAt: "2026-01-05" });
  assert.equal(bank.paidAt, "2026-01-05");
});

test("approval with open issued invoices allocates oldest first", async () => {
  const { tenancyId, apartmentId } = await makeTenancy("2026-01-01", [SERVICE_CHARGE]);
  const mkInvoice = (period: string, dueDate: string) =>
    InvoiceModel.create({
      ownerId: new mongoose.Types.ObjectId(ADMIN_ID),
      tenancyId: new mongoose.Types.ObjectId(tenancyId),
      apartmentId: new mongoose.Types.ObjectId(apartmentId),
      period,
      lineItems: [{ name: "Rent", amount: 1_000_000, type: "FIXED" }],
      subtotal: 1_050_000,
      total: 1_050_000,
      paidAmount: 0,
      balance: 1_050_000,
      status: "ISSUED",
      dueDate: new Date(dueDate),
      invoiceNo: `${period}-FLOW01`,
    });
  const jan = await mkInvoice("2026-01", "2026-01-10");
  const feb = await mkInvoice("2026-02", "2026-02-10");

  const payment = await claim(tenancyId, 600_000, "FLOW-A1");
  await paymentsSvc.approveClaim(ADMIN_ID, String(payment._id), adminViewer);

  const janAfter = await InvoiceModel.findById(jan._id).lean();
  const febAfter = await InvoiceModel.findById(feb._id).lean();
  assert.equal(janAfter?.paidAmount, 600_000);
  assert.equal(febAfter?.paidAmount, 0);
});

test("approval with an entered draft issues it and applies the payment", async () => {
  const { tenancyId } = await makeTenancy("2026-01-01", [SERVICE_CHARGE, WATER_CHARGE]);
  const { invoice } = await billingSvc.generateInvoice({ tenancyId, period: "2026-01", actorId: ADMIN_ID, viewer: adminViewer });
  await billingSvc.setVariableAmount(ADMIN_ID, String(invoice._id), "Water", 20_000, adminViewer);

  const payment = await claim(tenancyId, 1_070_000, "FLOW-B1");
  await paymentsSvc.approveClaim(ADMIN_ID, String(payment._id), adminViewer);

  const after = await InvoiceModel.findById(invoice._id).lean();
  assert.equal(after?.status, "PAID");
  assert.equal(after?.balance, 0);
  const paymentAfter = await PaymentModel.findById(payment._id).lean();
  assert.equal(paymentAfter?.status, "CONFIRMED");
  assert.ok(paymentAfter?.receiptNo);
  const credits = await LedgerEntryModel.find({ refId: String(payment._id), type: "PAYMENT" }).lean();
  assert.equal(credits.length, 1);
});

test("approval is blocked while a draft's variable charge is unentered", async () => {
  const { tenancyId } = await makeTenancy("2026-01-01", [SERVICE_CHARGE, WATER_CHARGE]);
  const { invoice } = await billingSvc.generateInvoice({ tenancyId, period: "2026-01", actorId: ADMIN_ID, viewer: adminViewer });
  const payment = await claim(tenancyId, 1_050_000, "FLOW-B2");

  await assert.rejects(
    paymentsSvc.approveClaim(ADMIN_ID, String(payment._id), adminViewer),
    (err: unknown) => (err as { code?: string }).code === "VARIABLE_NOT_ENTERED"
  );
  const paymentAfter = await PaymentModel.findById(payment._id).lean();
  assert.equal(paymentAfter?.status, "PENDING_CONFIRMATION");
  const invoiceAfter = await InvoiceModel.findById(invoice._id).lean();
  assert.equal(invoiceAfter?.status, "DRAFT");
});

test("advance approval with no invoice generates and issues the first unbilled month, remainder is credit", async () => {
  const { tenancyId } = await makeTenancy("2026-01-01", [SERVICE_CHARGE]);
  const payment = await claim(tenancyId, 1_200_000, "FLOW-C1");
  await paymentsSvc.approveClaim(ADMIN_ID, String(payment._id), adminViewer);

  const invoice = await InvoiceModel.findOne({ tenancyId }).lean();
  assert.equal(invoice?.period, "2026-01");
  assert.equal(invoice?.status, "PAID");
  assert.equal(invoice?.total, 1_050_000);
  const paymentAfter = await PaymentModel.findById(payment._id).lean();
  assert.equal(paymentAfter?.creditAmount, 150_000);

  // Monthly cron generation for the same month must not duplicate it.
  const again = await billingSvc.generateInvoice({ tenancyId, period: "2026-01", actorId: ADMIN_ID, viewer: adminViewer });
  assert.equal(again.created, false);
});

test("advance approval with a variable charge blocks and rolls back generation until entered", async () => {
  const { tenancyId } = await makeTenancy("2026-01-01", [SERVICE_CHARGE, WATER_CHARGE]);
  const payment = await claim(tenancyId, 1_200_000, "FLOW-C2");

  await assert.rejects(
    paymentsSvc.approveClaim(ADMIN_ID, String(payment._id), adminViewer),
    (err: unknown) => (err as { code?: string }).code === "VARIABLE_NOT_ENTERED"
  );
  assert.equal(await InvoiceModel.countDocuments({ tenancyId }), 0);
  const paymentAfter = await PaymentModel.findById(payment._id).lean();
  assert.equal(paymentAfter?.status, "PENDING_CONFIRMATION");

  const { invoice } = await billingSvc.generateInvoice({ tenancyId, period: "2026-01", actorId: ADMIN_ID, viewer: adminViewer });
  await billingSvc.setVariableAmount(ADMIN_ID, String(invoice._id), "Water", 30_000, adminViewer);
  await paymentsSvc.approveClaim(ADMIN_ID, String(payment._id), adminViewer);
  const issued = await InvoiceModel.findById(invoice._id).lean();
  assert.equal(issued?.status, "PAID");
  assert.equal(issued?.total, 1_080_000);
});

test("double approval does not post a second ledger credit", async () => {
  const { tenancyId, apartmentId } = await makeTenancy("2026-01-01", [SERVICE_CHARGE]);
  await InvoiceModel.create({
    ownerId: new mongoose.Types.ObjectId(ADMIN_ID),
    tenancyId: new mongoose.Types.ObjectId(tenancyId),
    apartmentId: new mongoose.Types.ObjectId(apartmentId),
    period: "2026-01",
    lineItems: [{ name: "Rent", amount: 1_000_000, type: "FIXED" }],
    subtotal: 1_050_000,
    total: 1_050_000,
    paidAmount: 0,
    balance: 1_050_000,
    status: "ISSUED",
    dueDate: new Date("2026-01-10"),
    invoiceNo: "2026-01-FLOW02",
  });
  const payment = await claim(tenancyId, 1_050_000, "FLOW-D1");
  await paymentsSvc.approveClaim(ADMIN_ID, String(payment._id), adminViewer);
  await paymentsSvc.approveClaim(ADMIN_ID, String(payment._id), adminViewer);
  const credits = await LedgerEntryModel.find({ refId: String(payment._id), type: "PAYMENT" }).lean();
  assert.equal(credits.length, 1);
});

test("rejection stores the reason and the claim can no longer be approved", async () => {
  const { tenancyId } = await makeTenancy("2026-01-01", [SERVICE_CHARGE]);
  const payment = await claim(tenancyId, 100_000, "FLOW-R1");
  await paymentsSvc.rejectClaim(ADMIN_ID, String(payment._id), "Wrong account number", adminViewer);
  const after = await PaymentModel.findById(payment._id).lean();
  assert.equal(after?.status, "REJECTED");
  assert.ok(String(after?.note || "").includes("Wrong account number"));
  await assert.rejects(
    paymentsSvc.approveClaim(ADMIN_ID, String(payment._id), adminViewer),
    (err: unknown) => (err as { code?: string }).code === "INVALID_STATUS"
  );
});

test("late fee waits while an on-time claim is pending, then applies once after rejection", async () => {
  const { tenancyId, apartmentId } = await makeTenancy("2026-01-01", [SERVICE_CHARGE]);
  const invoice = await InvoiceModel.create({
    ownerId: new mongoose.Types.ObjectId(ADMIN_ID),
    tenancyId: new mongoose.Types.ObjectId(tenancyId),
    apartmentId: new mongoose.Types.ObjectId(apartmentId),
    period: "2026-01",
    lineItems: [{ name: "Rent", amount: 1_000_000, type: "FIXED" }],
    subtotal: 1_000_000,
    total: 1_000_000,
    paidAmount: 0,
    balance: 1_000_000,
    status: "OVERDUE",
    dueDate: new Date("2026-01-10"),
    invoiceNo: "2026-01-FLOW03",
  });
  await SettingsModel.findOneAndUpdate(
    {},
    { $set: { "defaults.lateFeePercent": 10, "defaults.graceDays": 0 } },
    { upsert: true, returnDocument: "after" }
  );

  const payment = await claim(tenancyId, 1_000_000, "FLOW-L1", "2026-01-09");
  await runBillingMaintenance();
  let after = await InvoiceModel.findById(invoice._id).lean();
  assert.equal(after?.total, 1_000_000);
  assert.ok(!after?.lateFeeAppliedAt);

  await paymentsSvc.rejectClaim(ADMIN_ID, String(payment._id), "Unverified", adminViewer);
  await runBillingMaintenance();
  after = await InvoiceModel.findById(invoice._id).lean();
  assert.equal(after?.total, 1_100_000);
  assert.ok(after?.lateFeeAppliedAt);

  await runBillingMaintenance();
  after = await InvoiceModel.findById(invoice._id).lean();
  assert.equal(after?.total, 1_100_000);
});

test("syncOverdue: unpaid past-due becomes OVERDUE, partly paid stays PARTIALLY_PAID", async () => {
  const { tenancyId, apartmentId } = await makeTenancy("2026-01-01", [SERVICE_CHARGE]);
  const mk = (period: string, status: string, paidAmount: number, balance: number, dueDate: string) =>
    InvoiceModel.create({
      ownerId: new mongoose.Types.ObjectId(ADMIN_ID),
      tenancyId: new mongoose.Types.ObjectId(tenancyId),
      apartmentId: new mongoose.Types.ObjectId(apartmentId),
      period,
      lineItems: [{ name: "Rent", amount: 1_000_000, type: "FIXED" }],
      subtotal: 1_050_000,
      total: 1_050_000,
      paidAmount,
      balance,
      status,
      dueDate: new Date(dueDate),
      invoiceNo: `${period}-SYNC01`,
    });
  const unpaid = await mk("2026-01", "ISSUED", 0, 1_050_000, "2026-01-10");
  const partial = await mk("2026-02", "PARTIALLY_PAID", 400_000, 650_000, "2026-02-10");
  const legacyOverduePartial = await mk("2026-03", "OVERDUE", 200_000, 850_000, "2026-03-10");

  await paymentsSvc.syncOverdueInvoices();

  assert.equal((await InvoiceModel.findById(unpaid._id).lean())?.status, "OVERDUE");
  assert.equal((await InvoiceModel.findById(partial._id).lean())?.status, "PARTIALLY_PAID");
  assert.equal((await InvoiceModel.findById(legacyOverduePartial._id).lean())?.status, "PARTIALLY_PAID");
});
