import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// Integration test: runs ONLY against a *_test database (never the dev database in .env).
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/home_rental_test?replicaSet=rs0&directConnection=true";

type UserModelT = (typeof import("./model"))["UserModel"];
type TenancyModelT = (typeof import("../tenancies/model"))["TenancyModel"];
type ApartmentModelT = (typeof import("../properties/model"))["ApartmentModel"];
type AuditLogModelT = (typeof import("../audit/model"))["AuditLogModel"];
type AuthServiceT = typeof import("./service");
type TenanciesServiceT = typeof import("../tenancies/service");
type MobileAuthT = typeof import("../mobile-auth/service");
type ViewerT = Parameters<TenanciesServiceT["setTenantAccess"]>[3];

let UserModel: UserModelT;
let TenancyModel: TenancyModelT;
let ApartmentModel: ApartmentModelT;
let AuditLogModel: AuditLogModelT;
let authService: AuthServiceT;
let tenancySvc: TenanciesServiceT;
let mobileAuth: MobileAuthT;
let hashPassword: (password: string) => Promise<string>;
let verifyPassword: (password: string, hash: string) => Promise<boolean>;
let decryptSecret: (value?: string | null) => string;
let encryptSecret: (plain: string) => string;

const DEVICE_ID = "test-device-1";
const TENANT_PHONE = "01710000001";

let adminViewer: ViewerT;
let otherViewer: ViewerT;
let tenantViewer: ViewerT;
let ownerAdminId = "";
let tenantUserId = "";
let tenancyId = "";
let mobileAccess = "";
let mobileRefresh = "";

const bearerRequest = (token: string) =>
  new Request("http://localhost/api/mobile/v1/me", { headers: { authorization: `Bearer ${token}` } });

before(async () => {
  const { connectDB } = await import("../../lib/db");
  await connectDB();
  const dbName = mongoose.connection.db?.databaseName || "";
  assert.ok(dbName.includes("test"), `refusing to run against non-test database "${dbName}"`);
  await mongoose.connection.dropDatabase();

  ({ UserModel } = await import("./model"));
  ({ TenancyModel } = await import("../tenancies/model"));
  ({ ApartmentModel } = await import("../properties/model"));
  ({ AuditLogModel } = await import("../audit/model"));
  authService = await import("./service");
  tenancySvc = await import("../tenancies/service");
  mobileAuth = await import("../mobile-auth/service");
  ({ hashPassword, verifyPassword } = await import("../../lib/password"));
  ({ decryptSecret, encryptSecret } = await import("../../lib/secrets"));
  await UserModel.init();
  await TenancyModel.init();
  await ApartmentModel.init();
  await AuditLogModel.init();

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
  await UserModel.create({
    role: "SUPER_ADMIN",
    name: "Super Admin",
    email: "super@test.app",
    passwordHash: await hashPassword("superpass123"),
  });
  ownerAdminId = String(admin._id);
  adminViewer = { sub: ownerAdminId, role: "ADMIN" };
  otherViewer = { sub: String(otherAdmin._id), role: "ADMIN" };

  const apartment = await ApartmentModel.create({
    ownerId: admin._id,
    buildingId: new mongoose.Types.ObjectId(),
    floorId: new mongoose.Types.ObjectId(),
    unitCode: "A1",
    defaultRent: 1_000_000,
    accessId: "2_A1",
    accessPasswordHash: await hashPassword("aptpass123"),
    accessPasswordEnc: encryptSecret("aptpass123"),
  });

  const tenant = await UserModel.create({
    role: "TENANT",
    name: "Test Tenant",
    phone: TENANT_PHONE,
    passwordHash: await hashPassword("initial123"),
    mustChangePassword: true,
    isActive: true,
  });
  tenantUserId = String(tenant._id);
  tenantViewer = { sub: tenantUserId, role: "TENANT" };

  const tenancy = await TenancyModel.create({
    ownerId: admin._id,
    apartmentId: apartment._id,
    tenantProfileId: new mongoose.Types.ObjectId(),
    userId: tenant._id,
    startDate: new Date("2026-01-01"),
    monthlyRent: 1_000_000,
  });
  tenancyId = String(tenancy._id);
  tenant.activeTenancyId = tenancy._id as never;
  await tenant.save();
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("apartment ID + apartment password no longer logs in (web or mobile)", async () => {
  await assert.rejects(
    authService.authenticate({ identifier: "2_A1", password: "aptpass123" }),
    (err: unknown) => (err as { code?: string }).code === "INVALID_CREDENTIALS"
  );
  await assert.rejects(
    mobileAuth.loginMobile({ identifier: "2_A1", password: "aptpass123", deviceId: DEVICE_ID }),
    (err: unknown) => (err as { code?: string }).code === "INVALID_CREDENTIALS"
  );
});

test("active tenant with phone + password logs in on web and mobile, with no password material in payloads", async () => {
  const web = await authService.authenticate({ identifier: TENANT_PHONE, password: "initial123" });
  assert.equal(web.payload.role, "TENANT");
  assert.equal(web.payload.tenancyId, tenancyId);
  assert.equal(web.payload.mustChangePassword, true);
  assert.ok(!("passwordEncrypted" in web.payload) && !("passwordHash" in web.payload));

  const mobile = await mobileAuth.loginMobile({
    identifier: TENANT_PHONE,
    password: "initial123",
    deviceId: DEVICE_ID,
    platform: "android",
  });
  mobileAccess = mobile.accessToken;
  mobileRefresh = mobile.refreshToken;
  assert.equal(mobile.user.phone, TENANT_PHONE);
  assert.ok(!JSON.stringify(mobile.user).includes("password"));
});

test("SUPER_ADMIN email login still works", async () => {
  const { payload } = await authService.authenticate({ identifier: "super@test.app", password: "superpass123" });
  assert.equal(payload.role, "SUPER_ADMIN");
});

test("deactivation blocks login, refresh and existing sessions; reactivation allows login but old tokens stay dead", async () => {
  await tenancySvc.setTenantAccess(ownerAdminId, tenancyId, false, adminViewer);

  const tenant = await UserModel.findById(tenantUserId).lean();
  assert.equal(tenant?.isActive, false);
  // Tenancy and history are untouched.
  const tenancy = await TenancyModel.findById(tenancyId).lean();
  assert.equal(tenancy?.status, "ACTIVE");

  await assert.rejects(authService.authenticate({ identifier: TENANT_PHONE, password: "initial123" }));
  await assert.rejects(
    mobileAuth.loginMobile({ identifier: TENANT_PHONE, password: "initial123", deviceId: DEVICE_ID })
  );
  await assert.rejects(
    mobileAuth.refreshMobileSession({ refreshToken: mobileRefresh, deviceId: DEVICE_ID })
  );
  await assert.rejects(mobileAuth.requireMobileAuth(bearerRequest(mobileAccess)));

  await tenancySvc.setTenantAccess(ownerAdminId, tenancyId, true, adminViewer);
  const relogin = await authService.authenticate({ identifier: TENANT_PHONE, password: "initial123" });
  assert.equal(relogin.payload.role, "TENANT");
  // Old tokens must not come back to life.
  await assert.rejects(mobileAuth.requireMobileAuth(bearerRequest(mobileAccess)));
  await assert.rejects(mobileAuth.refreshMobileSession({ refreshToken: mobileRefresh, deviceId: DEVICE_ID }));
});

test("web password change updates the admin-visible copy and invalidates the old password", async () => {
  const fresh = await UserModel.findById(tenantUserId).lean();
  await authService.changePassword(tenantUserId, fresh?.tokenVersion ?? 0, {
    currentPassword: "initial123",
    newPassword: "webnewpass123",
    confirmPassword: "webnewpass123",
  });
  const user = await UserModel.findById(tenantUserId).lean();
  assert.equal(decryptSecret(user?.passwordEncrypted), "webnewpass123");
  assert.ok(await verifyPassword("webnewpass123", user!.passwordHash));
  assert.ok(!(await verifyPassword("initial123", user!.passwordHash)));
  await assert.rejects(authService.authenticate({ identifier: TENANT_PHONE, password: "initial123" }));
});

test("mobile password change updates the admin-visible copy too", async () => {
  const mobile = await mobileAuth.loginMobile({
    identifier: TENANT_PHONE,
    password: "webnewpass123",
    deviceId: DEVICE_ID,
    platform: "android",
  });
  const viewer = await mobileAuth.requireMobileAuth(bearerRequest(mobile.accessToken), {
    allowMustChangePassword: true,
  });
  await mobileAuth.changeMobilePassword(viewer, {
    currentPassword: "webnewpass123",
    newPassword: "mobilenewpass123",
    confirmPassword: "mobilenewpass123",
    deviceId: DEVICE_ID,
  });
  const user = await UserModel.findById(tenantUserId).lean();
  assert.equal(decryptSecret(user?.passwordEncrypted), "mobilenewpass123");
  assert.ok(!(await verifyPassword("webnewpass123", user!.passwordHash)));
});

test("reveal: owner admin only, audited without the password, null copy reported unavailable", async () => {
  const revealed = await tenancySvc.revealTenantPassword(ownerAdminId, tenancyId, "view", adminViewer);
  assert.equal(revealed.available, true);
  assert.equal(revealed.password, "mobilenewpass123");

  await assert.rejects(tenancySvc.revealTenantPassword(ownerAdminId, tenancyId, "view", tenantViewer));
  await assert.rejects(tenancySvc.revealTenantPassword(ownerAdminId, tenancyId, "view", otherViewer));

  const audits = await AuditLogModel.find({ action: "tenant_password.view" }).lean();
  assert.ok(audits.length >= 1);
  assert.ok(!JSON.stringify(audits).includes("mobilenewpass123"));

  // Tenant with only a bcrypt hash (legacy data): reported unavailable, never fabricated.
  const legacy = await UserModel.create({
    role: "TENANT",
    name: "Legacy Tenant",
    phone: "01710000002",
    passwordHash: await hashPassword("legacypass123"),
    isActive: true,
  });
  const legacyTenancy = await TenancyModel.create({
    ownerId: new mongoose.Types.ObjectId(ownerAdminId),
    apartmentId: new mongoose.Types.ObjectId(),
    tenantProfileId: new mongoose.Types.ObjectId(),
    userId: legacy._id,
    startDate: new Date("2026-01-01"),
    monthlyRent: 1_000_000,
  });
  const unavailable = await tenancySvc.revealTenantPassword(ownerAdminId, String(legacyTenancy._id), "view", adminViewer);
  assert.equal(unavailable.available, false);
});

test("admin reset sets a temporary password, forces change, and kills old sessions", async () => {
  const mobile = await mobileAuth.loginMobile({
    identifier: TENANT_PHONE,
    password: "mobilenewpass123",
    deviceId: DEVICE_ID,
    platform: "android",
  });
  await tenancySvc.resetTenantPassword(ownerAdminId, tenancyId, adminViewer);

  const user = await UserModel.findById(tenantUserId).lean();
  assert.equal(user?.mustChangePassword, true);
  const temp = decryptSecret(user?.passwordEncrypted);
  assert.ok(temp.length >= 8 && temp !== "mobilenewpass123");

  const login = await authService.authenticate({ identifier: TENANT_PHONE, password: temp });
  assert.equal(login.payload.mustChangePassword, true);
  await assert.rejects(authService.authenticate({ identifier: TENANT_PHONE, password: "mobilenewpass123" }));
  await assert.rejects(mobileAuth.requireMobileAuth(bearerRequest(mobile.accessToken)));
  await assert.rejects(
    mobileAuth.refreshMobileSession({ refreshToken: mobile.refreshToken, deviceId: DEVICE_ID })
  );
});

test("assignment stores an admin-visible copy of the generated temporary password", async () => {
  const apartment = await ApartmentModel.create({
    ownerId: new mongoose.Types.ObjectId(ownerAdminId),
    buildingId: new mongoose.Types.ObjectId(),
    floorId: new mongoose.Types.ObjectId(),
    unitCode: "B2",
    defaultRent: 900_000,
  });
  const result = await tenancySvc.assignTenancy(
    ownerAdminId,
    {
      apartmentId: String(apartment._id),
      fullName: "Assigned Tenant",
      phone: "01719999999",
      email: "",
      nationalId: "",
      address: "",
      occupation: "",
      familyMembers: 1,
      emergencyName: "",
      emergencyPhone: "",
      emergencyRelation: "",
      notes: "",
      startDate: "2026-12-01",
      leaseEndDate: "",
      deposit: 0,
      billingDay: 1,
      dueDay: 10,
      documents: [],
    },
    adminViewer
  );
  const user = await UserModel.findOne({ phone: "01719999999" }).lean();
  assert.equal(decryptSecret(user?.passwordEncrypted), result.generatedPassword);
  assert.ok(await verifyPassword(result.generatedPassword, user!.passwordHash));
});
