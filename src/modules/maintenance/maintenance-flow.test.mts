import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// Integration test: runs ONLY against a *_test database (never the dev database in .env).
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/home_rental_test?replicaSet=rs0&directConnection=true";

type MaintenanceSvcT = typeof import("./service");
type UserModelT = (typeof import("../auth/model"))["UserModel"];
type TenancyModelT = (typeof import("../tenancies/model"))["TenancyModel"];
type ApartmentModelT = (typeof import("../properties/model"))["ApartmentModel"];
type NotificationModelT = (typeof import("../notifications/model"))["NotificationModel"];
type ViewerT = NonNullable<Parameters<MaintenanceSvcT["createMaintenanceRequest"]>[3]>;

let svc: MaintenanceSvcT;
let UserModel: UserModelT;
let TenancyModel: TenancyModelT;
let ApartmentModel: ApartmentModelT;
let NotificationModel: NotificationModelT;
let hashPassword: (password: string) => Promise<string>;

let adminViewer: ViewerT;
let otherAdminViewer: ViewerT;
let tenantViewer: ViewerT;
let otherTenantViewer: ViewerT;
let tenantUserId = "";
let tenancyId = "";
let otherTenancyId = "";
let requestId = "";

before(async () => {
  const { connectDB } = await import("../../lib/db");
  await connectDB();
  const dbName = mongoose.connection.db?.databaseName || "";
  assert.ok(dbName.includes("test"), `refusing to run against non-test database "${dbName}"`);
  await mongoose.connection.dropDatabase();

  ({ UserModel } = await import("../auth/model"));
  ({ TenancyModel } = await import("../tenancies/model"));
  ({ ApartmentModel } = await import("../properties/model"));
  ({ NotificationModel } = await import("../notifications/model"));
  svc = await import("./service");
  ({ hashPassword } = await import("../../lib/password"));
  await UserModel.init();
  await TenancyModel.init();
  await ApartmentModel.init();
  await NotificationModel.init();

  const admin = await UserModel.create({
    role: "ADMIN",
    name: "Owner Admin",
    phone: "01700000002",
    passwordHash: await hashPassword("adminpass123"),
  });
  const otherAdmin = await UserModel.create({
    role: "ADMIN",
    name: "Other Admin",
    phone: "01700000003",
    passwordHash: await hashPassword("adminpass123"),
  });
  adminViewer = { sub: String(admin._id), role: "ADMIN" };
  otherAdminViewer = { sub: String(otherAdmin._id), role: "ADMIN" };

  const makeTenant = async (phone: string) => {
    const user = await UserModel.create({
      role: "TENANT",
      name: "Flow Tenant",
      phone,
      passwordHash: await hashPassword("initial123"),
      isActive: true,
    });
    const apartment = await ApartmentModel.create({
      ownerId: admin._id,
      buildingId: new mongoose.Types.ObjectId(),
      floorId: new mongoose.Types.ObjectId(),
      unitCode: "A1",
      defaultRent: 1_000_000,
    });
    const tenancy = await TenancyModel.create({
      ownerId: admin._id,
      apartmentId: apartment._id,
      tenantProfileId: new mongoose.Types.ObjectId(),
      userId: user._id,
      startDate: new Date("2026-01-01"),
      monthlyRent: 1_000_000,
    });
    user.activeTenancyId = tenancy._id as never;
    await user.save();
    return { userId: String(user._id), tenancyId: String(tenancy._id) };
  };

  const first = await makeTenant("01710000001");
  tenantUserId = first.userId;
  tenancyId = first.tenancyId;
  tenantViewer = { sub: tenantUserId, role: "TENANT", tenancyId } as ViewerT;

  const second = await makeTenant("01710000002");
  otherTenancyId = second.tenancyId;
  otherTenantViewer = { sub: second.userId, role: "TENANT", tenancyId: second.tenancyId } as ViewerT;
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("tenant creates a request with photos; workspace admin is notified", async () => {
  const created = await svc.createMaintenanceRequest(
    tenantUserId,
    tenancyId,
    {
      title: "Leaking tap",
      description: "The kitchen tap has been leaking since yesterday.",
      photos: [{ url: "/uploads/claims/tap.jpg", name: "tap.jpg", type: "image/jpeg", size: 4321 }],
    },
    tenantViewer
  );
  requestId = String(created._id);
  assert.equal(created.status, "PENDING");
  const adminNotes = await NotificationModel.find({ userId: adminViewer.sub, type: "MAINTENANCE_CREATED" }).lean();
  assert.ok(adminNotes.length >= 1);
});

test("tenants only list/read their own requests", async () => {
  const other = await svc.createMaintenanceRequest(
    otherTenantViewer.sub,
    otherTenancyId,
    { title: "Broken lock", description: "The front door lock is broken.", photos: [] },
    otherTenantViewer
  );
  const mine = await svc.listMaintenanceRequests(tenantViewer);
  assert.ok(mine.some((row) => String(row._id) === requestId));
  assert.ok(!mine.some((row) => String(row._id) === String(other._id)));
  await assert.rejects(svc.getMaintenanceRequest(requestId, otherTenantViewer));
  await assert.rejects(svc.getMaintenanceRequest(String(other._id), tenantViewer));
});

test("admin advances Pending → Approved → Ongoing → Completed; skips and backwards are rejected", async () => {
  await assert.rejects(
    svc.updateMaintenanceStatus(adminViewer.sub, requestId, "ONGOING", adminViewer),
    (err: unknown) => (err as { code?: string }).code === "INVALID_TRANSITION"
  );
  const approved = await svc.updateMaintenanceStatus(adminViewer.sub, requestId, "APPROVED", adminViewer);
  assert.equal(approved.status, "APPROVED");
  assert.ok(approved.acknowledgedAt);
  const tenantNotes = await NotificationModel.find({ userId: tenantUserId, type: "MAINTENANCE_STATUS" }).lean();
  assert.ok(tenantNotes.length >= 1);

  const ongoing = await svc.updateMaintenanceStatus(adminViewer.sub, requestId, "ONGOING", adminViewer);
  assert.equal(ongoing.status, "ONGOING");
  const completed = await svc.updateMaintenanceStatus(adminViewer.sub, requestId, "COMPLETED", adminViewer);
  assert.equal(completed.status, "COMPLETED");
  assert.ok(completed.completedAt);
  await assert.rejects(
    svc.updateMaintenanceStatus(adminViewer.sub, requestId, "APPROVED", adminViewer),
    (err: unknown) => (err as { code?: string }).code === "INVALID_TRANSITION"
  );
});

test("tenant cannot change status; other-workspace admin cannot read or update", async () => {
  await assert.rejects(
    svc.updateMaintenanceStatus(tenantUserId, requestId, "APPROVED", tenantViewer),
    (err: unknown) => (err as { code?: string }).code === "FORBIDDEN"
  );
  await assert.rejects(svc.getMaintenanceRequest(requestId, otherAdminViewer));
  await assert.rejects(svc.updateMaintenanceStatus(otherAdminViewer.sub, requestId, "ONGOING", otherAdminViewer));
});

test("replies from both sides are stored with authorship and notify the other side", async () => {
  await svc.addMaintenanceReply(tenantUserId, requestId, { body: "The plumber can come after 5pm." }, tenantViewer);
  const adminNotes = await NotificationModel.find({ userId: adminViewer.sub, type: "MAINTENANCE_REPLY" }).lean();
  assert.ok(adminNotes.length >= 1);

  await svc.addMaintenanceReply(adminViewer.sub, requestId, { body: "Plumber booked for tomorrow morning." }, adminViewer);
  const tenantNotes = await NotificationModel.find({ userId: tenantUserId, type: "MAINTENANCE_REPLY" }).lean();
  assert.ok(tenantNotes.length >= 1);

  const detail = await svc.getMaintenanceRequest(requestId, tenantViewer);
  assert.equal(detail.replies.length, 2);
  assert.equal(detail.replies[0]?.authorRole, "TENANT");
  assert.equal(detail.replies[1]?.authorRole, "ADMIN");
  await assert.rejects(svc.addMaintenanceReply(tenantUserId, requestId, { body: "   " }, tenantViewer));
});
