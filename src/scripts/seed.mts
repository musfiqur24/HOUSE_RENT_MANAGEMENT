import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Seeds a small, realistic demo dataset.
 * Safe to re-run: existing demo tenancies are left alone; admin credentials are
 * reset to the configured SEED_ADMIN_* values so the documented login works.
 * Requires a MongoDB replica set because tenancy/payment services use transactions.
 */

for (const file of [".env.local", ".env"]) {
  const full = path.resolve(process.cwd(), file);
  if (existsSync(full)) {
    const load = (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile;
    if (typeof load === "function") load(full);
    break;
  }
}

const { connectDB } = await import("../lib/db");
const { env } = await import("../lib/env");
const { hashPassword } = await import("../lib/password");
const { monthKey } = await import("../lib/utils");
const { toMinor } = await import("../lib/money");
const { UserModel } = await import("../modules/auth/model");
const { BuildingModel, FloorModel, ApartmentModel } = await import("../modules/properties/model");
const { TenancyModel, TenantProfileModel } = await import("../modules/tenancies/model");
const { InvoiceModel, PaymentModel } = await import("../modules/billing/model");
const { AnnouncementModel, NotificationModel } = await import("../modules/notifications/model");
const { SettingsModel } = await import("../modules/settings/model");
const { assignTenancy, endTenancy } = await import("../modules/tenancies/service");
const { generateInvoice, issueInvoice, setVariableAmount } = await import("../modules/billing/service");
const { recordPayment } = await import("../modules/payments/service");

const ACTIVE_PHONE = "01711111111";
const ENDED_PHONE = "01722222222";
const BUILDING_NAME = "Demo Residence";

function monthOffset(offset: number) {
  const now = new Date();
  return monthKey(new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset, 1)));
}

async function upsertAdmin() {
  const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);
  const admin = await UserModel.findOneAndUpdate(
    { phone: env.SEED_ADMIN_PHONE },
    {
      $set: {
        role: "SUPER_ADMIN",
        name: env.SEED_ADMIN_NAME,
        passwordHash,
        mustChangePassword: false,
        isActive: true,
      },
      $setOnInsert: { tokenVersion: 0 },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  console.log(`Admin: ${env.SEED_ADMIN_PHONE} / ${env.SEED_ADMIN_PASSWORD}`);
  return String(admin._id);
}

async function upsertProperties() {
  const building = await BuildingModel.findOneAndUpdate(
    { name: BUILDING_NAME },
    {
      $set: { address: "12 Demo Road, Dhaka", notes: "Seeded demo property", isArchived: false },
      $setOnInsert: { imageUrl: undefined },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  const buildingId = String(building._id);

  const floorDefs = [
    { label: "Ground Floor", order: 0, prefix: "GF" },
    { label: "First Floor", order: 1, prefix: "F1" },
  ];

  const units: Record<string, any> = {};
  for (const floorDef of floorDefs) {
    const floor = await FloorModel.findOneAndUpdate(
      { buildingId, label: floorDef.label },
      { $set: { order: floorDef.order } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
    for (let n = 1; n <= 4; n++) {
      const unitCode = `${floorDef.prefix}-0${n}`;
      const apartment = await ApartmentModel.findOneAndUpdate(
        { buildingId, unitCode },
        {
          $setOnInsert: {
            buildingId,
            floorId: String(floor._id),
            unitCode,
            bedrooms: n % 2 === 0 ? 2 : 1,
            bathrooms: 1,
            sizeSqft: n % 2 === 0 ? 900 : 650,
            defaultRent: n % 2 === 0 ? toMinor(18000) : toMinor(15000),
            status: "VACANT",
            isArchived: false,
          },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      ).lean();
      units[unitCode] = apartment;
    }
  }
  console.log(`Properties: ${BUILDING_NAME}, ${floorDefs.length} floors, ${Object.keys(units).length} apartments`);
  return { buildingId, units };
}

async function ensureSettings() {
  await SettingsModel.updateOne(
    { key: "singleton" },
    { $setOnInsert: { key: "singleton", orgName: "Demo Residence", currency: "BDT", timezone: "Asia/Dhaka" } },
    { upsert: true }
  );
}

async function findOrCreateActiveTenancy(adminId: string, apartmentId: string, phone: string) {
  const existing = await TenancyModel.findOne({ apartmentId, userId: (await UserModel.findOne({ phone }).lean())?._id }).lean();
  if (existing) return { tenancy: existing, created: false, generatedPassword: null };

  const result = await assignTenancy(adminId, {
    apartmentId,
    fullName: phone === ACTIVE_PHONE ? "Rahim Uddin" : "Karim Sheikh",
    phone,
    email: phone === ACTIVE_PHONE ? "rahim@example.com" : "karim@example.com",
    address: "Dhaka, Bangladesh",
    familyMembers: phone === ACTIVE_PHONE ? 3 : 2,
    emergencyName: "Emergency Contact",
    emergencyPhone: "01999999999",
    startDate: monthOffset(-2) + "-01",
    monthlyRent: phone === ACTIVE_PHONE ? 15000 : 18000,
    deposit: 30000,
    billingDay: 1,
    dueDay: 10,
    charges: "Water:500:FIXED, Electricity:0:VARIABLE, Internet:800:FIXED",
  });
  return { tenancy: await TenancyModel.findById(result.tenancyId).lean(), created: true, generatedPassword: result.generatedPassword };
}

async function seedActiveScenario(adminId: string, apartmentId: string) {
  const { tenancy, created, generatedPassword } = await findOrCreateActiveTenancy(adminId, apartmentId, ACTIVE_PHONE);
  if (!tenancy) return;
  const tenancyId = String(tenancy._id);
  if (created) console.log(`Active tenant: ${ACTIVE_PHONE} / ${generatedPassword} (shown once)`);
  else console.log(`Active tenant already seeded (${tenancyId.slice(-6)})`);

  const prevPeriod = monthOffset(-1);
  const currentPeriod = monthOffset(0);

  const prev = await generateInvoice({ tenancyId, period: prevPeriod, actorId: adminId });
  if (prev.created) {
    await setVariableAmount(adminId, String(prev.invoice._id), "Electricity", toMinor(2400));
    await issueInvoice(adminId, String(prev.invoice._id));
    await recordPayment({
      tenancyId,
      amountMinor: (prev.invoice as any).total || 0,
      method: "BANK",
      reference: `SEED-${prevPeriod}-${tenancyId.slice(-6)}`,
      recordedBy: adminId,
      source: "ADMIN",
      note: "Seeded full payment for previous month",
    });
  }

  const current = await generateInvoice({ tenancyId, period: currentPeriod, actorId: adminId });
  if (current.created) {
    await setVariableAmount(adminId, String(current.invoice._id), "Electricity", toMinor(3150));
    await issueInvoice(adminId, String(current.invoice._id));
    await recordPayment({
      tenancyId,
      amountMinor: toMinor(10000),
      method: "MOBILE_WALLET",
      reference: `SEED-PARTIAL-${currentPeriod}-${tenancyId.slice(-6)}`,
      recordedBy: adminId,
      source: "ADMIN",
      note: "Seeded partial payment for current month",
    });
  }
}

async function seedEndedScenario(adminId: string, apartmentId: string) {
  const user = await UserModel.findOne({ phone: ENDED_PHONE }).lean();
  const existing = user ? await TenancyModel.findOne({ apartmentId, userId: user._id }).lean() : null;
  if (existing) {
    console.log(`Ended tenancy already seeded (${String(existing._id).slice(-6)})`);
    return;
  }

  const assigned = await assignTenancy(adminId, {
    apartmentId,
    fullName: "Karim Sheikh",
    phone: ENDED_PHONE,
    email: "karim@example.com",
    address: "Dhaka, Bangladesh",
    familyMembers: 2,
    startDate: `${monthOffset(-8)}-01`,
    monthlyRent: 18000,
    deposit: 30000,
    billingDay: 1,
    dueDay: 10,
    charges: "Water:500:FIXED, Electricity:0:VARIABLE",
  });
  console.log(`Ended tenant: ${ENDED_PHONE} / ${assigned.generatedPassword} (shown once; access revoked)`);

  const oldPeriod = monthOffset(-7);
  const invoice = await generateInvoice({ tenancyId: assigned.tenancyId, period: oldPeriod, actorId: adminId });
  await issueInvoice(adminId, String(invoice.invoice._id));

  await endTenancy(adminId, {
    tenancyId: assigned.tenancyId,
    endDate: `${monthOffset(-5)}-28`,
    endReason: "Seed demo: tenant moved out",
    depositRefund: 25000,
    deductions: 5000,
  });
}

async function seedCommunication(adminId: string, activeTenancyId: string) {
  const title = "Monthly water supply maintenance";
  const result = await AnnouncementModel.updateOne(
    { title },
    {
      $setOnInsert: {
        title,
        body: "Water supply will be briefly interrupted on the 15th from 10:00 to 14:00. Thank you for your patience.",
        target: { type: "ALL", ids: [] },
        publishAt: new Date(),
        createdBy: adminId,
        sendSms: false,
      },
    },
    { upsert: true }
  );
  if (result.upsertedCount) {
    const user = await TenancyModel.findById(activeTenancyId).select("userId").lean();
    if (user) {
      await NotificationModel.create({
        userId: user.userId,
        type: "ANNOUNCEMENT",
        title,
        body: "Water supply will be briefly interrupted on the 15th from 10:00 to 14:00.",
        link: "/portal/announcements",
        channel: "IN_APP",
      });
    }
  }
}

async function main() {
  await connectDB();
  console.log("Seeding demo data...");
  await ensureSettings();
  const adminId = await upsertAdmin();
  const { units } = await upsertProperties();

  await seedActiveScenario(adminId, String(units["GF-01"]._id));
  await seedEndedScenario(adminId, String(units["F1-02"]._id));

  const activeTenancy = await TenancyModel.findOne({ userId: (await UserModel.findOne({ phone: ACTIVE_PHONE }).lean())?._id, status: "ACTIVE" }).lean();
  if (activeTenancy) await seedCommunication(adminId, String(activeTenancy._id));

  console.log("Seed complete.");
  console.log("Tenant logins must change their generated password at first login.");
  console.log("Tip: use `docker compose up -d` first so MongoDB transactions are available.");
  process.exit(0);
}

main().catch(async (err) => {
  console.error("Seed failed:", err?.message || err);
  if (/Transaction|replica set|not primary/i.test(String(err?.message))) {
    console.error("MongoDB transactions require a replica set. Start MongoDB with: docker compose up -d");
  }
  process.exit(1);
});
