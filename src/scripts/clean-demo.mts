import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Removes ONLY the demo dataset created by the old seed script:
 *   - building "Demo Residence" (+ its floors/apartments)
 *   - users/profiles with the old demo phones
 *   - tenancies, invoices, payments, notifications, SMS logs tied to them
 *   - the old demo announcement and the "Demo Residence" settings singleton
 *   - audit entries referencing those records
 *
 * Real data is never touched. Dry-run by default; pass --yes to delete.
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
const { UserModel } = await import("../modules/auth/model");
const { BuildingModel, FloorModel, ApartmentModel } = await import("../modules/properties/model");
const { TenancyModel, TenantProfileModel } = await import("../modules/tenancies/model");
const { InvoiceModel, PaymentModel } = await import("../modules/billing/model");
const { AnnouncementModel, NotificationModel } = await import("../modules/notifications/model");
const { SmsLogModel } = await import("../modules/sms/model");
const { AuditLogModel } = await import("../modules/audit/model");
const { SettingsModel } = await import("../modules/settings/model");

const CONFIRM = process.argv.includes("--yes");
const DEMO_BUILDING = "Demo Residence";
const DEMO_PHONES = ["01711111111", "01722222222"];
const DEMO_ANNOUNCEMENT = "Monthly water supply maintenance";

function ids(docs: { _id: unknown }[]) {
  return docs.map((d) => d._id);
}

async function main() {
  await connectDB();

  const buildings = await BuildingModel.find({ name: DEMO_BUILDING }).select("_id").lean();
  const buildingIds = ids(buildings);
  const floors = await FloorModel.find({ buildingId: { $in: buildingIds } }).select("_id").lean();
  const apartments = await ApartmentModel.find({ buildingId: { $in: buildingIds } }).select("_id").lean();
  const apartmentIds = ids(apartments);

  const users = await UserModel.find({ phone: { $in: DEMO_PHONES } }).select("_id").lean();
  const userIds = ids(users);
  const profiles = await TenantProfileModel.find({ phone: { $in: DEMO_PHONES } }).select("_id").lean();
  const profileIds = ids(profiles);

  const tenancies = await TenancyModel.find({
    $or: [{ apartmentId: { $in: apartmentIds } }, { userId: { $in: userIds } }, { tenantProfileId: { $in: profileIds } }],
  }).select("_id").lean();
  const tenancyIds = ids(tenancies);

  const invoices = await InvoiceModel.find({ tenancyId: { $in: tenancyIds } }).select("_id").lean();
  const payments = await PaymentModel.find({ tenancyId: { $in: tenancyIds } }).select("_id").lean();
  const notifications = await NotificationModel.find({ userId: { $in: userIds } }).select("_id").lean();
  const smsLogs = await SmsLogModel.find({
    $or: [{ tenancyId: { $in: tenancyIds } }, { to: { $in: DEMO_PHONES } }],
  }).select("_id").lean();
  const announcements = await AnnouncementModel.find({ title: DEMO_ANNOUNCEMENT }).select("_id").lean();
  const settings = await SettingsModel.findOne({ key: "singleton", orgName: DEMO_BUILDING }).select("_id").lean();

  const demoEntityIds = [...buildingIds, ...floors.map((f: any) => f._id), ...apartmentIds, ...tenancyIds, ...invoices.map((i: any) => i._id), ...payments.map((p: any) => p._id)]
    .map(String);
  const auditLogs = await AuditLogModel.find({
    $or: [{ entityId: { $in: demoEntityIds } }, { actorId: { $in: userIds } }],
  }).select("_id").lean();

  const summary: [string, number][] = [
    ["buildings", buildings.length],
    ["floors", floors.length],
    ["apartments", apartments.length],
    ["users", users.length],
    ["tenant profiles", profiles.length],
    ["tenancies", tenancies.length],
    ["invoices", invoices.length],
    ["payments", payments.length],
    ["notifications", notifications.length],
    ["SMS logs", smsLogs.length],
    ["announcements", announcements.length],
    ["audit entries", auditLogs.length],
    ["settings singleton", settings ? 1 : 0],
  ];
  console.log(CONFIRM ? "Deleting demo data..." : "Demo data found (dry run):");
  for (const [label, count] of summary) console.log(`  ${label}: ${count}`);

  const total = summary.reduce((s, [, n]) => s + n, 0);
  if (!total) {
    console.log("Nothing to delete.");
    process.exit(0);
  }
  if (!CONFIRM) {
    console.log("Re-run with --yes to delete.");
    process.exit(0);
  }

  await InvoiceModel.deleteMany({ _id: { $in: ids(invoices) } });
  await PaymentModel.deleteMany({ _id: { $in: ids(payments) } });
  await TenancyModel.deleteMany({ _id: { $in: tenancyIds } });
  await NotificationModel.deleteMany({ _id: { $in: ids(notifications) } });
  await SmsLogModel.deleteMany({ _id: { $in: ids(smsLogs) } });
  await AnnouncementModel.deleteMany({ _id: { $in: ids(announcements) } });
  await TenantProfileModel.deleteMany({ _id: { $in: profileIds } });
  await UserModel.deleteMany({ _id: { $in: userIds } });
  await ApartmentModel.deleteMany({ _id: { $in: apartmentIds } });
  await FloorModel.deleteMany({ _id: { $in: ids(floors) } });
  await BuildingModel.deleteMany({ _id: { $in: buildingIds } });
  await AuditLogModel.deleteMany({ _id: { $in: ids(auditLogs) } });
  if (settings) await SettingsModel.deleteOne({ _id: settings._id });

  console.log("Demo data deleted. The super admin account was kept.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Cleanup failed:", err?.message || err);
  process.exit(1);
});
