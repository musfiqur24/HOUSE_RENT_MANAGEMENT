import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// Integration test: runs ONLY against a *_test database (never the dev database in .env).
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/home_rental_test?replicaSet=rs0&directConnection=true";

type BillingSvcT = typeof import("./service");
type TenancySvcT = typeof import("../tenancies/service");
type UserModelT = (typeof import("../auth/model"))["UserModel"];
type TenancyModelT = (typeof import("../tenancies/model"))["TenancyModel"];
type ApartmentModelT = (typeof import("../properties/model"))["ApartmentModel"];
type InvoiceModelT = (typeof import("./model"))["InvoiceModel"];
type ViewerT = Parameters<TenancySvcT["assignTenancy"]>[2];

let billingSvc: BillingSvcT;
let tenancySvc: TenancySvcT;
let generateMonthlyInvoices: () => Promise<number>;
let UserModel: UserModelT;
let TenancyModel: TenancyModelT;
let ApartmentModel: ApartmentModelT;
let InvoiceModel: InvoiceModelT;
let hashPassword: (password: string) => Promise<string>;

let ownerId = "";
let viewer: ViewerT;
let phoneSeq = 0;
const nextPhone = () => `0171${String(++phoneSeq).padStart(6, "0")}`;

async function makeApartment() {
  return ApartmentModel.create({
    ownerId: new mongoose.Types.ObjectId(ownerId),
    buildingId: new mongoose.Types.ObjectId(),
    floorId: new mongoose.Types.ObjectId(),
    unitCode: `U${++phoneSeq}`,
    defaultRent: 1_000_000,
    chargeTemplate: [
      { key: "SERVICE", name: "Service", amount: 50_000, type: "FIXED" },
      { key: "WATER", name: "Water", amount: 0, type: "VARIABLE" },
    ],
  });
}

async function makeTenancy(apartmentId: unknown, startDate: string, leaseEndDate?: string, charges = [
  { key: "SERVICE", name: "Service", amount: 50_000, type: "FIXED" },
  { key: "WATER", name: "Water", amount: 0, type: "VARIABLE" },
]) {
  const user = await UserModel.create({
    role: "TENANT",
    name: "Backfill Tenant",
    phone: nextPhone(),
    passwordHash: await hashPassword("initial123"),
    isActive: true,
  });
  const tenancy = await TenancyModel.create({
    ownerId: new mongoose.Types.ObjectId(ownerId),
    apartmentId,
    tenantProfileId: new mongoose.Types.ObjectId(),
    userId: user._id,
    startDate: new Date(startDate),
    leaseEndDate: leaseEndDate ? new Date(leaseEndDate) : undefined,
    monthlyRent: 1_000_000,
    baseRent: 1_000_000,
    dueDay: 10,
    chargeTemplate: charges,
  });
  user.activeTenancyId = tenancy._id as never;
  await user.save();
  return String(tenancy._id);
}

before(async () => {
  const { connectDB } = await import("../../lib/db");
  await connectDB();
  const dbName = mongoose.connection.db?.databaseName || "";
  assert.ok(dbName.includes("test"), `refusing to run against non-test database "${dbName}"`);
  await mongoose.connection.dropDatabase();

  ({ UserModel } = await import("../auth/model"));
  ({ TenancyModel } = await import("../tenancies/model"));
  ({ ApartmentModel } = await import("../properties/model"));
  ({ InvoiceModel } = await import("./model"));
  billingSvc = await import("./service");
  tenancySvc = await import("../tenancies/service");
  ({ generateMonthlyInvoices } = await import("./cron"));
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
  viewer = { sub: ownerId, role: "ADMIN" };
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("backfill creates drafts for every month from tenancy start to current month, idempotently", async () => {
  const apartment = await makeApartment();
  const tenancyId = await makeTenancy(apartment._id, "2026-07-01");

  const created = await billingSvc.generateMissingInvoicesForTenancy(tenancyId);
  assert.equal(created, 6); // Jul..Dec 2026 (test run date is in Dec 2026)
  const periods = (await InvoiceModel.find({ tenancyId }).sort({ period: 1 }).lean()).map((invoice) => invoice.period);
  assert.deepEqual(periods, ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  const statuses = new Set((await InvoiceModel.find({ tenancyId }).lean()).map((invoice) => invoice.status));
  assert.deepEqual([...statuses], ["DRAFT"]);

  const again = await billingSvc.generateMissingInvoicesForTenancy(tenancyId);
  assert.equal(again, 0);
  assert.equal(await InvoiceModel.countDocuments({ tenancyId }), 6);
});

test("backfill stops at the lease end month", async () => {
  const apartment = await makeApartment();
  const tenancyId = await makeTenancy(apartment._id, "2026-01-01", "2026-03-31");
  const created = await billingSvc.generateMissingInvoicesForTenancy(tenancyId);
  assert.equal(created, 3);
  const periods = (await InvoiceModel.find({ tenancyId }).sort({ period: 1 }).lean()).map((invoice) => invoice.period);
  assert.deepEqual(periods, ["2026-01", "2026-02", "2026-03"]);
});

test("monthly cron backfills without duplicating", async () => {
  const apartment = await makeApartment();
  const tenancyId = await makeTenancy(apartment._id, "2026-10-01");
  await generateMonthlyInvoices();
  const periods = (await InvoiceModel.find({ tenancyId }).sort({ period: 1 }).lean()).map((invoice) => invoice.period);
  assert.deepEqual(periods, ["2026-10", "2026-11", "2026-12"]);
  await generateMonthlyInvoices();
  assert.equal(await InvoiceModel.countDocuments({ tenancyId }), 3);
});

test("assigning a backdated tenancy backfills its missing months immediately", async () => {
  const apartment = await makeApartment();
  const result = await tenancySvc.assignTenancy(
    ownerId,
    {
      apartmentId: String(apartment._id),
      fullName: "Late Tenant",
      phone: nextPhone(),
      email: "",
      nationalId: "",
      address: "",
      occupation: "",
      familyMembers: 1,
      emergencyName: "",
      emergencyPhone: "",
      emergencyRelation: "",
      notes: "",
      startDate: "2026-10-07",
      leaseEndDate: "",
      deposit: 0,
      billingDay: 1,
      dueDay: 10,
      documents: [],
    },
    viewer
  );
  const periods = (await InvoiceModel.find({ tenancyId: result.tenancyId }).sort({ period: 1 }).lean()).map((invoice) => invoice.period);
  assert.deepEqual(periods, ["2026-10", "2026-11", "2026-12"]);
});

test("backfill auto-issues when a variable template amount is configured", async () => {
  const apartment = await makeApartment();
  const tenancyId = await makeTenancy(apartment._id, "2026-11-01", undefined, [
    { key: "SERVICE", name: "Service", amount: 50_000, type: "FIXED" },
    { key: "UTILITIES", name: "Utilities", amount: 800, type: "VARIABLE" },
  ]);
  const created = await billingSvc.generateMissingInvoicesForTenancy(tenancyId);
  assert.equal(created, 2); // Nov + Dec 2026
  const invoices = await InvoiceModel.find({ tenancyId }).sort({ period: 1 }).lean();
  assert.deepEqual(invoices.map((invoice) => invoice.status), ["ISSUED", "ISSUED"]);
  assert.equal(invoices[0]?.total, 1_050_800);
  const utilitiesLine = invoices[0]?.lineItems.find((line: any) => line.name === "Utilities") as any;
  assert.equal(utilitiesLine?.amount, 800);
  assert.equal(utilitiesLine?.entered, true);
});
