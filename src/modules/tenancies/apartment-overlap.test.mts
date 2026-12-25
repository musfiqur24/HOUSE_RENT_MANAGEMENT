import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// Integration test: runs ONLY against a *_test database (never the dev database in .env).
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/home_rental_test?replicaSet=rs0&directConnection=true";

type TenancySvcT = typeof import("./service");
type UserModelT = (typeof import("../auth/model"))["UserModel"];
type ApartmentModelT = (typeof import("../properties/model"))["ApartmentModel"];
type ViewerT = Parameters<TenancySvcT["assignTenancy"]>[2];

let tenancySvc: TenancySvcT;
let UserModel: UserModelT;
let ApartmentModel: ApartmentModelT;
let hashPassword: (password: string) => Promise<string>;

let ownerId = "";
let viewer: ViewerT;
let apartmentId = "";
let secondApartmentId = "";
let phoneSeq = 0;

const assignInput = (aptId: string, phone: string, startDate: string, leaseEndDate = "") => ({
  apartmentId: aptId,
  fullName: "Test Tenant",
  phone,
  email: "",
  nationalId: "",
  address: "",
  occupation: "",
  familyMembers: 1,
  emergencyName: "",
  emergencyPhone: "",
  emergencyRelation: "",
  notes: "",
  startDate,
  leaseEndDate,
  deposit: 0,
  billingDay: 1,
  dueDay: 10,
  documents: [],
});

const nextPhone = () => `0171${String(++phoneSeq).padStart(6, "0")}`;

before(async () => {
  const { connectDB } = await import("../../lib/db");
  await connectDB();
  const dbName = mongoose.connection.db?.databaseName || "";
  assert.ok(dbName.includes("test"), `refusing to run against non-test database "${dbName}"`);
  await mongoose.connection.dropDatabase();

  ({ UserModel } = await import("../auth/model"));
  ({ ApartmentModel } = await import("../properties/model"));
  tenancySvc = await import("./service");
  ({ hashPassword } = await import("../../lib/password"));
  await UserModel.init();
  await ApartmentModel.init();

  const admin = await UserModel.create({
    role: "ADMIN",
    name: "Owner Admin",
    phone: "01700000002",
    passwordHash: await hashPassword("adminpass123"),
  });
  ownerId = String(admin._id);
  viewer = { sub: ownerId, role: "ADMIN" };

  const makeApartment = (unitCode: string) =>
    ApartmentModel.create({
      ownerId: admin._id,
      buildingId: new mongoose.Types.ObjectId(),
      floorId: new mongoose.Types.ObjectId(),
      unitCode,
      defaultRent: 1_000_000,
    });
  apartmentId = String((await makeApartment("A1"))._id);
  secondApartmentId = String((await makeApartment("A2"))._id);

  // Previous tenancy: Jul 2026 - Dec 2026, then ended (mirrors the reported case).
  const first = await tenancySvc.assignTenancy(ownerId, assignInput(apartmentId, nextPhone(), "2026-07-24"), viewer);
  await tenancySvc.endTenancy(
    ownerId,
    { tenancyId: first.tenancyId, endDate: "2026-12-24", endReason: "", depositRefund: 0, deductions: 0 },
    viewer
  );
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("backdated assignment overlapping an ended tenancy is blocked", async () => {
  await assert.rejects(
    tenancySvc.assignTenancy(ownerId, assignInput(apartmentId, nextPhone(), "2026-07-09"), viewer),
    (err: unknown) => (err as { code?: string }).code === "ALREADY_RENTED_THIS_MONTH"
  );
});

test("assignment in the same month the previous tenancy ended is blocked (one rent per apartment per month)", async () => {
  await assert.rejects(
    tenancySvc.assignTenancy(ownerId, assignInput(apartmentId, nextPhone(), "2026-12-25"), viewer),
    (err: unknown) => (err as { code?: string }).code === "ALREADY_RENTED_THIS_MONTH"
  );
});

test("assignment starting the month after the previous tenancy ended is allowed", async () => {
  const result = await tenancySvc.assignTenancy(ownerId, assignInput(apartmentId, nextPhone(), "2027-01-01"), viewer);
  assert.ok(result.tenancyId);
});

test("assignment while another tenancy is active is still blocked", async () => {
  await assert.rejects(
    tenancySvc.assignTenancy(ownerId, assignInput(apartmentId, nextPhone(), "2027-02-01"), viewer),
    (err: unknown) => (err as { code?: string }).code === "ALREADY_OCCUPIED"
  );
});

test("boundary: day-level move-out month blocks, next month allows (second apartment)", async () => {
  const first = await tenancySvc.assignTenancy(ownerId, assignInput(secondApartmentId, nextPhone(), "2026-01-10"), viewer);
  await tenancySvc.endTenancy(
    ownerId,
    { tenancyId: first.tenancyId, endDate: "2026-03-31", endReason: "", depositRefund: 0, deductions: 0 },
    viewer
  );
  await assert.rejects(
    tenancySvc.assignTenancy(ownerId, assignInput(secondApartmentId, nextPhone(), "2026-03-31"), viewer),
    (err: unknown) => (err as { code?: string }).code === "ALREADY_RENTED_THIS_MONTH"
  );
  const allowed = await tenancySvc.assignTenancy(ownerId, assignInput(secondApartmentId, nextPhone(), "2026-04-01"), viewer);
  assert.ok(allowed.tenancyId);
});
