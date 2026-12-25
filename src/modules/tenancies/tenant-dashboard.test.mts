import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// Integration test: runs ONLY against a *_test database (never the dev database in .env).
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/home_rental_test?replicaSet=rs0&directConnection=true";

type TenancySvcT = typeof import("./service");
type PaymentsSvcT = typeof import("../payments/service");
type UserModelT = (typeof import("../auth/model"))["UserModel"];
type TenancyModelT = (typeof import("./model"))["TenancyModel"];
type ApartmentModelT = (typeof import("../properties/model"))["ApartmentModel"];
type InvoiceModelT = (typeof import("../billing/model"))["InvoiceModel"];
type ViewerT = Parameters<TenancySvcT["getTenantDashboard"]>[1];

let tenancySvc: TenancySvcT;
let paymentsSvc: PaymentsSvcT;
let UserModel: UserModelT;
let TenancyModel: TenancyModelT;
let ApartmentModel: ApartmentModelT;
let InvoiceModel: InvoiceModelT;
let hashPassword: (password: string) => Promise<string>;

let ownerId = "";
let adminViewer: ViewerT;
let tenantViewer: ViewerT;
let otherTenantViewer: ViewerT;
let tenancyId = "";

before(async () => {
  const { connectDB } = await import("../../lib/db");
  await connectDB();
  const dbName = mongoose.connection.db?.databaseName || "";
  assert.ok(dbName.includes("test"), `refusing to run against non-test database "${dbName}"`);
  await mongoose.connection.dropDatabase();

  ({ UserModel } = await import("../auth/model"));
  ({ TenancyModel } = await import("./model"));
  ({ ApartmentModel } = await import("../properties/model"));
  ({ InvoiceModel } = await import("../billing/model"));
  tenancySvc = await import("./service");
  paymentsSvc = await import("../payments/service");
  ({ hashPassword } = await import("../../lib/password"));
  await UserModel.init();
  await TenancyModel.init();
  await ApartmentModel.init();
  await InvoiceModel.init();

  const admin = await UserModel.create({
    role: "ADMIN",
    name: "Owner Admin",
    phone: "01700000002",
    passwordHash: await hashPassword("adminpass123"),
  });
  ownerId = String(admin._id);
  adminViewer = { sub: ownerId, role: "ADMIN" };

  const apartment = await ApartmentModel.create({
    ownerId: admin._id,
    buildingId: new mongoose.Types.ObjectId(),
    floorId: new mongoose.Types.ObjectId(),
    unitCode: "A1",
    defaultRent: 1_000_000,
  });

  const tenant = await UserModel.create({
    role: "TENANT",
    name: "Test Tenant",
    phone: "01710000001",
    passwordHash: await hashPassword("initial123"),
    isActive: true,
  });
  tenantViewer = { sub: String(tenant._id), role: "TENANT", tenancyId: "" } as ViewerT;
  otherTenantViewer = { sub: String(new mongoose.Types.ObjectId()), role: "TENANT", tenancyId: String(new mongoose.Types.ObjectId()) } as ViewerT;

  const tenancy = await TenancyModel.create({
    ownerId: admin._id,
    apartmentId: apartment._id,
    tenantProfileId: new mongoose.Types.ObjectId(),
    userId: tenant._id,
    startDate: new Date("2026-01-01"),
    monthlyRent: 1_000_000,
    baseRent: 1_000_000,
    chargeTemplate: [
      { key: "SERVICE", name: "Service", amount: 50_000, type: "FIXED" },
      { key: "WATER", name: "Water", amount: 0, type: "VARIABLE" },
    ],
  });
  tenancyId = String(tenancy._id);
  (tenantViewer as { tenancyId: string }).tenancyId = tenancyId;
  tenant.activeTenancyId = tenancy._id as never;
  await tenant.save();

  await InvoiceModel.create({
    ownerId: admin._id,
    tenancyId: tenancy._id,
    apartmentId: apartment._id,
    period: "2026-01",
    lineItems: [{ name: "Rent", amount: 1_000_000, type: "FIXED" }],
    subtotal: 1_050_000,
    total: 1_050_000,
    paidAmount: 0,
    balance: 1_050_000,
    status: "ISSUED",
    dueDate: new Date("2026-01-10"),
    invoiceNo: "2026-01-TEST01",
  });
  await InvoiceModel.create({
    ownerId: admin._id,
    tenancyId: tenancy._id,
    apartmentId: apartment._id,
    period: "2026-02",
    lineItems: [{ name: "Rent", amount: 1_000_000, type: "FIXED" }],
    subtotal: 1_050_000,
    total: 1_050_000,
    paidAmount: 0,
    balance: 1_050_000,
    status: "OVERDUE",
    dueDate: new Date("2026-02-10"),
    invoiceNo: "2026-02-TEST01",
  });

  // Partial payment against January, plus one pending claim.
  await paymentsSvc.recordPayment({
    tenancyId,
    amountMinor: 500_000,
    method: "BANK",
    reference: "DASH-PAY-1",
    paidAt: new Date("2026-01-05"),
    source: "TENANT_CLAIM",
  });
  await paymentsSvc.recordPayment({
    tenancyId,
    amountMinor: 200_000,
    method: "BANK",
    reference: "DASH-PAY-2",
    source: "TENANT_CLAIM",
    confirm: false,
  });
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("dashboard aggregates due, next due, rent+charges, pending and last payment", async () => {
  const dash = await tenancySvc.getTenantDashboard(tenancyId, tenantViewer);
  assert.equal(dash.totalDue, 1_600_000);
  assert.equal(dash.nextDueAmount, 550_000);
  assert.equal(new Date(dash.nextDueDate as unknown as string).toISOString().slice(0, 10), "2026-01-10");
  assert.equal(dash.rent, 1_000_000);
  assert.ok(dash.charges.some((charge: { name: string; amount: number }) => charge.name === "Service" && charge.amount === 50_000));
  assert.equal(dash.pendingCount, 1);
  assert.equal(dash.pendingAmount, 200_000);
  assert.equal(new Date(dash.lastPaymentAt as string).toISOString().slice(0, 10), "2026-01-05");
  assert.equal(dash.recentInvoices[0]?.period, "2026-02");
});

test("advance overpayment settles open invoices and the remainder is credit", async () => {
  await paymentsSvc.recordPayment({
    tenancyId,
    amountMinor: 2_000_000,
    method: "BANK",
    reference: "DASH-PAY-3",
    paidAt: new Date("2026-02-03"),
    source: "ADMIN",
  });
  const dash = await tenancySvc.getTenantDashboard(tenancyId, adminViewer);
  assert.equal(dash.totalDue, 0);
  assert.equal(dash.summary.credit, 400_000);
  assert.equal(new Date(dash.lastPaymentAt as unknown as string).toISOString().slice(0, 10), "2026-02-03");
});

test("a tenant cannot read another tenancy's dashboard", async () => {
  await assert.rejects(
    tenancySvc.getTenantDashboard(tenancyId, otherTenantViewer),
    (err: unknown) => (err as { code?: string }).code === "FORBIDDEN"
  );
});

test("manager contact resolves to the workspace owner", async () => {
  const tenancy = await TenancyModel.findById(tenancyId).lean();
  const manager = await tenancySvc.getManagerContactForTenancy(tenancy as never);
  assert.equal(manager?.name, "Owner Admin");
  assert.equal(manager?.phone, "01700000002");
});
